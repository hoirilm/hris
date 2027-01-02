<?php

namespace App\Services;

use App\Mail\PayslipReleasedMail;
use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\Employee;
use App\Models\EmployeeCompensation;
use App\Models\EmployeeLoan;
use App\Models\LeaveRequest;
use App\Models\LoanInstallment;
use App\Models\OvertimeRequest;
use App\Models\PayrollItem;
use App\Models\PayrollItemLine;
use App\Models\PayrollRun;
use App\Models\PayrollSetting;
use App\Models\Reimbursement;
use App\Models\StatutoryRate;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;

class PayrollCalculatorService
{
    public function getSetting(int $companyId, ?int $branchId = null): PayrollSetting
    {
        if ($branchId !== null) {
            $branchSetting = PayrollSetting::query()
                ->where('company_id', $companyId)
                ->where('branch_id', $branchId)
                ->first();
            if ($branchSetting !== null) {
                return $branchSetting;
            }
        }

        return PayrollSetting::query()->firstOrCreate(
            ['company_id' => $companyId, 'branch_id' => null],
            [
                'payday_day' => 25,
                'attendance_cutoff_day' => 20,
                'prorate_divisor' => 21,
                'late_penalty_mode' => 'per_minute',
                'late_penalty_config' => ['rate_per_minute' => 2000, 'grace_minutes' => 10],
                'absent_deduction_mode' => 'prorate_daily',
                'jkk_rate' => 0.00240,
                'overtime_hourly_divisor' => 173.00,
            ],
        );
    }

    public function getStatutoryRate(string $rateType, string $asOfDate): ?StatutoryRate
    {
        return StatutoryRate::query()
            ->where('rate_type', $rateType)
            ->whereDate('effective_from', '<=', $asOfDate)
            ->where(function ($q) use ($asOfDate): void {
                $q->whereNull('effective_to')->orWhereDate('effective_to', '>=', $asOfDate);
            })
            ->orderByDesc('effective_from')
            ->first();
    }

