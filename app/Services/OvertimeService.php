<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\OvertimeRequest;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OvertimeService
{
    /**
     * @param  array{work_date: string, start_time: string, end_time: string, reason: string}  $data
     */
    public function submit(Employee $employee, array $data, ?User $actor): OvertimeRequest
    {
        $start = Carbon::parse($data['work_date'].' '.$data['start_time']);
        $end = Carbon::parse($data['work_date'].' '.$data['end_time']);
        $durationMinutes = (int) floor($start->diffInSeconds($end, false) / 60);

        if ($durationMinutes <= 0) {
            throw ValidationException::withMessages([
                'end_time' => 'Jam selesai lembur harus lebih besar dari jam mulai.',
            ]);
        }

        if ($durationMinutes > 720) {
            throw ValidationException::withMessages([
                'end_time' => 'Durasi lembur per pengajuan maksimal 12 jam.',
            ]);
        }

        $hasManagerUser = $employee->manager_id !== null
            && Employee::query()->whereKey($employee->manager_id)->whereNotNull('user_id')->exists();

        $initialStatus = $hasManagerUser ? 'pending_manager' : 'pending_hr';

        return DB::transaction(function () use ($employee, $data, $durationMinutes, $initialStatus, $actor): OvertimeRequest {
            $request = OvertimeRequest::query()->create([
                'employee_id' => $employee->id,
                'work_date' => $data['work_date'],
                'start_time' => $data['start_time'],
                'end_time' => $data['end_time'],
                'duration_minutes' => $durationMinutes,
                'reason' => $data['reason'],
                'status' => $initialStatus,
            ]);

            AuditLogger::record('overtime.submitted', $request, null, [
                'work_date' => $data['work_date'],
                'duration_minutes' => $durationMinutes,
                'status' => $initialStatus,
            ], null, $actor);

            return $request;
        });
    }

    public function decide(OvertimeRequest $overtime, User $actor, string $decision, ?string $note = null): OvertimeRequest
    {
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

        return DB::transaction(function () use ($overtime, $actor, $decision, $note, $isDirectManager, $isHrInScope): OvertimeRequest {
            $oldStatus = $overtime->status;

            if ($decision === 'reject') {
                $updates = [
                    'status' => 'rejected',
                    'decision_note' => $note,
                ];
                if ($overtime->status === 'pending_manager') {
                    $updates['manager_approver_id'] = $actor->id;
                    $updates['manager_decided_at'] = now();
                } else {
                    $updates['hr_approver_id'] = $actor->id;
                    $updates['hr_decided_at'] = now();
                }
                $overtime->update($updates);
                AuditLogger::record('overtime.rejected', $overtime, ['status' => $oldStatus], ['status' => 'rejected'], $note, $actor);

                return $overtime->refresh();
            }

            if ($overtime->status === 'pending_manager' && $isDirectManager && ! $isHrInScope) {
                $overtime->update([
                    'status' => 'pending_hr',
                    'manager_approver_id' => $actor->id,
                    'manager_decided_at' => now(),
                    'decision_note' => $note ?? $overtime->decision_note,
                ]);
                AuditLogger::record('overtime.approved_manager', $overtime, ['status' => $oldStatus], ['status' => 'pending_hr'], $note, $actor);

                return $overtime->refresh();
            }

            $updates = [
                'status' => 'approved',
                'hr_approver_id' => $actor->id,
                'hr_decided_at' => now(),
                'decision_note' => $note ?? $overtime->decision_note,
            ];
            if ($overtime->manager_approver_id === null) {
                $updates['manager_approver_id'] = $actor->id;
                $updates['manager_decided_at'] = now();
            }
            $overtime->update($updates);
            AuditLogger::record('overtime.approved', $overtime, ['status' => $oldStatus], ['status' => 'approved'], $note, $actor);

            return $overtime->refresh();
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
