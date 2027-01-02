<?php

namespace App\Services;

use App\Models\Attachment;
use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Employee;
use App\Models\Holiday;
use App\Models\User;
use App\Models\WorkSchedule;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AttendanceService
{
    /**
     * Calculate great-circle distance between two coordinates in meters.
     */
    public static function haversineDistanceMeters(float $lat1, float $lng1, float $lat2, float $lng2): int
    {
        $earthRadius = 6371000.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);

        $a = sin($dLat / 2) * sin($dLat / 2)
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2))
            * sin($dLng / 2) * sin($dLng / 2);

        $c = 2 * atan2(sqrt($a), sqrt(max(0.0, 1.0 - $a)));

        return (int) round($earthRadius * $c);
    }

    public function resolveSchedule(Employee $employee): ?WorkSchedule
    {
        if ($employee->work_schedule_id !== null) {
            $assigned = $employee->relationLoaded('workSchedule')
                ? $employee->workSchedule
                : WorkSchedule::query()->find($employee->work_schedule_id);
            if ($assigned !== null) {
                return $assigned;
            }
        }

        return WorkSchedule::query()
            ->where('company_id', $employee->company_id)
            ->where(function ($q) use ($employee): void {
                $q->where('branch_id', $employee->branch_id)
                    ->orWhereNull('branch_id');
            })
            ->orderByRaw('CASE WHEN branch_id IS NOT NULL THEN 0 ELSE 1 END')
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->first();
    }

    public function isHoliday(int $companyId, int $branchId, string $date): bool
    {
        return Holiday::query()
            ->where('company_id', $companyId)
            ->whereDate('holiday_date', $date)
            ->where(function ($q) use ($branchId): void {
                $q->whereNull('branch_id')->orWhere('branch_id', $branchId);
            })
            ->exists();
    }

    public function storePrivateAttachment(UploadedFile $file, string $directory, string $category, ?User $uploader): Attachment
    {
        $disk = (string) config('hris.attachments_disk', 'private');
        $path = $file->store($directory, $disk);

        if ($path === false) {
            throw ValidationException::withMessages(['file' => 'Gagal menyimpan file ke penyimpanan privat.']);
        }

        $realPath = $file->getRealPath();
        $sha256 = $realPath !== false ? hash_file('sha256', $realPath) : null;
        $safeOriginal = mb_substr((string) preg_replace('/[^\p{L}\p{N}._\- ]/u', '_', basename($file->getClientOriginalName())), 0, 200);
        $detectedMime = (string) ($file->getMimeType() ?: $file->getClientMimeType());

        return Attachment::query()->create([
            'public_id' => (string) Str::uuid(),
            'disk' => $disk,
            'storage_path' => $path,
            'original_name' => $safeOriginal !== '' ? $safeOriginal : 'attachment',
            'mime_type' => $detectedMime,
            'size_bytes' => (int) $file->getSize(),
            'sha256' => $sha256 !== false ? $sha256 : null,
            'uploaded_by' => $uploader?->id,
            'category' => $category,
        ]);
    }

    /**
     * Compute late, early-leave, work minutes and status for a work day in branch timezone.
     *
     * @return array{late_minutes: int, early_leave_minutes: int, work_minutes: int, status: string}
     */
    public function calculateMetrics(
        string $workDate,
        string $workMode,
        ?Carbon $clockInAt,
        ?Carbon $clockOutAt,
        ?WorkSchedule $schedule,
        string $timezone,
    ): array {
        $startTime = $schedule !== null ? (string) $schedule->start_time : '08:30:00';
        $endTime = $schedule !== null ? (string) $schedule->end_time : '17:30:00';
        $breakMinutes = $schedule !== null ? (int) $schedule->break_minutes : 60;
        $graceMinutes = $schedule !== null ? (int) $schedule->late_grace_minutes : 0;

        $schedStart = Carbon::parse($workDate.' '.$startTime, $timezone);
        $schedEnd = Carbon::parse($workDate.' '.$endTime, $timezone);

        $lateMinutes = 0;
        $earlyLeaveMinutes = 0;
        $workMinutes = 0;

        if ($clockInAt !== null) {
            $localIn = $clockInAt->copy()->setTimezone($timezone);
            $diffIn = (int) floor($schedStart->diffInSeconds($localIn, false) / 60);
            if ($diffIn > $graceMinutes) {
                $lateMinutes = $diffIn;
            }
        }

        if ($clockOutAt !== null) {
            $localOut = $clockOutAt->copy()->setTimezone($timezone);
            $diffOut = (int) floor($localOut->diffInSeconds($schedEnd, false) / 60);
            if ($diffOut > 0) {
                $earlyLeaveMinutes = $diffOut;
            }
        }

        if ($clockInAt !== null && $clockOutAt !== null) {
            $grossMinutes = (int) floor($clockInAt->diffInSeconds($clockOutAt, false) / 60);
            $workMinutes = max(0, $grossMinutes - ($grossMinutes >= $breakMinutes * 2 ? $breakMinutes : 0));
        }

        if ($clockInAt === null && $clockOutAt === null) {
            $status = 'absent';
        } elseif ($clockInAt !== null && $clockOutAt === null && $workDate < Carbon::now($timezone)->toDateString()) {
            $status = 'incomplete';
        } elseif ($workMode === 'wfa') {
            $status = 'wfa';
        } elseif ($lateMinutes > 0) {
            $status = 'late';
        } else {
            $status = 'present';
        }

        return [
            'late_minutes' => $lateMinutes,
            'early_leave_minutes' => $earlyLeaveMinutes,
            'work_minutes' => $workMinutes,
            'status' => $status,
        ];
    }

    /**
     * @param  array{work_mode: string, lat?: float|null, lng?: float|null, notes?: string|null}  $input
     */
    public function clockIn(Employee $employee, array $input, ?UploadedFile $selfie, ?User $actor = null, string $source = 'web'): AttendanceRecord
    {
        /** @var Branch $branch */
        $branch = $employee->relationLoaded('branch') ? $employee->branch : $employee->branch()->firstOrFail();
        $tz = $branch->timezone ?: (string) config('hris.default_timezone', 'Asia/Jakarta');
        $now = Carbon::now($tz);
        $workDate = $now->toDateString();
        $workMode = $input['work_mode'];

        if ($workMode === 'wfa' && $employee->work_mode === 'wfo') {
            throw ValidationException::withMessages([
                'work_mode' => 'Profil kerja Anda terdaftar khusus WFO dan tidak dapat memilih mode WFA.',
            ]);
        }

        $requireSelfie = $workMode === 'wfa' ? (bool) $branch->require_selfie_wfa : (bool) $branch->require_selfie_wfo;
        if ($requireSelfie && $selfie === null) {
            throw ValidationException::withMessages([
                'selfie' => 'Cabang Anda mewajibkan foto selfie untuk Clock-In mode '.strtoupper($workMode).'.',
            ]);
        }

        $lat = isset($input['lat']) && $input['lat'] !== null ? (float) $input['lat'] : null;
        $lng = isset($input['lng']) && $input['lng'] !== null ? (float) $input['lng'] : null;
        $distanceM = null;
        $needsReview = false;
        $autoNotes = [];

        if ($this->isHoliday((int) $employee->company_id, (int) $branch->id, $workDate)) {
            $needsReview = true;
            $autoNotes[] = 'Clock-In tercatat pada hari libur/cuti bersama.';
        }

        if ($workMode === 'wfo' && $branch->latitude !== null && $branch->longitude !== null) {
            if ($lat === null || $lng === null) {
                throw ValidationException::withMessages([
                    'lat' => 'Lokasi GPS wajib diaktifkan untuk absensi WFO.',
                ]);
            }

            $distanceM = self::haversineDistanceMeters($lat, $lng, (float) $branch->latitude, (float) $branch->longitude);
            if ($distanceM > $branch->geofence_radius_m) {
                $needsReview = true;
                $autoNotes[] = "Clock-In WFO di luar radius cabang ({$distanceM} m > {$branch->geofence_radius_m} m).";
            }
        } elseif ($lat !== null && $lng !== null && $branch->latitude !== null && $branch->longitude !== null) {
            $distanceM = self::haversineDistanceMeters($lat, $lng, (float) $branch->latitude, (float) $branch->longitude);
        }

        $existing = AttendanceRecord::query()
            ->where('employee_id', $employee->id)
            ->whereDate('work_date', $workDate)
            ->first();

        if ($existing !== null && $existing->clock_in_at !== null) {
            throw ValidationException::withMessages([
                'clock_in' => 'Anda sudah melakukan Clock-In hari ini.',
            ]);
        }

        $schedule = $this->resolveSchedule($employee);
        $metrics = $this->calculateMetrics($workDate, $workMode, $now, null, $schedule, $tz);

        $combinedNotes = trim(implode(' ', array_filter([
            $existing?->notes,
            $input['notes'] ?? null,
            ...$autoNotes,
        ])));

        return DB::transaction(function () use ($employee, $branch, $workDate, $workMode, $now, $source, $lat, $lng, $distanceM, $selfie, $needsReview, $combinedNotes, $metrics, $existing, $actor): AttendanceRecord {
            $selfieId = null;
            if ($selfie !== null) {
                $att = $this->storePrivateAttachment($selfie, 'attendance/selfies/'.$employee->public_id, 'selfie', $actor);
                $selfieId = $att->id;
            }

            $payload = [
                'branch_id' => $branch->id,
                'work_mode' => $workMode,
                'status' => $metrics['status'],
                'clock_in_at' => $now->copy()->utc(),
                'clock_in_source' => $source,
                'clock_in_lat' => $lat,
                'clock_in_lng' => $lng,
                'clock_in_distance_m' => $distanceM,
                'clock_in_selfie_id' => $selfieId,
                'late_minutes' => $metrics['late_minutes'],
                'needs_review' => $needsReview || ($existing !== null && in_array($existing->status, ['leave', 'sick'], true)),
                'notes' => $combinedNotes !== '' ? $combinedNotes : null,
            ];

            if ($existing !== null) {
                $existing->update($payload);
                $record = $existing->refresh();
            } else {
                $record = AttendanceRecord::query()->create(array_merge($payload, [
                    'employee_id' => $employee->id,
                    'work_date' => $workDate,
                ]));
            }

            AuditLogger::record('attendance.clock_in', $record, null, [
                'work_date' => $workDate,
                'work_mode' => $workMode,
                'source' => $source,
                'distance_m' => $distanceM,
                'late_minutes' => $metrics['late_minutes'],
                'needs_review' => $record->needs_review,
            ], null, $actor);

            return $record;
        });
    }

    /**
     * @param  array{lat?: float|null, lng?: float|null, notes?: string|null}  $input
     */
    public function clockOut(Employee $employee, array $input, ?UploadedFile $selfie, ?User $actor = null, string $source = 'web'): AttendanceRecord
    {
        /** @var Branch $branch */
        $branch = $employee->relationLoaded('branch') ? $employee->branch : $employee->branch()->firstOrFail();
        $tz = $branch->timezone ?: (string) config('hris.default_timezone', 'Asia/Jakarta');
        $now = Carbon::now($tz);
        $workDate = $now->toDateString();

        $record = AttendanceRecord::query()
            ->where('employee_id', $employee->id)
            ->whereDate('work_date', $workDate)
            ->first();

        // Support overnight shift clock-out (clocked in yesterday, still open)
        if ($record === null || $record->clock_in_at === null) {
            $yesterday = $now->copy()->subDay()->toDateString();
            $overnight = AttendanceRecord::query()
                ->where('employee_id', $employee->id)
                ->whereDate('work_date', $yesterday)
                ->whereNotNull('clock_in_at')
                ->whereNull('clock_out_at')
                ->first();
            if ($overnight !== null) {
                $record = $overnight;
            }
        }

        if ($record === null || $record->clock_in_at === null) {
            throw ValidationException::withMessages([
                'clock_out' => 'Belum ada data Clock-In hari ini. Silakan Clock-In terlebih dahulu.',
            ]);
        }

        if ($record->clock_out_at !== null) {
            throw ValidationException::withMessages([
                'clock_out' => 'Anda sudah melakukan Clock-Out hari ini.',
            ]);
        }

        $requireSelfie = $record->work_mode === 'wfa' ? (bool) $branch->require_selfie_wfa : (bool) $branch->require_selfie_wfo;
        if ($requireSelfie && $selfie === null) {
            throw ValidationException::withMessages([
                'selfie' => 'Cabang Anda mewajibkan foto selfie untuk Clock-Out mode '.strtoupper($record->work_mode).'.',
            ]);
        }

        $lat = isset($input['lat']) && $input['lat'] !== null ? (float) $input['lat'] : null;
        $lng = isset($input['lng']) && $input['lng'] !== null ? (float) $input['lng'] : null;
        $distanceM = null;
        $autoNotes = [];
        $needsReview = $record->needs_review;

        if ($lat !== null && $lng !== null && $branch->latitude !== null && $branch->longitude !== null) {
            $distanceM = self::haversineDistanceMeters($lat, $lng, (float) $branch->latitude, (float) $branch->longitude);
            if ($record->work_mode === 'wfo' && $distanceM > $branch->geofence_radius_m) {
                $needsReview = true;
                $autoNotes[] = "Clock-Out WFO di luar radius cabang ({$distanceM} m > {$branch->geofence_radius_m} m).";
            }
        }

        $schedule = $this->resolveSchedule($employee);
        $metrics = $this->calculateMetrics($record->work_date->toDateString(), $record->work_mode, $record->clock_in_at, $now, $schedule, $tz);

        $combinedNotes = trim(implode(' ', array_filter([
            $record->notes,
            $input['notes'] ?? null,
            ...$autoNotes,
        ])));

        return DB::transaction(function () use ($record, $employee, $now, $source, $lat, $lng, $distanceM, $selfie, $needsReview, $combinedNotes, $metrics, $actor): AttendanceRecord {
            $selfieId = null;
            if ($selfie !== null) {
                $att = $this->storePrivateAttachment($selfie, 'attendance/selfies/'.$employee->public_id, 'selfie', $actor);
                $selfieId = $att->id;
            }

            $record->update([
                'status' => $metrics['status'],
                'clock_out_at' => $now->copy()->utc(),
                'clock_out_source' => $source,
                'clock_out_lat' => $lat,
                'clock_out_lng' => $lng,
                'clock_out_distance_m' => $distanceM,
                'clock_out_selfie_id' => $selfieId,
                'late_minutes' => $metrics['late_minutes'],
                'early_leave_minutes' => $metrics['early_leave_minutes'],
                'work_minutes' => $metrics['work_minutes'],
                'needs_review' => $needsReview,
                'notes' => $combinedNotes !== '' ? $combinedNotes : null,
            ]);

            AuditLogger::record('attendance.clock_out', $record, null, [
                'work_date' => $record->work_date->toDateString(),
                'source' => $source,
                'distance_m' => $distanceM,
                'early_leave_minutes' => $metrics['early_leave_minutes'],
                'work_minutes' => $metrics['work_minutes'],
            ], null, $actor);

            return $record->refresh();
        });
    }

    /**
     * @param  array{work_mode: string, status: string, clock_in_time?: string|null, clock_out_time?: string|null, notes?: string|null}  $data
     */
    public function reviewRecord(AttendanceRecord $record, User $reviewer, array $data): AttendanceRecord
    {
        /** @var Employee $employee */
        $employee = $record->employee()->with(['branch', 'workSchedule'])->firstOrFail();
        $tz = $employee->branch->timezone ?: (string) config('hris.default_timezone', 'Asia/Jakarta');
        $workDate = $record->work_date->toDateString();

        $old = [
            'status' => $record->status,
            'work_mode' => $record->work_mode,
            'clock_in_at' => $record->clock_in_at?->toISOString(),
            'clock_out_at' => $record->clock_out_at?->toISOString(),
            'needs_review' => $record->needs_review,
        ];

        $clockInAt = $record->clock_in_at;
        $clockInSource = $record->clock_in_source;
        if (! empty($data['clock_in_time'])) {
            $clockInAt = Carbon::parse($workDate.' '.$data['clock_in_time'], $tz)->utc();
            $clockInSource = 'manual';
        }

        $clockOutAt = $record->clock_out_at;
        $clockOutSource = $record->clock_out_source;
        if (! empty($data['clock_out_time'])) {
            $clockOutAt = Carbon::parse($workDate.' '.$data['clock_out_time'], $tz)->utc();
            $clockOutSource = 'manual';
        }

        if ($clockInAt !== null && $clockOutAt !== null && $clockOutAt->lessThanOrEqualTo($clockInAt)) {
            throw ValidationException::withMessages([
                'clock_out_time' => 'Jam pulang harus lebih besar dari jam masuk.',
            ]);
        }

        $schedule = $this->resolveSchedule($employee);
        $metrics = $this->calculateMetrics($workDate, $data['work_mode'], $clockInAt, $clockOutAt, $schedule, $tz);

        $finalStatus = in_array($data['status'], ['leave', 'sick', 'holiday', 'absent'], true)
            ? $data['status']
            : ($data['status'] === 'auto' ? $metrics['status'] : $data['status']);

        return DB::transaction(function () use ($record, $reviewer, $data, $old, $clockInAt, $clockInSource, $clockOutAt, $clockOutSource, $metrics, $finalStatus): AttendanceRecord {
            $record->update([
                'work_mode' => $data['work_mode'],
                'status' => $finalStatus,
                'clock_in_at' => $clockInAt,
                'clock_in_source' => $clockInSource,
                'clock_out_at' => $clockOutAt,
                'clock_out_source' => $clockOutSource,
                'late_minutes' => in_array($finalStatus, ['leave', 'sick', 'holiday', 'absent'], true) ? 0 : $metrics['late_minutes'],
                'early_leave_minutes' => in_array($finalStatus, ['leave', 'sick', 'holiday', 'absent'], true) ? 0 : $metrics['early_leave_minutes'],
                'work_minutes' => in_array($finalStatus, ['leave', 'sick', 'holiday', 'absent'], true) ? 0 : $metrics['work_minutes'],
                'needs_review' => false,
                'notes' => $data['notes'] ?? $record->notes,
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => now(),
            ]);

            AuditLogger::record('attendance.reviewed', $record, $old, [
                'status' => $record->status,
                'work_mode' => $record->work_mode,
                'clock_in_at' => $record->clock_in_at?->toISOString(),
                'clock_out_at' => $record->clock_out_at?->toISOString(),
                'needs_review' => false,
            ], $data['notes'] ?? null, $reviewer);

            return $record->refresh();
        });
    }

    /**
     * @param  array{work_date: string, work_mode: string, status: string, clock_in_time?: string|null, clock_out_time?: string|null, notes?: string|null}  $data
     */
    public function upsertManual(Employee $employee, User $actor, array $data): AttendanceRecord
    {
        /** @var Branch $branch */
        $branch = $employee->relationLoaded('branch') ? $employee->branch : $employee->branch()->firstOrFail();
        $tz = $branch->timezone ?: (string) config('hris.default_timezone', 'Asia/Jakarta');
        $workDate = $data['work_date'];

        $clockInAt = ! empty($data['clock_in_time']) ? Carbon::parse($workDate.' '.$data['clock_in_time'], $tz)->utc() : null;
        $clockOutAt = ! empty($data['clock_out_time']) ? Carbon::parse($workDate.' '.$data['clock_out_time'], $tz)->utc() : null;

        if ($clockInAt !== null && $clockOutAt !== null && $clockOutAt->lessThanOrEqualTo($clockInAt)) {
            throw ValidationException::withMessages([
                'clock_out_time' => 'Jam pulang harus lebih besar dari jam masuk.',
            ]);
        }

        $schedule = $this->resolveSchedule($employee);
        $metrics = $this->calculateMetrics($workDate, $data['work_mode'], $clockInAt, $clockOutAt, $schedule, $tz);
        $finalStatus = $data['status'] === 'auto' ? $metrics['status'] : $data['status'];
        $isNonWork = in_array($finalStatus, ['leave', 'sick', 'holiday', 'absent'], true);

        return DB::transaction(function () use ($employee, $branch, $actor, $data, $workDate, $clockInAt, $clockOutAt, $metrics, $finalStatus, $isNonWork): AttendanceRecord {
            $record = AttendanceRecord::query()->updateOrCreate(
                ['employee_id' => $employee->id, 'work_date' => $workDate],
                [
                    'branch_id' => $branch->id,
                    'work_mode' => $data['work_mode'],
                    'status' => $finalStatus,
                    'clock_in_at' => $clockInAt,
                    'clock_in_source' => $clockInAt !== null ? 'manual' : null,
                    'clock_out_at' => $clockOutAt,
                    'clock_out_source' => $clockOutAt !== null ? 'manual' : null,
                    'late_minutes' => $isNonWork ? 0 : $metrics['late_minutes'],
                    'early_leave_minutes' => $isNonWork ? 0 : $metrics['early_leave_minutes'],
                    'work_minutes' => $isNonWork ? 0 : $metrics['work_minutes'],
                    'needs_review' => false,
                    'notes' => $data['notes'] ?? null,
                    'reviewed_by' => $actor->id,
                    'reviewed_at' => now(),
                ],
            );

            AuditLogger::record('attendance.manual_saved', $record, null, [
                'employee_id' => $employee->id,
                'work_date' => $workDate,
                'status' => $finalStatus,
                'clock_in_at' => $clockInAt?->toISOString(),
                'clock_out_at' => $clockOutAt?->toISOString(),
            ], $data['notes'] ?? null, $actor);

            return $record;
        });
    }
}