    public function generateRun(PayrollRun $run, User $actor): PayrollRun
    {
        if (! in_array($run->status, ['draft', 'review'], true)) {
            throw ValidationException::withMessages([
                'status' => 'Payroll yang sudah difinalisasi atau dibayar tidak dapat dihitung ulang. Buka kembali terlebih dahulu (khusus Super Admin).',
            ]);
        }

        $payDateStr = $run->pay_date->toDateString();
        $bpjsKesRate = $this->getStatutoryRate('bpjs_kes_cap', $payDateStr);
        $bpjsJhtRate = $this->getStatutoryRate('bpjs_jht', $payDateStr);
        $bpjsJpRate = $this->getStatutoryRate('bpjs_jp_cap', $payDateStr);
        $bpjsJkmRate = $this->getStatutoryRate('bpjs_jkm', $payDateStr);
        $ptkpTable = $this->getStatutoryRate('ptkp', $payDateStr);
        $art17Table = $this->getStatutoryRate('pph21_art17', $payDateStr);

        $terTables = [
            'A' => $this->getStatutoryRate('pph21_ter_a', $payDateStr),
            'B' => $this->getStatutoryRate('pph21_ter_b', $payDateStr),
            'C' => $this->getStatutoryRate('pph21_ter_c', $payDateStr),
        ];

        $cutoffStart = $run->cutoff_start_date?->toDateString()
            ?? Carbon::createFromFormat('Y-m-d', $run->period_key.'-01')->startOfMonth()->toDateString();
        $cutoffEnd = $run->cutoff_end_date?->toDateString()
            ?? Carbon::createFromFormat('Y-m-d', $run->period_key.'-01')->endOfMonth()->toDateString();

        return DB::transaction(function () use (
            $run, $actor, $cutoffStart, $cutoffEnd, $payDateStr,
            $bpjsKesRate, $bpjsJhtRate, $bpjsJpRate, $bpjsJkmRate,
            $ptkpTable, $art17Table, $terTables
        ): PayrollRun {
            /** @var PayrollRun $run */
            $run = PayrollRun::query()->lockForUpdate()->findOrFail($run->id);

            if (! in_array($run->status, ['draft', 'review'], true)) {
                throw ValidationException::withMessages([
                    'status' => 'Payroll yang sudah difinalisasi atau dibayar tidak dapat dihitung ulang. Buka kembali terlebih dahulu (khusus Super Admin).',
                ]);
            }

            // Release previously deducted (not yet finalized/paid) loan installments for this run
            $prevInstIds = PayrollItemLine::query()
                ->whereIn('payroll_item_id', $run->items()->pluck('id'))
                ->whereNotNull('loan_installment_id')
                ->pluck('loan_installment_id');
            if ($prevInstIds->isNotEmpty()) {
                LoanInstallment::query()
                    ->whereIn('id', $prevInstIds)
                    ->where('status', 'deducted')
                    ->update(['status' => 'scheduled']);
            }

            // Preserve manual adjustment / bonus lines per employee across recalculation
            $manualLinesByEmp = [];
            $prevItems = $run->items()->with('lines')->get();
            foreach ($prevItems as $prevItem) {
                foreach ($prevItem->lines as $prevLine) {
                    if (($prevLine->meta['manual'] ?? false) === true) {
                        $manualLinesByEmp[(int) $prevItem->employee_id][] = [
                            'line_type' => $prevLine->line_type,
                            'component_code' => $prevLine->component_code,
                            'label' => $prevLine->label,
                            'amount' => $prevLine->amount,
                            'is_taxable' => $prevLine->is_taxable,
                            'meta' => $prevLine->meta,
                        ];
                    }
                }
            }

            $run->items()->delete();

            $employees = Employee::query()
                ->where('company_id', $run->company_id)
                ->whereDate('join_date', '<=', $cutoffEnd)
                ->where(function ($q) use ($cutoffStart): void {
                    $q->where('is_active', true)
                        ->orWhere(function ($q2) use ($cutoffStart): void {
                            $q2->whereNotNull('resign_date')
                                ->whereDate('resign_date', '>=', $cutoffStart);
                        });
                })
                ->orderBy('nip')
                ->get();

            $periodStartCarbon = Carbon::parse($cutoffStart)->startOfDay();
            $periodEndCarbon = Carbon::parse($cutoffEnd)->startOfDay();
            $totalPeriodWeekdays = $this->countWeekdays($periodStartCarbon, $periodEndCarbon);

            foreach ($employees as $employee) {
                $comp = EmployeeCompensation::query()
                    ->where('employee_id', $employee->id)
                    ->whereDate('effective_from', '<=', $cutoffEnd)
                    ->orderByDesc('effective_from')
                    ->first();

                if ($comp === null) {
                    continue;
                }

                $setting = $this->getSetting((int) $run->company_id, (int) $employee->branch_id);
                $fullBaseSalary = (int) $comp->base_salary;
                $fullFixedAllowance = (int) $comp->fixed_allowance;
                $fullFixedWage = $fullBaseSalary + $fullFixedAllowance;
                $bpjsBasis = $fullFixedWage;

                $baseSalary = $fullBaseSalary;
                $fixedAllowance = $fullFixedAllowance;
                $fixedWage = $fullFixedWage;
                $taxMethod = in_array($employee->tax_method, ['gross', 'gross_up', 'nett'], true)
                    ? $employee->tax_method
                    : 'gross';

                $lines = [];
                $totalEarnings = 0;
                $taxableEarnings = 0;
                $nonTaxDeductions = 0;

                $presentDays = 0;
                $lateDays = 0;
                $lateMinutes = 0;
                $absentDays = 0;

                if ($run->run_type === 'thr') {
                    $joinDate = $employee->join_date;
                    $payDate = Carbon::parse($payDateStr);
                    $monthsWorked = max(1, (int) $joinDate->diffInMonths($payDate));
                    $thrAmount = $monthsWorked >= 12
                        ? $fullFixedWage
                        : (int) round(($monthsWorked / 12) * $fullFixedWage);

                    $lines[] = [
                        'line_type' => 'earning',
                        'component_code' => 'thr',
                        'label' => $monthsWorked >= 12
                            ? 'Tunjangan Hari Raya (Penuh)'
                            : "Tunjangan Hari Raya (Prorata {$monthsWorked}/12 bln)",
                        'amount' => $thrAmount,
                        'is_taxable' => true,
                        'meta' => ['months_worked' => $monthsWorked],
                    ];
                    $totalEarnings += $thrAmount;
                    $taxableEarnings += $thrAmount;
                } elseif (in_array($run->run_type, ['bonus', 'correction'], true)) {
                    // Initialized at 0 only if no manual lines exist yet
                    if (empty($manualLinesByEmp[(int) $employee->id])) {
                        $lines[] = [
                            'line_type' => 'earning',
                            'component_code' => $run->run_type === 'correction' ? 'correction' : 'bonus',
                            'label' => $run->run_type === 'correction' ? 'Koreksi / Pembetulan Gaji' : 'Bonus / Insentif',
                            'amount' => 0,
                            'is_taxable' => true,
                            'meta' => null,
                        ];
                    }
                } else {
                    // Regular monthly payroll — check mid-period join/resign proration
                    $effStart = $employee->join_date->copy()->startOfDay()->greaterThan($periodStartCarbon)
                        ? $employee->join_date->copy()->startOfDay()
                        : $periodStartCarbon->copy();
                    $effEnd = ($employee->resign_date !== null && $employee->resign_date->copy()->startOfDay()->lessThan($periodEndCarbon))
                        ? $employee->resign_date->copy()->startOfDay()
                        : $periodEndCarbon->copy();
                    $activeWeekdays = $effStart->lessThanOrEqualTo($effEnd)
                        ? $this->countWeekdays($effStart, $effEnd)
                        : 0;
                    $isProrated = $totalPeriodWeekdays > 0 && $activeWeekdays < $totalPeriodWeekdays;

                    if ($isProrated) {
                        $ratio = $activeWeekdays / $totalPeriodWeekdays;
                        $baseSalary = (int) round($fullBaseSalary * $ratio);
                        $fixedAllowance = (int) round($fullFixedAllowance * $ratio);
                        $fixedWage = $baseSalary + $fixedAllowance;
                    }

                    $attendance = AttendanceRecord::query()
                        ->where('employee_id', $employee->id)
                        ->whereBetween('work_date', [$cutoffStart, $cutoffEnd])
                        ->get();

                    $presentDays = $attendance->whereIn('status', ['present', 'late', 'wfa'])->count();
                    $lateDays = $attendance->where('late_minutes', '>', 0)->count();
                    $lateMinutes = (int) $attendance->sum('late_minutes');
                    $absentDays = $attendance->where('status', 'absent')->count();

                    // Base salary & fixed allowance
                    $lines[] = [
                        'line_type' => 'earning',
                        'component_code' => 'base_salary',
                        'label' => $isProrated
                            ? "Gaji Pokok (Prorata {$activeWeekdays}/{$totalPeriodWeekdays} hr kerja)"
                            : 'Gaji Pokok',
                        'amount' => $baseSalary,
                        'is_taxable' => true,
                        'meta' => $isProrated ? ['active_days' => $activeWeekdays, 'total_days' => $totalPeriodWeekdays, 'full_amount' => $fullBaseSalary] : null,
                    ];
                    $totalEarnings += $baseSalary;
                    $taxableEarnings += $baseSalary;

                    if ($fixedAllowance > 0) {
                        $lines[] = [
                            'line_type' => 'earning',
                            'component_code' => 'fixed_allowance',
                            'label' => $isProrated
                                ? "Tunjangan Tetap (Prorata {$activeWeekdays}/{$totalPeriodWeekdays} hr kerja)"
                                : 'Tunjangan Tetap',
                            'amount' => $fixedAllowance,
                            'is_taxable' => true,
                            'meta' => $isProrated ? ['active_days' => $activeWeekdays, 'total_days' => $totalPeriodWeekdays, 'full_amount' => $fullFixedAllowance] : null,
                        ];
                        $totalEarnings += $fixedAllowance;
                        $taxableEarnings += $fixedAllowance;
                    }

                    // Daily meal & transport allowance
                    if ($presentDays > 0 && $comp->daily_meal_allowance > 0) {
                        $mealAmt = $presentDays * (int) $comp->daily_meal_allowance;
                        $lines[] = [
                            'line_type' => 'earning',
                            'component_code' => 'meal',
                            'label' => "Uang Makan ({$presentDays} hari)",
                            'amount' => $mealAmt,
                            'is_taxable' => true,
                            'meta' => ['days' => $presentDays, 'rate' => (int) $comp->daily_meal_allowance],
                        ];
                        $totalEarnings += $mealAmt;
                        $taxableEarnings += $mealAmt;
                    }

                    if ($presentDays > 0 && $comp->daily_transport_allow > 0) {
                        $transportAmt = $presentDays * (int) $comp->daily_transport_allow;
                        $lines[] = [
                            'line_type' => 'earning',
                            'component_code' => 'transport',
                            'label' => "Uang Transport ({$presentDays} hari)",
                            'amount' => $transportAmt,
                            'is_taxable' => true,
                            'meta' => ['days' => $presentDays, 'rate' => (int) $comp->daily_transport_allow],
                        ];
                        $totalEarnings += $transportAmt;
                        $taxableEarnings += $transportAmt;
                    }

                    // Approved overtime requests (standard 1.5x first hour, 2x subsequent hours)
                    $overtimes = OvertimeRequest::query()
                        ->where('employee_id', $employee->id)
                        ->where('status', 'approved')
                        ->whereBetween('work_date', [$cutoffStart, $cutoffEnd])
                        ->get();

                    if ($overtimes->isNotEmpty()) {
                        $divisor = max(1.0, (float) $setting->overtime_hourly_divisor);
                        $hourlyRate = $fullFixedWage / $divisor;
                        $otTotal = 0;
                        $otMinutes = 0;

                        foreach ($overtimes as $ot) {
                            $effectiveMinutes = $ot->effectiveMinutes();
                            $hours = $effectiveMinutes / 60;
                            $otMinutes += $effectiveMinutes;
                            $firstHour = min(1.0, $hours);
                            $restHours = max(0.0, $hours - 1.0);
                            $amount = (int) round(($firstHour * 1.5 + $restHours * 2.0) * $hourlyRate);
                            $otTotal += $amount;
                            $ot->update(['calculated_amount' => $amount]);
                        }

                        if ($otTotal > 0) {
                            $lines[] = [
                                'line_type' => 'earning',
                                'component_code' => 'overtime',
                                'label' => 'Upah Lembur ('.round($otMinutes / 60, 1).' jam)',
                                'amount' => $otTotal,
                                'is_taxable' => true,
                                'meta' => ['minutes' => $otMinutes],
                            ];
                            $totalEarnings += $otTotal;
                            $taxableEarnings += $otTotal;
                        }
                    }

                    // Approved payroll-settled reimbursements within cut-off date
                    $payrollReimb = Reimbursement::query()
                        ->with('category:id,name,is_taxable')
                        ->where('employee_id', $employee->id)
                        ->where('status', 'approved')
                        ->where('payout_method', 'payroll')
                        ->whereDate('transaction_date', '<=', $cutoffEnd)
                        ->get();

                    foreach ($payrollReimb as $claim) {
                        $effectiveAmount = $claim->effectiveAmount();
                        $isTaxable = (bool) ($claim->category?->is_taxable ?? false);
                        $lines[] = [
                            'line_type' => 'earning',
                            'component_code' => 'reimburse',
                            'label' => "Reimbursement: {$claim->merchant}".($isTaxable ? ' (Objek PPh 21)' : ''),
                            'amount' => $effectiveAmount,
                            'is_taxable' => $isTaxable,
                            'reimbursement_id' => $claim->id,
                            'meta' => [
                                'public_id' => $claim->public_id,
                                'category_taxable' => $isTaxable,
                            ],
                        ];
                        $totalEarnings += $effectiveAmount;
                        if ($isTaxable) {
                            $taxableEarnings += $effectiveAmount;
                        }
                    }

                    // Late penalty deduction
                    $latePenalty = $this->calculateLatePenalty($setting, $lateDays, $lateMinutes);
                    if ($latePenalty > 0) {
                        $lines[] = [
                            'line_type' => 'deduction',
                            'component_code' => 'late_penalty',
                            'label' => "Potongan Keterlambatan ({$lateMinutes} mnt)",
                            'amount' => $latePenalty,
                            'is_taxable' => false,
                            'meta' => ['late_days' => $lateDays, 'late_minutes' => $lateMinutes],
                        ];
                        $nonTaxDeductions += $latePenalty;
                    }

                    // Absent deduction
                    if ($absentDays > 0 && $setting->absent_deduction_mode !== 'none') {
                        $perDay = $setting->absent_deduction_mode === 'prorate_daily'
                            ? (int) round($fullFixedWage / max(1, (int) $setting->prorate_divisor))
                            : (int) ($setting->late_penalty_config['absent_fixed_amount'] ?? 0);
                        $absentAmt = $absentDays * $perDay;
                        if ($absentAmt > 0) {
                            $lines[] = [
                                'line_type' => 'deduction',
                                'component_code' => 'absent',
                                'label' => "Potongan Alpa ({$absentDays} hari)",
                                'amount' => $absentAmt,
                                'is_taxable' => false,
                                'meta' => ['absent_days' => $absentDays, 'per_day' => $perDay],
                            ];
                            $nonTaxDeductions += $absentAmt;
                        }
                    }

                    // Unpaid leave deduction (approved LeaveRequest where leaveType.is_paid = false)
                    $unpaidLeaves = LeaveRequest::query()
                        ->where('employee_id', $employee->id)
                        ->where('status', 'approved')
                        ->whereDate('start_date', '<=', $cutoffEnd)
                        ->whereDate('end_date', '>=', $cutoffStart)
                        ->whereHas('leaveType', fn ($q) => $q->where('is_paid', false))
                        ->get();

                    $unpaidLeaveDays = 0;
                    foreach ($unpaidLeaves as $ul) {
                        $ulStart = $ul->start_date->copy()->startOfDay()->greaterThan($periodStartCarbon)
                            ? $ul->start_date->copy()->startOfDay()
                            : $periodStartCarbon->copy();
                        $ulEnd = $ul->end_date->copy()->startOfDay()->lessThan($periodEndCarbon)
                            ? $ul->end_date->copy()->startOfDay()
                            : $periodEndCarbon->copy();
                        if ($ulStart->lessThanOrEqualTo($ulEnd)) {
                            $unpaidLeaveDays += $this->countWeekdays($ulStart, $ulEnd);
                        }
                    }

                    if ($unpaidLeaveDays > 0 && $setting->absent_deduction_mode !== 'none') {
                        $perDay = $setting->absent_deduction_mode === 'prorate_daily'
                            ? (int) round($fullFixedWage / max(1, (int) $setting->prorate_divisor))
                            : (int) ($setting->late_penalty_config['absent_fixed_amount'] ?? 0);
                        $unpaidAmt = $unpaidLeaveDays * $perDay;
                        if ($unpaidAmt > 0) {
                            $lines[] = [
                                'line_type' => 'deduction',
                                'component_code' => 'unpaid_leave',
                                'label' => "Cuti Tanpa Gaji ({$unpaidLeaveDays} hari)",
                                'amount' => $unpaidAmt,
                                'is_taxable' => false,
                                'meta' => ['unpaid_days' => $unpaidLeaveDays, 'per_day' => $perDay],
                            ];
                            $nonTaxDeductions += $unpaidAmt;
                        }
                    }

                    // Scheduled loan / kasbon installments
                    $installments = LoanInstallment::query()
                        ->where('period_key', $run->period_key)
                        ->where('status', 'scheduled')
                        ->whereHas('loan', fn ($q) => $q->where('employee_id', $employee->id)->where('status', 'active'))
                        ->with('loan:id,loan_type,tenor_months')
                        ->get();

                    foreach ($installments as $inst) {
                        $typeLabel = $inst->loan?->loan_type === 'loan' ? 'Cicilan Pinjaman' : 'Potongan Kasbon';
                        $lines[] = [
                            'line_type' => 'deduction',
                            'component_code' => 'kasbon',
                            'label' => "{$typeLabel} ({$inst->sequence_no}/{$inst->loan?->tenor_months})",
                            'amount' => $inst->amount,
                            'is_taxable' => false,
                            'loan_installment_id' => $inst->id,
                            'meta' => ['loan_id' => $inst->loan_id],
                        ];
                        $nonTaxDeductions += $inst->amount;
                        $inst->update(['status' => 'deducted']);
                    }
                }

                // Re-apply preserved manual adjustment / bonus lines for this employee
                foreach ($manualLinesByEmp[(int) $employee->id] ?? [] as $mLine) {
                    $lines[] = $mLine;
                    if ($mLine['line_type'] === 'earning') {
                        $totalEarnings += (int) $mLine['amount'];
                        if ($mLine['is_taxable']) {
                            $taxableEarnings += (int) $mLine['amount'];
                        }
                    } elseif ($mLine['line_type'] === 'deduction') {
                        $nonTaxDeductions += (int) $mLine['amount'];
                    }
                }

                // BPJS Calculation (only on regular monthly payroll)
                $bpjsKesCo = 0;
                $bpjsKesEmp = 0;
                $bpjsJhtCo = 0;
                $bpjsJhtEmp = 0;
                $bpjsJpCo = 0;
                $bpjsJpEmp = 0;
                $bpjsJkkCo = 0;
                $bpjsJkmCo = 0;

                if ($run->run_type === 'regular') {
                    if ($employee->bpjs_kes_active && $bpjsKesRate !== null) {
                        $kesCoRate = (float) ($bpjsKesRate->payload['company_rate'] ?? 0.04);
                        $kesEmpRate = (float) ($bpjsKesRate->payload['employee_rate'] ?? 0.01);
                        $cap = $bpjsKesRate->payload['wage_cap'] ?? null;
                        $basis = $cap !== null ? min($bpjsBasis, (int) $cap) : $bpjsBasis;
                        $bpjsKesCo = (int) round($basis * $kesCoRate);
                        $bpjsKesEmp = (int) round($basis * $kesEmpRate);
                        $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_kes_company', 'label' => 'BPJS Kesehatan (Perusahaan '.$this->formatPctLabel($kesCoRate).')', 'amount' => $bpjsKesCo, 'is_taxable' => true, 'meta' => ['basis' => $basis]];
                        $lines[] = ['line_type' => 'deduction', 'component_code' => 'bpjs_kes_employee', 'label' => 'BPJS Kesehatan (Karyawan '.$this->formatPctLabel($kesEmpRate).')', 'amount' => $bpjsKesEmp, 'is_taxable' => false, 'meta' => ['basis' => $basis]];
                    }

                    if ($employee->bpjs_tk_active) {
                        if (($employee->bpjs_tk_jht_active ?? true) && $bpjsJhtRate !== null) {
                            $jhtCoRate = (float) ($bpjsJhtRate->payload['company_rate'] ?? 0.037);
                            $jhtEmpRate = (float) ($bpjsJhtRate->payload['employee_rate'] ?? 0.02);
                            $bpjsJhtCo = (int) round($bpjsBasis * $jhtCoRate);
                            $bpjsJhtEmp = (int) round($bpjsBasis * $jhtEmpRate);
                            $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_jht_company', 'label' => 'BPJS JHT (Perusahaan '.$this->formatPctLabel($jhtCoRate).')', 'amount' => $bpjsJhtCo, 'is_taxable' => false, 'meta' => null];
                            $lines[] = ['line_type' => 'deduction', 'component_code' => 'bpjs_jht_employee', 'label' => 'BPJS JHT (Karyawan '.$this->formatPctLabel($jhtEmpRate).')', 'amount' => $bpjsJhtEmp, 'is_taxable' => false, 'meta' => null];
                        }
                        if (($employee->bpjs_tk_jp_active ?? true) && $bpjsJpRate !== null) {
                            $jpCoRate = (float) ($bpjsJpRate->payload['company_rate'] ?? 0.02);
                            $jpEmpRate = (float) ($bpjsJpRate->payload['employee_rate'] ?? 0.01);
                            $jpCap = $bpjsJpRate->payload['wage_cap'] ?? null;
                            $jpBasis = $jpCap !== null ? min($bpjsBasis, (int) $jpCap) : $bpjsBasis;
                            $bpjsJpCo = (int) round($jpBasis * $jpCoRate);
                            $bpjsJpEmp = (int) round($jpBasis * $jpEmpRate);
                            $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_jp_company', 'label' => 'BPJS JP (Perusahaan '.$this->formatPctLabel($jpCoRate).')', 'amount' => $bpjsJpCo, 'is_taxable' => false, 'meta' => ['basis' => $jpBasis, 'cap' => $jpCap]];
                            $lines[] = ['line_type' => 'deduction', 'component_code' => 'bpjs_jp_employee', 'label' => 'BPJS JP (Karyawan '.$this->formatPctLabel($jpEmpRate).')', 'amount' => $bpjsJpEmp, 'is_taxable' => false, 'meta' => ['basis' => $jpBasis, 'cap' => $jpCap]];
                        }
                        if ($employee->bpjs_tk_jkk_active ?? true) {
                            $jkkRate = (float) $setting->jkk_rate;
                            $bpjsJkkCo = (int) round($bpjsBasis * $jkkRate);
                            $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_jkk_company', 'label' => 'BPJS JKK ('.$this->formatPctLabel($jkkRate).')', 'amount' => $bpjsJkkCo, 'is_taxable' => true, 'meta' => null];
                        }
                        if ($employee->bpjs_tk_jkm_active ?? true) {
                            $jkmCoRate = (float) ($bpjsJkmRate?->payload['company_rate'] ?? 0.003);
                            $bpjsJkmCo = (int) round($bpjsBasis * $jkmCoRate);
                            $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_jkm_company', 'label' => 'BPJS JKM ('.$this->formatPctLabel($jkmCoRate).')', 'amount' => $bpjsJkmCo, 'is_taxable' => true, 'meta' => null];
                        }
                    }
                }

                // PPh 21 Gross Taxable (PMK 168/2023)
                $baseGrossTaxable = $taxableEarnings + $bpjsKesCo + $bpjsJkkCo + $bpjsJkmCo;
                $grossTaxable = $baseGrossTaxable;
                $ptkpStatus = $employee->ptkp_status ?: 'TK/0';
                $ptkpEntry = $ptkpTable?->payload[$ptkpStatus] ?? ['annual' => 54000000, 'ter_category' => 'A'];
                $terCategory = (string) ($ptkpEntry['ter_category'] ?? 'A');
                $ptkpAnnual = (int) ($ptkpEntry['annual'] ?? 54000000);
                $terRate = null;
                $pph21 = 0;
                $pph21Allowance = 0;

                if ($run->is_tax_reconcile && $run->run_type === 'regular') {
                    // December Pasal 17 annual reconciliation with proportional Biaya Jabatan (PMK 168/2023)
                    $yearPrefix = substr($run->period_key, 0, 4).'-';
                    $priorItems = PayrollItem::query()
                        ->where('employee_id', $employee->id)
                        ->whereHas('payrollRun', fn ($q) => $q
                            ->where('company_id', $run->company_id)
                            ->where('period_key', 'like', $yearPrefix.'%')
                            ->where('id', '!=', $run->id)
                            ->whereIn('status', ['finalized', 'paid']))
                        ->get();

                    $workedMonths = $this->calculateWorkedMonthsInYear($employee, (int) substr($run->period_key, 0, 4), $periodEndCarbon);
                    $maxBiayaJabatan = 500000 * $workedMonths;
                    $annualGross = (int) $priorItems->sum('gross_taxable') + $grossTaxable;
                    $biayaJabatan = (int) min($maxBiayaJabatan, round($annualGross * 0.05));
                    $annualPension = (int) $priorItems->sum('bpjs_jht_employee') + (int) $priorItems->sum('bpjs_jp_employee') + $bpjsJhtEmp + $bpjsJpEmp;
                    $netto = max(0, $annualGross - $biayaJabatan - $annualPension);
                    $pkp = (int) (floor(max(0, $netto - $ptkpAnnual) / 1000) * 1000);
                    $annualTax = $this->calculateArt17($pkp, $art17Table);
                    $priorTax = (int) $priorItems->sum('pph21_amount');
                    $pph21 = $annualTax - $priorTax;

                    $lines[] = [
                        'line_type' => $taxMethod === 'nett' ? 'benefit' : 'deduction',
                        'component_code' => $taxMethod === 'nett' ? 'pph21_company' : 'pph21',
                        'label' => $pph21 < 0
                            ? 'PPh 21 Rekonsiliasi Des (Lebih Bayar)'
                            : ($taxMethod === 'nett' ? 'PPh 21 Ditanggung Perusahaan (Pasal 17)' : 'PPh 21 Rekonsiliasi Desember (Pasal 17)'),
                        'amount' => $pph21,
                        'is_taxable' => false,
                        'meta' => [
                            'reconcile' => true,
                            'months' => $workedMonths,
                            'annual_gross' => $annualGross,
                            'biaya_jabatan' => $biayaJabatan,
                            'max_biaya_jabatan' => $maxBiayaJabatan,
                            'pkp' => $pkp,
                            'annual_tax' => $annualTax,
                            'prior_tax' => $priorTax,
                            'tax_method' => $taxMethod,
                        ],
                    ];
                } else {
                    $terTable = $terTables[$terCategory] ?? null;
                    if ($taxMethod === 'gross_up') {
                        // Iterative gross-up so Tunjangan PPh 21 covers the tax on (gross + allowance)
                        $pph21Allowance = $this->solveGrossUpAllowance($baseGrossTaxable, $terTable);
                        $grossTaxable = $baseGrossTaxable + $pph21Allowance;
                        $terRate = $this->lookupTerRate($grossTaxable, $terTable);
                        $pph21 = $pph21Allowance;

                        if ($pph21Allowance > 0) {
                            $lines[] = [
                                'line_type' => 'earning',
                                'component_code' => 'tunjangan_pph21',
                                'label' => 'Tunjangan PPh 21 (Gross-Up)',
                                'amount' => $pph21Allowance,
                                'is_taxable' => true,
                                'meta' => ['tax_method' => 'gross_up'],
                            ];
                            $totalEarnings += $pph21Allowance;
                        }
                    } else {
                        $terRate = $this->lookupTerRate($grossTaxable, $terTable);
                        $pph21 = (int) round($grossTaxable * $terRate);
                    }

                    $lines[] = [
                        'line_type' => $taxMethod === 'nett' ? 'benefit' : 'deduction',
                        'component_code' => $taxMethod === 'nett' ? 'pph21_company' : 'pph21',
                        'label' => $taxMethod === 'nett'
                            ? "PPh 21 Ditanggung Perusahaan (TER {$terCategory} ".number_format($terRate * 100, 2, ',', '.').'%)'
                            : "PPh 21 TER {$terCategory} (".number_format($terRate * 100, 2, ',', '.').'%)',
                        'amount' => $pph21,
                        'is_taxable' => false,
                        'meta' => ['ter_category' => $terCategory, 'ter_rate' => $terRate, 'gross_taxable' => $grossTaxable, 'tax_method' => $taxMethod],
                    ];
                }

                $pphDeductedFromEmployee = $taxMethod === 'nett' ? 0 : $pph21;
                $pphPaidByCompany = $taxMethod === 'nett' ? $pph21 : 0;
                $totalDeductions = $nonTaxDeductions + $bpjsKesEmp + $bpjsJhtEmp + $bpjsJpEmp + $pphDeductedFromEmployee;
                $takeHomePay = $totalEarnings - $totalDeductions;
                $totalCompanyCost = $totalEarnings + $bpjsKesCo + $bpjsJhtCo + $bpjsJpCo + $bpjsJkkCo + $bpjsJkmCo + $pphPaidByCompany;

                $item = PayrollItem::query()->create([
                    'payroll_run_id' => $run->id,
                    'employee_id' => $employee->id,
                    'branch_id' => $employee->branch_id,
                    'ptkp_snapshot' => $ptkpStatus,
                    'tax_method_snapshot' => $taxMethod,
                    'ter_category' => $run->is_tax_reconcile ? null : $terCategory,
                    'ter_rate' => $terRate,
                    'present_days' => $presentDays,
                    'late_days' => $lateDays,
                    'late_minutes' => $lateMinutes,
                    'absent_days' => $absentDays,
                    'total_earnings' => $totalEarnings,
                    'gross_taxable' => $grossTaxable,
                    'bpjs_basis' => $bpjsBasis,
                    'bpjs_kes_company' => $bpjsKesCo,
                    'bpjs_kes_employee' => $bpjsKesEmp,
                    'bpjs_jht_company' => $bpjsJhtCo,
                    'bpjs_jht_employee' => $bpjsJhtEmp,
                    'bpjs_jp_company' => $bpjsJpCo,
                    'bpjs_jp_employee' => $bpjsJpEmp,
                    'bpjs_jkk_company' => $bpjsJkkCo,
                    'bpjs_jkm_company' => $bpjsJkmCo,
                    'pph21_amount' => $pph21,
                    'pph21_allowance' => $pph21Allowance,
                    'total_deductions' => $totalDeductions,
                    'take_home_pay' => $takeHomePay,
                    'total_company_cost' => $totalCompanyCost,
                ]);

                foreach ($lines as $line) {
                    PayrollItemLine::query()->create([
                        'payroll_item_id' => $item->id,
                        'line_type' => $line['line_type'],
                        'component_code' => $line['component_code'],
                        'label' => $line['label'],
                        'amount' => $line['amount'],
                        'is_taxable' => $line['is_taxable'],
                        'loan_installment_id' => $line['loan_installment_id'] ?? null,
                        'reimbursement_id' => $line['reimbursement_id'] ?? null,
                        'meta' => $line['meta'] ?? null,
                    ]);
                }
            }

            AuditLogger::record('payroll.generated', $run, null, [
                'period_key' => $run->period_key,
                'run_type' => $run->run_type,
                'employees_count' => $run->items()->count(),
                'total_thp' => (int) $run->items()->sum('take_home_pay'),
            ], null, $actor);

            return $run->refresh();
        });
    }

