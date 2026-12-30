<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AttendanceRecord;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;

class AttendanceController extends Controller
{
    public function __construct(private readonly AttendanceService $attendanceService) {}

    public function today(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with(['branch', 'workSchedule'])->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $tz = $employee->branch?->timezone ?? (string) config('hris.default_timezone', 'Asia/Jakarta');
        $today = Carbon::now($tz)->toDateString();
        $schedule = $this->attendanceService->resolveSchedule($employee);

        $record = AttendanceRecord::query()
            ->with(['clockInSelfie:id,public_id,mime_type', 'clockOutSelfie:id,public_id,mime_type'])
            ->where('employee_id', $employee->id)
            ->whereDate('work_date', $today)
            ->first();

        return response()->json([
            'server_now' => Carbon::now($tz)->toIso8601String(),
            'today' => $today,
            'timezone' => $tz,
            'schedule' => $schedule !== null ? [
                'name' => $schedule->name,
                'start_time' => substr((string) $schedule->start_time, 0, 5),
                'end_time' => substr((string) $schedule->end_time, 0, 5),
                'late_grace_minutes' => $schedule->late_grace_minutes,
                'work_days' => $schedule->workDaysArray(),
            ] : null,
            'record' => $record !== null ? $this->serialize($record, $tz) : null,
        ]);
    }

    public function history(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with('branch')->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $tz = $employee->branch?->timezone ?? (string) config('hris.default_timezone', 'Asia/Jakarta');
        $month = (string) $request->query('month', Carbon::now($tz)->format('Y-m'));
        if (preg_match('/^\d{4}-\d{2}$/', $month) !== 1) {
            $month = Carbon::now($tz)->format('Y-m');
        }

        $start = Carbon::createFromFormat('Y-m-d', $month.'-01', $tz)->startOfMonth();
        $end = $start->copy()->endOfMonth();

        $records = AttendanceRecord::query()
            ->with(['clockInSelfie:id,public_id,mime_type', 'clockOutSelfie:id,public_id,mime_type'])
            ->where('employee_id', $employee->id)
            ->whereBetween('work_date', [$start->toDateString(), $end->toDateString()])
            ->orderByDesc('work_date')
            ->get()
            ->map(fn (AttendanceRecord $r) => $this->serialize($r, $tz))
            ->values();

        return response()->json([
            'month' => $month,
            'records' => $records,
        ]);
    }

    public function clockIn(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with(['branch', 'workSchedule'])->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $data = $request->validate([
            'work_mode' => ['required', Rule::in(['wfo', 'wfa'])],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'notes' => ['nullable', 'string', 'max:500'],
            'is_mock_location' => ['nullable', 'boolean'],
            'selfie' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $isMock = (bool) ($data['is_mock_location'] ?? false);
        if ($isMock) {
            $data['notes'] = trim(($data['notes'] ?? '').' [PERINGATAN: Terdeteksi mock/fake GPS dari perangkat mobile.]');
        }

        $record = $this->attendanceService->clockIn(
            $employee,
            $data,
            $request->file('selfie'),
            $user,
            'mobile_pwa',
        );

        if ($isMock) {
            $record->update(['needs_review' => true]);
            AuditLogger::record('attendance.mock_gps_detected', $record, null, [
                'work_date' => $record->work_date->toDateString(),
                'work_mode' => $record->work_mode,
            ], null, $user, $request);
        }

        $tz = $employee->branch?->timezone ?? (string) config('hris.default_timezone', 'Asia/Jakarta');

        return response()->json([
            'message' => $record->needs_review
                ? 'Clock-In tercatat namun ditandai perlu tinjauan HR.'
                : 'Clock-In berhasil dicatat.',
            'record' => $this->serialize($record->refresh()->load(['clockInSelfie:id,public_id,mime_type', 'clockOutSelfie:id,public_id,mime_type']), $tz),
        ], 201);
    }

    public function clockOut(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with(['branch', 'workSchedule'])->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $data = $request->validate([
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'notes' => ['nullable', 'string', 'max:500'],
            'is_mock_location' => ['nullable', 'boolean'],
            'selfie' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $isMock = (bool) ($data['is_mock_location'] ?? false);
        if ($isMock) {
            $data['notes'] = trim(($data['notes'] ?? '').' [PERINGATAN: Terdeteksi mock/fake GPS saat Clock-Out.]');
        }

        $record = $this->attendanceService->clockOut(
            $employee,
            $data,
            $request->file('selfie'),
            $user,
            'mobile_pwa',
        );

        if ($isMock) {
            $record->update(['needs_review' => true]);
            AuditLogger::record('attendance.mock_gps_detected', $record, null, [
                'work_date' => $record->work_date->toDateString(),
                'phase' => 'clock_out',
            ], null, $user, $request);
        }

        $tz = $employee->branch?->timezone ?? (string) config('hris.default_timezone', 'Asia/Jakarta');

        return response()->json([
            'message' => 'Clock-Out berhasil dicatat.',
            'record' => $this->serialize($record->refresh()->load(['clockInSelfie:id,public_id,mime_type', 'clockOutSelfie:id,public_id,mime_type']), $tz),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serialize(AttendanceRecord $record, string $tz): array
    {
        $ttl = (int) config('hris.signed_url_ttl_minutes', 15);

        return [
            'id' => $record->id,
            'work_date' => $record->work_date->toDateString(),
            'work_mode' => $record->work_mode,
            'status' => $record->status,
            'clock_in_at' => $record->clock_in_at?->copy()->setTimezone($tz)->toIso8601String(),
            'clock_in_source' => $record->clock_in_source,
            'clock_in_distance_m' => $record->clock_in_distance_m,
            'clock_in_selfie_id' => $record->clockInSelfie?->public_id,
            'clock_in_selfie_url' => $record->clockInSelfie !== null
                ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $record->clockInSelfie->public_id, 'inline' => 1])
                : null,
            'clock_out_at' => $record->clock_out_at?->copy()->setTimezone($tz)->toIso8601String(),
            'clock_out_source' => $record->clock_out_source,
            'clock_out_distance_m' => $record->clock_out_distance_m,
            'clock_out_selfie_id' => $record->clockOutSelfie?->public_id,
            'clock_out_selfie_url' => $record->clockOutSelfie !== null
                ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $record->clockOutSelfie->public_id, 'inline' => 1])
                : null,
            'late_minutes' => $record->late_minutes,
            'early_leave_minutes' => $record->early_leave_minutes,
            'work_minutes' => $record->work_minutes,
            'needs_review' => $record->needs_review,
            'notes' => $record->notes,
        ];
    }
}
