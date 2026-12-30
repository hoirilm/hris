<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\EmployeeLoan;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\StatutoryRate;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\LoanService;
use App\Services\PayrollCalculatorService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PayrollController extends Controller
{
    public function __construct(
        private readonly PayrollCalculatorService $calculator,
        private readonly LoanService $loanService,
    ) {}

    public function index(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();
        $user->loadMissing(['roles', 'employee']);

        $companyId = (int) Company::query()->value('id');
        $employee = $user->employee;
        $canFinance = $user->canViewCompensation();
        $isSuperAdmin = $user->hasRole('super_admin');

        $allowedTabs = ['slip', 'kasbon'];
        if ($canFinance) {
            $allowedTabs[] = 'proses';
            $allowedTabs[] = 'kelola_kasbon';
            $allowedTabs[] = 'pengaturan';
        }

        $activeTab = (string) $request->query('tab', $canFinance ? 'proses' : 'slip');
        if (! in_array($activeTab, $allowedTabs, true)) {
            $activeTab = 'slip';
        }

        $myPayslips = [];
        $myLoans = [];
        if ($employee !== null) {
            $myPayslips = PayrollItem::query()
                ->with(['payrollRun:id,public_id,period_key,run_type,label,pay_date,status'])
                ->where('employee_id', $employee->id)
                ->whereHas('payrollRun', fn ($q) => $q->whereIn('status', ['finalized', 'paid']))
                ->orderByDesc('id')
                ->limit(24)
                ->get()
                ->map(fn (PayrollItem $item) => [
                    'public_id' => $item->public_id,
                    'period_key' => $item->payrollRun?->period_key,
                    'run_type' => $item->payrollRun?->run_type,
                    'label' => $item->payrollRun?->label,
                    'pay_date' => $item->payrollRun?->pay_date?->toDateString(),
                    'total_earnings' => $item->total_earnings,
                    'total_deductions' => $item->total_deductions,
                    'take_home_pay' => $item->take_home_pay,
                    'status' => $item->payrollRun?->status,
                ])
                ->all();

            $myLoans = EmployeeLoan::query()
                ->with(['installments', 'approver:id,name'])
                ->where('employee_id', $employee->id)
                ->orderByDesc('id')
                ->get()
                ->map(fn (EmployeeLoan $l) => $this->serializeLoan($l))
                ->all();
        }

        $runs = [];
        $allLoans = [];
        $selectedRun = null;
        $selectedRunItems = [];
        $setting = null;
        $statutorySummary = [];

        if ($canFinance) {
            $runModels = PayrollRun::query()
                ->where('company_id', $companyId)
                ->withCount('items')
                ->withSum('items', 'take_home_pay')
                ->withSum('items', 'total_company_cost')
                ->withSum('items', 'pph21_amount')
                ->orderByDesc('period_key')
                ->orderBy('run_type')
                ->get();

            $runs = $runModels->map(fn (PayrollRun $r) => [
                'public_id' => $r->public_id,
                'period_key' => $r->period_key,
                'run_type' => $r->run_type,
                'label' => $r->label,
                'cutoff_start_date' => $r->cutoff_start_date?->toDateString(),
                'cutoff_end_date' => $r->cutoff_end_date?->toDateString(),
                'pay_date' => $r->pay_date->toDateString(),
                'status' => $r->status,
                'is_tax_reconcile' => $r->is_tax_reconcile,
                'items_count' => (int) ($r->items_count ?? 0),
                'total_thp' => (int) ($r->items_sum_take_home_pay ?? 0),
                'total_company_cost' => (int) ($r->items_sum_total_company_cost ?? 0),
                'total_pph21' => (int) ($r->items_sum_pph21_amount ?? 0),
            ])->all();

            $runKey = (string) $request->query('run', '');
            $runTarget = $runKey !== ''
                ? $runModels->firstWhere('public_id', $runKey)
                : $runModels->first();

            if ($runTarget !== null) {
                $selectedRun = [
                    'public_id' => $runTarget->public_id,
                    'period_key' => $runTarget->period_key,
                    'run_type' => $runTarget->run_type,
                    'label' => $runTarget->label,
                    'pay_date' => $runTarget->pay_date->toDateString(),
                    'status' => $runTarget->status,
                    'is_tax_reconcile' => $runTarget->is_tax_reconcile,
                ];

                $selectedRunItems = PayrollItem::query()
                    ->with(['employee:id,public_id,nip,full_name,bank_name', 'branch:id,code,name'])
                    ->where('payroll_run_id', $runTarget->id)
                    ->orderBy('branch_id')
                    ->orderBy('employee_id')
                    ->get()
                    ->map(fn (PayrollItem $item) => [
                        'public_id' => $item->public_id,
                        'nip' => $item->employee?->nip,
                        'full_name' => $item->employee?->full_name,
                        'branch_code' => $item->branch?->code,
                        'ptkp_snapshot' => $item->ptkp_snapshot,
                        'ter_category' => $item->ter_category,
                        'ter_rate' => $item->ter_rate,
                        'present_days' => $item->present_days,
                        'late_minutes' => $item->late_minutes,
                        'total_earnings' => $item->total_earnings,
                        'bpjs_employee' => $item->bpjs_kes_employee + $item->bpjs_jht_employee + $item->bpjs_jp_employee,
                        'pph21_amount' => $item->pph21_amount,
                        'total_deductions' => $item->total_deductions,
                        'take_home_pay' => $item->take_home_pay,
                        'total_company_cost' => $item->total_company_cost,
                    ])
                    ->all();
            }

            $allLoans = EmployeeLoan::query()
                ->with(['employee:id,nip,full_name,branch_id', 'employee.branch:id,code', 'installments', 'approver:id,name'])
                ->orderByDesc('id')
                ->limit(100)
                ->get()
                ->map(fn (EmployeeLoan $l) => $this->serializeLoan($l, true))
                ->all();

            $s = $this->calculator->getSetting($companyId);
            $setting = [
                'payday_day' => $s->payday_day,
                'attendance_cutoff_day' => $s->attendance_cutoff_day,
                'prorate_divisor' => $s->prorate_divisor,
                'late_penalty_mode' => $s->late_penalty_mode,
                'rate_per_minute' => (int) ($s->late_penalty_config['rate_per_minute'] ?? 2000),
                'flat_per_day' => (int) ($s->late_penalty_config['flat_per_day'] ?? 25000),
                'absent_deduction_mode' => $s->absent_deduction_mode,
                'jkk_rate' => (float) $s->jkk_rate,
                'overtime_hourly_divisor' => (float) $s->overtime_hourly_divisor,
            ];

            $statutorySummary = StatutoryRate::query()
                ->whereIn('rate_type', ['bpjs_kes_cap', 'bpjs_jp_cap', 'pph21_ter_a', 'pph21_ter_b', 'pph21_ter_c', 'pph21_art17'])
                ->orderBy('rate_type')
                ->orderByDesc('effective_from')
                ->get()
                ->map(fn (StatutoryRate $r) => [
                    'rate_type' => $r->rate_type,
                    'effective_from' => $r->effective_from->toDateString(),
                    'effective_to' => $r->effective_to?->toDateString(),
                    'reference_doc' => $r->reference_doc,
                    'wage_cap' => $r->payload['wage_cap'] ?? null,
                    'brackets_count' => isset($r->payload['brackets']) ? count($r->payload['brackets']) : null,
                    'complete' => (bool) ($r->payload['complete'] ?? true),
                ])
                ->all();
        }

        return Inertia::render('payroll/index', [
            'activeTab' => $activeTab,
            'hasEmployeeProfile' => $employee !== null,
            'canFinance' => $canFinance,
            'isSuperAdmin' => $isSuperAdmin,
            'defaultPeriod' => Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->format('Y-m'),
            'myPayslips' => $myPayslips,
            'myLoans' => $myLoans,
            'runs' => $runs,
            'selectedRun' => $selectedRun,
            'selectedRunItems' => $selectedRunItems,
            'allLoans' => $allLoans,
            'setting' => $setting,
            'statutorySummary' => $statutorySummary,
        ]);
    }

    public function storeRun(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canViewCompensation(), 403);

        $data = $request->validate([
            'period_key' => ['required', 'regex:/^\d{4}-\d{2}$/'],
            'run_type' => ['required', Rule::in(['regular', 'thr', 'bonus'])],
            'label' => ['required', 'string', 'max:80'],
            'cutoff_start_date' => ['nullable', 'date'],
            'cutoff_end_date' => ['nullable', 'date', 'after_or_equal:cutoff_start_date'],
            'pay_date' => ['required', 'date'],
            'is_tax_reconcile' => ['boolean'],
        ]);

        $companyId = (int) Company::query()->value('id');
        $exists = PayrollRun::query()
            ->where('company_id', $companyId)
            ->where('period_key', $data['period_key'])
            ->where('run_type', $data['run_type'])
            ->exists();

        if ($exists) {
            return back()->with('error', 'Payroll run untuk periode & tipe tersebut sudah ada.');
        }

        $isDecember = str_ends_with($data['period_key'], '-12') && $data['run_type'] === 'regular';

        $run = PayrollRun::query()->create([
            'company_id' => $companyId,
            'period_key' => $data['period_key'],
            'run_type' => $data['run_type'],
            'label' => $data['label'],
            'cutoff_start_date' => $data['cutoff_start_date'] ?? null,
            'cutoff_end_date' => $data['cutoff_end_date'] ?? null,
            'pay_date' => $data['pay_date'],
            'status' => 'draft',
            'is_tax_reconcile' => (bool) ($data['is_tax_reconcile'] ?? $isDecember),
            'created_by' => $user->id,
        ]);

        $this->calculator->generateRun($run, $user);

        return redirect()
            ->route('payroll.index', ['tab' => 'proses', 'run' => $run->public_id])
            ->with('success', "Payroll \"{$run->label}\" berhasil dibuat & dihitung.");
    }

    public function calculateRun(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        abort_unless($request->user()->canViewCompensation(), 403);
        $this->calculator->generateRun($payrollRun, $request->user());

        return back()->with('success', 'Perhitungan payroll diperbarui.');
    }

    public function finalizeRun(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $this->calculator->finalizeRun($payrollRun, $request->user());

        return back()->with('success', 'Payroll dikunci (finalized). Snapshot slip gaji & potongan kasbon telah disimpan permanen.');
    }

    public function payRun(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $this->calculator->markPaid($payrollRun, $request->user());

        return back()->with('success', 'Payroll ditandai sudah dibayar.');
    }

    public function reopenRun(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:300'],
        ]);

        $this->calculator->reopenRun($payrollRun, $request->user(), $data['reason']);

        return back()->with('success', 'Payroll dibuka kembali ke draft & tercatat di audit log.');
    }

    public function showSlip(Request $request, PayrollItem $payrollItem): Response
    {
        /** @var User $user */
        $user = $request->user();
        $payrollItem->load(['payrollRun', 'employee.branch', 'employee.department', 'employee.jobPosition', 'lines']);

        $isSelf = $user->employee?->id === $payrollItem->employee_id;
        abort_unless($isSelf || $user->canViewCompensation(), 403, 'Anda tidak diizinkan melihat slip gaji ini.');
        if ($isSelf && ! $user->canViewCompensation()) {
            abort_unless(in_array($payrollItem->payrollRun?->status, ['finalized', 'paid'], true), 403, 'Slip gaji belum difinalisasi.');
        }

        return Inertia::render('payroll/slip', [
            'company' => Company::query()->first(['name', 'legal_name', 'npwp', 'address']),
            'run' => [
                'public_id' => $payrollItem->payrollRun?->public_id,
                'period_key' => $payrollItem->payrollRun?->period_key,
                'run_type' => $payrollItem->payrollRun?->run_type,
                'label' => $payrollItem->payrollRun?->label,
                'pay_date' => $payrollItem->payrollRun?->pay_date?->toDateString(),
                'status' => $payrollItem->payrollRun?->status,
                'is_tax_reconcile' => (bool) $payrollItem->payrollRun?->is_tax_reconcile,
            ],
            'item' => [
                'public_id' => $payrollItem->public_id,
                'ptkp_snapshot' => $payrollItem->ptkp_snapshot,
                'ter_category' => $payrollItem->ter_category,
                'ter_rate' => $payrollItem->ter_rate,
                'present_days' => $payrollItem->present_days,
                'late_days' => $payrollItem->late_days,
                'late_minutes' => $payrollItem->late_minutes,
                'absent_days' => $payrollItem->absent_days,
                'total_earnings' => $payrollItem->total_earnings,
                'gross_taxable' => $payrollItem->gross_taxable,
                'total_deductions' => $payrollItem->total_deductions,
                'take_home_pay' => $payrollItem->take_home_pay,
                'total_company_cost' => $payrollItem->total_company_cost,
                'employee' => [
                    'nip' => $payrollItem->employee?->nip,
                    'full_name' => $payrollItem->employee?->full_name,
                    'branch' => $payrollItem->employee?->branch?->name,
                    'department' => $payrollItem->employee?->department?->name,
                    'job_position' => $payrollItem->employee?->jobPosition?->name,
                    'bank_name' => $payrollItem->employee?->bank_name,
                ],
                'lines' => $payrollItem->lines->map(fn ($l) => [
                    'id' => $l->id,
                    'line_type' => $l->line_type,
                    'component_code' => $l->component_code,
                    'label' => $l->label,
                    'amount' => $l->amount,
                ])->all(),
            ],
        ]);
    }

    public function exportBank(Request $request, PayrollRun $payrollRun): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user->canViewCompensation(), 403);

        $items = PayrollItem::query()
            ->with(['employee'])
            ->where('payroll_run_id', $payrollRun->id)
            ->orderBy('branch_id')
            ->orderBy('employee_id')
            ->get();

        // Log export WITHOUT plaintext bank account numbers
        AuditLogger::record('payroll.bank_exported', $payrollRun, null, [
            'period_key' => $payrollRun->period_key,
            'count' => $items->count(),
            'total_thp' => (int) $items->sum('take_home_pay'),
        ], null, $user);

        return response()->streamDownload(function () use ($items, $payrollRun): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['NIP', 'Nama Karyawan', 'Bank', 'Atas Nama', 'No. Rekening', 'Take Home Pay (Rp)', 'Keterangan']);
            foreach ($items as $item) {
                $emp = $item->employee;
                fputcsv($out, [
                    $emp?->nip ?? '',
                    $emp?->full_name ?? '',
                    $emp?->bank_name ?? '',
                    $emp?->bank_account_holder ?? $emp?->full_name ?? '',
                    $emp?->bank_account_encrypted ?? '',
                    $item->take_home_pay,
                    $payrollRun->label,
                ]);
            }
            fclose($out);
        }, "transfer-bank-{$payrollRun->period_key}-{$payrollRun->run_type}.csv", [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store, max-age=0',
        ]);
    }

    public function storeLoan(Request $request): RedirectResponse
    {
        $user = $request->user();
        $employee = $user->employee()->first();
        abort_unless($employee !== null, 403, 'Akun Anda belum terhubung dengan profil karyawan.');

        $data = $request->validate([
            'loan_type' => ['required', Rule::in(['kasbon', 'loan'])],
            'principal_amount' => ['required', 'integer', 'min:50000', 'max:200000000'],
            'tenor_months' => ['required', 'integer', 'min:1', 'max:36'],
            'start_period' => ['required', 'regex:/^\d{4}-\d{2}$/'],
            'reason' => ['required', 'string', 'max:400'],
        ]);

        $this->loanService->request($employee, $data, $user);

        return back()->with('success', 'Pengajuan kasbon berhasil dikirim.');
    }

    public function approveLoan(Request $request, EmployeeLoan $loan): RedirectResponse
    {
        $this->loanService->approve($loan, $request->user());

        return back()->with('success', 'Kasbon disetujui & jadwal cicilan bulanan otomatis dibuat.');
    }

    public function rejectLoan(Request $request, EmployeeLoan $loan): RedirectResponse
    {
        $this->loanService->reject($loan, $request->user());

        return back()->with('success', 'Pengajuan kasbon ditolak.');
    }

    public function cancelLoan(Request $request, EmployeeLoan $loan): RedirectResponse
    {
        $this->loanService->cancel($loan, $request->user());

        return back()->with('success', 'Pengajuan kasbon dibatalkan.');
    }

    public function updateSettings(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canViewCompensation(), 403);

        $data = $request->validate([
            'payday_day' => ['required', 'integer', 'between:1,31'],
            'attendance_cutoff_day' => ['required', 'integer', 'between:1,31'],
            'prorate_divisor' => ['required', 'integer', 'between:1,31'],
            'late_penalty_mode' => ['required', Rule::in(['none', 'per_minute', 'tiered', 'flat_per_day'])],
            'rate_per_minute' => ['required', 'integer', 'min:0'],
            'flat_per_day' => ['required', 'integer', 'min:0'],
            'absent_deduction_mode' => ['required', Rule::in(['none', 'prorate_daily', 'fixed'])],
            'jkk_rate' => ['required', 'numeric', 'min:0', 'max:0.05'],
            'overtime_hourly_divisor' => ['required', 'numeric', 'min:1', 'max:300'],
        ]);

        $companyId = (int) Company::query()->value('id');
        $setting = $this->calculator->getSetting($companyId);
        $setting->update([
            'payday_day' => $data['payday_day'],
            'attendance_cutoff_day' => $data['attendance_cutoff_day'],
            'prorate_divisor' => $data['prorate_divisor'],
            'late_penalty_mode' => $data['late_penalty_mode'],
            'late_penalty_config' => [
                ...($setting->late_penalty_config ?? []),
                'rate_per_minute' => (int) $data['rate_per_minute'],
                'flat_per_day' => (int) $data['flat_per_day'],
            ],
            'absent_deduction_mode' => $data['absent_deduction_mode'],
            'jkk_rate' => $data['jkk_rate'],
            'overtime_hourly_divisor' => $data['overtime_hourly_divisor'],
        ]);

        AuditLogger::record('payroll.settings_updated', $setting, null, $data, null, $user);

        return back()->with('success', 'Pengaturan payroll berhasil disimpan.');
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeLoan(EmployeeLoan $l, bool $includeEmployee = false): array
    {
        $payload = [
            'id' => $l->id,
            'loan_type' => $l->loan_type,
            'principal_amount' => $l->principal_amount,
            'tenor_months' => $l->tenor_months,
            'installment_amount' => $l->installment_amount,
            'remaining_amount' => $l->remaining_amount,
            'start_period' => $l->start_period,
            'reason' => $l->reason,
            'status' => $l->status,
            'approver_name' => $l->approver?->name,
            'approved_at' => $l->approved_at?->toISOString(),
            'installments' => $l->installments->map(fn ($inst) => [
                'id' => $inst->id,
                'sequence_no' => $inst->sequence_no,
                'period_key' => $inst->period_key,
                'amount' => $inst->amount,
                'status' => $inst->status,
            ])->all(),
        ];

        if ($includeEmployee && $l->employee !== null) {
            $payload['employee'] = [
                'nip' => $l->employee->nip,
                'full_name' => $l->employee->full_name,
                'branch_code' => $l->employee->branch?->code,
            ];
        }

        return $payload;
    }
}