    public function submitForReview(PayrollRun $run, User $actor): PayrollRun
    {
        abort_unless($actor->canViewCompensation(), 403, 'Hanya Tim Finance/Super Admin yang dapat mengajukan review payroll.');

        return DB::transaction(function () use ($run, $actor): PayrollRun {
            /** @var PayrollRun $locked */
            $locked = PayrollRun::query()->lockForUpdate()->findOrFail($run->id);

            if ($locked->status !== 'draft') {
                throw ValidationException::withMessages(['status' => 'Hanya payroll berstatus draft yang dapat diajukan untuk persetujuan.']);
            }

            if ($locked->items()->count() === 0) {
                throw ValidationException::withMessages(['status' => 'Jalankan hitung payroll terlebih dahulu sebelum mengajukan persetujuan.']);
            }

            $locked->update([
                'status' => 'review',
                'submitted_by' => $actor->id,
                'submitted_at' => now(),
                'rejection_reason' => null,
            ]);

            AuditLogger::record('payroll.submitted_for_review', $locked, ['status' => 'draft'], [
                'status' => 'review',
                'period_key' => $locked->period_key,
                'total_thp' => (int) $locked->items()->sum('take_home_pay'),
            ], null, $actor);

            return $locked->refresh();
        });
    }

    public function canUserApprovePayroll(User $user, int $companyId): bool
    {
        if ($user->hasRole('super_admin')) {
            return true;
        }

        if (! $user->hasRole('hr_admin')) {
            return false;
        }

        $mode = (string) ($this->getSetting($companyId)->late_penalty_config['payroll_approver_mode'] ?? 'hr_or_director');

        return $mode !== 'director_only';
    }

