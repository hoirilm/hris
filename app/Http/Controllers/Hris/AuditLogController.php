<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Employee;
use App\Services\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AuditLogController extends Controller
{
    private const EXPORT_LIMIT = 2000;

    public function index(Request $request): Response
    {
        abort_unless($request->user()->canViewAuditLogs(), 403);

        $filters = $this->extractFilters($request);

        $paginator = $this->filteredQuery($filters)
            ->latest('id')
            ->paginate(25)
            ->withQueryString();

        $employeeIds = collect($paginator->items())
            ->where('entity_type', 'Employee')
            ->pluck('entity_id')
            ->filter()
            ->unique()
            ->values();

        $employeePublicIds = $employeeIds->isNotEmpty()
            ? Employee::query()->whereIn('id', $employeeIds)->pluck('public_id', 'id')
            : collect();

        $logs = $paginator->through(function (AuditLog $log) use ($employeePublicIds): array {
            $entityUrl = null;
            if ($log->entity_type === 'Employee' && $log->entity_id !== null) {
                $publicId = $employeePublicIds->get($log->entity_id);
                if (is_string($publicId) && $publicId !== '') {
                    $entityUrl = "/karyawan/{$publicId}";
                }
            }

            return [
                'id' => $log->id,
                'action' => $log->action,
                'entity_type' => $log->entity_type,
                'entity_id' => $log->entity_id,
                'entity_url' => $entityUrl,
                'actor_name' => $log->actor?->name ?? 'Sistem',
                'actor_email' => $log->actor?->email,
                'old_values' => $log->old_values,
                'new_values' => $log->new_values,
                'reason' => $log->reason,
                'ip_address' => $log->ip_address,
                'source' => $log->source ?? 'web',
                'latitude' => $log->latitude,
                'longitude' => $log->longitude,
                'user_agent' => $log->user_agent,
                'created_at' => $log->created_at?->toISOString(),
            ];
        });

        return Inertia::render('pengaturan/audit-log', [
            'logs' => $logs,
            'filters' => [
                'action' => $filters['action'],
                'source' => $filters['source'],
                'actor' => $filters['actor'],
                'entity_type' => $filters['entity_type'],
                'date_from' => $filters['date_from'],
                'date_to' => $filters['date_to'],
            ],
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user->canViewAuditLogs(), 403);

        $filters = $this->extractFilters($request);

        AuditLogger::record(
            'audit_log.exported',
            null,
            null,
            [
                'filters' => array_filter($filters, fn (string $v) => $v !== ''),
                'limit' => self::EXPORT_LIMIT,
            ],
            'Ekspor CSV Audit Log',
            $user,
            $request,
        );

        $query = $this->filteredQuery($filters);
        $filename = 'audit-log-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($query): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }

            // UTF-8 BOM for clean Excel display of Indonesian characters
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'ID',
                'Waktu',
                'Aksi',
                'Sumber',
                'Pelaku',
                'Email Pelaku',
                'Entitas',
                'ID Entitas',
                'IP',
                'Latitude',
                'Longitude',
                'User-Agent',
                'Alasan',
            ]);

            $written = 0;
            $query->chunkByIdDesc(250, function ($rows) use ($out, &$written): bool {
                foreach ($rows as $log) {
                    if ($written >= self::EXPORT_LIMIT) {
                        return false;
                    }

                    fputcsv($out, [
                        $log->id,
                        $this->safeCsvCell($log->created_at?->toIso8601String() ?? ''),
                        $this->safeCsvCell($log->action),
                        $this->safeCsvCell($log->source ?? 'web'),
                        $this->safeCsvCell($log->actor?->name ?? 'Sistem'),
                        $this->safeCsvCell($log->actor?->email ?? ''),
                        $this->safeCsvCell($log->entity_type ?? ''),
                        $log->entity_id ?? '',
                        $this->safeCsvCell($log->ip_address ?? ''),
                        $log->latitude ?? '',
                        $log->longitude ?? '',
                        $this->safeCsvCell($log->user_agent ?? ''),
                        $this->safeCsvCell($log->reason ?? ''),
                    ]);
                    $written++;
                }

                return $written < self::EXPORT_LIMIT;
            });

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * @return array{action: string, source: string, actor: string, entity_type: string, date_from: string, date_to: string}
     */
    private function extractFilters(Request $request): array
    {
        $source = trim((string) $request->query('source', ''));

        return [
            'action' => mb_substr(trim((string) $request->query('action', '')), 0, 100),
            'source' => in_array($source, ['web', 'mobile', 'system'], true) ? $source : '',
            'actor' => mb_substr(trim((string) $request->query('actor', '')), 0, 100),
            'entity_type' => mb_substr(trim((string) $request->query('entity_type', '')), 0, 100),
            'date_from' => $this->normalizeDate(trim((string) $request->query('date_from', ''))),
            'date_to' => $this->normalizeDate(trim((string) $request->query('date_to', ''))),
        ];
    }

    /**
     * @param  array{action: string, source: string, actor: string, entity_type: string, date_from: string, date_to: string}  $filters
     * @return Builder<AuditLog>
     */
    private function filteredQuery(array $filters): Builder
    {
        $tz = (string) config('app.timezone', 'Asia/Jakarta');

        return AuditLog::query()
            ->with('actor:id,name,email')
            ->when($filters['action'] !== '', function (Builder $q) use ($filters): void {
                $pattern = $this->escapeLike(mb_strtolower($filters['action'])).'%';
                $q->whereRaw("LOWER(action) LIKE ? ESCAPE '\\'", [$pattern]);
            })
            ->when($filters['source'] !== '', fn (Builder $q) => $q->where('source', $filters['source']))
            ->when($filters['entity_type'] !== '', function (Builder $q) use ($filters): void {
                $pattern = '%'.$this->escapeLike(mb_strtolower($filters['entity_type'])).'%';
                $q->whereRaw("LOWER(entity_type) LIKE ? ESCAPE '\\'", [$pattern]);
            })
            ->when($filters['actor'] !== '', function (Builder $q) use ($filters): void {
                $pattern = '%'.$this->escapeLike(mb_strtolower($filters['actor'])).'%';
                $q->whereHas('actor', fn (Builder $a) => $a->where(function (Builder $sub) use ($pattern): void {
                    $sub->whereRaw("LOWER(name) LIKE ? ESCAPE '\\'", [$pattern])
                        ->orWhereRaw("LOWER(email) LIKE ? ESCAPE '\\'", [$pattern]);
                }));
            })
            ->when($filters['date_from'] !== '', function (Builder $q) use ($filters, $tz): void {
                $start = CarbonImmutable::createFromFormat('!Y-m-d', $filters['date_from'], $tz);
                if ($start !== null) {
                    $q->where('created_at', '>=', $start->startOfDay());
                }
            })
            ->when($filters['date_to'] !== '', function (Builder $q) use ($filters, $tz): void {
                $end = CarbonImmutable::createFromFormat('!Y-m-d', $filters['date_to'], $tz);
                if ($end !== null) {
                    $q->where('created_at', '<=', $end->endOfDay());
                }
            });
    }

    private function normalizeDate(string $value): string
    {
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
            return '';
        }

        $tz = (string) config('app.timezone', 'Asia/Jakarta');
        $parsed = CarbonImmutable::createFromFormat('!Y-m-d', $value, $tz);

        return ($parsed !== null && $parsed->format('Y-m-d') === $value) ? $value : '';
    }

    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }

    /**
     * Neutralize CSV formula injection in Excel/Sheets (leading =, +, -, @, tab, CR).
     */
    private function safeCsvCell(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }
}
