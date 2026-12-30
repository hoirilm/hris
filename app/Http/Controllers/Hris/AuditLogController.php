<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class AuditLogController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless($request->user()->canViewAuditLogs(), 403);

        $action = trim((string) $request->query('action', ''));
        $source = trim((string) $request->query('source', ''));

        $logs = AuditLog::query()
            ->with('actor:id,name,email')
            ->when($action !== '', fn ($q) => $q->where('action', 'like', $action.'%'))
            ->when(in_array($source, ['web', 'mobile', 'system'], true), fn ($q) => $q->where('source', $source))
            ->latest('id')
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
            ],
        ]);
    }
}