    public function rejectReview(PayrollRun $run, User $actor, string $reason): PayrollRun
    {
        abort_unless($this->canUserApprovePayroll($actor, (int) $run->company_id), 403, 'Anda tidak memiliki akses untuk mengembalikan review payroll sesuai kebijakan perusahaan.');

        return DB::transaction(function () use ($run, $actor, $reason): PayrollRun {
            /** @var PayrollRun $locked */
            $locked = PayrollRun::query()->lockForUpdate()->findOrFail($run->id);

            if ($locked->status !== 'review') {
                throw ValidationException::withMessages(['status' => 'Hanya payroll yang sedang menunggu persetujuan yang dapat dikembalikan.']);
            }

            $locked->update([
                'status' => 'draft',
                'rejection_reason' => $reason,
            ]);

            AuditLogger::record('payroll.review_rejected', $locked, ['status' => 'review'], [
                'status' => 'draft',
                'period_key' => $locked->period_key,
            ], $reason, $actor);

            return $locked->refresh();
        });
    }

    public function finalizeRun(PayrollRun $run, User $actor): PayrollRun
    {
        abort_unless($this->canUserApprovePayroll($actor, (int) $run->company_id), 403, 'Anda tidak memiliki akses untuk menyetujui & mengunci payroll sesuai kebijakan perusahaan.');

        return DB::transaction(function () use ($run, $actor): PayrollRun {
            /** @var PayrollRun $locked */
            $locked = PayrollRun::query()->lockForUpdate()->findOrFail($run->id);

            if ($locked->status !== 'review') {
                throw ValidationException::withMessages(['status' => 'Payroll harus diajukan ke tahap Menunggu Approval (review) terlebih dahulu sebelum disetujui & dikunci.']);
            }

            if ($locked->items()->count() === 0) {
                throw ValidationException::withMessages(['status' => 'Jalankan hitung payroll terlebih dahulu sebelum finalisasi.']);
            }

            $preventSelfApproval = (bool) ($this->getSetting((int) $locked->company_id)->late_penalty_config['prevent_self_approval'] ?? false);
            if ($preventSelfApproval && ((int) $locked->created_by === (int) $actor->id || (int) $locked->submitted_by === (int) $actor->id)) {
                abort(403, 'Kebijakan perusahaan melarang pembuat/pengaju payroll menyetujui payroll yang sama (pemisahan tugas).');
            }

            $itemIds = $locked->items()->pluck('id');

            // Commit deducted loan installments -> paid & reduce remaining loan balance
            $instIds = PayrollItemLine::query()
                ->whereIn('payroll_item_id', $itemIds)
                ->whereNotNull('loan_installment_id')
                ->pluck('loan_installment_id');

            if ($instIds->isNotEmpty()) {
                $installments = LoanInstallment::query()
                    ->whereIn('id', $instIds)
                    ->whereIn('status', ['scheduled', 'deducted'])
                    ->lockForUpdate()
                    ->get();

                foreach ($installments as $inst) {
                    $inst->update(['status' => 'paid', 'paid_at' => now()]);
                    /** @var EmployeeLoan|null $loan */
                    $loan = EmployeeLoan::query()->lockForUpdate()->find($inst->loan_id);
                    if ($loan !== null) {
                        $newRem = max(0, $loan->remaining_amount - $inst->amount);
                        $loan->update([
                            'remaining_amount' => $newRem,
                            'status' => $newRem === 0 ? 'paid_off' : 'active',
                        ]);
                    }
                }
            }

            // Mark linked payroll-settled reimbursements as paid
            $reimbIds = PayrollItemLine::query()
                ->whereIn('payroll_item_id', $itemIds)
                ->whereNotNull('reimbursement_id')
                ->pluck('reimbursement_id');

            if ($reimbIds->isNotEmpty()) {
                Reimbursement::query()
                    ->whereIn('id', $reimbIds)
                    ->where('status', 'approved')
                    ->update(['status' => 'paid', 'paid_at' => now()]);
            }

            $locked->update([
                'status' => 'finalized',
                'approved_by' => $actor->id,
                'approved_at' => now(),
                'finalized_by' => $actor->id,
                'finalized_at' => now(),
                'rejection_reason' => null,
            ]);

            AuditLogger::record('payroll.finalized', $locked, ['status' => 'review'], [
                'status' => 'finalized',
                'period_key' => $locked->period_key,
                'total_thp' => (int) $locked->items()->sum('take_home_pay'),
            ], null, $actor);

            return $locked->refresh();
        });
    }

