<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AttendanceRecord;
use App\Models\LeaveRequest;
use App\Models\OvertimeRequest;
use App\Models\Reimbursement;
use App\Models\User;
use App\Services\AppNotifier;
use App\Services\AttendanceService;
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
        private readonly AttendanceService $attendanceService,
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
        $excludeEmployeeId = ! $user->hasRole('super_admin') ? $user->employee?->id : null;
        $ttl = (int) config('hris.signed_url_ttl_minutes', 15);
        $defaultTz = (string) config('hris.default_timezone', 'Asia/Jakarta');

        $leaves = collect();
        $overtimes = collect();
        if ($canManageAttendance || count($subIds) > 0) {
            $lq = LeaveRequest::query()
                ->with([
                    'employee:id,nip,full_name,branch_id,manager_id',
                    'employee.branch:id,code,name,timezone',
                    'employee.manager:id,full_name',
                    'leaveType:id,name,requires_attachment',
                    'attachment:id,public_id,mime_type,original_name',
                    'managerApprover:id,name',
                ])
                ->whereIn('status', ['pending_manager', 'pending_hr'])
                ->orderBy('start_date');

            $oq = OvertimeRequest::query()
                ->with([
                    'employee:id,company_id,nip,full_name,branch_id,work_schedule_id,manager_id',
                    'employee.branch:id,code,name,timezone',
                    'employee.manager:id,full_name',
                    'employee.workSchedule',
                    'attachment:id,public_id,mime_type,original_name',
                    'managerApprover:id,name',
                ])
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

            if ($excludeEmployeeId !== null) {
                $lq->where('employee_id', '!=', $excludeEmployeeId);
                $oq->where('employee_id', '!=', $excludeEmployeeId);
            }

            $leaves = $lq->get()->map(fn (LeaveRequest $lr) => [
                'id' => $lr->id,
                'employee_name' => $lr->employee?->full_name,
                'employee_nip' => $lr->employee?->nip,
                'branch_code' => $lr->employee?->branch?->code,
                'leave_type' => $lr->leaveType?->name,
                'start_date' => $lr->start_date->toDateString(),
                'end_date' => $lr->end_date->toDateString(),
                'days_count' => (float) $lr->days_count,
                'reason' => $lr->reason,
                'manager_approver_name' => $lr->managerApprover?->name,
                'expected_manager_name' => $lr->employee?->manager?->full_name,
                'attachment_id' => $lr->attachment?->public_id,
                'attachment_mime' => $lr->attachment?->mime_type,
                'attachment_name' => $lr->attachment?->original_name,
                'attachment_url' => $lr->attachment !== null
                    ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $lr->attachment->public_id])
                    : null,
                'status' => $lr->status,
            ])->values();

            $otItems = $oq->get();
            $otDates = $otItems->map(fn (OvertimeRequest $ot) => $ot->work_date->toDateString())->unique()->values();
            $otEmpIds = $otItems->pluck('employee_id')->unique()->values();

            $attLookup = ($otItems->isNotEmpty())
                ? AttendanceRecord::query()
                    ->whereIn('employee_id', $otEmpIds)
                    ->whereIn('work_date', $otDates)
                    ->get()
                    ->keyBy(fn (AttendanceRecord $r) => $r->employee_id.'|'.$r->work_date->toDateString())
                : collect();

            $overtimes = $otItems->map(function (OvertimeRequest $ot) use ($attLookup, $defaultTz): array {
                $emp = $ot->employee;
                $tz = $emp?->branch?->timezone ?? $defaultTz;
                $workDate = $ot->work_date->toDateString();
                /** @var AttendanceRecord|null $att */
                $att = $attLookup->get($ot->employee_id.'|'.$workDate);
                $schedule = $emp !== null ? $this->attendanceService->resolveSchedule($emp) : null;

                return [
                    'id' => $ot->id,
                    'employee_name' => $emp?->full_name,
                    'employee_nip' => $emp?->nip,
                    'branch_code' => $emp?->branch?->code,
                    'timezone' => $tz,
                    'work_date' => $workDate,
                    'start_time' => substr((string) $ot->start_time, 0, 5),
                    'end_time' => substr((string) $ot->end_time, 0, 5),
                    'duration_minutes' => $ot->duration_minutes,
                    'approved_minutes' => $ot->approved_minutes,
                    'reason' => $ot->reason,
                    'attachment_id' => $ot->attachment?->public_id,
                    'attachment_mime' => $ot->attachment?->mime_type,
                    'attachment_name' => $ot->attachment?->original_name,
                    'manager_approver_name' => $ot->managerApprover?->name,
                    'expected_manager_name' => $emp?->manager?->full_name,
                    'status' => $ot->status,
                    'schedule' => $schedule !== null ? [
                        'name' => $schedule->name,
                        'start_time' => substr((string) $schedule->start_time, 0, 5),
                        'end_time' => substr((string) $schedule->end_time, 0, 5),
                    ] : null,
                    'attendance_record' => $att !== null ? [
                        'status' => $att->status,
                        'work_mode' => $att->work_mode,
                        'clock_in_at' => $att->clock_in_at?->copy()->setTimezone($tz)->toIso8601String(),
                        'clock_out_at' => $att->clock_out_at?->copy()->setTimezone($tz)->toIso8601String(),
                        'work_minutes' => $att->work_minutes,
                        'needs_review' => (bool) $att->needs_review,
                    ] : null,
                ];
            })->values();
        }

        $reimbursements = collect();
        if ($canManageReimburse || count($subIds) > 0) {
            $rq = Reimbursement::query()
                ->with([
                    'employee:id,nip,full_name,branch_id,manager_id',
                    'employee.branch:id,code',
                    'employee.manager:id,full_name',
                    'category:id,code,name,monthly_limit,annual_limit,requires_receipt,is_taxable',
                    'receipt:id,public_id,mime_type,original_name',
                    'managerApprover:id,name',
                ])
                ->whereIn('status', ['pending_manager', 'pending_finance'])
                ->orderBy('transaction_date');

            if (! $canManageReimburse) {
                $rq->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
            }

            if ($excludeEmployeeId !== null) {
                $rq->where('employee_id', '!=', $excludeEmployeeId);
            }

            $reimbursements = $rq->get()->map(function (Reimbursement $c) use ($ttl): array {
                $plafon = null;
                if ($c->employee !== null && $c->category !== null) {
                    $usage = $this->reimbursementService->usageSummary(
                        $c->employee,
                        $c->category,
                        $c->transaction_date->toDateString(),
                    );
                    $monthlyLimit = $usage['monthly_limit'];
                    $annualLimit = $usage['annual_limit'];
                    $plafon = [
                        ...$usage,
                        'exceeds_monthly_limit' => $monthlyLimit !== null && $usage['monthly_used'] > $monthlyLimit,
                        'exceeds_annual_limit' => $annualLimit !== null && $usage['annual_used'] > $annualLimit,
                    ];
                }

                return [
                    'public_id' => $c->public_id,
                    'employee_name' => $c->employee?->full_name,
                    'employee_nip' => $c->employee?->nip,
                    'branch_code' => $c->employee?->branch?->code,
                    'category' => $c->category?->name,
                    'requires_receipt' => (bool) $c->category?->requires_receipt,
                    'is_taxable' => (bool) $c->category?->is_taxable,
                    'merchant' => $c->merchant,
                    'transaction_date' => $c->transaction_date->toDateString(),
                    'amount' => $c->amount,
                    'approved_amount' => $c->approved_amount,
                    'description' => $c->description,
                    'payout_method' => $c->payout_method,
                    'manager_approver_name' => $c->managerApprover?->name,
                    'expected_manager_name' => $c->employee?->manager?->full_name,
                    'receipt_id' => $c->receipt?->public_id,
                    'receipt_mime' => $c->receipt?->mime_type,
                    'receipt_name' => $c->receipt?->original_name,
                    'receipt_url' => $c->receipt !== null
                        ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $c->receipt->public_id])
                        : null,
                    'status' => $c->status,
                    'plafon' => $plafon,
                ];
            })->values();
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

        $emp = $updated->employee()->first(['id', 'user_id']);
        if ($emp !== null) {
            $label = match ($updated->status) {
                'pending_hr' => 'disetujui tahap 1 & diteruskan ke HR',
                'approved' => 'disetujui',
                'rejected' => 'ditolak',
                default => 'diperbarui',
            };
            AppNotifier::notifyEmployee(
                $emp,
                'approval',
                'Status Cuti/Izin Diperbarui',
                "Pengajuan cuti/izin Anda {$label}.",
                '/kehadiran?tab=cuti',
                'LeaveRequest',
                (int) $updated->id,
            );
        }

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
            'approved_minutes' => ['nullable', 'integer', 'min:1', 'max:720'],
        ]);

        $updated = $this->overtimeService->decide(
            $overtimeRequest,
            $request->user(),
            $data['decision'],
            $data['decision_note'] ?? null,
            isset($data['approved_minutes']) ? (int) $data['approved_minutes'] : null,
        );

        $emp = $updated->employee()->first(['id', 'user_id']);
        if ($emp !== null) {
            $label = match ($updated->status) {
                'pending_hr' => 'disetujui tahap 1 & diteruskan ke HR',
                'approved' => 'disetujui',
                'rejected' => 'ditolak',
                default => 'diperbarui',
            };
            AppNotifier::notifyEmployee(
                $emp,
                'approval',
                'Status Lembur Diperbarui',
                "Pengajuan lembur Anda {$label}.",
                '/kehadiran?tab=lembur',
                'OvertimeRequest',
                (int) $updated->id,
            );
        }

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
            'approved_amount' => ['nullable', 'integer', 'min:1000'],
        ]);

        $updated = $this->reimbursementService->decide(
            $reimbursement,
            $request->user(),
            $data['decision'],
            $data['decision_note'] ?? null,
            $data['payout_method'] ?? null,
            isset($data['approved_amount']) ? (int) $data['approved_amount'] : null,
        );

        $emp = $updated->employee()->first(['id', 'user_id', 'full_name']);
        if ($emp !== null) {
            $label = match ($updated->status) {
                'pending_finance' => 'disetujui tahap 1 & diteruskan ke Finance',
                'approved' => 'disetujui & siap dicairkan',
                'rejected' => 'ditolak',
                default => 'diperbarui',
            };
            AppNotifier::notifyEmployee(
                $emp,
                'approval',
                'Status Reimbursement Diperbarui',
                "Klaim {$updated->merchant} {$label}.",
                '/reimbursement',
                'Reimbursement',
                (int) $updated->id,
            );
        }
        if ($updated->status === 'pending_finance') {
            $empName = $emp?->full_name ?? 'Karyawan';
            $financeIds = User::query()
                ->where('is_active', true)
                ->where('id', '!=', (int) $request->user()->id)
                ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['payroll_finance', 'super_admin']))
                ->pluck('id')
                ->all();
            foreach ($financeIds as $uid) {
                AppNotifier::notifyUser(
                    (int) $uid,
                    'approval',
                    'Klaim Menunggu Verifikasi Finance',
                    "Klaim {$updated->merchant} dari {$empName} (Rp".number_format((int) $updated->amount, 0, ',', '.').') telah disetujui manajer dan menunggu verifikasi Finance.',
                    '/reimbursement?tab=persetujuan',
                    'Reimbursement',
                    (int) $updated->id,
                );
            }
        }

        return response()->json([
            'message' => 'Keputusan reimbursement berhasil disimpan.',
            'status' => $updated->status,
        ]);
    }
}
