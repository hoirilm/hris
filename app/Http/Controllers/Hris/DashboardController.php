<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Department;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\OvertimeRequest;
use App\Models\Reimbursement;
use App\Models\StatutoryRate;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        $user = $request->user();
        $allowedBranchIds = $user->accessibleBranchIds();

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
            ->whereBetween('contract_end_date', [now()->toDateString(), now()->addDays(60)->toDateString()])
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

        $bpjsJp = StatutoryRate::query()
            ->where('rate_type', 'bpjs_jp_cap')
            ->where('effective_from', '<=', now()->toDateString())
            ->orderByDesc('effective_from')
            ->first();

        $bpjsKes = StatutoryRate::query()
            ->where('rate_type', 'bpjs_kes_cap')
            ->where('effective_from', '<=', now()->toDateString())
            ->orderByDesc('effective_from')
            ->first();

        $recentLogs = $user->canViewAuditLogs()
            ? AuditLog::query()->with('actor:id,name')->latest('id')->limit(6)->get()->map(fn (AuditLog $log) => [
                'id' => $log->id,
                'action' => $log->action,
                'entity_type' => $log->entity_type,
                'actor_name' => $log->actor?->name ?? 'Sistem',
                'created_at' => $log->created_at?->toISOString(),
            ])->all()
            : [];

        $today = Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->toDateString();
        $todayAttendance = AttendanceRecord::query()
            ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
            ->whereDate('work_date', $today);

        $myToday = null;
        if ($user->employee !== null) {
            $tz = $user->employee->branch?->timezone ?? (string) config('hris.default_timezone', 'Asia/Jakarta');
            $rec = AttendanceRecord::query()
                ->where('employee_id', $user->employee->id)
                ->whereDate('work_date', Carbon::now($tz)->toDateString())
                ->first();
            $myToday = $rec !== null ? [
                'status' => $rec->status,
                'work_mode' => $rec->work_mode,
                'clock_in_at' => $rec->clock_in_at?->copy()->setTimezone($tz)->format('H:i'),
                'clock_out_at' => $rec->clock_out_at?->copy()->setTimezone($tz)->format('H:i'),
                'needs_review' => $rec->needs_review,
            ] : null;
        }

        $pendingApprovals = 0;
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
                $leaveQ->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
                $otQ->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
            }
            $pendingApprovals = $leaveQ->count() + $otQ->count();
        }
        if ($user->canManageReimbursements()) {
            $pendingApprovals += Reimbursement::query()->whereIn('status', ['pending_manager', 'pending_finance'])->count();
        } elseif ($user->employee !== null && $user->employee->subordinates()->exists()) {
            $pendingApprovals += Reimbursement::query()
                ->where('status', 'pending_manager')
                ->whereIn('employee_id', $user->subordinateEmployeeIds())
                ->count();
        }

        return Inertia::render('dashboard', [
            'stats' => [
                'total_employees' => $totalEmployees,
                'total_branches' => $totalBranches,
                'expiring_contracts' => $expiringContracts,
                'missing_pin' => $missingPin,
                'present_today' => (clone $todayAttendance)->whereIn('status', ['present', 'late', 'wfa'])->count(),
                'review_today' => (clone $todayAttendance)->where('needs_review', true)->count(),
                'pending_approvals' => $pendingApprovals,
            ],
            'myToday' => $myToday,
            'byBranch' => $byBranch,
            'byDepartment' => $byDepartment,
            'byStatus' => $byStatus,
            'statutoryCaps' => [
                'bpjs_kes_cap' => $bpjsKes?->payload['wage_cap'] ?? null,
                'bpjs_jp_cap' => $bpjsJp?->payload['wage_cap'] ?? null,
                'bpjs_jp_ref' => $bpjsJp?->reference_doc,
            ],
            'recentLogs' => $recentLogs,
        ]);
    }
}