    public function markPaid(
        PayrollRun $run,
        User $actor,
        ?string $paidAt = null,
        ?string $paymentReference = null,
        ?string $paymentNotes = null,
        bool $sendEmails = false,
    ): PayrollRun {
        abort_unless($actor->canViewCompensation(), 403);

        $paidTimestamp = $paidAt ? Carbon::parse($paidAt) : now();

        $paidRun = DB::transaction(function () use ($run, $actor, $paidTimestamp, $paymentReference, $paymentNotes, $sendEmails): PayrollRun {
            /** @var PayrollRun $locked */
            $locked = PayrollRun::query()->lockForUpdate()->findOrFail($run->id);

            if ($locked->status !== 'finalized') {
                throw ValidationException::withMessages(['status' => 'Hanya payroll berstatus finalized yang dapat ditandai dibayar.']);
            }

            $locked->update([
                'status' => 'paid',
                'paid_at' => $paidTimestamp,
                'payment_reference' => $paymentReference ? trim($paymentReference) : null,
                'payment_notes' => $paymentNotes ? trim($paymentNotes) : null,
            ]);

            $emailsSent = 0;
            if ($sendEmails) {
                $items = $locked->items()->with(['payrollRun', 'employee'])->get();
                foreach ($items as $item) {
                    $email = $item->employee?->work_email;
                    if ($email) {
                        $emailsSent++;
                        DB::afterCommit(static function () use ($email, $item): void {
                            Mail::to($email)->queue(new PayslipReleasedMail($item));
                        });
                    }
                }
            }

            AuditLogger::record('payroll.paid', $locked, ['status' => 'finalized'], [
                'status' => 'paid',
                'payment_reference' => $locked->payment_reference,
                'paid_at' => $paidTimestamp->toDateString(),
                'emails_sent' => $emailsSent,
            ], $paymentNotes, $actor);

            return $locked->refresh();
        });

        return $paidRun;
    }

    /**
     * Compute default attendance cut-off date range for a given period using company setting.
     *
     * @return array{start: string, end: string}
     */
    public function defaultCutoffRange(int $companyId, string $periodKey): array
    {
        $cutoffDay = max(1, min(31, (int) $this->getSetting($companyId)->attendance_cutoff_day));
        $monthStart = Carbon::createFromFormat('Y-m-d', $periodKey.'-01')->startOfMonth();

        if ($cutoffDay >= 28) {
            return [
                'start' => $monthStart->toDateString(),
                'end' => $monthStart->copy()->endOfMonth()->toDateString(),
            ];
        }

        $prevMonth = $monthStart->copy()->subMonthNoOverflow();
        $startDay = min($cutoffDay + 1, $prevMonth->daysInMonth);
        $endDay = min($cutoffDay, $monthStart->daysInMonth);

        return [
            'start' => $prevMonth->copy()->day($startDay)->toDateString(),
            'end' => $monthStart->copy()->day($endDay)->toDateString(),
        ];
    }

    public function deleteDraftRun(PayrollRun $run, User $actor): void
    {
        abort_unless($actor->canViewCompensation(), 403, 'Hanya Finance/Super Admin yang dapat menghapus draft payroll.');

        DB::transaction(function () use ($run, $actor): void {
            /** @var PayrollRun $locked */
            $locked = PayrollRun::query()->lockForUpdate()->findOrFail($run->id);

            if ($locked->status !== 'draft') {
                throw ValidationException::withMessages(['status' => 'Hanya payroll berstatus Draft yang dapat dihapus.']);
            }

            $instIds = PayrollItemLine::query()
                ->whereIn('payroll_item_id', $locked->items()->pluck('id'))
                ->whereNotNull('loan_installment_id')
                ->pluck('loan_installment_id');

            if ($instIds->isNotEmpty()) {
                LoanInstallment::query()
                    ->whereIn('id', $instIds)
                    ->where('status', 'deducted')
                    ->update(['status' => 'scheduled']);
            }

            AuditLogger::record('payroll.draft_deleted', $locked, [
                'period_key' => $locked->period_key,
                'label' => $locked->label,
                'run_type' => $locked->run_type,
            ], null, null, $actor);

            $locked->delete();
        });
    }

    /**
     * Add a manual adjustment / bonus line on a draft payroll item and immediately recalculate totals & PPh 21.
     *
     * @param  array{line_type: string, label: string, amount: int, is_taxable: bool}  $data
     */
    public function addManualLine(PayrollItem $item, array $data, User $actor): PayrollItem
    {
        abort_unless($actor->canViewCompensation(), 403);

        return DB::transaction(function () use ($item, $data, $actor): PayrollItem {
            /** @var PayrollRun $run */
            $run = PayrollRun::query()->lockForUpdate()->findOrFail($item->payroll_run_id);

            if ($run->status !== 'draft') {
                throw ValidationException::withMessages(['status' => 'Penyesuaian manual hanya dapat dilakukan saat payroll berstatus Draft.']);
            }

            if (in_array($run->run_type, ['bonus', 'correction'], true)) {
                // Remove placeholder Rp 0 row once Finance adds a real adjustment
                $item->lines()->whereIn('component_code', ['bonus', 'correction'])->where('amount', 0)->delete();
            }

            $code = $data['line_type'] === 'earning'
                ? ($run->run_type === 'bonus' ? 'bonus' : 'adjustment_earning')
                : 'adjustment_deduction';

            $item->lines()->create([
                'line_type' => $data['line_type'],
                'component_code' => $code,
                'label' => trim($data['label']),
                'amount' => (int) $data['amount'],
                'is_taxable' => $data['line_type'] === 'earning' ? (bool) $data['is_taxable'] : false,
                'meta' => ['manual' => true, 'added_by' => $actor->id],
            ]);

            $this->recalculateSingleItem($item, $run);

            AuditLogger::record('payroll.adjustment_added', $item, null, [
                'period_key' => $run->period_key,
                'line_type' => $data['line_type'],
                'label' => $data['label'],
                'amount' => (int) $data['amount'],
            ], null, $actor);

            return $item->refresh();
        });
    }

