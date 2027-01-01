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
use App\Services\PayrollCalculatorService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __construct(
        private readonly LeaveService $leaveService,
        private readonly PayrollCalculatorService $payrollCalculator,
    ) {}

    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $user->loadMissing(['roles:id,slug,name', 'branchScopes:id,code,name', 'employee.branch:id,code,name,timezone']);

        $defaultTz = (string) config('hris.default_timezone', 'Asia/Jakarta');
        $employee = $user->employee;
        $displayTz = $employee?->branch?->timezone ?? $defaultTz;
        $nowDisplay = Carbon::now($displayTz)->locale('id');
        $today = Carbon::now($defaultTz)->toDateString();
        $canHr = $user->canManageEmployees();
        $canFinance = $user->canViewCompensation();
        $canAudit = $user->canViewAuditLogs();
        $companyIdForPolicy = (int) ($employee?->company_id ?? Company::query()->value('id'));
        $canApprovePayroll = $this->payrollCalculator->canUserApprovePayroll($user, $companyIdForPolicy);
        $allowedBranchIds = $user->accessibleBranchIds();

        $monthNameShort = $nowDisplay->locale('id')->translatedFormat('M');
        $monthNameFull = $nowDisplay->locale('id')->translatedFormat('F');
        $currentMonth = (int) $nowDisplay->month;
        $currentDay = (int) $nowDisplay->day;
        $displayToday = $nowDisplay->copy()->startOfDay();

        // --- Company holidays (visible to ALL authenticated users, including pure admins) ---
        $upcomingHolidays = Holiday::query()
            ->where('company_id', $companyIdForPolicy)
            ->when($employee !== null, function ($q) use ($employee): void {
                $q->where(function ($inner) use ($employee): void {
                    $inner->whereNull('branch_id')->orWhere('branch_id', $employee->branch_id);
                });
            })
            ->whereDate('holiday_date', '>=', $today)
            ->orderBy('holiday_date')
            ->limit(5)
            ->get()
            ->map(fn (Holiday $h) => [
                'id' => $h->id,
                'name' => $h->name,
                'date' => $h->holiday_date->toDateString(),
                'is_joint_leave' => (bool) $h->is_joint_leave,
            ])
            ->all();

        // --- Personal ESS summary (for any user linked to an employee profile) ---
        $myToday = null;
        $ess = null;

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
                ->select('payroll_items.*')
                ->join('payroll_runs', 'payroll_runs.id', '=', 'payroll_items.payroll_run_id')
                ->with('payrollRun:id,public_id,period_key,label,pay_date,status')
                ->where('payroll_items.employee_id', $employee->id)
                ->whereIn('payroll_runs.status', ['finalized', 'paid'])
                ->orderByDesc('payroll_runs.pay_date')
                ->orderByDesc('payroll_runs.period_key')
                ->orderByRaw("CASE WHEN payroll_runs.run_type = 'regular' THEN 0 ELSE 1 END")
                ->orderByDesc('payroll_items.id')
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

            $pendingPrimaryHref = $pendingLeaves > 0
                ? '/kehadiran?tab=cuti'
                : ($pendingOvertimes > 0
                    ? '/kehadiran?tab=lembur'
                    : ($pendingReimb > 0
                        ? '/reimbursement?tab=klaim'
                        : ($pendingLoans > 0 ? '/payroll?tab=kasbon' : '/kehadiran?tab=cuti')));

            $ess = [
                'annual_leave_remaining' => $annualRemaining,
                'month_attended' => (int) ($monthRecs?->attended ?? 0),
                'month_late' => (int) ($monthRecs?->late ?? 0),
                'month_wfa' => (int) ($monthRecs?->wfa ?? 0),
                'my_pending_count' => $pendingLeaves + $pendingOvertimes + $pendingReimb + $pendingLoans,
                'my_pending_href' => $pendingPrimaryHref,
                'my_pending_breakdown' => array_values(array_filter([
                    $pendingLeaves > 0 ? "{$pendingLeaves} cuti" : null,
                    $pendingOvertimes > 0 ? "{$pendingOvertimes} lembur" : null,
                    $pendingReimb > 0 ? "{$pendingReimb} klaim" : null,
                    $pendingLoans > 0 ? "{$pendingLoans} kasbon" : null,
                ])),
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

        // --- Manager / Approver / Payroll Reviewer queue summary (impacts all non-employee roles!) ---
        $managerSummary = null;
        if ($user->canApproveTeam() || $user->canManageReimbursements() || $canApprovePayroll || $canFinance) {
            $breakdown = [];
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
                $leaveCnt = $leaveQ->count();
                $otCnt = $otQ->count();
                if ($leaveCnt > 0) {
                    $breakdown[] = ['key' => 'leave', 'label' => 'cuti', 'count' => $leaveCnt, 'href' => '/kehadiran?tab=persetujuan'];
                    $pendingApprovals += $leaveCnt;
                }
                if ($otCnt > 0) {
                    $breakdown[] = ['key' => 'overtime', 'label' => 'lembur', 'count' => $otCnt, 'href' => '/kehadiran?tab=persetujuan'];
                    $pendingApprovals += $otCnt;
                }
            }

            $reimbCnt = 0;
            if ($user->canManageReimbursements()) {
                $reimbQ = Reimbursement::query()->whereIn('status', ['pending_manager', 'pending_finance']);
                if ($excludeEmployeeId !== null) {
                    $reimbQ->where('employee_id', '!=', $excludeEmployeeId);
                }
                $reimbCnt = $reimbQ->count();
            } elseif ($employee !== null && $employee->subordinates()->exists()) {
                $reimbCnt = Reimbursement::query()
                    ->where('status', 'pending_manager')
                    ->whereIn('employee_id', $user->subordinateEmployeeIds())
                    ->count();
            }
            if ($reimbCnt > 0) {
                $breakdown[] = ['key' => 'reimbursement', 'label' => 'reimburse', 'count' => $reimbCnt, 'href' => '/reimbursement?tab=persetujuan'];
                $pendingApprovals += $reimbCnt;
            }

            if ($canFinance) {
                $loanCnt = EmployeeLoan::query()->where('status', 'pending')->count();
                if ($loanCnt > 0) {
                    $breakdown[] = ['key' => 'loan', 'label' => 'kasbon', 'count' => $loanCnt, 'href' => '/payroll?tab=kelola_kasbon'];
                    $pendingApprovals += $loanCnt;
                }
            }

            if ($canApprovePayroll) {
                $payrollReviewCnt = PayrollRun::query()
                    ->where('company_id', $companyIdForPolicy)
                    ->where('status', 'review')
                    ->count();
                if ($payrollReviewCnt > 0) {
                    $breakdown[] = ['key' => 'payroll', 'label' => 'payroll', 'count' => $payrollReviewCnt, 'href' => '/payroll?tab=proses'];
                    $pendingApprovals += $payrollReviewCnt;
                }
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

            $primaryHref = $breakdown[0]['href']
                ?? ($user->canApproveTeam()
                    ? '/kehadiran?tab=persetujuan'
                    : ($canApprovePayroll || $canFinance ? '/payroll?tab=proses' : '/reimbursement?tab=persetujuan'));

            $managerSummary = [
                'pending_approvals' => $pendingApprovals,
                'breakdown' => $breakdown,
                'present_today' => $presentToday,
                'review_today' => $reviewToday,
                'primary_href' => $primaryHref,
            ];
        }

        // --- Daily Feeds (Who's Off Today, Birthdays & Work Anniversaries) ---
        // Strictly privacy-safe: NO medical/leave reason, NO birth year or age sent to clients.
        $dailyFeeds = [
            'month_label' => $monthNameFull,
            'off_today' => [],
            'off_today_total' => 0,
            'birthdays' => [],
            'anniversaries' => [],
        ];

        if ($allowedBranchIds === null || $allowedBranchIds !== []) {
            $offTodayBase = LeaveRequest::query()
                ->with([
                    'leaveType:id,name,code',
                    'employee:id,public_id,full_name,branch_id,department_id,user_id',
                    'employee.branch:id,code',
                    'employee.department:id,name',
                    'employee.user:id,avatar_attachment_id',
                    'employee.user.avatar:id,public_id',
                ])
                ->where('status', 'approved')
                ->whereDate('start_date', '<=', $today)
                ->whereDate('end_date', '>=', $today)
                ->whereHas('employee', function ($q) use ($companyIdForPolicy, $allowedBranchIds): void {
                    $q->where('company_id', $companyIdForPolicy)
                        ->where('is_active', true)
                        ->when($allowedBranchIds !== null, fn ($inner) => $inner->whereIn('branch_id', $allowedBranchIds));
                });

            $dailyFeeds['off_today_total'] = (clone $offTodayBase)->count();
            $dailyFeeds['off_today'] = (clone $offTodayBase)
                ->orderBy('end_date')
                ->limit(12)
                ->get()
                ->map(fn (LeaveRequest $lr) => [
                    'public_id' => $lr->employee?->public_id,
                    'full_name' => $lr->employee?->full_name ?? '-',
                    'avatar_url' => $lr->employee?->user?->avatarUrl(),
                    'department_name' => $lr->employee?->department?->name,
                    'branch_code' => $lr->employee?->branch?->code,
                    'leave_type_name' => $lr->leaveType?->name ?? 'Cuti / Izin',
                    'end_date' => $lr->end_date->toDateString(),
                ])
                ->all();

            $birthdayRows = Employee::query()
                ->with([
                    'branch:id,code',
                    'department:id,name',
                    'user:id,avatar_attachment_id',
                    'user.avatar:id,public_id',
                ])
                ->where('company_id', $companyIdForPolicy)
                ->where('is_active', true)
                ->whereNotNull('birth_date')
                ->whereMonth('birth_date', $currentMonth)
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                ->get(['id', 'public_id', 'full_name', 'birth_date', 'branch_id', 'department_id', 'user_id']);

            $dailyFeeds['birthdays'] = $birthdayRows
                ->map(function (Employee $emp) use ($currentDay, $monthNameShort): array {
                    $day = (int) $emp->birth_date->day;

                    return [
                        'public_id' => $emp->public_id,
                        'full_name' => $emp->full_name,
                        'avatar_url' => $emp->user?->avatarUrl(),
                        'department_name' => $emp->department?->name,
                        'branch_code' => $emp->branch?->code,
                        'day' => $day,
                        'date_label' => "{$day} {$monthNameShort}",
                        'is_today' => $day === $currentDay,
                    ];
                })
                ->sortBy([
                    ['is_today', 'desc'],
                    ['day', 'asc'],
                    ['full_name', 'asc'],
                ])
                ->take(10)
                ->values()
                ->all();

            $annivRows = Employee::query()
                ->with([
                    'branch:id,code',
                    'department:id,name',
                    'user:id,avatar_attachment_id',
                    'user.avatar:id,public_id',
                ])
                ->where('company_id', $companyIdForPolicy)
                ->where('is_active', true)
                ->whereNotNull('join_date')
                ->whereMonth('join_date', $currentMonth)
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                ->get(['id', 'public_id', 'full_name', 'join_date', 'branch_id', 'department_id', 'user_id']);

            $dailyFeeds['anniversaries'] = $annivRows
                ->map(function (Employee $emp) use ($displayToday, $currentDay, $monthNameShort): ?array {
                    $years = (int) $displayToday->year - (int) $emp->join_date->year;
                    if ($years < 1) {
                        return null;
                    }
                    $day = (int) $emp->join_date->day;

                    return [
                        'public_id' => $emp->public_id,
                        'full_name' => $emp->full_name,
                        'avatar_url' => $emp->user?->avatarUrl(),
                        'department_name' => $emp->department?->name,
                        'branch_code' => $emp->branch?->code,
                        'day' => $day,
                        'years' => $years,
                        'date_label' => "{$day} {$monthNameShort}",
                        'is_today' => $day === $currentDay,
                    ];
                })
                ->filter()
                ->sortBy([
                    ['is_today', 'desc'],
                    ['day', 'asc'],
                    ['full_name', 'asc'],
                ])
                ->take(10)
                ->values()
                ->all();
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
            $expiringEnd = Carbon::parse($today)->addDays(60)->toDateString();
            $expiringBase = (clone $empQuery)
                ->whereNotNull('contract_end_date')
                ->whereBetween('contract_end_date', [$today, $expiringEnd]);
            $expiringContracts = (clone $expiringBase)->count();
            $pkwtExpiringCount = (clone $expiringBase)->where('employment_status', 'pkwt')->count();
            $probationExpiringCount = (clone $expiringBase)->where('employment_status', 'probation')->count();
            $internExpiringCount = (clone $expiringBase)->where('employment_status', 'intern')->count();
            $missingPin = (clone $empQuery)->whereNull('fingerprint_pin')->count();

            $expiringList = (clone $expiringBase)
                ->with([
                    'branch:id,code',
                    'department:id,name',
                    'user:id,avatar_attachment_id',
                    'user.avatar:id,public_id',
                ])
                ->orderBy('contract_end_date')
                ->limit(6)
                ->get(['id', 'public_id', 'full_name', 'employment_status', 'contract_end_date', 'branch_id', 'department_id', 'user_id'])
                ->map(function (Employee $emp) use ($today): array {
                    $daysLeft = max(0, (int) Carbon::parse($today)->diffInDays($emp->contract_end_date, false));

                    return [
                        'public_id' => $emp->public_id,
                        'full_name' => $emp->full_name,
                        'avatar_url' => $emp->user?->avatarUrl(),
                        'employment_status' => $emp->employment_status,
                        'contract_end_date' => $emp->contract_end_date->toDateString(),
                        'days_left' => $daysLeft,
                        'department_name' => $emp->department?->name,
                        'branch_code' => $emp->branch?->code,
                    ];
                })
                ->all();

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

            // Tenure (Length of Service) & Demographics (HR-only aggregates)
            $tenureBuckets = [
                'lt_1' => 0,
                '1_to_3' => 0,
                '3_to_5' => 0,
                'gt_5' => 0,
            ];
            $genderBuckets = [
                'male' => 0,
                'female' => 0,
                'unknown' => 0,
            ];
            $ageBuckets = [
                'lt_25' => 0,
                '25_34' => 0,
                '35_44' => 0,
                'gte_45' => 0,
                'unknown' => 0,
            ];
            $degreeRank = [
                's3' => 10,
                's2' => 9,
                's1' => 8,
                'd4' => 7,
                'd3' => 6,
                'd2' => 5,
                'd1' => 4,
                'sma' => 3,
                'smp' => 2,
                'sd' => 1,
                'other' => 0,
            ];
            $educationCounts = [];

            $demoRows = (clone $empQuery)
                ->with('educations:id,employee_id,degree')
                ->get(['id', 'join_date', 'gender', 'birth_date']);

            $refDate = Carbon::parse($today);
            foreach ($demoRows as $empRow) {
                // Tenure
                if ($empRow->join_date !== null) {
                    $years = $empRow->join_date->diffInMonths($refDate) / 12;
                    if ($years < 1) {
                        $tenureBuckets['lt_1']++;
                    } elseif ($years < 3) {
                        $tenureBuckets['1_to_3']++;
                    } elseif ($years < 5) {
                        $tenureBuckets['3_to_5']++;
                    } else {
                        $tenureBuckets['gt_5']++;
                    }
                }

                // Gender
                if ($empRow->gender === 'male') {
                    $genderBuckets['male']++;
                } elseif ($empRow->gender === 'female') {
                    $genderBuckets['female']++;
                } else {
                    $genderBuckets['unknown']++;
                }

                // Age bucket (aggregate only)
                if ($empRow->birth_date !== null) {
                    $age = (int) $empRow->birth_date->diffInYears($refDate);
                    if ($age < 25) {
                        $ageBuckets['lt_25']++;
                    } elseif ($age <= 34) {
                        $ageBuckets['25_34']++;
                    } elseif ($age <= 44) {
                        $ageBuckets['35_44']++;
                    } else {
                        $ageBuckets['gte_45']++;
                    }
                } else {
                    $ageBuckets['unknown']++;
                }

                // Highest education degree
                $bestDegree = 'unknown';
                $bestRank = -1;
                foreach ($empRow->educations as $edu) {
                    $deg = strtolower((string) $edu->degree);
                    $rank = $degreeRank[$deg] ?? 0;
                    if ($rank > $bestRank) {
                        $bestRank = $rank;
                        $bestDegree = isset($degreeRank[$deg]) ? $deg : 'other';
                    }
                }
                $educationCounts[$bestDegree] = ($educationCounts[$bestDegree] ?? 0) + 1;
            }

            arsort($educationCounts);
            $byEducation = collect($educationCounts)
                ->map(fn (int $count, string $degree) => ['key' => $degree, 'count' => $count])
                ->values()
                ->all();

            $hrAnalytics = [
                'stats' => [
                    'total_employees' => $totalEmployees,
                    'total_branches' => $totalBranches,
                    'expiring_contracts' => $expiringContracts,
                    'pkwt_expiring_count' => $pkwtExpiringCount,
                    'probation_expiring_count' => $probationExpiringCount,
                    'intern_expiring_count' => $internExpiringCount,
                    'missing_pin' => $missingPin,
                ],
                'expiring_list' => $expiringList,
                'byBranch' => $byBranch,
                'byDepartment' => $byDepartment,
                'byStatus' => $byStatus,
                'byTenure' => [
                    ['key' => 'lt_1', 'label' => '< 1 tahun', 'count' => $tenureBuckets['lt_1']],
                    ['key' => '1_to_3', 'label' => '1–3 tahun', 'count' => $tenureBuckets['1_to_3']],
                    ['key' => '3_to_5', 'label' => '3–5 tahun', 'count' => $tenureBuckets['3_to_5']],
                    ['key' => 'gt_5', 'label' => '> 5 tahun', 'count' => $tenureBuckets['gt_5']],
                ],
                'byGender' => [
                    ['key' => 'male', 'label' => 'Laki-laki', 'count' => $genderBuckets['male']],
                    ['key' => 'female', 'label' => 'Perempuan', 'count' => $genderBuckets['female']],
                    ['key' => 'unknown', 'label' => 'Belum diisi', 'count' => $genderBuckets['unknown']],
                ],
                'byAge' => [
                    ['key' => 'lt_25', 'label' => '< 25 thn', 'count' => $ageBuckets['lt_25']],
                    ['key' => '25_34', 'label' => '25–34 thn', 'count' => $ageBuckets['25_34']],
                    ['key' => '35_44', 'label' => '35–44 thn', 'count' => $ageBuckets['35_44']],
                    ['key' => 'gte_45', 'label' => '≥ 45 thn', 'count' => $ageBuckets['gte_45']],
                    ['key' => 'unknown', 'label' => 'Belum diisi', 'count' => $ageBuckets['unknown']],
                ],
                'byEducation' => $byEducation,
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
                ->orderByRaw("CASE WHEN run_type = 'regular' THEN 0 ELSE 1 END")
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
                'effective_year' => (int) ($bpjsJp?->effective_from?->year ?? $bpjsKes?->effective_from?->year ?? $nowDisplay->year),
                'bpjs_kes_cap' => $bpjsKes?->payload['wage_cap'] ?? null,
                'bpjs_kes_company_rate' => isset($bpjsKes?->payload['company_rate']) ? (float) $bpjsKes->payload['company_rate'] : 0.04,
                'bpjs_kes_employee_rate' => isset($bpjsKes?->payload['employee_rate']) ? (float) $bpjsKes->payload['employee_rate'] : 0.01,
                'bpjs_jp_cap' => $bpjsJp?->payload['wage_cap'] ?? null,
                'bpjs_jp_company_rate' => isset($bpjsJp?->payload['company_rate']) ? (float) $bpjsJp->payload['company_rate'] : 0.02,
                'bpjs_jp_employee_rate' => isset($bpjsJp?->payload['employee_rate']) ? (float) $bpjsJp->payload['employee_rate'] : 0.01,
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

        $hour = (int) $nowDisplay->hour;
        $greeting = match (true) {
            $hour >= 4 && $hour < 11 => 'Selamat pagi',
            $hour >= 11 && $hour < 15 => 'Selamat siang',
            $hour >= 15 && $hour < 18 => 'Selamat sore',
            default => 'Selamat malam',
        };

        return Inertia::render('dashboard', [
            'greeting' => $greeting,
            'todayLabel' => $nowDisplay->translatedFormat('l, j F Y'),
            'myToday' => $myToday,
            'ess' => $ess,
            'upcomingHolidays' => $upcomingHolidays,
            'dailyFeeds' => $dailyFeeds,
            'managerSummary' => $managerSummary,
            'hrAnalytics' => $hrAnalytics,
            'financeAnalytics' => $financeAnalytics,
            'statutoryCaps' => $statutoryCaps,
            'recentLogs' => $recentLogs,
        ]);
    }
}
