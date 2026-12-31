<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\OvertimeRequest;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OvertimeService
{
    public function __construct(
        private readonly AttendanceService $attendanceService,
    ) {}

    /**
     * @param  array{work_date: string, start_time: string, end_time: string, reason: string}  $data
     */
    public function submit(Employee $employee, array $data, ?User $actor, ?UploadedFile $attachmentFile = null): OvertimeRequest
    {
        $start = Carbon::parse($data['work_date'].' '.$data['start_time']);
        $end = Carbon::parse($data['work_date'].' '.$data['end_time']);
        if ($end->equalTo($start)) {
            throw ValidationException::withMessages([
                'end_time' => 'Jam selesai lembur tidak boleh sama dengan jam mulai.',
            ]);
        }
        // Allow overnight overtime (e.g. 22:00 -> 02:00 next day)
        if ($end->lessThan($start)) {
            $end->addDay();
        }
        $durationMinutes = (int) floor($start->diffInSeconds($end, false) / 60);

        if ($durationMinutes > 720) {
            throw ValidationException::withMessages([
                'end_time' => 'Durasi lembur per pengajuan maksimal 12 jam.',
            ]);
        }

        // Prevent overlapping active overtime requests (check adjacent dates for overnight spans)
        $prevDate = Carbon::parse($data['work_date'])->subDay()->toDateString();
        $nextDate = Carbon::parse($data['work_date'])->addDay()->toDateString();
        $candidates = OvertimeRequest::query()
            ->where('employee_id', $employee->id)
            ->whereIn('status', ['pending_manager', 'pending_hr', 'approved'])
            ->whereBetween('work_date', [$prevDate, $nextDate])
            ->get();

        foreach ($candidates as $other) {
            $oDate = $other->work_date->toDateString();
            $oStart = Carbon::parse($oDate.' '.substr((string) $other->start_time, 0, 5));
            $oEnd = Carbon::parse($oDate.' '.substr((string) $other->end_time, 0, 5));
            if ($oEnd->lessThanOrEqualTo($oStart)) {
                $oEnd->addDay();
            }
            if ($start->lessThan($oEnd) && $end->greaterThan($oStart)) {
                throw ValidationException::withMessages([
                    'start_time' => 'Rentang jam lembur bertumpukan dengan pengajuan lembur lain ('.$oDate.' '.substr((string) $other->start_time, 0, 5).'–'.substr((string) $other->end_time, 0, 5).').',
                ]);
            }
        }

        $hasManagerUser = $employee->manager_id !== null
            && Employee::query()->whereKey($employee->manager_id)->whereNotNull('user_id')->exists();

        $initialStatus = $hasManagerUser ? 'pending_manager' : 'pending_hr';

        return DB::transaction(function () use ($employee, $data, $durationMinutes, $initialStatus, $actor, $attachmentFile): OvertimeRequest {
            $attachmentId = null;
            if ($attachmentFile !== null) {
                $att = $this->attendanceService->storePrivateAttachment($attachmentFile, 'attendance/overtimes/'.$employee->public_id, 'other', $actor);
                $attachmentId = $att->id;
            }

            $request = OvertimeRequest::query()->create([
                'employee_id' => $employee->id,
                'work_date' => $data['work_date'],
                'start_time' => $data['start_time'],
                'end_time' => $data['end_time'],
                'duration_minutes' => $durationMinutes,
                'reason' => $data['reason'],
                'attachment_id' => $attachmentId,
                'status' => $initialStatus,
            ]);

            AuditLogger::record('overtime.submitted', $request, null, [
                'work_date' => $data['work_date'],
                'duration_minutes' => $durationMinutes,
                'has_attachment' => $attachmentId !== null,
                'status' => $initialStatus,
            ], null, $actor);

            return $request;
        });
    }

    public function decide(
        OvertimeRequest $overtime,
        User $actor,
        string $decision,
        ?string $note = null,
        ?int $approvedMinutes = null,
    ): OvertimeRequest {
        if (! in_array($overtime->status, ['pending_manager', 'pending_hr'], true)) {
            throw ValidationException::withMessages([
                'decision' => 'Pengajuan lembur ini sudah tidak menunggu persetujuan.',
            ]);
        }

        /** @var Employee $employee */
        $employee = $overtime->employee()->with('manager:id,user_id')->firstOrFail();
        $isDirectManager = $employee->manager !== null && (int) $employee->manager->user_id === (int) $actor->id;
        $branchIds = $actor->accessibleBranchIds();
        $isHrInScope = $actor->canManageAttendance() && ($branchIds === null || in_array((int) $employee->branch_id, $branchIds, true));

        if ($overtime->status === 'pending_manager') {
            abort_unless($isDirectManager || $isHrInScope, 403, 'Anda tidak berwenang memproses lembur ini.');
        } else {
            abort_unless($isHrInScope, 403, 'Tahap akhir lembur hanya dapat diproses HR/Admin cabang.');
        }

        if ($employee->user_id !== null && (int) $employee->user_id === (int) $actor->id && ! $actor->hasRole('super_admin')) {
            abort(403, 'Anda tidak dapat menyetujui lembur Anda sendiri.');
        }

        if ($decision === 'approve' && $approvedMinutes !== null) {
            if ($approvedMinutes < 1 || $approvedMinutes > 720) {
                throw ValidationException::withMessages([
                    'approved_minutes' => 'Durasi yang disetujui harus antara 1 hingga 720 menit (12 jam).',
                ]);
            }
        }

        return DB::transaction(function () use ($overtime, $actor, $decision, $note, $approvedMinutes, $isDirectManager, $isHrInScope): OvertimeRequest {
            /** @var OvertimeRequest $locked */
            $locked = OvertimeRequest::query()->lockForUpdate()->findOrFail($overtime->id);
            if (! in_array($locked->status, ['pending_manager', 'pending_hr'], true)) {
                throw ValidationException::withMessages([
                    'decision' => 'Pengajuan lembur ini sudah tidak menunggu persetujuan.',
                ]);
            }

            if ($decision === 'approve' && $approvedMinutes !== null && $approvedMinutes > $locked->duration_minutes) {
                throw ValidationException::withMessages([
                    'approved_minutes' => "Durasi yang disetujui tidak boleh melebihi pengajuan ({$locked->duration_minutes} menit).",
                ]);
            }

            $oldStatus = $locked->status;

            if ($decision === 'reject') {
                $updates = [
                    'status' => 'rejected',
                    'decision_note' => $note,
                ];
                if ($locked->status === 'pending_manager') {
                    $updates['manager_approver_id'] = $actor->id;
                    $updates['manager_decided_at'] = now();
                } else {
                    $updates['hr_approver_id'] = $actor->id;
                    $updates['hr_decided_at'] = now();
                }
                $locked->update($updates);
                AuditLogger::record('overtime.rejected', $locked, ['status' => $oldStatus], ['status' => 'rejected'], $note, $actor);

                return $locked->refresh();
            }

            if ($locked->status === 'pending_manager' && $isDirectManager && ! $isHrInScope) {
                $updates = [
                    'status' => 'pending_hr',
                    'manager_approver_id' => $actor->id,
                    'manager_decided_at' => now(),
                    'decision_note' => $note ?? $locked->decision_note,
                ];
                if ($approvedMinutes !== null) {
                    $updates['approved_minutes'] = $approvedMinutes;
                }
                $locked->update($updates);
                AuditLogger::record('overtime.approved_manager', $locked, ['status' => $oldStatus], [
                    'status' => 'pending_hr',
                    'approved_minutes' => $locked->approved_minutes,
                ], $note, $actor);

                return $locked->refresh();
            }

            $updates = [
                'status' => 'approved',
                'hr_approver_id' => $actor->id,
                'hr_decided_at' => now(),
                'decision_note' => $note ?? $locked->decision_note,
                'approved_minutes' => $approvedMinutes ?? $locked->approved_minutes ?? $locked->duration_minutes,
            ];
            if ($locked->manager_approver_id === null) {
                $updates['manager_approver_id'] = $actor->id;
                $updates['manager_decided_at'] = now();
            }
            $locked->update($updates);
            AuditLogger::record('overtime.approved', $locked, ['status' => $oldStatus], [
                'status' => 'approved',
                'requested_minutes' => $locked->duration_minutes,
                'approved_minutes' => $updates['approved_minutes'],
            ], $note, $actor);

            return $locked->refresh();
        });
    }

    public function cancel(OvertimeRequest $overtime, User $actor): OvertimeRequest
    {
        $ownerUserId = $overtime->employee()->value('user_id');
        abort_unless((int) $ownerUserId === (int) $actor->id || $actor->hasRole('super_admin'), 403);

        if (! in_array($overtime->status, ['pending_manager', 'pending_hr'], true)) {
            throw ValidationException::withMessages([
                'cancel' => 'Hanya pengajuan lembur yang menunggu persetujuan yang dapat dibatalkan.',
            ]);
        }

        $oldStatus = $overtime->status;
        $overtime->update(['status' => 'cancelled']);
        AuditLogger::record('overtime.cancelled', $overtime, ['status' => $oldStatus], ['status' => 'cancelled'], null, $actor);

        return $overtime->refresh();
    }
}
