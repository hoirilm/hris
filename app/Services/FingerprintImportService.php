<?php

namespace App\Services;

use App\Models\AttendanceImport;
use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Employee;
use App\Models\FingerprintLog;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

class FingerprintImportService
{
    public function __construct(private readonly AttendanceService $attendanceService) {}

    /**
     * Inspect uploaded CSV file and return detected delimiter, headers, and up to 5 preview rows.
     *
     * @return array{delimiter: string, headers: list<string>, sample_rows: list<list<string>>, suggested_mapping: array{pin: string, timestamp: string, punch_type: string}}
     */
    public function preview(UploadedFile $file): array
    {
        $path = $file->getRealPath();
        if ($path === false) {
            throw ValidationException::withMessages(['file' => 'File CSV tidak dapat dibaca.']);
        }

        $handle = fopen($path, 'r');
        if ($handle === false) {
            throw ValidationException::withMessages(['file' => 'Gagal membuka file CSV.']);
        }

        $firstLine = fgets($handle);
        if ($firstLine === false) {
            fclose($handle);
            throw ValidationException::withMessages(['file' => 'File CSV kosong.']);
        }

        $firstLine = $this->stripBom($firstLine);
        $delimiter = $this->detectDelimiter($firstLine);

        $headers = array_map(
            fn ($h) => trim((string) $h),
            str_getcsv($firstLine, $delimiter, '"', '\\'),
        );

        $sampleRows = [];
        while (count($sampleRows) < 5 && ($row = fgetcsv($handle, 0, $delimiter, '"', '\\')) !== false) {
            if ($row === [null] || count(array_filter($row, fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }
            $sampleRows[] = array_map(fn ($v) => trim((string) $v), $row);
        }
        fclose($handle);

        return [
            'delimiter' => $delimiter,
            'headers' => array_values($headers),
            'sample_rows' => $sampleRows,
            'suggested_mapping' => $this->guessMapping(array_values($headers)),
        ];
    }

    /**
     * Import raw CSV fingerprint punches with dedupe_key protection and merge into attendance_records.
     *
     * @param  array{pin_column: int, timestamp_column: int, punch_type_column?: int|null}  $mapping
     */
    public function import(
        Branch $branch,
        UploadedFile $file,
        array $mapping,
        string $sourceDevice,
        User $uploader,
    ): AttendanceImport {
        $path = $file->getRealPath();
        if ($path === false) {
            throw ValidationException::withMessages(['file' => 'File CSV tidak dapat dibaca.']);
        }

        $tz = $branch->timezone ?: (string) config('hris.default_timezone', 'Asia/Jakarta');
        $attachment = $this->attendanceService->storePrivateAttachment($file, 'attendance/imports/'.$branch->code, 'other', $uploader);

        $import = AttendanceImport::query()->create([
            'branch_id' => $branch->id,
            'attachment_id' => $attachment->id,
            'uploaded_by' => $uploader->id,
            'source_device' => $sourceDevice,
            'status' => 'processing',
        ]);

        $handle = fopen($path, 'r');
        if ($handle === false) {
            $import->update(['status' => 'failed', 'error_summary' => ['message' => 'Gagal membuka file CSV.']]);

            return $import;
        }

        $headerLine = fgets($handle);
        if ($headerLine === false) {
            fclose($handle);
            $import->update(['status' => 'failed', 'error_summary' => ['message' => 'File CSV kosong.']]);

            return $import;
        }

        $delimiter = $this->detectDelimiter($this->stripBom($headerLine));

        /** @var array<string, Employee> $employeesByPin */
        $employeesByPin = Employee::query()
            ->with('workSchedule')
            ->where('branch_id', $branch->id)
            ->whereNotNull('fingerprint_pin')
            ->get()
            ->keyBy(fn (Employee $e) => trim((string) $e->fingerprint_pin))
            ->all();

        $totalRows = 0;
        $matchedRows = 0;
        $duplicateRows = 0;
        $unmatchedRows = 0;
        $errors = [];
        $unmatchedPins = [];
        /** @var array<string, array{employee: Employee, date: string, punches: list<Carbon>, log_ids: list<int>}> $grouped */
        $grouped = [];

        $rowNum = 1;
        while (($row = fgetcsv($handle, 0, $delimiter, '"', '\\')) !== false) {
            $rowNum++;
            if ($row === [null] || count(array_filter($row, fn ($v) => trim((string) $v) !== '')) === 0) {
                continue;
            }
            $totalRows++;

            $pin = trim((string) ($row[$mapping['pin_column']] ?? ''));
            $rawTime = trim((string) ($row[$mapping['timestamp_column']] ?? ''));
            $rawType = isset($mapping['punch_type_column']) && $mapping['punch_type_column'] !== null
                ? mb_strtolower(trim((string) ($row[$mapping['punch_type_column']] ?? '')))
                : '';

            if ($pin === '' || $rawTime === '') {
                if (count($errors) < 25) {
                    $errors[] = "Baris {$rowNum}: PIN atau waktu scan kosong.";
                }

                continue;
            }

            $punchedAt = $this->parseTimestamp($rawTime, $tz);
            if ($punchedAt === null) {
                if (count($errors) < 25) {
                    $errors[] = "Baris {$rowNum}: Format waktu tidak dikenali ({$rawTime}).";
                }

                continue;
            }

            $punchType = $this->normalizePunchType($rawType);
            $punchedUtc = $punchedAt->copy()->utc();
            $dedupeKey = hash('sha256', $branch->id.'|'.$pin.'|'.$punchedUtc->toIso8601String());

            $employee = $employeesByPin[$pin] ?? null;
            $matchStatus = $employee !== null ? 'matched' : 'unmatched_pin';

            $inserted = DB::table('fingerprint_logs')->insertOrIgnore([
                'import_id' => $import->id,
                'branch_id' => $branch->id,
                'employee_id' => $employee?->id,
                'fingerprint_pin' => $pin,
                'punched_at' => $punchedUtc->toIso8601String(),
                'punch_type' => $punchType,
                'dedupe_key' => $dedupeKey,
                'match_status' => $matchStatus,
                'created_at' => now(),
            ]);

            if ($inserted === 0) {
                $duplicateRows++;

                continue;
            }

            if ($employee === null) {
                $unmatchedRows++;
                $unmatchedPins[$pin] = true;

                continue;
            }

            $matchedRows++;
            $localDate = $punchedAt->toDateString();
            $groupKey = $employee->id.'|'.$localDate;

            $logId = (int) FingerprintLog::query()->where('dedupe_key', $dedupeKey)->value('id');
            if (! isset($grouped[$groupKey])) {
                $grouped[$groupKey] = [
                    'employee' => $employee,
                    'date' => $localDate,
                    'punches' => [],
                    'log_ids' => [],
                ];
            }
            $grouped[$groupKey]['punches'][] = $punchedUtc;
            if ($logId > 0) {
                $grouped[$groupKey]['log_ids'][] = $logId;
            }
        }
        fclose($handle);

        $conflicts = 0;
        DB::transaction(function () use ($grouped, $branch, $tz, &$conflicts): void {
            foreach ($grouped as $item) {
                $employee = $item['employee'];
                $workDate = $item['date'];
                $punches = $item['punches'];
                usort($punches, fn (Carbon $a, Carbon $b) => $a->getTimestamp() <=> $b->getTimestamp());

                $earliest = $punches[0];
                $latest = count($punches) > 1 ? $punches[count($punches) - 1] : null;
                if ($latest !== null && $latest->equalTo($earliest)) {
                    $latest = null;
                }

                $existing = AttendanceRecord::query()
                    ->where('employee_id', $employee->id)
                    ->whereDate('work_date', $workDate)
                    ->first();

                $schedule = $this->attendanceService->resolveSchedule($employee);

                if ($existing === null) {
                    $metrics = $this->attendanceService->calculateMetrics($workDate, 'wfo', $earliest, $latest, $schedule, $tz);
                    $status = $latest === null && $workDate >= Carbon::now($tz)->toDateString()
                        ? ($metrics['late_minutes'] > 0 ? 'late' : 'present')
                        : ($latest === null ? 'incomplete' : $metrics['status']);

                    AttendanceRecord::query()->create([
                        'employee_id' => $employee->id,
                        'branch_id' => $branch->id,
                        'work_date' => $workDate,
                        'work_mode' => 'wfo',
                        'status' => $status,
                        'clock_in_at' => $earliest,
                        'clock_in_source' => 'fingerprint',
                        'clock_out_at' => $latest,
                        'clock_out_source' => $latest !== null ? 'fingerprint' : null,
                        'late_minutes' => $metrics['late_minutes'],
                        'early_leave_minutes' => $metrics['early_leave_minutes'],
                        'work_minutes' => $metrics['work_minutes'],
                        'needs_review' => $latest === null,
                        'notes' => $latest === null ? 'Scan fingerprint hanya 1 kali, perlu tinjauan HR.' : null,
                    ]);

                    continue;
                }

                // If existing record came from web/mobile_pwa/manual/leave/sick, do not overwrite; flag conflict!
                if (in_array($existing->clock_in_source, ['web', 'mobile_pwa', 'manual'], true) || in_array($existing->status, ['leave', 'sick'], true)) {
                    $conflicts++;
                    FingerprintLog::query()->whereIn('id', $item['log_ids'])->update(['match_status' => 'conflict']);
                    $conflictNote = 'Konflik data fingerprint pada '.$earliest->copy()->setTimezone($tz)->format('H:i')
                        .($latest !== null ? ' - '.$latest->copy()->setTimezone($tz)->format('H:i') : '').'.';
                    $existing->update([
                        'needs_review' => true,
                        'notes' => trim(($existing->notes ? $existing->notes.' ' : '').$conflictNote),
                    ]);

                    continue;
                }

                // Existing is fingerprint-based (or empty): merge earliest in and latest out
                $mergedIn = $existing->clock_in_at === null || $earliest->lessThan($existing->clock_in_at)
                    ? $earliest
                    : $existing->clock_in_at;
                $candidateOut = $latest ?? $earliest;
                $mergedOut = $existing->clock_out_at;
                if (! $candidateOut->equalTo($mergedIn) && ($mergedOut === null || $candidateOut->greaterThan($mergedOut))) {
                    $mergedOut = $candidateOut;
                }

                $metrics = $this->attendanceService->calculateMetrics($workDate, $existing->work_mode, $mergedIn, $mergedOut, $schedule, $tz);
                $existing->update([
                    'clock_in_at' => $mergedIn,
                    'clock_in_source' => 'fingerprint',
                    'clock_out_at' => $mergedOut,
                    'clock_out_source' => $mergedOut !== null ? 'fingerprint' : null,
                    'late_minutes' => $metrics['late_minutes'],
                    'early_leave_minutes' => $metrics['early_leave_minutes'],
                    'work_minutes' => $metrics['work_minutes'],
                    'status' => $mergedOut === null && $workDate < Carbon::now($tz)->toDateString() ? 'incomplete' : $metrics['status'],
                ]);
            }
        });

        $import->update([
            'total_rows' => $totalRows,
            'matched_rows' => $matchedRows,
            'duplicate_rows' => $duplicateRows,
            'unmatched_rows' => $unmatchedRows,
            'status' => 'completed',
            'error_summary' => [
                'errors' => $errors,
                'unmatched_pins' => array_slice(array_keys($unmatchedPins), 0, 50),
                'conflicts' => $conflicts,
            ],
        ]);

        AuditLogger::record('attendance.fingerprint_imported', $import, null, [
            'branch_code' => $branch->code,
            'source_device' => $sourceDevice,
            'total_rows' => $totalRows,
            'matched_rows' => $matchedRows,
            'duplicate_rows' => $duplicateRows,
            'unmatched_rows' => $unmatchedRows,
            'conflicts' => $conflicts,
        ], null, $uploader);

        return $import->refresh();
    }

    private function stripBom(string $line): string
    {
        return preg_replace('/^\xEF\xBB\xBF/', '', $line) ?? $line;
    }

    private function detectDelimiter(string $line): string
    {
        $counts = [
            ',' => substr_count($line, ','),
            ';' => substr_count($line, ';'),
            "\t" => substr_count($line, "\t"),
        ];
        arsort($counts);

        return (string) array_key_first($counts);
    }

    /**
     * @param  list<string>  $headers
     * @return array{pin: string, timestamp: string, punch_type: string}
     */
    private function guessMapping(array $headers): array
    {
        $pin = '0';
        $timestamp = count($headers) > 1 ? '1' : '0';
        $punchType = '';

        foreach ($headers as $idx => $raw) {
            $h = mb_strtolower($raw);
            if (preg_match('/(pin|user.?id|emp.?id|enroll|id.?mesin|ac.?no|badge|nip)/', $h) === 1) {
                $pin = (string) $idx;
            } elseif (preg_match('/(time|date|datetime|waktu|jam|scan|punch.?at|timestamp)/', $h) === 1) {
                $timestamp = (string) $idx;
            } elseif (preg_match('/(type|state|status|in.?out|arah|tipe)/', $h) === 1) {
                $punchType = (string) $idx;
            }
        }

        return [
            'pin' => $pin,
            'timestamp' => $timestamp,
            'punch_type' => $punchType,
        ];
    }

    private function parseTimestamp(string $raw, string $timezone): ?Carbon
    {
        $formats = [
            'Y-m-d H:i:s',
            'Y-m-d H:i',
            'd/m/Y H:i:s',
            'd/m/Y H:i',
            'd-m-Y H:i:s',
            'd-m-Y H:i',
            'm/d/Y H:i:s',
            'm/d/Y H:i',
            'Y/m/d H:i:s',
            'Y/m/d H:i',
        ];

        foreach ($formats as $format) {
            try {
                $dt = Carbon::createFromFormat($format, $raw, $timezone);
                if ($dt !== false) {
                    return $dt;
                }
            } catch (Throwable) {
                // try next format
            }
        }

        try {
            return Carbon::parse($raw, $timezone);
        } catch (Throwable) {
            return null;
        }
    }

    private function normalizePunchType(string $raw): string
    {
        return match (true) {
            in_array($raw, ['in', 'i', '0', 'c/in', 'check-in', 'checkin', 'masuk'], true) => 'in',
            in_array($raw, ['out', 'o', '1', 'c/out', 'check-out', 'checkout', 'keluar', 'pulang'], true) => 'out',
            default => 'unknown',
        };
    }
}
