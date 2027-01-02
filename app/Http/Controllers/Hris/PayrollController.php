<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeLoan;
use App\Models\LoanInstallment;
use App\Models\PayrollItem;
use App\Models\PayrollItemLine;
use App\Models\PayrollRun;
use App\Models\PayrollSetting;
use App\Models\StatutoryRate;
use App\Models\User;
use App\Services\AppNotifier;
use App\Services\AuditLogger;
use App\Services\LoanService;
use App\Services\PayrollCalculatorService;
use App\Services\PayrollExportService;
use App\Services\PayrollReportService;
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
        private readonly PayrollExportService $exporter,
        private readonly PayrollReportService $reporter,
    ) {}

    public function index(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();
        $user->loadMissing(['roles', 'employee']);

        $companyId = (int) Company::query()->value('id');
        $employee = $user->employee;
        $companySetting = $this->calculator->getSetting($companyId);
        $cfg = $companySetting->late_penalty_config ?? [];
        $maxLoanRatioPct = max(5, min(100, (int) ($cfg['max_loan_ratio_pct'] ?? 30)));
        $defaultBankFormat = (string) ($cfg['default_bank_format'] ?? 'generic');
        $payrollApproverMode = (string) ($cfg['payroll_approver_mode'] ?? 'hr_or_director');

        $canFinance = $user->canViewCompensation();
        $canApprovePayroll = $this->calculator->canUserApprovePayroll($user, $companyId);
        $canViewRuns = $canFinance || $canApprovePayroll;
        $isSuperAdmin = $user->hasRole('super_admin');

        $allowedTabs = ['slip', 'kasbon'];
        if ($canViewRuns) {
            $allowedTabs[] = 'proses';
        }
        if ($canFinance) {
            $allowedTabs[] = 'kelola_kasbon';
            $allowedTabs[] = 'laporan';
            $allowedTabs[] = 'pengaturan';
        }

        $activeTab = (string) $request->query('tab', $canViewRuns ? 'proses' : 'slip');
        if (! in_array($activeTab, $allowedTabs, true)) {
            $activeTab = 'slip';
        }

        $myPayslips = [];
        $myLoans = [];
        if ($employee !== null && $activeTab === 'slip') {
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
        }

        if ($employee !== null && $activeTab === 'kasbon') {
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
        $loanStats = null;
        $report = null;
        $selectedRun = null;
        $selectedRunItems = [];
        $preflightChecks = [];
        $varianceComparison = null;
        $setting = null;
        $branches = [];
        $branchSettingOverrides = [];
        $settingBranchId = null;
        $statutorySummary = [];
        $pendingRunsReviewCount = $canApprovePayroll
            ? (int) PayrollRun::query()->where('company_id', $companyId)->where('status', 'review')->count()
            : 0;
        $pendingLoansCount = $canFinance
            ? (int) EmployeeLoan::query()->where('status', 'pending')->count()
            : 0;
        $defaultPeriod = Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->format('Y-m');
        $defaultCutoff = $this->calculator->defaultCutoffRange($companyId, $defaultPeriod);
        $currentYear = (int) Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->format('Y');

        if ($canViewRuns && $activeTab === 'proses') {
            $runModels = PayrollRun::query()
                ->where('company_id', $companyId)
                ->with(['creator:id,name', 'submitter:id,name', 'approver:id,name'])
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
                    'cutoff_start_date' => $runTarget->cutoff_start_date?->toDateString(),
                    'cutoff_end_date' => $runTarget->cutoff_end_date?->toDateString(),
                    'pay_date' => $runTarget->pay_date->toDateString(),
                    'status' => $runTarget->status,
                    'is_tax_reconcile' => $runTarget->is_tax_reconcile,
                    'creator_name' => $runTarget->creator?->name,
                    'submitted_by_name' => $runTarget->submitter?->name,
                    'submitted_at' => $runTarget->submitted_at?->toISOString(),
                    'approved_by_name' => $runTarget->approver?->name,
                    'approved_at' => $runTarget->approved_at?->toISOString(),
                    'paid_at' => $runTarget->paid_at?->toISOString(),
                    'payment_reference' => $runTarget->payment_reference,
                    'payment_notes' => $runTarget->payment_notes,
                    'rejection_reason' => $runTarget->rejection_reason,
                ];

                $preflightChecks = $this->calculator->buildPreflightChecks($runTarget);
                $varianceComparison = $this->calculator->buildVarianceComparison($runTarget);

                $selectedRunItems = PayrollItem::query()
                    ->with(['employee:id,public_id,nip,full_name,bank_name', 'branch:id,code,name', 'lines'])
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
                        'tax_method_snapshot' => $item->tax_method_snapshot ?? 'gross',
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
                        'auto_lines' => $item->lines
                            ->filter(fn (PayrollItemLine $l) => ($l->meta['manual'] ?? false) !== true)
                            ->map(fn (PayrollItemLine $l) => [
                                'id' => $l->id,
                                'line_type' => $l->line_type,
                                'label' => $l->label,
                                'amount' => $l->amount,
                            ])
                            ->values()
                            ->all(),
                        'manual_lines' => $item->lines
                            ->filter(fn (PayrollItemLine $l) => ($l->meta['manual'] ?? false) === true)
                            ->map(fn (PayrollItemLine $l) => [
                                'id' => $l->id,
                                'line_type' => $l->line_type,
                                'label' => $l->label,
                                'amount' => $l->amount,
                                'is_taxable' => $l->is_taxable,
                            ])
                            ->values()
                            ->all(),
                    ])
                    ->all();
            }
        }

        if ($canFinance && $activeTab === 'kelola_kasbon') {
            $activeLoanStatsByEmployee = EmployeeLoan::query()
                ->where('status', 'active')
                ->selectRaw('employee_id, COUNT(*) as active_count, SUM(remaining_amount) as active_remaining, SUM(installment_amount) as active_installment')
                ->groupBy('employee_id')
                ->get()
                ->keyBy('employee_id');

            $loanStats = [
                'pending_count' => $pendingLoansCount,
                'pending_amount' => (int) EmployeeLoan::query()->where('status', 'pending')->sum('principal_amount'),
                'active_count' => (int) EmployeeLoan::query()->where('status', 'active')->count(),
                'active_remaining' => (int) EmployeeLoan::query()->where('status', 'active')->sum('remaining_amount'),
                'disbursed_amount' => (int) EmployeeLoan::query()->whereIn('status', ['active', 'paid_off'])->sum('principal_amount'),
                'paid_off_count' => (int) EmployeeLoan::query()->where('status', 'paid_off')->count(),
                'paid_off_amount' => (int) EmployeeLoan::query()->where('status', 'paid_off')->sum('principal_amount'),
            ];

            $allLoans = EmployeeLoan::query()
                ->with([
                    'employee:id,public_id,nip,full_name,branch_id,department_id,job_position_id,employment_status,contract_end_date',
                    'employee.branch:id,code,name',
                    'employee.department:id,name',
                    'employee.jobPosition:id,name',
                    'employee.currentCompensation',
                    'installments',
                    'approver:id,name',
                ])
                ->orderByRaw("CASE status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 WHEN 'paid_off' THEN 2 WHEN 'rejected' THEN 3 ELSE 4 END")
                ->orderByDesc('id')
                ->limit(200)
                ->get()
                ->map(fn (EmployeeLoan $l) => $this->serializeLoan(
                    $l,
                    true,
                    $activeLoanStatsByEmployee->get($l->employee_id),
                    $maxLoanRatioPct,
                ))
                ->all();
        }

        if ($canFinance && $activeTab === 'pengaturan') {
            $branches = Branch::query()
                ->where('company_id', $companyId)
                ->orderByDesc('is_head_office')
                ->orderBy('name')
                ->get(['id', 'code', 'name'])
                ->map(fn (Branch $b) => ['id' => $b->id, 'code' => $b->code, 'name' => $b->name])
                ->all();

            $branchSettingOverrides = PayrollSetting::query()
                ->where('company_id', $companyId)
                ->whereNotNull('branch_id')
                ->get()
                ->mapWithKeys(fn (PayrollSetting $bs) => [
                    (string) $bs->branch_id => [
                        'id' => $bs->id,
                        'branch_id' => $bs->branch_id,
                    ],
                ])
                ->all();

            $requestedBranchId = $request->query('setting_branch_id');
            $settingBranchId = ($requestedBranchId !== null && $requestedBranchId !== '' && $requestedBranchId !== 'default')
                ? (int) $requestedBranchId
                : null;

            $s = $settingBranchId !== null
                ? (PayrollSetting::query()
                    ->where('company_id', $companyId)
                    ->where('branch_id', $settingBranchId)
                    ->first() ?? $companySetting)
                : $companySetting;
            $sCfg = $s->late_penalty_config ?? [];

            $setting = [
                'id' => $s->id,
                'branch_id' => $settingBranchId,
                'has_branch_override' => $settingBranchId !== null && $s->branch_id === $settingBranchId,
                'payday_day' => $s->payday_day,
                'attendance_cutoff_day' => $s->attendance_cutoff_day,
                'prorate_divisor' => $s->prorate_divisor,
                'late_penalty_mode' => $s->late_penalty_mode,
                'rate_per_minute' => (int) ($sCfg['rate_per_minute'] ?? 2000),
                'flat_per_day' => (int) ($sCfg['flat_per_day'] ?? 25000),
                'absent_deduction_mode' => $s->absent_deduction_mode,
                'absent_fixed_amount' => (int) ($sCfg['absent_fixed_amount'] ?? 0),
                'jkk_rate' => (float) $s->jkk_rate,
                'overtime_hourly_divisor' => (float) $s->overtime_hourly_divisor,
                'max_loan_ratio_pct' => (int) ($sCfg['max_loan_ratio_pct'] ?? $maxLoanRatioPct),
                'default_bank_format' => (string) ($sCfg['default_bank_format'] ?? $defaultBankFormat),
                'payroll_approver_mode' => (string) ($sCfg['payroll_approver_mode'] ?? $payrollApproverMode),
                'prevent_self_approval' => (bool) ($cfg['prevent_self_approval'] ?? false),
            ];

            $statutorySummary = StatutoryRate::query()
                ->whereIn('rate_type', ['bpjs_kes_cap', 'bpjs_jht', 'bpjs_jp_cap', 'bpjs_jkm', 'pph21_ter_a', 'pph21_ter_b', 'pph21_ter_c', 'pph21_art17'])
                ->orderBy('rate_type')
                ->orderByDesc('effective_from')
                ->get()
                ->map(fn (StatutoryRate $r) => [
                    'id' => $r->id,
                    'rate_type' => $r->rate_type,
                    'effective_from' => $r->effective_from->toDateString(),
                    'effective_to' => $r->effective_to?->toDateString(),
                    'reference_doc' => $r->reference_doc,
                    'wage_cap' => isset($r->payload['wage_cap']) ? (int) $r->payload['wage_cap'] : null,
                    'company_rate' => isset($r->payload['company_rate']) ? (float) $r->payload['company_rate'] : null,
                    'employee_rate' => isset($r->payload['employee_rate']) ? (float) $r->payload['employee_rate'] : null,
                    'brackets_count' => isset($r->payload['brackets']) ? count($r->payload['brackets']) : null,
                    'brackets' => ($isSuperAdmin && isset($r->payload['brackets'])) ? $r->payload['brackets'] : null,
                    'complete' => (bool) ($r->payload['complete'] ?? true),
                ])
                ->all();
        }

        if ($canFinance && $activeTab === 'laporan') {
            $report = $this->reporter->build(
                $companyId,
                (string) $request->query('year', Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->format('Y')),
                (string) $request->query('run', ''),
                (string) $request->query('branch_id', ''),
                (string) $request->query('department_id', ''),
                (string) $request->query('status', 'all'),
            );
        }

        return Inertia::render('payroll/index', [
            'activeTab' => $activeTab,
            'hasEmployeeProfile' => $employee !== null,
            'canFinance' => $canFinance,
            'canApprovePayroll' => $canApprovePayroll,
            'isSuperAdmin' => $isSuperAdmin,
            'defaultPeriod' => $defaultPeriod,
            'currentYear' => $currentYear,
            'defaultCutoff' => $defaultCutoff,
            'attendanceCutoffDay' => (int) $companySetting->attendance_cutoff_day,
            'pendingRunsReviewCount' => $pendingRunsReviewCount,
            'pendingLoansCount' => $pendingLoansCount,
            'myPayslips' => $myPayslips,
            'myLoans' => $myLoans,
            'runs' => $runs,
            'selectedRun' => $selectedRun,
            'selectedRunItems' => $selectedRunItems,
            'preflightChecks' => $preflightChecks,
            'varianceComparison' => $varianceComparison,
            'allLoans' => $allLoans,
            'loanStats' => $loanStats,
            'report' => $report,
            'defaultBankFormat' => $defaultBankFormat,
            'maxLoanRatioPct' => $maxLoanRatioPct,
            'branches' => $branches,
            'branchSettingOverrides' => $branchSettingOverrides,
            'settingBranchId' => $settingBranchId,
            'setting' => $setting,
            'statutorySummary' => $statutorySummary,
        ]);
    }

    public function storeRun(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canViewCompensation(), 403);

        $data = $request->validate([
            'period_key' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'run_type' => ['required', Rule::in(['regular', 'thr', 'bonus', 'correction'])],
            'label' => ['required', 'string', 'max:80'],
            'cutoff_start_date' => ['nullable', 'date'],
            'cutoff_end_date' => ['nullable', 'date', 'after_or_equal:cutoff_start_date'],
            'pay_date' => ['required', 'date'],
            'is_tax_reconcile' => ['boolean'],
        ]);

        $companyId = (int) Company::query()->value('id');
        if ($data['run_type'] !== 'correction') {
            $exists = PayrollRun::query()
                ->where('company_id', $companyId)
                ->where('period_key', $data['period_key'])
                ->where('run_type', $data['run_type'])
                ->exists();

            if ($exists) {
                return back()->with('error', 'Payroll run untuk periode & tipe tersebut sudah ada.');
            }
        }

        $isDecember = str_ends_with($data['period_key'], '-12') && $data['run_type'] === 'regular';
        $cutoffRange = $this->calculator->defaultCutoffRange($companyId, $data['period_key']);
        $requestedReconcile = (bool) ($data['is_tax_reconcile'] ?? false);

        // Guard: prevent accidental Pasal 17 reconciliation outside December unless explicitly confirmed
        if ($requestedReconcile && ! $isDecember && ! $request->boolean('confirm_non_december_reconcile')) {
            return back()->with('error', 'Rekonsiliasi PPh 21 (Pasal 17) umumnya hanya untuk periode Desember. Nonaktifkan opsi tersebut atau centang konfirmasi khusus.');
        }

        $run = PayrollRun::query()->create([
            'company_id' => $companyId,
            'period_key' => $data['period_key'],
            'run_type' => $data['run_type'],
            'label' => $data['label'],
            'cutoff_start_date' => ! empty($data['cutoff_start_date']) ? $data['cutoff_start_date'] : $cutoffRange['start'],
            'cutoff_end_date' => ! empty($data['cutoff_end_date']) ? $data['cutoff_end_date'] : $cutoffRange['end'],
            'pay_date' => $data['pay_date'],
            'status' => 'draft',
            'is_tax_reconcile' => $data['run_type'] === 'regular' ? ($requestedReconcile || $isDecember) : false,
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

    public function submitReview(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $this->calculator->submitForReview($payrollRun, $request->user());

        $approverIds = User::query()
            ->with('roles:id,slug')
            ->where('is_active', true)
            ->where('id', '!=', (int) $request->user()->id)
            ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['super_admin', 'hr_admin']))
            ->get()
            ->filter(fn (User $candidate) => $this->calculator->canUserApprovePayroll($candidate, (int) $payrollRun->company_id))
            ->pluck('id')
            ->all();

        foreach ($approverIds as $uid) {
            AppNotifier::notifyUser(
                (int) $uid,
                'approval',
                'Payroll Menunggu Persetujuan',
                "Payroll \"{$payrollRun->label}\" diajukan oleh {$request->user()->name} untuk direview.",
                "/payroll?tab=proses&run={$payrollRun->public_id}",
                'PayrollRun',
                (int) $payrollRun->id,
            );
        }

        return back()->with('success', 'Payroll diajukan untuk persetujuan Direktur / HR Head.');
    }

    public function rejectReview(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:300'],
        ]);

        $this->calculator->rejectReview($payrollRun, $request->user(), $data['reason']);

        $targetIds = collect([$payrollRun->submitted_by, $payrollRun->created_by])
            ->merge(
                User::query()
                    ->where('is_active', true)
                    ->whereHas('roles', fn ($q) => $q->where('slug', 'payroll_finance'))
                    ->pluck('id')
            )
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->reject(fn (int $id) => $id === (int) $request->user()->id)
            ->values();

        foreach ($targetIds as $uid) {
            AppNotifier::notifyUser(
                $uid,
                'approval',
                'Payroll Dikembalikan ke Draft',
                "Payroll \"{$payrollRun->label}\" dikembalikan: {$data['reason']}",
                "/payroll?tab=proses&run={$payrollRun->public_id}",
                'PayrollRun',
                (int) $payrollRun->id,
            );
        }

        return back()->with('success', 'Payroll dikembalikan ke draft untuk diperbaiki.');
    }

    public function finalizeRun(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $this->calculator->finalizeRun($payrollRun, $request->user());

        $targetIds = collect([$payrollRun->submitted_by, $payrollRun->created_by])
            ->merge(
                User::query()
                    ->where('is_active', true)
                    ->whereHas('roles', fn ($q) => $q->where('slug', 'payroll_finance'))
                    ->pluck('id')
            )
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->reject(fn (int $id) => $id === (int) $request->user()->id)
            ->values();

        foreach ($targetIds as $uid) {
            AppNotifier::notifyUser(
                $uid,
                'approval',
                'Payroll Disetujui & Dikunci',
                "Payroll \"{$payrollRun->label}\" telah difinalisasi oleh {$request->user()->name} dan siap dibayarkan.",
                "/payroll?tab=proses&run={$payrollRun->public_id}",
                'PayrollRun',
                (int) $payrollRun->id,
            );
        }

        return back()->with('success', 'Payroll disetujui & dikunci (finalized). Snapshot slip gaji & potongan kasbon telah disimpan permanen.');
    }

    public function destroyRun(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $this->calculator->deleteDraftRun($payrollRun, $request->user());

        return redirect()
            ->route('payroll.index', ['tab' => 'proses'])
            ->with('success', "Draft payroll \"{$payrollRun->label}\" berhasil dihapus.");
    }

    public function storeBulkBonus(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $data = $request->validate([
            'mode' => ['required', Rule::in(['fixed', 'pct_fixed_wage'])],
            'amount' => ['nullable', 'required_if:mode,fixed', 'integer', 'min:1', 'max:500000000'],
            'percentage' => ['nullable', 'required_if:mode,pct_fixed_wage', 'numeric', 'min:1', 'max:1000'],
            'label' => ['required', 'string', 'max:120'],
            'is_taxable' => ['boolean'],
            'replace_existing' => ['boolean'],
        ]);

        $count = $this->calculator->applyBulkBonus($payrollRun, [
            'mode' => $data['mode'],
            'amount' => isset($data['amount']) ? (int) $data['amount'] : 0,
            'percentage' => isset($data['percentage']) ? (float) $data['percentage'] : 0.0,
            'label' => $data['label'],
            'is_taxable' => (bool) ($data['is_taxable'] ?? true),
            'replace_existing' => (bool) ($data['replace_existing'] ?? true),
        ], $request->user());

        return back()->with('success', "Bonus massal berhasil diterapkan ke {$count} karyawan & PPh 21 diperbarui otomatis.");
    }

    public function storeAdjustment(Request $request, PayrollItem $payrollItem): RedirectResponse
    {
        $data = $request->validate([
            'line_type' => ['required', Rule::in(['earning', 'deduction'])],
            'label' => ['required', 'string', 'max:120'],
            'amount' => ['required', 'integer', 'min:1', 'max:500000000'],
            'is_taxable' => ['boolean'],
        ]);

        $this->calculator->addManualLine($payrollItem, [
            'line_type' => $data['line_type'],
            'label' => $data['label'],
            'amount' => (int) $data['amount'],
            'is_taxable' => (bool) ($data['is_taxable'] ?? true),
        ], $request->user());

        return back()->with('success', 'Penyesuaian payroll disimpan & PPh 21 diperbarui otomatis.');
    }

    public function destroyAdjustment(Request $request, PayrollItem $payrollItem, PayrollItemLine $line): RedirectResponse
    {
        $this->calculator->removeManualLine($payrollItem, $line, $request->user());

        return back()->with('success', 'Komponen penyesuaian dihapus & total diperbarui.');
    }

    public function payRun(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $data = $request->validate([
            'paid_at' => ['nullable', 'date'],
            'payment_reference' => ['nullable', 'string', 'max:120'],
            'payment_notes' => ['nullable', 'string', 'max:300'],
            'send_emails' => ['boolean'],
        ]);

        $this->calculator->markPaid(
            $payrollRun,
            $request->user(),
            $data['paid_at'] ?? null,
            $data['payment_reference'] ?? null,
            $data['payment_notes'] ?? null,
            (bool) ($data['send_emails'] ?? false),
        );

        $items = $payrollRun->items()->with('employee:id,user_id')->get();
        foreach ($items as $item) {
            if ($item->employee !== null) {
                AppNotifier::notifyEmployee(
                    $item->employee,
                    'system',
                    'Slip Gaji Tersedia',
                    "Payroll \"{$payrollRun->label}\" telah dibayarkan. Slip gaji Anda siap dilihat.",
                    "/payroll/slip/{$item->public_id}",
                    'PayrollItem',
                    (int) $item->id,
                );
            }
        }

        return back()->with('success', $request->boolean('send_emails')
            ? 'Payroll ditandai sudah dibayar & email notifikasi slip gaji dikirim.'
            : 'Payroll ditandai sudah dibayar.');
    }

    public function reopenRun(Request $request, PayrollRun $payrollRun): RedirectResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:300'],
        ]);

        $this->calculator->reopenRun($payrollRun, $request->user(), $data['reason']);

        $targetIds = collect([$payrollRun->submitted_by, $payrollRun->created_by])
            ->merge(
                User::query()
                    ->where('is_active', true)
                    ->whereHas('roles', fn ($q) => $q->where('slug', 'payroll_finance'))
                    ->pluck('id')
            )
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->reject(fn (int $id) => $id === (int) $request->user()->id)
            ->values();

        foreach ($targetIds as $uid) {
            AppNotifier::notifyUser(
                $uid,
                'approval',
                'Payroll Dibuka Kembali ke Draft',
                "Payroll \"{$payrollRun->label}\" dibuka kembali oleh {$request->user()->name}: {$data['reason']}",
                "/payroll?tab=proses&run={$payrollRun->public_id}",
                'PayrollRun',
                (int) $payrollRun->id,
            );
        }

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
        abort_unless(
            in_array($payrollRun->status, ['finalized', 'paid'], true) || $user->hasRole('super_admin'),
            403,
            'CSV transfer bank hanya dapat diekspor setelah payroll disetujui & dikunci (finalized).'
        );

        $format = (string) $request->query('format', 'generic');

        return $this->exporter->exportBankCsv($payrollRun, $format, $user);
    }

    public function exportStatutory(Request $request, PayrollRun $payrollRun): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user->canViewCompensation(), 403);

        $type = (string) $request->query('type', 'coretax');

        return $this->exporter->exportStatutoryCsv($payrollRun, $type, $user);
    }

    public function exportReport(Request $request): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user->canViewCompensation(), 403);

        $companyId = (int) Company::query()->value('id');
        $year = (string) $request->query('year', Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->format('Y'));

        return $this->reporter->exportCsv(
            $companyId,
            $year,
            (string) $request->query('run', ''),
            (string) $request->query('branch_id', ''),
            (string) $request->query('department_id', ''),
            $user,
            (string) $request->query('status', 'all'),
        );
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
            'start_period' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'reason' => ['required', 'string', 'max:400'],
        ]);

        $loan = $this->loanService->request($employee, $data, $user);

        $financeIds = User::query()
            ->where('is_active', true)
            ->where('id', '!=', (int) $user->id)
            ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['payroll_finance', 'super_admin']))
            ->pluck('id')
            ->all();

        foreach ($financeIds as $uid) {
            AppNotifier::notifyUser(
                (int) $uid,
                'approval',
                'Pengajuan Kasbon Baru',
                "{$employee->full_name} mengajukan {$data['loan_type']} sebesar Rp".number_format((int) $data['principal_amount'], 0, ',', '.').'.',
                '/payroll?tab=kelola_kasbon',
                'EmployeeLoan',
                (int) $loan->id,
            );
        }

        return back()->with('success', 'Pengajuan kasbon berhasil dikirim.');
    }

    public function approveLoan(Request $request, EmployeeLoan $loan): RedirectResponse
    {
        $this->loanService->approve($loan, $request->user());

        $emp = $loan->employee()->first(['id', 'user_id']);
        if ($emp !== null) {
            AppNotifier::notifyEmployee(
                $emp,
                'approval',
                'Pengajuan Kasbon Disetujui',
                'Pengajuan kasbon sebesar Rp'.number_format((int) $loan->principal_amount, 0, ',', '.').' telah disetujui.',
                '/payroll?tab=kasbon',
                'EmployeeLoan',
                (int) $loan->id,
            );
        }

        return back()->with('success', 'Kasbon disetujui & jadwal cicilan bulanan otomatis dibuat.');
    }

    public function rejectLoan(Request $request, EmployeeLoan $loan): RedirectResponse
    {
        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:300'],
        ]);
        $reason = isset($data['reason']) && trim($data['reason']) !== '' ? trim($data['reason']) : null;

        $this->loanService->reject($loan, $request->user(), $reason);

        $emp = $loan->employee()->first(['id', 'user_id']);
        if ($emp !== null) {
            $body = 'Pengajuan kasbon sebesar Rp'.number_format((int) $loan->principal_amount, 0, ',', '.').' tidak disetujui.';
            if ($reason !== null) {
                $body .= " Alasan: {$reason}";
            }
            AppNotifier::notifyEmployee(
                $emp,
                'approval',
                'Pengajuan Kasbon Ditolak',
                $body,
                '/payroll?tab=kasbon',
                'EmployeeLoan',
                (int) $loan->id,
            );
        }

        return back()->with('success', 'Pengajuan kasbon ditolak.');
    }

    public function cancelLoan(Request $request, EmployeeLoan $loan): RedirectResponse
    {
        $this->loanService->cancel($loan, $request->user());

        return back()->with('success', 'Pengajuan kasbon dibatalkan.');
    }

    public function skipLoanInstallment(Request $request, LoanInstallment $installment): RedirectResponse
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:250'],
        ]);

        $this->loanService->skipInstallment($installment, $request->user(), $data['reason']);

        return back()->with('success', 'Cicilan ditunda 1 bulan & otomatis dijadwalkan ulang di akhir tenor.');
    }

    public function earlyPayoffLoan(Request $request, EmployeeLoan $loan): RedirectResponse
    {
        $data = $request->validate([
            'note' => ['required', 'string', 'min:3', 'max:250'],
        ]);

        $this->loanService->earlyPayoff($loan, $request->user(), $data['note']);

        return back()->with('success', 'Pelunasan dini kasbon berhasil dicatat & sisa cicilan ditutup.');
    }

    public function showBupot1721A1(Request $request, int $year): Response
    {
        /** @var User $user */
        $user = $request->user();
        $empPublicId = (string) $request->query('employee', '');

        if ($empPublicId !== '') {
            abort_unless($user->canViewCompensation() || $user->hasRole('hr_admin'), 403);
            $employee = Employee::query()
                ->with(['branch', 'department', 'jobPosition'])
                ->where('public_id', $empPublicId)
                ->firstOrFail();
        } else {
            $employee = $user->employee()->with(['branch', 'department', 'jobPosition'])->first();
            abort_unless($employee !== null, 403, 'Akun Anda belum terhubung dengan profil karyawan.');
        }

        abort_if($year < 2020 || $year > 2100, 404);

        $bupot = $this->calculator->buildBupot1721A1($employee, $year);
        $company = Company::query()->first(['name', 'legal_name', 'npwp', 'address']);

        $employeeOptions = ($user->canViewCompensation() || $user->hasRole('hr_admin'))
            ? Employee::query()
                ->where('company_id', $employee->company_id)
                ->orderBy('nip')
                ->get(['public_id', 'nip', 'full_name'])
                ->map(fn (Employee $e) => [
                    'public_id' => $e->public_id,
                    'nip' => $e->nip,
                    'full_name' => $e->full_name,
                ])
                ->all()
            : [];

        return Inertia::render('payroll/bupot-1721a1', [
            'company' => $company,
            'employee' => [
                'public_id' => $employee->public_id,
                'nip' => $employee->nip,
                'full_name' => $employee->full_name,
                'npwp_masked' => $employee->npwp_encrypted ? '•••'.substr($employee->npwp_encrypted, -4) : null,
                'nik_masked' => $employee->nik_encrypted ? '•••'.substr($employee->nik_encrypted, -4) : null,
                'address' => $employee->address,
                'gender' => $employee->gender,
                'branch' => $employee->branch?->name,
                'department' => $employee->department?->name,
                'job_position' => $employee->jobPosition?->name,
                'tax_method' => $employee->tax_method ?? 'gross',
            ],
            'bupot' => $bupot,
            'canSelectEmployee' => $user->canViewCompensation() || $user->hasRole('hr_admin'),
            'employeeOptions' => $employeeOptions,
        ]);
    }

    public function updateSettings(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canViewCompensation(), 403);

        $companyId = (int) Company::query()->value('id');

        $data = $request->validate([
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where('company_id', $companyId)],
            'payday_day' => ['required', 'integer', 'between:1,31'],
            'attendance_cutoff_day' => ['required', 'integer', 'between:1,31'],
            'prorate_divisor' => ['required', 'integer', 'between:1,31'],
            'late_penalty_mode' => ['required', Rule::in(['none', 'per_minute', 'tiered', 'flat_per_day'])],
            'rate_per_minute' => ['required', 'integer', 'min:0'],
            'flat_per_day' => ['required', 'integer', 'min:0'],
            'absent_deduction_mode' => ['required', Rule::in(['none', 'prorate_daily', 'fixed'])],
            'absent_fixed_amount' => ['required', 'integer', 'min:0'],
            'jkk_rate' => ['required', 'numeric', 'min:0', 'max:0.05'],
            'overtime_hourly_divisor' => ['required', 'numeric', 'min:1', 'max:300'],
            'max_loan_ratio_pct' => ['required', 'integer', 'between:5,100'],
            'default_bank_format' => ['required', Rule::in(PayrollExportService::BANK_FORMATS)],
            'payroll_approver_mode' => ['required', Rule::in(['hr_or_director', 'director_only'])],
            'prevent_self_approval' => ['boolean'],
        ]);

        $branchId = ! empty($data['branch_id']) ? (int) $data['branch_id'] : null;

        if ($branchId !== null) {
            $setting = PayrollSetting::query()->firstOrNew([
                'company_id' => $companyId,
                'branch_id' => $branchId,
            ]);
            $existingCfg = $setting->late_penalty_config ?? [];
            $setting->fill([
                'payday_day' => $data['payday_day'],
                'attendance_cutoff_day' => $data['attendance_cutoff_day'],
                'prorate_divisor' => $data['prorate_divisor'],
                'late_penalty_mode' => $data['late_penalty_mode'],
                'late_penalty_config' => [
                    ...$existingCfg,
                    'rate_per_minute' => (int) $data['rate_per_minute'],
                    'flat_per_day' => (int) $data['flat_per_day'],
                    'absent_fixed_amount' => (int) $data['absent_fixed_amount'],
                ],
                'absent_deduction_mode' => $data['absent_deduction_mode'],
                'jkk_rate' => $data['jkk_rate'],
                'overtime_hourly_divisor' => $data['overtime_hourly_divisor'],
            ]);
            $setting->save();
            AuditLogger::record('payroll.branch_settings_updated', $setting, null, $data, null, $user);

            return back()->with('success', 'Pengaturan khusus cabang berhasil disimpan.');
        }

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
                'absent_fixed_amount' => (int) $data['absent_fixed_amount'],
                'max_loan_ratio_pct' => (int) $data['max_loan_ratio_pct'],
                'default_bank_format' => (string) $data['default_bank_format'],
                'payroll_approver_mode' => (string) $data['payroll_approver_mode'],
                'prevent_self_approval' => (bool) ($data['prevent_self_approval'] ?? false),
            ],
            'absent_deduction_mode' => $data['absent_deduction_mode'],
            'jkk_rate' => $data['jkk_rate'],
            'overtime_hourly_divisor' => $data['overtime_hourly_divisor'],
        ]);

        AuditLogger::record('payroll.settings_updated', $setting, null, $data, null, $user);

        return back()->with('success', 'Pengaturan payroll berhasil disimpan.');
    }

    public function destroyBranchSetting(Request $request, PayrollSetting $payrollSetting): RedirectResponse
    {
        abort_unless($request->user()->canViewCompensation(), 403);
        abort_unless($payrollSetting->branch_id !== null, 403, 'Pengaturan default perusahaan tidak dapat dihapus.');

        AuditLogger::record('payroll.branch_settings_reset', $payrollSetting, ['branch_id' => $payrollSetting->branch_id], null, null, $request->user());
        $payrollSetting->delete();

        return redirect()
            ->route('payroll.index', ['tab' => 'pengaturan'])
            ->with('success', 'Pengaturan khusus cabang dihapus dan kembali mengikuti default perusahaan.');
    }

    public function updateStatutoryRate(Request $request, StatutoryRate $statutoryRate): RedirectResponse
    {
        abort_unless($request->user()->hasRole('super_admin'), 403, 'Hanya Super Admin yang dapat memperbarui tarif regulasi.');

        $data = $request->validate([
            'effective_from' => ['required', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
            'reference_doc' => ['nullable', 'string', 'max:120'],
            'wage_cap' => ['nullable', 'integer', 'min:0'],
            'company_rate' => ['nullable', 'numeric', 'min:0', 'max:0.5'],
            'employee_rate' => ['nullable', 'numeric', 'min:0', 'max:0.5'],
            'brackets_json' => ['nullable', 'string', 'max:32000'],
        ]);

        $payload = $statutoryRate->payload ?? [];
        if (array_key_exists('wage_cap', $data) && $data['wage_cap'] !== null) {
            $payload['wage_cap'] = (int) $data['wage_cap'];
        }
        if (array_key_exists('company_rate', $data) && $data['company_rate'] !== null) {
            $payload['company_rate'] = (float) $data['company_rate'];
        }
        if (array_key_exists('employee_rate', $data) && $data['employee_rate'] !== null) {
            $payload['employee_rate'] = (float) $data['employee_rate'];
        }
        if (! empty($data['brackets_json'])) {
            $decoded = json_decode($data['brackets_json'], true);
            if (! is_array($decoded) || $decoded === []) {
                return back()->withErrors(['brackets_json' => 'Format JSON bracket harus berupa array non-kosong.']);
            }
            foreach ($decoded as $idx => $bracket) {
                if (! is_array($bracket) || ! array_key_exists('rate', $bracket) || ! is_numeric($bracket['rate'])) {
                    return back()->withErrors(['brackets_json' => 'Layer #'.($idx + 1).' wajib memiliki nilai numerik "rate".']);
                }
                if ((float) $bracket['rate'] < 0 || (float) $bracket['rate'] > 0.6) {
                    return back()->withErrors(['brackets_json' => 'Layer #'.($idx + 1).' memiliki tarif di luar batas wajar (0–0.6).']);
                }
                if (array_key_exists('max', $bracket) && $bracket['max'] !== null && ! is_numeric($bracket['max'])) {
                    return back()->withErrors(['brackets_json' => 'Layer #'.($idx + 1).' nilai "max" harus angka atau null.']);
                }
            }
            $payload['brackets'] = array_values($decoded);
        }

        $old = [
            'effective_from' => $statutoryRate->effective_from->toDateString(),
            'reference_doc' => $statutoryRate->reference_doc,
            'wage_cap' => $statutoryRate->payload['wage_cap'] ?? null,
        ];

        $statutoryRate->update([
            'effective_from' => $data['effective_from'],
            'effective_to' => $data['effective_to'] ?? null,
            'reference_doc' => $data['reference_doc'] ?? null,
            'payload' => $payload,
        ]);

        AuditLogger::record('payroll.statutory_rate_updated', $statutoryRate, $old, $data, null, $request->user());

        return back()->with('success', 'Tarif regulasi berhasil diperbarui.');
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeLoan(EmployeeLoan $l, bool $includeEmployee = false, ?object $activeStats = null, int $maxLoanRatioPct = 30): array
    {
        $endPeriod = Carbon::createFromFormat('Y-m-d', $l->start_period.'-01')
            ->startOfMonth()
            ->addMonths(max(0, $l->tenor_months - 1))
            ->format('Y-m');

        $paidInstallmentsCount = $l->installments
            ->whereIn('status', ['deducted', 'paid'])
            ->count();

        $payload = [
            'id' => $l->id,
            'loan_type' => $l->loan_type,
            'principal_amount' => $l->principal_amount,
            'tenor_months' => $l->tenor_months,
            'installment_amount' => $l->installment_amount,
            'remaining_amount' => $l->remaining_amount,
            'paid_amount' => max(0, $l->principal_amount - $l->remaining_amount),
            'start_period' => $l->start_period,
            'end_period' => $endPeriod,
            'reason' => $l->reason,
            'status' => $l->status,
            'created_at' => $l->created_at?->toISOString(),
            'approver_name' => $l->approver?->name,
            'approved_at' => $l->approved_at?->toISOString(),
            'paid_installments_count' => $paidInstallmentsCount,
            'installments' => $l->installments->map(fn ($inst) => [
                'id' => $inst->id,
                'sequence_no' => $inst->sequence_no,
                'period_key' => $inst->period_key,
                'amount' => $inst->amount,
                'status' => $inst->status,
                'paid_at' => $inst->paid_at?->toISOString(),
            ])->all(),
        ];

        if ($includeEmployee && $l->employee !== null) {
            $emp = $l->employee;
            $baseSalary = $emp->currentCompensation?->base_salary;

            $empActiveCount = (int) ($activeStats->active_count ?? 0);
            $empActiveRemaining = (int) ($activeStats->active_remaining ?? 0);
            $empActiveInstallment = (int) ($activeStats->active_installment ?? 0);

            if ($l->status === 'active') {
                $otherActiveCount = max(0, $empActiveCount - 1);
                $otherActiveRemaining = max(0, $empActiveRemaining - $l->remaining_amount);
                $totalMonthlyInstallment = max($l->installment_amount, $empActiveInstallment);
            } elseif ($l->status === 'pending') {
                $otherActiveCount = $empActiveCount;
                $otherActiveRemaining = $empActiveRemaining;
                $totalMonthlyInstallment = $empActiveInstallment + $l->installment_amount;
            } else {
                $otherActiveCount = $empActiveCount;
                $otherActiveRemaining = $empActiveRemaining;
                $totalMonthlyInstallment = $l->installment_amount;
            }

            $ratioPct = ($baseSalary !== null && $baseSalary > 0)
                ? round(($totalMonthlyInstallment / $baseSalary) * 100, 1)
                : null;

            $lastPeriodEnd = Carbon::createFromFormat('Y-m-d', $endPeriod.'-01')->endOfMonth();
            $exceedsContract = $emp->contract_end_date !== null
                && $lastPeriodEnd->greaterThan($emp->contract_end_date);

            $payload['employee'] = [
                'public_id' => $emp->public_id,
                'nip' => $emp->nip,
                'full_name' => $emp->full_name,
                'branch_code' => $emp->branch?->code,
                'branch_name' => $emp->branch?->name,
                'department_name' => $emp->department?->name,
                'job_position_name' => $emp->jobPosition?->name,
                'employment_status' => $emp->employment_status,
                'contract_end_date' => $emp->contract_end_date?->toDateString(),
            ];

            $payload['finance_check'] = [
                'base_salary' => $baseSalary,
                'other_active_loans_count' => $otherActiveCount,
                'other_active_remaining' => $otherActiveRemaining,
                'total_monthly_installment' => $totalMonthlyInstallment,
                'installment_ratio_pct' => $ratioPct,
                'is_high_ratio' => $ratioPct !== null && $ratioPct > $maxLoanRatioPct,
                'max_ratio_pct' => $maxLoanRatioPct,
                'exceeds_contract' => $exceedsContract,
            ];
        }

        return $payload;
    }
}
