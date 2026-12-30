<?php

namespace App\Services;

use App\Models\AttendanceRecord;
use App\Models\Employee;
use App\Models\EmployeeCompensation;
use App\Models\EmployeeLoan;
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

            // Preserve manual bonus lines before regenerating bonus run
            $run->items()->delete();

            $employees = Employee::query()
                ->where('company_id', $run->company_id)
                ->where('is_active', true)
                ->whereDate('join_date', '<=', $cutoffEnd)
                ->orderBy('nip')
                ->get();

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
                $baseSalary = (int) $comp->base_salary;
                $fixedAllowance = (int) $comp->fixed_allowance;
                $fixedWage = $baseSalary + $fixedAllowance;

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
                        ? $fixedWage
                        : (int) round(($monthsWorked / 12) * $fixedWage);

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
                } elseif ($run->run_type === 'bonus') {
                    // Initialized at 0; Finance adjusts bonus lines manually before finalizing
                    $lines[] = [
                        'line_type' => 'earning',
                        'component_code' => 'bonus',
                        'label' => 'Bonus / Insentif',
                        'amount' => 0,
                        'is_taxable' => true,
                        'meta' => null,
                    ];
                } else {
                    // Regular monthly payroll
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
                        'label' => 'Gaji Pokok',
                        'amount' => $baseSalary,
                        'is_taxable' => true,
                        'meta' => null,
                    ];
                    $totalEarnings += $baseSalary;
                    $taxableEarnings += $baseSalary;

                    if ($fixedAllowance > 0) {
                        $lines[] = [
                            'line_type' => 'earning',
                            'component_code' => 'fixed_allowance',
                            'label' => 'Tunjangan Tetap',
                            'amount' => $fixedAllowance,
                            'is_taxable' => true,
                            'meta' => null,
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
                        $hourlyRate = $fixedWage / $divisor;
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

                    // Approved payroll-settled reimbursements
                    $payrollReimb = Reimbursement::query()
                        ->where('employee_id', $employee->id)
                        ->where('status', 'approved')
                        ->where('payout_method', 'payroll')
                        ->get();

                    foreach ($payrollReimb as $claim) {
                        $effectiveAmount = $claim->effectiveAmount();
                        $lines[] = [
                            'line_type' => 'earning',
                            'component_code' => 'reimburse',
                            'label' => "Reimbursement: {$claim->merchant}",
                            'amount' => $effectiveAmount,
                            'is_taxable' => false,
                            'reimbursement_id' => $claim->id,
                            'meta' => ['public_id' => $claim->public_id],
                        ];
                        $totalEarnings += $effectiveAmount;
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
                            ? (int) round($fixedWage / max(1, (int) $setting->prorate_divisor))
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
                        $cap = $bpjsKesRate->payload['wage_cap'] ?? null;
                        $basis = $cap !== null ? min($fixedWage, (int) $cap) : $fixedWage;
                        $bpjsKesCo = (int) round($basis * (float) ($bpjsKesRate->payload['company_rate'] ?? 0.04));
                        $bpjsKesEmp = (int) round($basis * (float) ($bpjsKesRate->payload['employee_rate'] ?? 0.01));
                        $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_kes_company', 'label' => 'BPJS Kesehatan (Perusahaan 4%)', 'amount' => $bpjsKesCo, 'is_taxable' => true, 'meta' => ['basis' => $basis]];
                        $lines[] = ['line_type' => 'deduction', 'component_code' => 'bpjs_kes_employee', 'label' => 'BPJS Kesehatan (Karyawan 1%)', 'amount' => $bpjsKesEmp, 'is_taxable' => false, 'meta' => ['basis' => $basis]];
                    }

                    if ($employee->bpjs_tk_active) {
                        if ($bpjsJhtRate !== null) {
                            $bpjsJhtCo = (int) round($fixedWage * (float) ($bpjsJhtRate->payload['company_rate'] ?? 0.037));
                            $bpjsJhtEmp = (int) round($fixedWage * (float) ($bpjsJhtRate->payload['employee_rate'] ?? 0.02));
                            $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_jht_company', 'label' => 'BPJS JHT (Perusahaan 3,7%)', 'amount' => $bpjsJhtCo, 'is_taxable' => false, 'meta' => null];
                            $lines[] = ['line_type' => 'deduction', 'component_code' => 'bpjs_jht_employee', 'label' => 'BPJS JHT (Karyawan 2%)', 'amount' => $bpjsJhtEmp, 'is_taxable' => false, 'meta' => null];
                        }
                        if ($bpjsJpRate !== null) {
                            $jpCap = $bpjsJpRate->payload['wage_cap'] ?? null;
                            $jpBasis = $jpCap !== null ? min($fixedWage, (int) $jpCap) : $fixedWage;
                            $bpjsJpCo = (int) round($jpBasis * (float) ($bpjsJpRate->payload['company_rate'] ?? 0.02));
                            $bpjsJpEmp = (int) round($jpBasis * (float) ($bpjsJpRate->payload['employee_rate'] ?? 0.01));
                            $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_jp_company', 'label' => 'BPJS JP (Perusahaan 2%)', 'amount' => $bpjsJpCo, 'is_taxable' => false, 'meta' => ['basis' => $jpBasis, 'cap' => $jpCap]];
                            $lines[] = ['line_type' => 'deduction', 'component_code' => 'bpjs_jp_employee', 'label' => 'BPJS JP (Karyawan 1%)', 'amount' => $bpjsJpEmp, 'is_taxable' => false, 'meta' => ['basis' => $jpBasis, 'cap' => $jpCap]];
                        }
                        $jkkRate = (float) $setting->jkk_rate;
                        $bpjsJkkCo = (int) round($fixedWage * $jkkRate);
                        $bpjsJkmCo = (int) round($fixedWage * (float) ($bpjsJkmRate?->payload['company_rate'] ?? 0.003));
                        $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_jkk_company', 'label' => 'BPJS JKK ('.($jkkRate * 100).'%)', 'amount' => $bpjsJkkCo, 'is_taxable' => true, 'meta' => null];
                        $lines[] = ['line_type' => 'benefit', 'component_code' => 'bpjs_jkm_company', 'label' => 'BPJS JKM (0,3%)', 'amount' => $bpjsJkmCo, 'is_taxable' => true, 'meta' => null];
                    }
                }

                // PPh 21 Gross Taxable (PMK 168/2023)
                $grossTaxable = $taxableEarnings + $bpjsKesCo + $bpjsJkkCo + $bpjsJkmCo;
                $ptkpStatus = $employee->ptkp_status ?: 'TK/0';
                $ptkpEntry = $ptkpTable?->payload[$ptkpStatus] ?? ['annual' => 54000000, 'ter_category' => 'A'];
                $terCategory = (string) ($ptkpEntry['ter_category'] ?? 'A');
                $ptkpAnnual = (int) ($ptkpEntry['annual'] ?? 54000000);
                $terRate = null;
                $pph21 = 0;

                if ($run->is_tax_reconcile && $run->run_type === 'regular') {
                    // December Pasal 17 annual reconciliation
                    $yearPrefix = substr($run->period_key, 0, 4).'-';
                    $priorItems = PayrollItem::query()
                        ->where('employee_id', $employee->id)
                        ->whereHas('payrollRun', fn ($q) => $q
                            ->where('company_id', $run->company_id)
                            ->where('period_key', 'like', $yearPrefix.'%')
                            ->where('id', '!=', $run->id)
                            ->whereIn('status', ['finalized', 'paid']))
                        ->get();

                    $monthsCount = min(12, max(1, $priorItems->count() + 1));
                    $annualGross = (int) $priorItems->sum('gross_taxable') + $grossTaxable;
                    $biayaJabatan = (int) min(6000000, round($annualGross * 0.05));
                    $annualPension = (int) $priorItems->sum('bpjs_jht_employee') + (int) $priorItems->sum('bpjs_jp_employee') + $bpjsJhtEmp + $bpjsJpEmp;
                    $netto = max(0, $annualGross - $biayaJabatan - $annualPension);
                    $pkp = (int) (floor(max(0, $netto - $ptkpAnnual) / 1000) * 1000);
                    $annualTax = $this->calculateArt17($pkp, $art17Table);
                    $priorTax = (int) $priorItems->sum('pph21_amount');
                    $pph21 = $annualTax - $priorTax;

                    $lines[] = [
                        'line_type' => 'deduction',
                        'component_code' => 'pph21',
                        'label' => $pph21 < 0 ? 'PPh 21 Rekonsiliasi Des (Lebih Bayar)' : 'PPh 21 Rekonsiliasi Desember (Pasal 17)',
                        'amount' => $pph21,
                        'is_taxable' => false,
                        'meta' => [
                            'reconcile' => true,
                            'months' => $monthsCount,
                            'annual_gross' => $annualGross,
                            'biaya_jabatan' => $biayaJabatan,
                            'pkp' => $pkp,
                            'annual_tax' => $annualTax,
                            'prior_tax' => $priorTax,
                        ],
                    ];
                } else {
                    $terRate = $this->lookupTerRate($grossTaxable, $terTables[$terCategory] ?? null);
                    $pph21 = (int) round($grossTaxable * $terRate);
                    $lines[] = [
                        'line_type' => 'deduction',
                        'component_code' => 'pph21',
                        'label' => "PPh 21 TER {$terCategory} (".number_format($terRate * 100, 2, ',', '.').'%)',
                        'amount' => $pph21,
                        'is_taxable' => false,
                        'meta' => ['ter_category' => $terCategory, 'ter_rate' => $terRate, 'gross_taxable' => $grossTaxable],
                    ];
                }

                $totalDeductions = $nonTaxDeductions + $bpjsKesEmp + $bpjsJhtEmp + $bpjsJpEmp + $pph21;
                $takeHomePay = $totalEarnings - $totalDeductions;
                $totalCompanyCost = $totalEarnings + $bpjsKesCo + $bpjsJhtCo + $bpjsJpCo + $bpjsJkkCo + $bpjsJkmCo;

                $item = PayrollItem::query()->create([
                    'payroll_run_id' => $run->id,
                    'employee_id' => $employee->id,
                    'branch_id' => $employee->branch_id,
                    'ptkp_snapshot' => $ptkpStatus,
                    'ter_category' => $run->is_tax_reconcile ? null : $terCategory,
                    'ter_rate' => $terRate,
                    'present_days' => $presentDays,
                    'late_days' => $lateDays,
                    'late_minutes' => $lateMinutes,
                    'absent_days' => $absentDays,
                    'total_earnings' => $totalEarnings,
                    'gross_taxable' => $grossTaxable,
                    'bpjs_kes_company' => $bpjsKesCo,
                    'bpjs_kes_employee' => $bpjsKesEmp,
                    'bpjs_jht_company' => $bpjsJhtCo,
                    'bpjs_jht_employee' => $bpjsJhtEmp,
                    'bpjs_jp_company' => $bpjsJpCo,
                    'bpjs_jp_employee' => $bpjsJpEmp,
                    'bpjs_jkk_company' => $bpjsJkkCo,
                    'bpjs_jkm_company' => $bpjsJkmCo,
                    'pph21_amount' => $pph21,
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

        if ($run->status !== 'draft') {
            throw ValidationException::withMessages(['status' => 'Hanya payroll berstatus draft yang dapat diajukan untuk persetujuan.']);
        }

        if ($run->items()->count() === 0) {
            throw ValidationException::withMessages(['status' => 'Jalankan hitung payroll terlebih dahulu sebelum mengajukan persetujuan.']);
        }

        $run->update([
            'status' => 'review',
            'submitted_by' => $actor->id,
            'submitted_at' => now(),
            'rejection_reason' => null,
        ]);

        AuditLogger::record('payroll.submitted_for_review', $run, ['status' => 'draft'], [
            'status' => 'review',
            'period_key' => $run->period_key,
            'total_thp' => (int) $run->items()->sum('take_home_pay'),
        ], null, $actor);

        return $run->refresh();
    }

    public function rejectReview(PayrollRun $run, User $actor, string $reason): PayrollRun
    {
        abort_unless($actor->canApprovePayroll(), 403, 'Hanya Direktur (Super Admin) atau HR Head yang dapat mengembalikan review payroll.');

        if ($run->status !== 'review') {
            throw ValidationException::withMessages(['status' => 'Hanya payroll yang sedang menunggu persetujuan yang dapat dikembalikan.']);
        }

        $run->update([
            'status' => 'draft',
            'rejection_reason' => $reason,
        ]);

        AuditLogger::record('payroll.review_rejected', $run, ['status' => 'review'], [
            'status' => 'draft',
            'period_key' => $run->period_key,
        ], $reason, $actor);

        return $run->refresh();
    }

    public function finalizeRun(PayrollRun $run, User $actor): PayrollRun
    {
        abort_unless($actor->canApprovePayroll(), 403, 'Hanya Direktur (Super Admin) atau HR Head yang dapat menyetujui & mengunci payroll.');

        if ($run->status !== 'review') {
            throw ValidationException::withMessages(['status' => 'Payroll harus diajukan ke tahap Menunggu Approval (review) terlebih dahulu sebelum disetujui & dikunci.']);
        }

        if ($run->items()->count() === 0) {
            throw ValidationException::withMessages(['status' => 'Jalankan hitung payroll terlebih dahulu sebelum finalisasi.']);
        }

        return DB::transaction(function () use ($run, $actor): PayrollRun {
            $itemIds = $run->items()->pluck('id');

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

            $run->update([
                'status' => 'finalized',
                'approved_by' => $actor->id,
                'approved_at' => now(),
                'finalized_by' => $actor->id,
                'finalized_at' => now(),
                'rejection_reason' => null,
            ]);

            AuditLogger::record('payroll.finalized', $run, ['status' => 'review'], [
                'status' => 'finalized',
                'period_key' => $run->period_key,
                'total_thp' => (int) $run->items()->sum('take_home_pay'),
            ], null, $actor);

            return $run->refresh();
        });
    }

    public function markPaid(PayrollRun $run, User $actor): PayrollRun
    {
        abort_unless($actor->canViewCompensation(), 403);

        if ($run->status !== 'finalized') {
            throw ValidationException::withMessages(['status' => 'Hanya payroll berstatus finalized yang dapat ditandai dibayar.']);
        }

        $run->update(['status' => 'paid', 'paid_at' => now()]);
        AuditLogger::record('payroll.paid', $run, ['status' => 'finalized'], ['status' => 'paid'], null, $actor);

        return $run->refresh();
    }

    public function reopenRun(PayrollRun $run, User $actor, string $reason): PayrollRun
    {
        abort_unless($actor->hasRole('super_admin'), 403, 'Hanya Super Admin yang dapat membuka kembali payroll terkunci.');

        if (! in_array($run->status, ['finalized', 'paid'], true)) {
            throw ValidationException::withMessages(['status' => 'Payroll ini belum difinalisasi.']);
        }

        return DB::transaction(function () use ($run, $actor, $reason): PayrollRun {
            $oldStatus = $run->status;
            $itemIds = $run->items()->pluck('id');

            $instIds = PayrollItemLine::query()
                ->whereIn('payroll_item_id', $itemIds)
                ->whereNotNull('loan_installment_id')
                ->pluck('loan_installment_id');

            if ($instIds->isNotEmpty()) {
                $installments = LoanInstallment::query()->whereIn('id', $instIds)->where('status', 'paid')->lockForUpdate()->get();
                foreach ($installments as $inst) {
                    $inst->update(['status' => 'deducted', 'paid_at' => null]);
                    /** @var EmployeeLoan|null $loan */
                    $loan = EmployeeLoan::query()->lockForUpdate()->find($inst->loan_id);
                    if ($loan !== null) {
                        $loan->update([
                            'remaining_amount' => $loan->remaining_amount + $inst->amount,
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

            $run->update([
                'status' => 'draft',
                'submitted_by' => null,
                'submitted_at' => null,
                'approved_by' => null,
                'approved_at' => null,
                'rejection_reason' => null,
                'finalized_by' => null,
                'finalized_at' => null,
                'paid_at' => null,
            ]);

            AuditLogger::record('payroll.reopened', $run, ['status' => $oldStatus], ['status' => 'draft'], $reason, $actor);

            return $run->refresh();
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
