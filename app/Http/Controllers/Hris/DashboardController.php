<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeLoan;
use App\Models\Holiday;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\OvertimeRequest;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\Reimbursement;
use App\Models\StatutoryRate;
use App\Services\LeaveService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __construct(
        private readonly LeaveService $leaveService,
    ) {}

    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $user->loadMissing(['roles:id,slug,name', 'branchScopes:id,code,name', 'employee.branch:id,code,name,timezone']);

        $defaultTz = (string) config('hris.default_timezone', 'Asia/Jakarta');
        $today = Carbon::now($defaultTz)->toDateString();
        $canHr = $user->canManageEmployees();
        $canFinance = $user->canViewCompensation();
        $canAudit = $user->canViewAuditLogs();
        $allowedBranchIds = $user->accessibleBranchIds();

        // --- Personal ESS summary (for any user linked to an employee profile) ---
        $myToday = null;
        $ess = null;
        $employee = $user->employee;

        if ($employee !== null) {
            $tz = $employee->branch?->timezone ?? $defaultTz;
            $empToday = Carbon::now($tz);
            $empTodayStr = $empToday->toDateString();
            $companyId = (int) ($employee->company_id ?? Company::query()->value('id'));

            $rec = AttendanceRecord::query()
                ->where('employee_id', $employee->id)
                ->whereDate('work_date', $empTodayStr)
                ->first();

            $myToday = $rec !== null ? [
                'status' => $rec->status,
                'work_mode' => $rec->work_mode,
                'clock_in_at' => $rec->clock_in_at?->copy()->setTimezone($tz)->format('H:i'),
                'clock_out_at' => $rec->clock_out_at?->copy()->setTimezone($tz)->format('H:i'),
                'needs_review' => $rec->needs_review,
            ] : null;

            $annualType = LeaveType::query()
                ->where('company_id', $companyId)
                ->where('code', 'annual')
                ->first();

            $annualRemaining = $annualType !== null
                ? $this->leaveService->ensureBalance($employee, $annualType, (int) $empToday->year)->remainingDays()
                : null;

            $monthStart = $empToday->copy()->startOfMonth()->toDateString();
            $monthEnd = $empToday->copy()->endOfMonth()->toDateString();
            $monthRecs = AttendanceRecord::query()
                ->where('employee_id', $employee->id)
                ->whereBetween('work_date', [$monthStart, $monthEnd])
                ->selectRaw("
                    COUNT(*) FILTER (WHERE status IN ('present', 'late', 'wfa'))::int AS attended,
                    COUNT(*) FILTER (WHERE status = 'late')::int AS late,
                    COUNT(*) FILTER (WHERE status = 'wfa')::int AS wfa
                ")
                ->first();

            $pendingLeaves = LeaveRequest::query()
                ->where('employee_id', $employee->id)
                ->whereIn('status', ['pending_manager', 'pending_hr'])
                ->count();
            $pendingOvertimes = OvertimeRequest::query()
                ->where('employee_id', $employee->id)
                ->whereIn('status', ['pending_manager', 'pending_hr'])
                ->count();
            $pendingReimb = Reimbursement::query()
                ->where('employee_id', $employee->id)
                ->whereIn('status', ['pending_manager', 'pending_finance'])
                ->count();
            $pendingLoans = EmployeeLoan::query()
                ->where('employee_id', $employee->id)
                ->where('status', 'pending')
                ->count();

            $latestSlip = PayrollItem::query()
                ->with('payrollRun:id,public_id,period_key,label,pay_date,status')
                ->where('employee_id', $employee->id)
                ->whereHas('payrollRun', fn ($q) => $q->whereIn('status', ['finalized', 'paid']))
                ->orderByDesc('id')
                ->first();

            // Recent personal requests merged & sorted by newest created_at/id
            $recentRequests = collect()
                ->merge(
                    LeaveRequest::query()
                        ->with('leaveType:id,name')
                        ->where('employee_id', $employee->id)
                        ->orderByDesc('id')
                        ->limit(3)
                        ->get()
                        ->map(fn (LeaveRequest $lr) => [
                            'key' => "leave-{$lr->id}",
                            'type' => 'Cuti / Izin',
                            'title' => $lr->leaveType?->name ?? 'Cuti',
                            'date' => $lr->start_date->toDateString(),
                            'status' => $lr->status,
                            'href' => '/kehadiran?tab=cuti',
                            'ts' => $lr->created_at?->timestamp ?? 0,
                        ]),
                )
                ->merge(
                    OvertimeRequest::query()
                        ->where('employee_id', $employee->id)
                        ->orderByDesc('id')
                        ->limit(3)
                        ->get()
                        ->map(fn (OvertimeRequest $ot) => [
                            'key' => "ot-{$ot->id}",
                            'type' => 'Lembur',
                            'title' => substr((string) $ot->start_time, 0, 5).'–'.substr((string) $ot->end_time, 0, 5),
                            'date' => $ot->work_date->toDateString(),
                            'status' => $ot->status,
                            'href' => '/kehadiran?tab=lembur',
                            'ts' => $ot->created_at?->timestamp ?? 0,
                        ]),
                )
                ->merge(
                    Reimbursement::query()
                        ->where('employee_id', $employee->id)
                        ->orderByDesc('id')
                        ->limit(3)
                        ->get()
                        ->map(fn (Reimbursement $r) => [
                            'key' => "reimb-{$r->public_id}",
                            'type' => 'Reimbursement',
                            'title' => $r->merchant,
                            'date' => $r->transaction_date->toDateString(),
                            'status' => $r->status,
                            'href' => '/reimbursement?tab=klaim',
                            'ts' => $r->created_at?->timestamp ?? 0,
                        ]),
                )
                ->merge(
                    EmployeeLoan::query()
                        ->where('employee_id', $employee->id)
                        ->orderByDesc('id')
                        ->limit(2)
                        ->get()
                        ->map(fn (EmployeeLoan $l) => [
                            'key' => "loan-{$l->id}",
                            'type' => $l->loan_type === 'kasbon' ? 'Kasbon' : 'Pinjaman',
                            'title' => "Tenor {$l->tenor_months} bln · {$l->start_period}",
                            'date' => $l->created_at?->toDateString() ?? $empTodayStr,
                            'status' => $l->status,
                            'href' => '/payroll?tab=kasbon',
                            'ts' => $l->created_at?->timestamp ?? 0,
                        ]),
                )
                ->sortByDesc('ts')
                ->take(5)
                ->values()
                ->map(fn (array $row) => [
                    'key' => $row['key'],
                    'type' => $row['type'],
                    'title' => $row['title'],
                    'date' => $row['date'],
                    'status' => $row['status'],
                    'href' => $row['href'],
                ])
                ->all();

            $upcomingHolidays = Holiday::query()
                ->where('company_id', $companyId)
                ->where(function ($q) use ($employee): void {
                    $q->whereNull('branch_id')->orWhere('branch_id', $employee->branch_id);
                })
                ->whereDate('holiday_date', '>=', $empTodayStr)
                ->orderBy('holiday_date')
                ->limit(4)
                ->get()
                ->map(fn (Holiday $h) => [
                    'id' => $h->id,
                    'name' => $h->name,
                    'date' => $h->holiday_date->toDateString(),
                    'is_joint_leave' => (bool) $h->is_joint_leave,
                ])
                ->all();

            $ess = [
                'annual_leave_remaining' => $annualRemaining,
                'month_attended' => (int) ($monthRecs?->attended ?? 0),
                'month_late' => (int) ($monthRecs?->late ?? 0),
                'month_wfa' => (int) ($monthRecs?->wfa ?? 0),
                'my_pending_count' => $pendingLeaves + $pendingOvertimes + $pendingReimb + $pendingLoans,
                'latest_payslip' => $latestSlip !== null ? [
                    'public_id' => $latestSlip->public_id,
                    'period_key' => $latestSlip->payrollRun?->period_key,
                    'label' => $latestSlip->payrollRun?->label,
                    'pay_date' => $latestSlip->payrollRun?->pay_date?->toDateString(),
                ] : null,
                'recent_requests' => $recentRequests,
                'upcoming_holidays' => $upcomingHolidays,
            ];
        }

        // --- Manager / Approver queue summary ---
        $managerSummary = null;
        if ($user->canApproveTeam() || $user->canManageReimbursements()) {
            $pendingApprovals = 0;
            $excludeEmployeeId = ! $user->hasRole('super_admin') ? $employee?->id : null;

            if ($user->canApproveTeam()) {
                $leaveQ = LeaveRequest::query()->whereIn('status', ['pending_manager', 'pending_hr']);
                $otQ = OvertimeRequest::query()->whereIn('status', ['pending_manager', 'pending_hr']);
                if ($user->canManageAttendance()) {
                    if ($allowedBranchIds !== null) {
                        $leaveQ->whereHas('employee', fn ($q) => $q->whereIn('branch_id', $allowedBranchIds));
                        $otQ->whereHas('employee', fn ($q) => $q->whereIn('branch_id', $allowedBranchIds));
                    }
                } else {
                    $subIds = $user->subordinateEmployeeIds();
                    if ($subIds === []) {
                        $leaveQ->whereRaw('1 = 0');
                        $otQ->whereRaw('1 = 0');
                    } else {
                        $leaveQ->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
                        $otQ->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
                    }
                }
                if ($excludeEmployeeId !== null) {
                    $leaveQ->where('employee_id', '!=', $excludeEmployeeId);
                    $otQ->where('employee_id', '!=', $excludeEmployeeId);
                }
                $pendingApprovals += $leaveQ->count() + $otQ->count();
            }

            if ($user->canManageReimbursements()) {
                $reimbQ = Reimbursement::query()->whereIn('status', ['pending_manager', 'pending_finance']);
                if ($excludeEmployeeId !== null) {
                    $reimbQ->where('employee_id', '!=', $excludeEmployeeId);
                }
                $pendingApprovals += $reimbQ->count();
            } elseif ($employee !== null && $employee->subordinates()->exists()) {
                $pendingApprovals += Reimbursement::query()
                    ->where('status', 'pending_manager')
                    ->whereIn('employee_id', $user->subordinateEmployeeIds())
                    ->count();
            }

            $presentToday = null;
            $reviewToday = null;
            if ($user->canManageAttendance()) {
                $todayAttendance = AttendanceRecord::query()
                    ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                    ->whereDate('work_date', $today);
                $presentToday = (clone $todayAttendance)->whereIn('status', ['present', 'late', 'wfa'])->count();
                $reviewToday = (clone $todayAttendance)->where('needs_review', true)->count();
            }

            $managerSummary = [
                'pending_approvals' => $pendingApprovals,
                'present_today' => $presentToday,
                'review_today' => $reviewToday,
                'primary_href' => $user->canApproveTeam() ? '/kehadiran?tab=persetujuan' : '/reimbursement?tab=persetujuan',
            ];
        }

        // --- HR / Branch Admin analytics (strictly NOT queried or sent to Finance / Manager / Employee) ---
        $hrAnalytics = null;
        if ($canHr) {
            $empQuery = Employee::query()->where('is_active', true);
            $branchQuery = Branch::query()->where('is_active', true);

            if ($allowedBranchIds !== null) {
                $empQuery->whereIn('branch_id', $allowedBranchIds);
                $branchQuery->whereIn('id', $allowedBranchIds);
            }

            $totalEmployees = (clone $empQuery)->count();
            $totalBranches = (clone $branchQuery)->count();
            $expiringContracts = (clone $empQuery)
                ->whereNotNull('contract_end_date')
                ->whereBetween('contract_end_date', [$today, Carbon::parse($today)->addDays(60)->toDateString()])
                ->count();
            $missingPin = (clone $empQuery)->whereNull('fingerprint_pin')->count();

            $byBranch = Branch::query()
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('id', $allowedBranchIds))
                ->withCount(['employees as active_employees_count' => fn ($q) => $q->where('is_active', true)])
                ->orderByDesc('is_head_office')
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'city', 'timezone', 'geofence_radius_m', 'is_head_office', 'is_active']);

            $byDepartment = Department::query()
                ->withCount(['employees as active_employees_count' => function ($q) use ($allowedBranchIds): void {
                    $q->where('is_active', true);
                    if ($allowedBranchIds !== null) {
                        $q->whereIn('branch_id', $allowedBranchIds);
                    }
                }])
                ->orderByDesc('active_employees_count')
                ->get(['id', 'code', 'name']);

            $byStatus = (clone $empQuery)
                ->select('employment_status', DB::raw('COUNT(*)::int AS total'))
                ->groupBy('employment_status')
                ->pluck('total', 'employment_status');

            $hrAnalytics = [
                'stats' => [
                    'total_employees' => $totalEmployees,
                    'total_branches' => $totalBranches,
                    'expiring_contracts' => $expiringContracts,
                    'missing_pin' => $missingPin,
                ],
                'byBranch' => $byBranch,
                'byDepartment' => $byDepartment,
                'byStatus' => $byStatus,
            ];
        }

        // --- Payroll & Finance analytics (strictly NOT queried or sent to HR / Branch Admin / Manager / Employee) ---
        $financeAnalytics = null;
        if ($canFinance) {
            $companyId = (int) ($employee?->company_id ?? Company::query()->value('id'));
            $latestRun = PayrollRun::query()
                ->where('company_id', $companyId)
                ->withCount('items')
                ->withSum('items', 'take_home_pay')
                ->orderByDesc('period_key')
                ->orderByDesc('id')
                ->first();

            $reimbPending = Reimbursement::query()->whereIn('status', ['pending_manager', 'pending_finance']);
            $reimbApproved = Reimbursement::query()->where('status', 'approved');
            $loansPending = EmployeeLoan::query()->where('status', 'pending');
            $loansActive = EmployeeLoan::query()->where('status', 'active');

            $financeAnalytics = [
                'latest_run' => $latestRun !== null ? [
                    'public_id' => $latestRun->public_id,
                    'period_key' => $latestRun->period_key,
                    'label' => $latestRun->label,
                    'status' => $latestRun->status,
                    'pay_date' => $latestRun->pay_date->toDateString(),
                    'items_count' => (int) ($latestRun->items_count ?? 0),
                    'total_thp' => (int) ($latestRun->items_sum_take_home_pay ?? 0),
                ] : null,
                'reimbursement_pending_count' => (clone $reimbPending)->count(),
                'reimbursement_pending_amount' => (int) (clone $reimbPending)->sum(DB::raw('COALESCE(approved_amount, amount)')),
                'reimbursement_approved_count' => (clone $reimbApproved)->count(),
                'reimbursement_approved_amount' => (int) (clone $reimbApproved)->sum(DB::raw('COALESCE(approved_amount, amount)')),
                'loans_pending_count' => (clone $loansPending)->count(),
                'loans_active_count' => (clone $loansActive)->count(),
                'loans_remaining_total' => (int) (clone $loansActive)->sum('remaining_amount'),
            ];
        }

        // --- Statutory caps (relevant for HR & Finance) ---
        $statutoryCaps = null;
        if ($canHr || $canFinance) {
            $bpjsJp = StatutoryRate::query()
                ->where('rate_type', 'bpjs_jp_cap')
                ->where('effective_from', '<=', $today)
                ->orderByDesc('effective_from')
                ->first();

            $bpjsKes = StatutoryRate::query()
                ->where('rate_type', 'bpjs_kes_cap')
                ->where('effective_from', '<=', $today)
                ->orderByDesc('effective_from')
                ->first();

            $statutoryCaps = [
                'bpjs_kes_cap' => $bpjsKes?->payload['wage_cap'] ?? null,
                'bpjs_jp_cap' => $bpjsJp?->payload['wage_cap'] ?? null,
                'bpjs_jp_ref' => $bpjsJp?->reference_doc,
            ];
        }

        // --- Audit logs (strictly Super Admin) ---
        $recentLogs = $canAudit
            ? AuditLog::query()->with('actor:id,name')->latest('id')->limit(6)->get()->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'action' => $log->action,
                'entity_type' => $log->entity_type,
                'actor_name' => $log->actor?->name ?? 'Sistem',
                'created_at' => $log->created_at?->toISOString(),
            ])->all()
            : null;

        return Inertia::render('dashboard', [
            'myToday' => $myToday,
            'ess' => $ess,
            'managerSummary' => $managerSummary,
            'hrAnalytics' => $hrAnalytics,
            'financeAnalytics' => $financeAnalytics,
            'statutoryCaps' => $statutoryCaps,
            'recentLogs' => $recentLogs,
        ]);
    }
}