    /**
     * Apply a bulk bonus line to every employee item in a draft bonus payroll run.
     *
     * @param  array{mode: 'fixed'|'pct_fixed_wage', amount?: int, percentage?: float, label: string, is_taxable: bool, replace_existing: bool}  $data
     */
    public function applyBulkBonus(PayrollRun $run, array $data, User $actor): int
    {
        abort_unless($actor->canViewCompensation(), 403);

        $cutoffEnd = $run->cutoff_end_date?->toDateString()
            ?? Carbon::createFromFormat('Y-m-d', $run->period_key.'-01')->endOfMonth()->toDateString();

        return DB::transaction(function () use ($run, $data, $actor, $cutoffEnd): int {
            /** @var PayrollRun $run */
            $run = PayrollRun::query()->lockForUpdate()->findOrFail($run->id);

            if ($run->run_type !== 'bonus') {
                throw ValidationException::withMessages(['run_type' => 'Isi bonus massal hanya tersedia untuk payroll tipe Bonus.']);
            }

            if ($run->status !== 'draft') {
                throw ValidationException::withMessages(['status' => 'Isi bonus massal hanya dapat dilakukan saat payroll berstatus Draft.']);
            }

            $items = $run->items()->with('lines')->get();
            $updated = 0;

            foreach ($items as $item) {
                if ($data['mode'] === 'pct_fixed_wage') {
                    $comp = EmployeeCompensation::query()
                        ->where('employee_id', $item->employee_id)
                        ->whereDate('effective_from', '<=', $cutoffEnd)
                        ->orderByDesc('effective_from')
                        ->first();
                    $fixedWage = $comp !== null ? ((int) $comp->base_salary + (int) $comp->fixed_allowance) : 0;
                    $bonusAmount = (int) round($fixedWage * (((float) ($data['percentage'] ?? 0)) / 100));
                } else {
                    $bonusAmount = (int) ($data['amount'] ?? 0);
                }

                if ($bonusAmount <= 0) {
                    continue;
                }

                // Remove Rp 0 placeholder always
                $item->lines()->where('component_code', 'bonus')->where('amount', 0)->delete();

                if ($data['replace_existing']) {
                    $item->lines()
                        ->where('component_code', 'bonus')
                        ->where('meta->manual', true)
                        ->delete();
                }

                $item->lines()->create([
                    'line_type' => 'earning',
                    'component_code' => 'bonus',
                    'label' => trim($data['label']),
                    'amount' => $bonusAmount,
                    'is_taxable' => (bool) $data['is_taxable'],
                    'meta' => [
                        'manual' => true,
                        'bulk_bonus' => true,
                        'mode' => $data['mode'],
                        'added_by' => $actor->id,
                    ],
                ]);

                $this->recalculateSingleItem($item, $run);
                $updated++;
            }

            AuditLogger::record('payroll.bulk_bonus_applied', $run, null, [
                'period_key' => $run->period_key,
                'mode' => $data['mode'],
                'amount' => $data['mode'] === 'fixed' ? (int) ($data['amount'] ?? 0) : null,
                'percentage' => $data['mode'] === 'pct_fixed_wage' ? (float) ($data['percentage'] ?? 0) : null,
                'label' => trim($data['label']),
                'replace_existing' => (bool) $data['replace_existing'],
                'employees_updated' => $updated,
                'total_thp' => (int) $run->items()->sum('take_home_pay'),
            ], null, $actor);

            return $updated;
        });
    }

    public function removeManualLine(PayrollItem $item, PayrollItemLine $line, User $actor): PayrollItem
    {
        abort_unless($actor->canViewCompensation(), 403);

        return DB::transaction(function () use ($item, $line, $actor): PayrollItem {
            /** @var PayrollRun $run */
            $run = PayrollRun::query()->lockForUpdate()->findOrFail($item->payroll_run_id);

            if ($run->status !== 'draft') {
                throw ValidationException::withMessages(['status' => 'Penyesuaian manual hanya dapat dihapus saat payroll berstatus Draft.']);
            }

            abort_unless(
                (int) $line->payroll_item_id === (int) $item->id && (($line->meta['manual'] ?? false) === true),
                403,
                'Hanya komponen penyesuaian manual yang dapat dihapus.'
            );

            $old = ['label' => $line->label, 'amount' => $line->amount, 'line_type' => $line->line_type];
            $line->delete();
            $this->recalculateSingleItem($item, $run);

            AuditLogger::record('payroll.adjustment_removed', $item, $old, null, null, $actor);

            return $item->refresh();
        });
    }

    private function recalculateSingleItem(PayrollItem $item, PayrollRun $run): void
    {
        $item->load(['lines', 'employee']);
        $employee = $item->employee;
        if ($employee === null) {
            return;
        }

        $taxMethod = in_array($item->tax_method_snapshot ?: $employee->tax_method, ['gross', 'gross_up', 'nett'], true)
            ? ($item->tax_method_snapshot ?: $employee->tax_method)
            : 'gross';

        $earningLines = $item->lines->where('line_type', 'earning')->where('component_code', '!=', 'tunjangan_pph21');
        $deductionLines = $item->lines->where('line_type', 'deduction')->where('component_code', '!=', 'pph21');
        $benefitLines = $item->lines->where('line_type', 'benefit')->where('component_code', '!=', 'pph21_company');

        $totalEarnings = (int) $earningLines->sum('amount');
        $taxableEarnings = (int) $earningLines->where('is_taxable', true)->sum('amount');
        $taxableBenefits = (int) $benefitLines->where('is_taxable', true)->sum('amount');
        $baseGrossTaxable = $taxableEarnings + $taxableBenefits;
        $grossTaxable = $baseGrossTaxable;

        $payDateStr = $run->pay_date->toDateString();
        $ptkpTable = $this->getStatutoryRate('ptkp', $payDateStr);
        $ptkpStatus = $item->ptkp_snapshot ?: ($employee->ptkp_status ?: 'TK/0');
        $ptkpEntry = $ptkpTable?->payload[$ptkpStatus] ?? ['annual' => 54000000, 'ter_category' => 'A'];
        $terCategory = (string) ($ptkpEntry['ter_category'] ?? 'A');
        $ptkpAnnual = (int) ($ptkpEntry['annual'] ?? 54000000);
        $terRate = null;
        $pph21 = 0;
        $pph21Allowance = 0;

        // Clean existing dynamic tax lines before recreating
        $item->lines()->whereIn('component_code', ['tunjangan_pph21', 'pph21', 'pph21_company'])->delete();

        if ($run->is_tax_reconcile && $run->run_type === 'regular') {
            $art17Table = $this->getStatutoryRate('pph21_art17', $payDateStr);
            $yearPrefix = substr($run->period_key, 0, 4).'-';
            $priorItems = PayrollItem::query()
                ->where('employee_id', $employee->id)
                ->whereHas('payrollRun', fn ($q) => $q
                    ->where('company_id', $run->company_id)
                    ->where('period_key', 'like', $yearPrefix.'%')
                    ->where('id', '!=', $run->id)
                    ->whereIn('status', ['finalized', 'paid']))
                ->get();

            $cutoffEnd = $run->cutoff_end_date ?? Carbon::createFromFormat('Y-m-d', $run->period_key.'-01')->endOfMonth();
            $workedMonths = $this->calculateWorkedMonthsInYear($employee, (int) substr($run->period_key, 0, 4), $cutoffEnd);
            $maxBiayaJabatan = 500000 * $workedMonths;
            $annualGross = (int) $priorItems->sum('gross_taxable') + $grossTaxable;
            $biayaJabatan = (int) min($maxBiayaJabatan, round($annualGross * 0.05));
            $annualPension = (int) $priorItems->sum('bpjs_jht_employee') + (int) $priorItems->sum('bpjs_jp_employee') + $item->bpjs_jht_employee + $item->bpjs_jp_employee;
            $netto = max(0, $annualGross - $biayaJabatan - $annualPension);
            $pkp = (int) (floor(max(0, $netto - $ptkpAnnual) / 1000) * 1000);
            $annualTax = $this->calculateArt17($pkp, $art17Table);
            $priorTax = (int) $priorItems->sum('pph21_amount');
            $pph21 = $annualTax - $priorTax;
            $pphLabel = $pph21 < 0
                ? 'PPh 21 Rekonsiliasi Des (Lebih Bayar)'
                : ($taxMethod === 'nett' ? 'PPh 21 Ditanggung Perusahaan (Pasal 17)' : 'PPh 21 Rekonsiliasi Desember (Pasal 17)');
        } else {
            $terTable = $this->getStatutoryRate('pph21_ter_'.strtolower($terCategory), $payDateStr);
            if ($taxMethod === 'gross_up') {
                $pph21Allowance = $this->solveGrossUpAllowance($baseGrossTaxable, $terTable);
                $grossTaxable = $baseGrossTaxable + $pph21Allowance;
                $terRate = $this->lookupTerRate($grossTaxable, $terTable);
                $pph21 = $pph21Allowance;

                if ($pph21Allowance > 0) {
                    $item->lines()->create([
                        'line_type' => 'earning',
                        'component_code' => 'tunjangan_pph21',
                        'label' => 'Tunjangan PPh 21 (Gross-Up)',
                        'amount' => $pph21Allowance,
                        'is_taxable' => true,
                        'meta' => ['tax_method' => 'gross_up'],
                    ]);
                    $totalEarnings += $pph21Allowance;
                }
            } else {
                $terRate = $this->lookupTerRate($grossTaxable, $terTable);
                $pph21 = (int) round($grossTaxable * $terRate);
            }

            $pphLabel = $taxMethod === 'nett'
                ? "PPh 21 Ditanggung Perusahaan (TER {$terCategory} ".number_format($terRate * 100, 2, ',', '.').'%)'
                : "PPh 21 TER {$terCategory} (".number_format($terRate * 100, 2, ',', '.').'%)';
        }

        $item->lines()->create([
            'line_type' => $taxMethod === 'nett' ? 'benefit' : 'deduction',
            'component_code' => $taxMethod === 'nett' ? 'pph21_company' : 'pph21',
            'label' => $pphLabel,
            'amount' => $pph21,
            'is_taxable' => false,
            'meta' => ['tax_method' => $taxMethod],
        ]);

        $pphDeducted = $taxMethod === 'nett' ? 0 : $pph21;
        $pphCompany = $taxMethod === 'nett' ? $pph21 : 0;
        $totalDeductions = (int) $deductionLines->sum('amount') + $pphDeducted;
        $totalCompanyCost = $totalEarnings + (int) $benefitLines->sum('amount') + $pphCompany;

        $item->update([
            'tax_method_snapshot' => $taxMethod,
            'ter_category' => $run->is_tax_reconcile ? null : $terCategory,
            'ter_rate' => $terRate,
            'total_earnings' => $totalEarnings,
            'gross_taxable' => $grossTaxable,
            'pph21_amount' => $pph21,
            'pph21_allowance' => $pph21Allowance,
            'total_deductions' => $totalDeductions,
            'take_home_pay' => $totalEarnings - $totalDeductions,
            'total_company_cost' => $totalCompanyCost,
        ]);
    }

