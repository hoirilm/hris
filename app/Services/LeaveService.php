<?php

namespace App\Services;

use App\Models\AttendanceRecord;
use App\Models\Employee;
use App\Models\Holiday;
use App\Models\LeaveBalance;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\User;
use App\Models\WorkSchedule;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LeaveService
{
    public function __construct(private readonly AttendanceService $attendanceService) {}

    /**
     * @return list<string>
     */
    public function workingDatesBetween(int $companyId, int $branchId, string $startDate, string $endDate, ?WorkSchedule $schedule): array
    {
        $workDays = $schedule !== null ? $schedule->workDaysArray() : [1, 2, 3, 4, 5];
        $holidayDates = Holiday::query()
            ->where('company_id', $companyId)
            ->whereBetween('holiday_date', [$startDate, $endDate])
            ->where(function ($q) use ($branchId): void {
                $q->whereNull('branch_id')->orWhere('branch_id', $branchId);
            })
            ->pluck('holiday_date')
            ->map(fn ($d) => Carbon::parse($d)->toDateString())
            ->all();

        $holidaySet = array_flip($holidayDates);
        $dates = [];

        $cursor = Carbon::parse($startDate)->startOfDay();
        $end = Carbon::parse($endDate)->startOfDay();

        while ($cursor->lte($end)) {
            $iso = $cursor->toDateString();
            if (in_array($cursor->dayOfWeekIso, $workDays, true) && ! isset($holidaySet[$iso])) {
                $dates[] = $iso;
            }
            $cursor->addDay();
        }

        return $dates;
    }

    public function ensureBalance(Employee $employee, LeaveType $leaveType, int $year): LeaveBalance
    {
        return LeaveBalance::query()->firstOrCreate(
            [
                'employee_id' => $employee->id,
                'leave_type_id' => $leaveType->id,
                'year' => $year,
            ],
            [
                'quota_days' => $leaveType->default_quota_days,
                'carry_over' => 0,
                'used_days' => 0,
            ],
        );
    }

    /**
     * @param  array{leave_type_id: int, start_date: string, end_date: string, reason: string, delegate_employee_id?: int|null}  $data
     */
    public function submit(Employee $employee, array $data, ?UploadedFile $attachmentFile, ?User $actor): LeaveRequest
    {
        $leaveType = LeaveType::query()
            ->where('company_id', $employee->company_id)
            ->where('is_active', true)
            ->findOrFail($data['leave_type_id']);

        if ($leaveType->requires_attachment && $attachmentFile === null) {
            throw ValidationException::withMessages([
                'attachment' => "Jenis cuti \"{$leaveType->name}\" wajib melampirkan dokumen pendukung.",
            ]);
        }

        $schedule = $this->attendanceService->resolveSchedule($employee);
        $workingDates = $this->workingDatesBetween(
            (int) $employee->company_id,
            (int) $employee->branch_id,
            $data['start_date'],
            $data['end_date'],
            $schedule,
        );

        $daysCount = count($workingDates);
        if ($daysCount === 0) {
            throw ValidationException::withMessages([
                'start_date' => 'Rentang tanggal yang dipilih tidak mencakup hari kerja efektif (semua libur/akhir pekan).',
            ]);
        }

        $overlap = LeaveRequest::query()
            ->where('employee_id', $employee->id)
            ->whereIn('status', ['pending_manager', 'pending_hr', 'approved'])
            ->whereDate('start_date', '<=', $data['end_date'])
            ->whereDate('end_date', '>=', $data['start_date'])
            ->exists();

        if ($overlap) {
            throw ValidationException::withMessages([
                'start_date' => 'Sudah ada pengajuan cuti/izin yang bertumpukan pada tanggal tersebut.',
            ]);
        }

        if (! empty($data['delegate_employee_id'])) {
            $delegateConflict = LeaveRequest::query()
                ->where('employee_id', (int) $data['delegate_employee_id'])
                ->whereIn('status', ['pending_manager', 'pending_hr', 'approved'])
                ->whereDate('start_date', '<=', $data['end_date'])
                ->whereDate('end_date', '>=', $data['start_date'])
                ->exists();

            if ($delegateConflict) {
                throw ValidationException::withMessages([
                    'delegate_employee_id' => 'Rekan pengganti yang dipilih sedang/mengajukan cuti pada rentang tanggal yang sama.',
                ]);
            }
        }

        $year = (int) Carbon::parse($data['start_date'])->year;
        $daysByYear = $this->countWorkingDaysByYear($workingDates);
        if ($leaveType->deducts_annual) {
            $annualType = $this->resolveAnnualType($employee, $leaveType);
            foreach ($daysByYear as $yr => $yrDays) {
                $balance = $this->ensureBalance($employee, $annualType, $yr);
                if ($balance->remainingDays() < $yrDays) {
                    throw ValidationException::withMessages([
                        'end_date' => "Saldo cuti tahunan {$yr} tidak mencukupi (tersisa {$balance->remainingDays()} hari, dibutuhkan {$yrDays} hari).",
                    ]);
                }
            }
        }

        $hasManagerUser = $employee->manager_id !== null
            && Employee::query()->whereKey($employee->manager_id)->whereNotNull('user_id')->exists();

        $initialStatus = $hasManagerUser ? 'pending_manager' : 'pending_hr';

        return DB::transaction(function () use ($employee, $leaveType, $data, $daysCount, $attachmentFile, $initialStatus, $actor): LeaveRequest {
            $attachmentId = null;
            if ($attachmentFile !== null) {
                $category = $leaveType->code === 'sick' ? 'medical_note' : 'other';
                $att = $this->attendanceService->storePrivateAttachment($attachmentFile, 'attendance/leaves/'.$employee->public_id, $category, $actor);
                $attachmentId = $att->id;
            }

            $request = LeaveRequest::query()->create([
                'employee_id' => $employee->id,
                'leave_type_id' => $leaveType->id,
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'],
                'days_count' => $daysCount,
                'reason' => $data['reason'],
                'delegate_employee_id' => $data['delegate_employee_id'] ?? null,
                'attachment_id' => $attachmentId,
                'status' => $initialStatus,
            ]);

            AuditLogger::record('leave.submitted', $request, null, [
                'leave_type' => $leaveType->code,
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'],
                'days_count' => $daysCount,
                'status' => $initialStatus,
            ], null, $actor);

            return $request;
        });
    }

    public function decide(LeaveRequest $leave, User $actor, string $decision, ?string $note = null): LeaveRequest
    {
        if (! in_array($leave->status, ['pending_manager', 'pending_hr'], true)) {
            throw ValidationException::withMessages([
                'decision' => 'Pengajuan ini sudah tidak menunggu persetujuan.',
            ]);
        }

        /** @var Employee $employee */
        $employee = $leave->employee()->with(['manager:id,user_id', 'branch', 'workSchedule'])->firstOrFail();
        $isDirectManager = $employee->manager !== null && (int) $employee->manager->user_id === (int) $actor->id;
        $branchIds = $actor->accessibleBranchIds();
        $isHrInScope = $actor->canManageAttendance() && ($branchIds === null || in_array((int) $employee->branch_id, $branchIds, true));

        if ($leave->status === 'pending_manager') {
            abort_unless($isDirectManager || $isHrInScope, 403, 'Anda tidak berwenang memproses pengajuan ini.');
        } else {
            abort_unless($isHrInScope, 403, 'Tahap persetujuan akhir hanya dapat dilakukan HR/Admin cabang.');
        }

        // Prevent self-approval unless super_admin
        if ($employee->user_id !== null && (int) $employee->user_id === (int) $actor->id && ! $actor->hasRole('super_admin')) {
            abort(403, 'Anda tidak dapat menyetujui pengajuan cuti Anda sendiri.');
        }

        return DB::transaction(function () use ($leave, $employee, $actor, $decision, $note, $isDirectManager, $isHrInScope): LeaveRequest {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->with('leaveType')->findOrFail($leave->id);
            if (! in_array($locked->status, ['pending_manager', 'pending_hr'], true)) {
                throw ValidationException::withMessages([
                    'decision' => 'Pengajuan ini sudah tidak menunggu persetujuan.',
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

                AuditLogger::record('leave.rejected', $locked, ['status' => $oldStatus], ['status' => 'rejected'], $note, $actor);

                return $locked->refresh();
            }

            // Approve path
            if ($locked->status === 'pending_manager' && $isDirectManager && ! $isHrInScope) {
                $locked->update([
                    'status' => 'pending_hr',
                    'manager_approver_id' => $actor->id,
                    'manager_decided_at' => now(),
                    'decision_note' => $note ?? $locked->decision_note,
                ]);

                AuditLogger::record('leave.approved_manager', $locked, ['status' => $oldStatus], ['status' => 'pending_hr'], $note, $actor);

                return $locked->refresh();
            }

            // Final approval (HR/Branch Admin or Super Admin)
            /** @var LeaveType $leaveType */
            $leaveType = $locked->leaveType;
            $daysCount = (float) $locked->days_count;
            $schedule = $this->attendanceService->resolveSchedule($employee);
            $workingDates = $this->workingDatesBetween(
                (int) $employee->company_id,
                (int) $employee->branch_id,
                $locked->start_date->toDateString(),
                $locked->end_date->toDateString(),
                $schedule,
            );
            $daysByYear = $this->countWorkingDaysByYear($workingDates);

            if ($leaveType->deducts_annual) {
                $annualType = $this->resolveAnnualType($employee, $leaveType);
                foreach ($daysByYear as $yr => $yrDays) {
                    $balance = LeaveBalance::query()
                        ->where('employee_id', $employee->id)
                        ->where('leave_type_id', $annualType->id)
                        ->where('year', $yr)
                        ->lockForUpdate()
                        ->first();

                    if ($balance === null) {
                        $balance = $this->ensureBalance($employee, $annualType, $yr);
                    }

                    if ($balance->remainingDays() < $yrDays) {
                        throw ValidationException::withMessages([
                            'decision' => "Saldo cuti tahunan karyawan {$yr} tidak mencukupi (sisa {$balance->remainingDays()} hari, dibutuhkan {$yrDays} hari).",
                        ]);
                    }

                    $balance->update([
                        'used_days' => round((float) $balance->used_days + $yrDays, 2),
                    ]);
                }
            }

            $updates = [
                'status' => 'approved',
                'hr_approver_id' => $actor->id,
                'hr_decided_at' => now(),
                'decision_note' => $note ?? $locked->decision_note,
            ];
            if ($locked->manager_approver_id === null) {
                $updates['manager_approver_id'] = $actor->id;
                $updates['manager_decided_at'] = now();
            }
            $locked->update($updates);

            // Reflect on attendance_records for working dates
            $attStatus = $leaveType->code === 'sick' ? 'sick' : 'leave';
            foreach ($workingDates as $date) {
                $existing = AttendanceRecord::query()
                    ->where('employee_id', $employee->id)
                    ->whereDate('work_date', $date)
                    ->first();

                if ($existing === null) {
                    AttendanceRecord::query()->create([
                        'employee_id' => $employee->id,
                        'branch_id' => $employee->branch_id,
                        'work_date' => $date,
                        'work_mode' => 'wfo',
                        'status' => $attStatus,
                        'notes' => "{$leaveType->name}: {$locked->reason}",
                    ]);
                } elseif ($existing->clock_in_at !== null) {
                    $existing->update([
                        'needs_review' => true,
                        'notes' => trim(($existing->notes ? $existing->notes.' ' : '')."Terdapat cuti disetujui ({$leaveType->name}) di tanggal ini."),
                    ]);
                } else {
                    $existing->update([
                        'status' => $attStatus,
                        'notes' => "{$leaveType->name}: {$locked->reason}",
                    ]);
                }
            }

            AuditLogger::record('leave.approved', $locked, ['status' => $oldStatus], [
                'status' => 'approved',
                'days_count' => $daysCount,
            ], $note, $actor);

            return $locked->refresh();
        });
    }

    public function cancel(LeaveRequest $leave, User $actor): LeaveRequest
    {
        $ownerUserId = $leave->employee()->value('user_id');
        abort_unless((int) $ownerUserId === (int) $actor->id || $actor->hasRole('super_admin'), 403);

        if (! in_array($leave->status, ['pending_manager', 'pending_hr'], true)) {
            throw ValidationException::withMessages([
                'cancel' => 'Hanya pengajuan yang masih menunggu persetujuan yang dapat dibatalkan.',
            ]);
        }

        $oldStatus = $leave->status;
        $leave->update(['status' => 'cancelled']);
        AuditLogger::record('leave.cancelled', $leave, ['status' => $oldStatus], ['status' => 'cancelled'], null, $actor);

        return $leave->refresh();
    }

    /**
     * Revoke an already-approved leave (HR/Branch Admin in scope or Super Admin),
     * refunding annual balance and cleaning up untouched leave/sick attendance rows.
     */
    public function revoke(LeaveRequest $leave, User $actor, string $reason): LeaveRequest
    {
        /** @var Employee $employee */
        $employee = $leave->employee()->with(['branch', 'workSchedule'])->firstOrFail();
        $branchIds = $actor->accessibleBranchIds();
        $isHrInScope = $actor->canManageAttendance() && ($branchIds === null || in_array((int) $employee->branch_id, $branchIds, true));
        abort_unless($isHrInScope, 403, 'Hanya HR/Admin cabang yang dapat membatalkan cuti yang sudah disetujui.');

        if ($leave->status !== 'approved') {
            throw ValidationException::withMessages([
                'revoke' => 'Hanya pengajuan cuti berstatus disetujui yang dapat dibatalkan oleh HR.',
            ]);
        }

        return DB::transaction(function () use ($leave, $employee, $actor, $reason): LeaveRequest {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->with('leaveType')->findOrFail($leave->id);
            if ($locked->status !== 'approved') {
                throw ValidationException::withMessages([
                    'revoke' => 'Pengajuan cuti ini sudah tidak berstatus disetujui.',
                ]);
            }

            /** @var LeaveType $leaveType */
            $leaveType = $locked->leaveType;
            $daysCount = (float) $locked->days_count;

            // Compute working dates first so balance refunds accurately across calendar years
            $workingDates = $this->workingDatesBetween(
                (int) $employee->company_id,
                (int) $employee->branch_id,
                $locked->start_date->toDateString(),
                $locked->end_date->toDateString(),
                $this->attendanceService->resolveSchedule($employee),
            );
            $daysByYear = $this->countWorkingDaysByYear($workingDates);

            if ($leaveType->deducts_annual) {
                $annualType = $this->resolveAnnualType($employee, $leaveType);
                foreach ($daysByYear as $yr => $yrDays) {
                    $balance = LeaveBalance::query()
                        ->where('employee_id', $employee->id)
                        ->where('leave_type_id', $annualType->id)
                        ->where('year', $yr)
                        ->lockForUpdate()
                        ->first();

                    if ($balance !== null) {
                        $balance->update([
                            'used_days' => max(0, round((float) $balance->used_days - $yrDays, 2)),
                        ]);
                    }
                }
            }

            // Clean up untouched auto-generated leave/sick attendance rows

            foreach ($workingDates as $date) {
                $existing = AttendanceRecord::query()
                    ->where('employee_id', $employee->id)
                    ->whereDate('work_date', $date)
                    ->first();

                if ($existing === null) {
                    continue;
                }

                if ($existing->clock_in_at === null && $existing->clock_out_at === null && in_array($existing->status, ['leave', 'sick'], true)) {
                    $existing->delete();
                } elseif ($existing->clock_in_at !== null && $existing->needs_review) {
                    $existing->update([
                        'needs_review' => false,
                        'notes' => trim(($existing->notes ? $existing->notes.' ' : '')."Cuti dibatalkan HR: {$reason}"),
                    ]);
                }
            }

            $locked->update([
                'status' => 'cancelled',
                'decision_note' => trim(($locked->decision_note ? $locked->decision_note.' | ' : '')."Dibatalkan HR: {$reason}"),
            ]);

            AuditLogger::record('leave.revoked', $locked, ['status' => 'approved'], [
                'status' => 'cancelled',
                'refunded_days' => $leaveType->deducts_annual ? $daysCount : 0,
            ], $reason, $actor);

            return $locked->refresh();
        });
    }

    /**
     * @param  list<string>  $workingDates
     * @return array<int, int>
     */
    private function countWorkingDaysByYear(array $workingDates): array
    {
        $counts = [];
        foreach ($workingDates as $date) {
            $yr = (int) substr($date, 0, 4);
            $counts[$yr] = ($counts[$yr] ?? 0) + 1;
        }

        return $counts;
    }

    private function resolveAnnualType(Employee $employee, LeaveType $fallback): LeaveType
    {
        $annual = LeaveType::query()
            ->where('company_id', $employee->company_id)
            ->where('code', 'annual')
            ->first();

        return $annual ?? $fallback;
    }
}
