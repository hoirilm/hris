<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AuditLogController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless($request->user()->canViewAuditLogs(), 403);

        $action = trim((string) $request->query('action', ''));
        $source = trim((string) $request->query('source', ''));
        $actor = trim((string) $request->query('actor', ''));
        $entityType = trim((string) $request->query('entity_type', ''));
        $dateFrom = trim((string) $request->query('date_from', ''));
        $dateTo = trim((string) $request->query('date_to', ''));

        $query = $this->filteredQuery($action, $source, $actor, $entityType, $dateFrom, $dateTo);

        $logs = $query
            ->paginate(25)
            ->withQueryString()
            ->through(fn (AuditLog $log) => [
                'id' => $log->id,
                'action' => $log->action,
                'entity_type' => $log->entity_type,
                'entity_id' => $log->entity_id,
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
            ]);

        return Inertia::render('pengaturan/audit-log', [
            'logs' => $logs,
            'filters' => [
                'action' => $action,
                'source' => $source,
                'actor' => $actor,
                'entity_type' => $entityType,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
            ],
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        abort_unless($request->user()->canViewAuditLogs(), 403);

        $query = $this->filteredQuery(
            trim((string) $request->query('action', '')),
            trim((string) $request->query('source', '')),
            trim((string) $request->query('actor', '')),
            trim((string) $request->query('entity_type', '')),
            trim((string) $request->query('date_from', '')),
            trim((string) $request->query('date_to', '')),
        );

        $filename = 'audit-log-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($query): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fputcsv($out, ['ID', 'Waktu', 'Aksi', 'Sumber', 'Pelaku', 'Email Pelaku', 'Entitas', 'ID Entitas', 'IP', 'Alasan']);
            $query->limit(2000)->get()->each(function (AuditLog $log) use ($out): void {
                fputcsv($out, [
                    $log->id,
                    $log->created_at?->toIso8601String(),
                    $log->action,
                    $log->source ?? 'web',
                    $log->actor?->name ?? 'Sistem',
                    $log->actor?->email ?? '',
                    $log->entity_type ?? '',
                    $log->entity_id ?? '',
                    $log->ip_address ?? '',
                    $log->reason ?? '',
                ]);
            });
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function filteredQuery(
        string $action,
        string $source,
        string $actor,
        string $entityType,
        string $dateFrom,
        string $dateTo,
    ) {
        return AuditLog::query()
            ->with('actor:id,name,email')
            ->when($action !== '', fn ($q) => $q->where('action', 'like', $action.'%'))
            ->when(in_array($source, ['web', 'mobile', 'system'], true), fn ($q) => $q->where('source', $source))
            ->when($entityType !== '', fn ($q) => $q->where('entity_type', 'like', '%'.$entityType.'%'))
            ->when($actor !== '', function ($q) use ($actor): void {
                $like = '%'.mb_strtolower($actor).'%';
                $q->whereHas('actor', fn ($a) => $a->whereRaw('LOWER(name) LIKE ? OR LOWER(email) LIKE ?', [$like, $like]));
            })
            ->when($dateFrom !== '', fn ($q) => $q->whereDate('created_at', '>=', $dateFrom))
            ->when($dateTo !== '', fn ($q) => $q->whereDate('created_at', '<=', $dateTo))
            ->latest('id');
    }
}