    /**
     * Pre-flight anomaly checks displayed before Finance submits payroll for approval.
     *
     * @return list<array{severity: 'error'|'warning', code: string, message: string, employees: list<string>}>
     */
    public function buildPreflightChecks(PayrollRun $run): array
    {
        $items = $run->items()->with('employee:id,nip,full_name,bank_name,bank_account_encrypted,nik_encrypted,npwp_encrypted')->get();
        $checks = [];

        $missingBank = $items->filter(fn (PayrollItem $i) => empty($i->employee?->bank_account_encrypted) || empty($i->employee?->bank_name))
            ->map(fn (PayrollItem $i) => "{$i->employee?->full_name} ({$i->employee?->nip})")->values()->all();
        if ($missingBank !== []) {
            $checks[] = [
                'severity' => 'warning',
                'code' => 'missing_bank',
                'message' => count($missingBank).' karyawan belum memiliki data rekening bank lengkap.',
                'employees' => $missingBank,
            ];
        }

        $negativeThp = $items->filter(fn (PayrollItem $i) => $i->take_home_pay < 0)
            ->map(fn (PayrollItem $i) => "{$i->employee?->full_name} ({$i->employee?->nip})")->values()->all();
        if ($negativeThp !== []) {
            $checks[] = [
                'severity' => 'error',
                'code' => 'negative_thp',
                'message' => count($negativeThp).' karyawan memiliki Take Home Pay negatif.',
                'employees' => $negativeThp,
            ];
        }

        $zeroThp = $items->filter(fn (PayrollItem $i) => $i->take_home_pay === 0)
            ->map(fn (PayrollItem $i) => "{$i->employee?->full_name} ({$i->employee?->nip})")->values()->all();
        if ($zeroThp !== []) {
            $checks[] = [
                'severity' => 'warning',
                'code' => 'zero_thp',
                'message' => count($zeroThp).' karyawan memiliki Take Home Pay Rp 0.',
                'employees' => $zeroThp,
            ];
        }

        if ($run->run_type === 'regular') {
            $missingAttendance = $items->filter(fn (PayrollItem $i) => $i->present_days === 0 && $i->absent_days === 0)
                ->map(fn (PayrollItem $i) => "{$i->employee?->full_name} ({$i->employee?->nip})")->values()->all();
            if ($missingAttendance !== []) {
                $checks[] = [
                    'severity' => 'warning',
                    'code' => 'missing_attendance',
                    'message' => count($missingAttendance).' karyawan tidak memiliki catatan kehadiran pada periode ini.',
                    'employees' => $missingAttendance,
                ];
            }

            if ($run->is_tax_reconcile && ! str_ends_with($run->period_key, '-12')) {
                $checks[] = [
                    'severity' => 'error',
                    'code' => 'non_december_reconcile',
                    'message' => 'Rekonsiliasi PPh 21 (Pasal 17) aktif pada periode non-Desember — periksa kembali PPh 21 agar tidak negatif.',
                    'employees' => [],
                ];
            }
        }

        $missingTax = $items->filter(fn (PayrollItem $i) => empty($i->employee?->nik_encrypted) && empty($i->employee?->npwp_encrypted))
            ->map(fn (PayrollItem $i) => "{$i->employee?->full_name} ({$i->employee?->nip})")->values()->all();
        if ($missingTax !== []) {
            $checks[] = [
                'severity' => 'warning',
                'code' => 'missing_tax_id',
                'message' => count($missingTax).' karyawan belum memiliki NIK maupun NPWP untuk pelaporan Coretax.',
                'employees' => $missingTax,
            ];
        }

        return $checks;
    }

    /**
     * Month-over-Month variance summary against the previous run of the same type.
     *
     * @return array<string, mixed>|null
     */
    public function buildVarianceComparison(PayrollRun $run): ?array
    {
        $prevRun = PayrollRun::query()
            ->where('company_id', $run->company_id)
            ->where('run_type', $run->run_type)
            ->where('period_key', '<', $run->period_key)
            ->orderByDesc('period_key')
            ->first();

        if ($prevRun === null) {
            return null;
        }

        $currItems = $run->items()->with('employee:id,nip,full_name')->get()->keyBy('employee_id');
        $prevItems = $prevRun->items()->with('employee:id,nip,full_name')->get()->keyBy('employee_id');

        $currThp = (int) $currItems->sum('take_home_pay');
        $prevThp = (int) $prevItems->sum('take_home_pay');
        $currCost = (int) $currItems->sum('total_company_cost');
        $prevCost = (int) $prevItems->sum('total_company_cost');

        $newEmps = $currItems->diffKeys($prevItems)->map(fn (PayrollItem $i) => $i->employee?->full_name ?? '-')->values()->all();
        $removedEmps = $prevItems->diffKeys($currItems)->map(fn (PayrollItem $i) => $i->employee?->full_name ?? '-')->values()->all();

        $swings = [];
        foreach ($currItems as $empId => $cItem) {
            $pItem = $prevItems->get($empId);
            if ($pItem === null || $pItem->take_home_pay <= 0) {
                continue;
            }
            $diff = $cItem->take_home_pay - $pItem->take_home_pay;
            $pct = round(($diff / $pItem->take_home_pay) * 100, 1);
            if (abs($pct) >= 10) {
                $swings[] = [
                    'name' => $cItem->employee?->full_name ?? '-',
                    'nip' => $cItem->employee?->nip ?? '-',
                    'prev_thp' => $pItem->take_home_pay,
                    'curr_thp' => $cItem->take_home_pay,
                    'diff' => $diff,
                    'pct' => $pct,
                ];
            }
        }

        return [
            'prev_label' => $prevRun->label,
            'prev_period_key' => $prevRun->period_key,
            'prev_thp' => $prevThp,
            'thp_diff' => $currThp - $prevThp,
            'thp_diff_pct' => $prevThp > 0 ? round((($currThp - $prevThp) / $prevThp) * 100, 1) : null,
            'prev_cost' => $prevCost,
            'cost_diff' => $currCost - $prevCost,
            'cost_diff_pct' => $prevCost > 0 ? round((($currCost - $prevCost) / $prevCost) * 100, 1) : null,
            'new_employees' => $newEmps,
            'removed_employees' => $removedEmps,
            'swings' => $swings,
        ];
    }

    public function reopenRun(PayrollRun $run, User $actor, string $reason): PayrollRun
    {
        abort_unless($actor->hasRole('super_admin'), 403, 'Hanya Super Admin yang dapat membuka kembali payroll terkunci.');

        return DB::transaction(function () use ($run, $actor, $reason): PayrollRun {
            /** @var PayrollRun $locked */
            $locked = PayrollRun::query()->lockForUpdate()->findOrFail($run->id);

            if (! in_array($locked->status, ['finalized', 'paid'], true)) {
                throw ValidationException::withMessages(['status' => 'Payroll ini belum difinalisasi.']);
            }

            $oldStatus = $locked->status;
            $itemIds = $locked->items()->pluck('id');

            $instIds = PayrollItemLine::query()
                ->whereIn('payroll_item_id', $itemIds)
                ->whereNotNull('loan_installment_id')
                ->pluck('loan_installment_id');

            if ($instIds->isNotEmpty()) {
                $installments = LoanInstallment::query()->whereIn('id', $instIds)->where('status', 'paid')->lockForUpdate()->get();
                foreach ($installments as $inst) {
                    /** @var EmployeeLoan|null $loan */
                    $loan = EmployeeLoan::query()->lockForUpdate()->find($inst->loan_id);
                    // Guard: never resurrect a loan that has already been settled via early payoff
                    $hasEarlyPayoff = $loan !== null && AuditLog::query()
                        ->where('action', 'loan.early_payoff')
                        ->where('entity_type', 'EmployeeLoan')
                        ->where('entity_id', $loan->id)
                        ->exists();

                    if ($hasEarlyPayoff) {
                        continue;
                    }

                    $inst->update(['status' => 'deducted', 'paid_at' => null]);
                    if ($loan !== null) {
                        $loan->update([
                            'remaining_amount' => min($loan->principal_amount, $loan->remaining_amount + $inst->amount),
                            'status' => 'active',
                        ]);
                    }
                }
            }

            // Revert payroll-settled reimbursements linked to this run back to 'approved'
            // so recalculating or re-finalizing never loses them.
            $reimbIds = PayrollItemLine::query()
                ->whereIn('payroll_item_id', $itemIds)
                ->whereNotNull('reimbursement_id')
                ->pluck('reimbursement_id');

            if ($reimbIds->isNotEmpty()) {
                Reimbursement::query()
                    ->whereIn('id', $reimbIds)
                    ->where('status', 'paid')
                    ->update(['status' => 'approved', 'paid_at' => null]);
            }

            $locked->update([
                'status' => 'draft',
                'submitted_by' => null,
                'submitted_at' => null,
                'approved_by' => null,
                'approved_at' => null,
                'rejection_reason' => null,
                'finalized_by' => null,
                'finalized_at' => null,
                'paid_at' => null,
                'payment_reference' => null,
                'payment_notes' => null,
            ]);

            AuditLogger::record('payroll.reopened', $locked, ['status' => $oldStatus], ['status' => 'draft'], $reason, $actor);

            return $locked->refresh();
        });
    }

