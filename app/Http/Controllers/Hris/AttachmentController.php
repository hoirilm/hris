<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\Attachment;
use App\Models\AttendanceImport;
use App\Models\AttendanceRecord;
use App\Models\CompanyFile;
use App\Models\EmployeeDocument;
use App\Models\EmployeeOnboardingItem;
use App\Models\EmployeeReprimand;
use App\Models\LeaveRequest;
use App\Models\OvertimeRequest;
use App\Models\Reimbursement;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AttachmentController extends Controller
{
    public function show(Request $request, Attachment $attachment): StreamedResponse
    {
        $user = $request->user();
        $allowed = false;
        $branchIds = $user->accessibleBranchIds();

        $doc = EmployeeDocument::query()->with('employee:id,branch_id,user_id')->where('attachment_id', $attachment->id)->first();
        if ($doc && $doc->employee) {
            $isSelf = $user->employee?->id === $doc->employee->id;
            $allowed = $isSelf || ($user->canManageEmployees() && ($branchIds === null || in_array((int) $doc->employee->branch_id, $branchIds, true)));
        } elseif (($attRecord = AttendanceRecord::query()
            ->with('employee:id,branch_id,user_id,manager_id')
            ->where(fn ($q) => $q->where('clock_in_selfie_id', $attachment->id)->orWhere('clock_out_selfie_id', $attachment->id))
            ->first()) && $attRecord->employee) {
            $emp = $attRecord->employee;
            $isSelf = $user->employee?->id === $emp->id;
            $isManager = $user->employee !== null && (int) $emp->manager_id === (int) $user->employee->id;
            $allowed = $isSelf || $isManager || ($user->canManageAttendance() && ($branchIds === null || in_array((int) $emp->branch_id, $branchIds, true)));
        } elseif (($leave = LeaveRequest::query()
            ->with('employee:id,branch_id,user_id,manager_id')
            ->where('attachment_id', $attachment->id)
            ->first()) && $leave->employee) {
            $emp = $leave->employee;
            $isSelf = $user->employee?->id === $emp->id;
            $isDelegate = $user->employee !== null && (int) $leave->delegate_employee_id === (int) $user->employee->id;
            $isManager = $user->employee !== null && (int) $emp->manager_id === (int) $user->employee->id;
            $allowed = $isSelf || $isDelegate || $isManager || ($user->canManageAttendance() && ($branchIds === null || in_array((int) $emp->branch_id, $branchIds, true)));
        } elseif (($overtime = OvertimeRequest::query()
            ->with('employee:id,branch_id,user_id,manager_id')
            ->where('attachment_id', $attachment->id)
            ->first()) && $overtime->employee) {
            $emp = $overtime->employee;
            $isSelf = $user->employee?->id === $emp->id;
            $isManager = $user->employee !== null && (int) $emp->manager_id === (int) $user->employee->id;
            $allowed = $isSelf || $isManager || ($user->canManageAttendance() && ($branchIds === null || in_array((int) $emp->branch_id, $branchIds, true)));
        } elseif (($claim = Reimbursement::query()
            ->with('employee:id,branch_id,user_id,manager_id')
            ->where(fn ($q) => $q->where('receipt_id', $attachment->id)->orWhere('payment_proof_id', $attachment->id))
            ->first()) && $claim->employee) {
            $emp = $claim->employee;
            $isSelf = $user->employee?->id === $emp->id;
            $isManager = $user->employee !== null && (int) $emp->manager_id === (int) $user->employee->id;
            $allowed = $isSelf || $isManager || $user->canManageReimbursements();
        } elseif ($avatarOwner = User::query()->with('employee:id,user_id,branch_id,manager_id')->where('avatar_attachment_id', $attachment->id)->first()) {
            $emp = $avatarOwner->employee;
            $isSelf = (int) $user->id === (int) $avatarOwner->id;
            $isManager = $emp !== null && $user->employee !== null && (int) $emp->manager_id === (int) $user->employee->id;
            $sameBranchOrScope = $emp !== null && ($branchIds === null || in_array((int) $emp->branch_id, $branchIds, true));
            $allowed = $isSelf || $isManager || $sameBranchOrScope || $user->hasRole(['super_admin', 'hr_admin', 'branch_admin', 'payroll_finance']);
        } elseif ($companyFile = CompanyFile::query()->where('attachment_id', $attachment->id)->first()) {
            $emp = $user->employee;
            $inScope = $companyFile->target_scope === 'all'
                || ($emp !== null && $companyFile->target_scope === 'branch' && (int) $emp->branch_id === (int) $companyFile->target_branch_id)
                || ($emp !== null && $companyFile->target_scope === 'department' && (int) $emp->department_id === (int) $companyFile->target_department_id);
            $allowed = $user->canManageSettings() || ($companyFile->is_active && $inScope);
        } elseif ($announcement = Announcement::query()->where('attachment_id', $attachment->id)->first()) {
            $emp = $user->employee;
            $inScope = $announcement->target_scope === 'all'
                || ($emp !== null && $announcement->target_scope === 'branch' && (int) $emp->branch_id === (int) $announcement->target_branch_id)
                || ($emp !== null && $announcement->target_scope === 'department' && (int) $emp->department_id === (int) $announcement->target_department_id);
            $allowed = $user->canManageSettings() || $inScope;
        } elseif (($reprimand = EmployeeReprimand::query()->with('employee:id,branch_id,user_id,manager_id')->where('attachment_id', $attachment->id)->first()) && $reprimand->employee) {
            $emp = $reprimand->employee;
            $isSelf = $user->employee?->id === $emp->id;
            $isManager = $user->employee !== null && (int) $emp->manager_id === (int) $user->employee->id;
            $allowed = $isSelf || $isManager || $user->canManageSettings();
        } elseif (($onboardingItem = EmployeeOnboardingItem::query()->with('employee:id,branch_id,user_id,manager_id')->where('proof_attachment_id', $attachment->id)->first()) && $onboardingItem->employee) {
            $emp = $onboardingItem->employee;
            $isSelf = $user->employee?->id === $emp->id;
            $isManager = $user->employee !== null && (int) $emp->manager_id === (int) $user->employee->id;
            $allowed = $isSelf || $isManager || $user->canManageSettings();
        } elseif ($import = AttendanceImport::query()->where('attachment_id', $attachment->id)->first()) {
            $allowed = $user->canManageAttendance() && ($branchIds === null || in_array((int) $import->branch_id, $branchIds, true));
        } elseif ($user->hasRole(['super_admin', 'hr_admin', 'payroll_finance'])) {
            $allowed = true;
        }

        abort_unless($allowed, 403, 'Anda tidak diizinkan mengakses file ini.');

        $disk = Storage::disk($attachment->disk);
        abort_unless($disk->exists($attachment->storage_path), 404);

        $inline = $request->boolean('inline') && (
            str_starts_with($attachment->mime_type, 'image/')
            || $attachment->mime_type === 'application/pdf'
        );
        if ($inline) {
            return $disk->response($attachment->storage_path, $attachment->original_name, [
                'Content-Type' => $attachment->mime_type,
                'X-Content-Type-Options' => 'nosniff',
            ]);
        }

        return $disk->download($attachment->storage_path, $attachment->original_name, [
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
