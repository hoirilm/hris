<?php

namespace App\Services;

use App\Models\AttendanceRecord;
use App\Models\Company;
use App\Models\EmployeeLoan;
use App\Models\LeaveRequest;
use App\Models\OvertimeRequest;
use App\Models\PayrollRun;
use App\Models\PayrollSetting;
use App\Models\Reimbursement;
use App\Models\User;
use Illuminate\Support\Carbon;

class ActionCounterService
{
    /**
     * Compute pending "need action" counters for the navigation bar,
     * scoped strictly to the authenticated user's role, branch scopes,
     * and direct subordinates — matching each module page's own tab badges.
     *
     * @return array{
     *     kehadiran: int,
     *     reimbursement: int,
     *     payroll: int,
     * }
     */
    public function forUser(User $user): array
    {
        $user->loadMissing(['roles:id,slug,name', 'branchScopes:id,code,name', 'employee:id,public_id,user_id,branch_id,full_name,nip']);

        return [
            'kehadiran' => $this->kehadiranCount($user),
            'reimbursement' => $this->reimbursementCount($user),
            'payroll' => $this->payrollCount($user),
        ];
    }

    private function kehadiranCount(User $user): int
    {
        $count = 0;
        $canManageAttendance = $user->canManageAttendance();
        $canApproveTeam = $user->canApproveTeam();
        $allowedBranchIds = $user->accessibleBranchIds();

        if ($canApproveTeam) {
            $leaveQuery = LeaveRequest::query()->whereIn('status', ['pending_manager', 'pending_hr']);
            $overtimeQuery = OvertimeRequest::query()->whereIn('status', ['pending_manager', 'pending_hr']);

            if ($canManageAttendance) {
                if ($allowedBranchIds !== null) {
                    $leaveQuery->whereHas('employee', fn ($q) => $q->whereIn('branch_id', $allowedBranchIds));
                    $overtimeQuery->whereHas('employee', fn ($q) => $q->whereIn('branch_id', $allowedBranchIds));
                }
            } else {
                $subIds = $user->subordinateEmployeeIds();
                if ($subIds === []) {
                    $leaveQuery->whereRaw('1 = 0');
                    $overtimeQuery->whereRaw('1 = 0');
                } else {
                    $leaveQuery->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
                    $overtimeQuery->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
                }
            }

            if (! $user->hasRole('super_admin') && $user->employee !== null) {
                $leaveQuery->where('employee_id', '!=', $user->employee->id);
                $overtimeQuery->where('employee_id', '!=', $user->employee->id);
            }

            $count += $leaveQuery->count() + $overtimeQuery->count();
        }

        if ($canManageAttendance) {
            $tz = (string) config('hris.default_timezone', 'Asia/Jakarta');
            $today = Carbon::now($tz)->toDateString();

            $count += AttendanceRecord::query()
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                ->whereDate('work_date', $today)
                ->where('needs_review', true)
                ->count();
        }

        return $count;
    }

    private function reimbursementCount(User $user): int
    {
        $employee = $user->employee;
        $isFinance = $user->canManageReimbursements();
        $canApprove = $isFinance || $user->hasRole('manager') || ($employee !== null && $employee->subordinates()->exists());

        $count = 0;

        if ($canApprove) {
            $q = Reimbursement::query()->whereIn('status', ['pending_manager', 'pending_finance']);

            if (! $isFinance) {
                $subIds = $user->subordinateEmployeeIds();
                if ($subIds === []) {
                    $q->whereRaw('1 = 0');
                } else {
                    $q->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
                }
            }

            if (! $user->hasRole('super_admin') && $employee !== null) {
                $q->where('employee_id', '!=', $employee->id);
            }

            $count += $q->count();
        }

        if ($isFinance) {
            $count += Reimbursement::query()->where('status', 'approved')->count();
        }

        return $count;
    }

    private function payrollCount(User $user): int
    {
        $count = 0;

        if ($user->canViewCompensation()) {
            $count += EmployeeLoan::query()->where('status', 'pending')->count();
        }

        if ($user->canApprovePayroll()) {
            $canApprove = true;
            if (! $user->hasRole('super_admin')) {
                $companyId = (int) Company::query()->value('id');
                $cfg = PayrollSetting::query()
                    ->where('company_id', $companyId)
                    ->whereNull('branch_id')
                    ->value('late_penalty_config');
                $mode = is_array($cfg) ? (string) ($cfg['payroll_approver_mode'] ?? 'hr_or_director') : 'hr_or_director';
                $canApprove = $mode !== 'director_only';
            }

            if ($canApprove) {
                $count += PayrollRun::query()->where('status', 'review')->count();
            }
        }

        return $count;
    }
}