    private function calculateLatePenalty(PayrollSetting $setting, int $lateDays, int $lateMinutes): int
    {
        if ($lateMinutes <= 0 || $setting->late_penalty_mode === 'none') {
            return 0;
        }

        $cfg = $setting->late_penalty_config ?? [];

        return match ($setting->late_penalty_mode) {
            'per_minute' => $lateMinutes * (int) ($cfg['rate_per_minute'] ?? 0),
            'flat_per_day' => $lateDays * (int) ($cfg['flat_per_day'] ?? 0),
            'tiered' => $this->tieredLatePenalty($lateMinutes, $cfg['tiers'] ?? []),
            default => 0,
        };
    }

    /**
     * @param  list<array{max_minutes?: int|null, amount?: int}>  $tiers
     */
    private function tieredLatePenalty(int $lateMinutes, array $tiers): int
    {
        foreach ($tiers as $tier) {
            $max = $tier['max_minutes'] ?? null;
            if ($max === null || $lateMinutes <= (int) $max) {
                return (int) ($tier['amount'] ?? 0);
            }
        }

        return 0;
    }

    private function lookupTerRate(int $grossTaxable, ?StatutoryRate $terTable): float
    {
        if ($grossTaxable <= 0 || $terTable === null) {
            return 0.0;
        }

        $brackets = $terTable->payload['brackets'] ?? [];
        foreach ($brackets as $bracket) {
            $max = $bracket['max'] ?? null;
            if ($max === null || $grossTaxable <= (int) $max) {
                return (float) ($bracket['rate'] ?? 0.0);
            }
        }

        $last = end($brackets);

        return is_array($last) ? (float) ($last['rate'] ?? 0.0) : 0.0;
    }

    /**
     * Build annual Form 1721-A1 / BPA1 summary for an employee across finalized/paid runs in a year.
     *
     * @return array<string, mixed>
     */
    public function buildBupot1721A1(Employee $employee, int $year): array
    {
        $items = PayrollItem::query()
            ->with(['payrollRun', 'lines'])
            ->where('employee_id', $employee->id)
            ->whereHas('payrollRun', fn ($q) => $q
                ->where('company_id', $employee->company_id)
                ->where('period_key', 'like', "{$year}-%")
                ->whereIn('status', ['finalized', 'paid']))
            ->orderBy('id')
            ->get();

        $asOf = "{$year}-12-31";
        $ptkpTable = $this->getStatutoryRate('ptkp', $asOf);
        $art17Table = $this->getStatutoryRate('pph21_art17', $asOf);
        $ptkpStatus = $employee->ptkp_status ?: 'TK/0';
        $ptkpAnnual = (int) ($ptkpTable?->payload[$ptkpStatus]['annual'] ?? 54000000);

        $workedMonths = $this->calculateWorkedMonthsInYear($employee, $year, Carbon::create($year, 12, 31));
        $maxBiayaJabatan = 500000 * $workedMonths;

        $regularEarnings = 0;
        $bonusAndThr = 0;
        $bpjsTaxableBenefits = 0;
        $pph21AllowanceTotal = 0;
        $annualGrossTaxable = (int) $items->sum('gross_taxable');
        $annualPension = 0;
        $pph21Withheld = 0;
        $monthsCovered = [];

        foreach ($items as $item) {
            $run = $item->payrollRun;
            if ($run !== null && $run->run_type === 'regular') {
                $monthsCovered[$run->period_key] = true;
            }
            $annualPension += $item->bpjs_jht_employee + $item->bpjs_jp_employee;
            $pph21Withheld += $item->pph21_amount;
            $pph21AllowanceTotal += $item->pph21_allowance;
            $bpjsTaxableBenefits += $item->bpjs_kes_company + $item->bpjs_jkk_company + $item->bpjs_jkm_company;

            foreach ($item->lines as $line) {
                if ($line->line_type !== 'earning' || ! $line->is_taxable) {
                    continue;
                }
                if (in_array($line->component_code, ['thr', 'bonus', 'correction'], true)) {
                    $bonusAndThr += $line->amount;
                } elseif ($line->component_code !== 'tunjangan_pph21') {
                    $regularEarnings += $line->amount;
                }
            }
        }

        $biayaJabatan = (int) min($maxBiayaJabatan, round($annualGrossTaxable * 0.05));
        $totalDeductions = $biayaJabatan + $annualPension;
        $netIncome = max(0, $annualGrossTaxable - $totalDeductions);
        $pkp = (int) (floor(max(0, $netIncome - $ptkpAnnual) / 1000) * 1000);
        $annualTaxDue = $this->calculateArt17($pkp, $art17Table);
        $taxDiff = $annualTaxDue - $pph21Withheld;

        $firstMonth = $workedMonths > 0 ? max(1, 13 - $workedMonths) : 1;
        if ($employee->join_date && $employee->join_date->year === $year) {
            $firstMonth = (int) $employee->join_date->month;
        }
        $lastMonth = ($employee->resign_date && $employee->resign_date->year === $year)
            ? (int) $employee->resign_date->month
            : 12;

        return [
            'year' => $year,
            'period_start_month' => $firstMonth,
            'period_end_month' => $lastMonth,
            'worked_months' => $workedMonths,
            'runs_count' => $items->count(),
            'regular_months_count' => count($monthsCovered),
            'ptkp_status' => $ptkpStatus,
            'ptkp_annual' => $ptkpAnnual,
            'regular_earnings' => $regularEarnings,
            'pph21_allowance' => $pph21AllowanceTotal,
            'bpjs_taxable_benefits' => $bpjsTaxableBenefits,
            'bonus_and_thr' => $bonusAndThr,
            'annual_gross_taxable' => $annualGrossTaxable,
            'biaya_jabatan' => $biayaJabatan,
            'max_biaya_jabatan' => $maxBiayaJabatan,
            'annual_pension' => $annualPension,
            'total_deductions' => $totalDeductions,
            'net_income' => $netIncome,
            'pkp' => $pkp,
            'annual_tax_due' => $annualTaxDue,
            'pph21_withheld' => $pph21Withheld,
            'tax_difference' => $taxDiff,
        ];
    }

    private function formatPctLabel(float $decimalRate): string
    {
        $pct = rtrim(rtrim(number_format($decimalRate * 100, 2, ',', ''), '0'), ',');

        return $pct.'%';
    }

    private function countWeekdays(Carbon $start, Carbon $end): int
    {
        if ($start->greaterThan($end)) {
            return 0;
        }

        $days = 0;
        $cursor = $start->copy()->startOfDay();
        $endDay = $end->copy()->startOfDay();
        while ($cursor->lessThanOrEqualTo($endDay)) {
            if (! $cursor->isWeekend()) {
                $days++;
            }
            $cursor->addDay();
        }

        return $days;
    }

    private function calculateWorkedMonthsInYear(Employee $employee, int $year, Carbon $asOf): int
    {
        $yearStart = Carbon::create($year, 1, 1)->startOfDay();
        $yearEnd = Carbon::create($year, 12, 31)->startOfDay();
        $effEnd = $asOf->copy()->startOfDay()->lessThan($yearEnd) ? $asOf->copy()->startOfDay() : $yearEnd;

        $start = ($employee->join_date && $employee->join_date->copy()->startOfDay()->greaterThan($yearStart))
            ? $employee->join_date->copy()->startOfDay()
            : $yearStart;
        $end = ($employee->resign_date && $employee->resign_date->copy()->startOfDay()->lessThan($effEnd))
            ? $employee->resign_date->copy()->startOfDay()
            : $effEnd;

        if ($start->greaterThan($end)) {
            return 0;
        }

        return max(1, min(12, ($end->month - $start->month) + 1));
    }

    private function solveGrossUpAllowance(int $baseGross, ?StatutoryRate $terTable): int
    {
        if ($baseGross <= 0 || $terTable === null) {
            return 0;
        }

        $allowance = 0;
        for ($i = 0; $i < 15; $i++) {
            $rate = $this->lookupTerRate($baseGross + $allowance, $terTable);
            if ($rate >= 1.0) {
                break;
            }
            $nextAllowance = (int) round(($baseGross * $rate) / (1.0 - $rate));
            if (abs($nextAllowance - $allowance) <= 1) {
                $allowance = $nextAllowance;
                break;
            }
            $allowance = $nextAllowance;
        }

        return max(0, $allowance);
    }

    private function calculateArt17(int $pkp, ?StatutoryRate $art17Table): int
    {
        if ($pkp <= 0 || $art17Table === null) {
            return 0;
        }

        $tax = 0.0;
        $brackets = $art17Table->payload['brackets'] ?? [];
        foreach ($brackets as $bracket) {
            $min = (int) ($bracket['min'] ?? 0);
            $max = $bracket['max'] !== null ? (int) $bracket['max'] : null;
            $rate = (float) ($bracket['rate'] ?? 0.0);

            if ($pkp <= $min) {
                break;
            }
            $upper = $max !== null ? min($pkp, $max) : $pkp;
            $tax += ($upper - $min) * $rate;
        }

        return (int) round($tax);
    }
}
