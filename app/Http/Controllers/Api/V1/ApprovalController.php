<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\LeaveRequest;
use App\Models\OvertimeRequest;
use App\Models\Reimbursement;
use App\Models\User;
use App\Services\LeaveService;
use App\Services\OvertimeService;
use App\Services\ReimbursementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;

class ApprovalController extends Controller
{
    public function __construct(
        private readonly LeaveService $leaveService,
        private readonly OvertimeService $overtimeService,
        private readonly ReimbursementService $reimbursementService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $user->loadMissing(['roles', 'branchScopes', 'employee']);

        $canManageAttendance = $user->canManageAttendance();
        $canManageReimburse = $user->canManageReimbursements();
        $subIds = $user->subordinateEmployeeIds();
        $allowedBranchIds = $user->accessibleBranchIds();
        $ttl = (int) config('hris.signed_url_ttl_minutes', 15);

        $leaves = collect();
        $overtimes = collect();
        if ($canManageAttendance || count($subIds) > 0) {
            $lq = LeaveRequest::query()
                ->with(['employee:id,nip,full_name,branch_id', 'employee.branch:id,code', 'leaveType:id,name', 'attachment:id,public_id'])
                ->whereIn('status', ['pending_manager', 'pending_hr'])
                ->orderBy('start_date');

            $oq = OvertimeRequest::query()
                ->with(['employee:id,nip,full_name,branch_id', 'employee.branch:id,code'])
                ->whereIn('status', ['pending_manager', 'pending_hr'])
                ->orderBy('work_date');

            if ($canManageAttendance) {
                if ($allowedBranchIds !== null) {
                    $lq->whereHas('employee', fn ($q) => $q->whereIn('branch_id', $allowedBranchIds));
                    $oq->whereHas('employee', fn ($q) => $q->whereIn('branch_id', $allowedBranchIds));
                }
            } else {
                $lq->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
                $oq->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
            }

            $leaves = $lq->get()->map(fn (LeaveRequest $lr) => [
                'id' => $lr->id,
                'employee_name' => $lr->employee?->full_name,
                'branch_code' => $lr->employee?->branch?->code,
                'leave_type' => $lr->leaveType?->name,
                'start_date' => $lr->start_date->toDateString(),
                'end_date' => $lr->end_date->toDateString(),
                'days_count' => (float) $lr->days_count,
                'reason' => $lr->reason,
                'attachment_url' => $lr->attachment !== null
                    ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $lr->attachment->public_id])
                    : null,
                'status' => $lr->status,
            ])->values();

            $overtimes = $oq->get()->map(fn (OvertimeRequest $ot) => [
                'id' => $ot->id,
                'employee_name' => $ot->employee?->full_name,
                'branch_code' => $ot->employee?->branch?->code,
                'work_date' => $ot->work_date->toDateString(),
                'start_time' => substr((string) $ot->start_time, 0, 5),
                'end_time' => substr((string) $ot->end_time, 0, 5),
                'duration_minutes' => $ot->duration_minutes,
                'reason' => $ot->reason,
                'status' => $ot->status,
            ])->values();
        }

        $reimbursements = collect();
        if ($canManageReimburse || count($subIds) > 0) {
            $rq = Reimbursement::query()
                ->with(['employee:id,nip,full_name,branch_id', 'employee.branch:id,code', 'category:id,name', 'receipt:id,public_id'])
                ->whereIn('status', ['pending_manager', 'pending_finance'])
                ->orderBy('transaction_date');

            if (! $canManageReimburse) {
                $rq->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
            }

            $reimbursements = $rq->get()->map(fn (Reimbursement $c) => [
                'public_id' => $c->public_id,
                'employee_name' => $c->employee?->full_name,
                'branch_code' => $c->employee?->branch?->code,
                'category' => $c->category?->name,
                'merchant' => $c->merchant,
                'transaction_date' => $c->transaction_date->toDateString(),
                'amount' => $c->amount,
                'description' => $c->description,
                'receipt_url' => $c->receipt !== null
                    ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $c->receipt->public_id])
                    : null,
                'status' => $c->status,
            ])->values();
        }

        return response()->json([
            'leaves' => $leaves,
            'overtimes' => $overtimes,
            'reimbursements' => $reimbursements,
        ]);
    }

    public function decideLeave(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approve', 'reject'])],
            'decision_note' => ['nullable', 'string', 'max:500'],
        ]);

        $updated = $this->leaveService->decide($leaveRequest, $request->user(), $data['decision'], $data['decision_note'] ?? null);

        return response()->json([
            'message' => 'Keputusan cuti/izin berhasil disimpan.',
            'status' => $updated->status,
        ]);
    }

    public function decideOvertime(Request $request, OvertimeRequest $overtimeRequest): JsonResponse
    {
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approve', 'reject'])],
            'decision_note' => ['nullable', 'string', 'max:500'],
        ]);

        $updated = $this->overtimeService->decide($overtimeRequest, $request->user(), $data['decision'], $data['decision_note'] ?? null);

        return response()->json([
            'message' => 'Keputusan lembur berhasil disimpan.',
            'status' => $updated->status,
        ]);
    }

    public function decideReimbursement(Request $request, Reimbursement $reimbursement): JsonResponse
    {
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approve', 'reject'])],
            'decision_note' => ['nullable', 'string', 'max:500'],
            'payout_method' => ['nullable', Rule::in(['separate', 'payroll'])],
        ]);

        $updated = $this->reimbursementService->decide(
            $reimbursement,
            $request->user(),
            $data['decision'],
            $data['decision_note'] ?? null,
            $data['payout_method'] ?? null,
        );

        return response()->json([
            'message' => 'Keputusan reimbursement berhasil disimpan.',
            'status' => $updated->status,
        ]);
    }
}
