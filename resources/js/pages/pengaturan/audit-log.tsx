import { Head, router } from '@inertiajs/react';
import {
    Download,
    ExternalLink,
    Eye,
    MapPin,
    Monitor,
    Server,
    ShieldCheck,
    Smartphone,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { formatDateTimeId } from '@/lib/format';

type LogRow = {
    id: number;
    action: string;
    entity_type: string | null;
    entity_id: number | null;
    actor_name: string;
    actor_email: string | null;
    old_values: Record<string, unknown> | null;
    new_values: Record<string, unknown> | null;
    reason: string | null;
    ip_address: string | null;
    source: 'web' | 'mobile' | 'system' | string;
    latitude: number | null;
    longitude: number | null;
    user_agent: string | null;
    created_at: string | null;
};

type Props = {
    logs: {
        data: LogRow[];
        last_page: number;
        links: Array<{ url: string | null; label: string; active: boolean }>;
    };
    filters: {
        action: string;
        source: string;
        actor?: string;
        entity_type?: string;
        date_from?: string;
        date_to?: string;
    };
};

function SourceBadge({ source }: { source: string }) {
    if (source === 'mobile') {
        return (
            <Badge variant="info" className="gap-1 text-[11px]">
                <Smartphone className="size-3" />
                Mobile
            </Badge>
        );
    }
    if (source === 'system') {
        return (
            <Badge variant="outline" className="gap-1 text-[11px]">
                <Server className="size-3" />
                Sistem
            </Badge>
        );
    }
    return (
        <Badge variant="outline" className="gap-1 text-[11px]">
            <Monitor className="size-3" />
            Web
        </Badge>
    );
}

export default function AuditLogPage({ logs, filters }: Props) {
    const [action, setAction] = useState(filters.action);
    const [source, setSource] = useState(filters.source || 'all');
    const [actor, setActor] = useState(filters.actor || '');
    const [entityType, setEntityType] = useState(filters.entity_type || '');
    const [dateFrom, setDateFrom] = useState(filters.date_from || '');
    const [dateTo, setDateTo] = useState(filters.date_to || '');
    const [selectedLog, setSelectedLog] = useState<LogRow | null>(null);

    const buildParams = (
        nextAction = action,
        nextSource = source,
        nextActor = actor,
        nextEntity = entityType,
        nextFrom = dateFrom,
        nextTo = dateTo,
    ) => ({
        ...(nextAction.trim() ? { action: nextAction.trim() } : {}),
        ...(nextSource !== 'all' ? { source: nextSource } : {}),
        ...(nextActor.trim() ? { actor: nextActor.trim() } : {}),
        ...(nextEntity.trim() ? { entity_type: nextEntity.trim() } : {}),
        ...(nextFrom ? { date_from: nextFrom } : {}),
        ...(nextTo ? { date_to: nextTo } : {}),
    });

    const applyFilters = (nextAction: string, nextSource: string) => {
        router.get(
            '/pengaturan/audit-log',
            buildParams(nextAction, nextSource),
            { preserveState: true },
        );
    };

    const exportHref = `/pengaturan/audit-log/export?${new URLSearchParams(buildParams()).toString()}`;

    const previewJson = (val: Record<string, unknown> | null) => {
        if (!val || Object.keys(val).length === 0) return '-';
        return JSON.stringify(val, null, 0);
    };

    const prettyJson = (val: Record<string, unknown> | null) => {
        if (!val || Object.keys(val).length === 0) return '(kosong)';
        return JSON.stringify(val, null, 2);
    };

    const hasCoords = (log: LogRow) =>
        log.latitude !== null && log.longitude !== null;

    return (
        <>
            <Head title="Audit Log" />
            <div className="flex flex-1 flex-col gap-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                            <ShieldCheck className="size-5" />
                            Audit Log (Append-Only)
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Jejak keamanan sistem lengkap dengan sumber akses
                            (Web/Mobile) dan lokasi GPS bila tersedia.
                        </p>
                    </div>
                    <form
                        className="flex flex-wrap gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            applyFilters(action, source);
                        }}
                    >
                        <Select
                            value={source}
                            onValueChange={(v) => {
                                setSource(v);
                                applyFilters(action, v);
                            }}
                        >
                            <SelectTrigger className="h-9 w-36 text-xs">
                                <SelectValue placeholder="Semua Sumber" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Sumber
                                </SelectItem>
                                <SelectItem value="web">Web</SelectItem>
                                <SelectItem value="mobile">Mobile</SelectItem>
                                <SelectItem value="system">Sistem</SelectItem>
                            </SelectContent>
                        </Select>
                        <Input
                            value={action}
                            onChange={(e) => setAction(e.target.value)}
                            placeholder="Aksi (mis. employee.)"
                            className="h-9 w-40 text-xs"
                        />
                        <Input
                            value={actor}
                            onChange={(e) => setActor(e.target.value)}
                            placeholder="Nama/email pelaku"
                            className="h-9 w-40 text-xs"
                        />
                        <Input
                            value={entityType}
                            onChange={(e) => setEntityType(e.target.value)}
                            placeholder="Entitas"
                            className="h-9 w-28 text-xs"
                        />
                        <Input
                            type="date"
                            value={dateFrom}
                            onChange={(e) => setDateFrom(e.target.value)}
                            aria-label="Dari tanggal"
                            className="h-9 w-36 text-xs"
                        />
                        <Input
                            type="date"
                            value={dateTo}
                            onChange={(e) => setDateTo(e.target.value)}
                            aria-label="Sampai tanggal"
                            className="h-9 w-36 text-xs"
                        />
                        <Button type="submit" variant="outline" size="sm">
                            Filter
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                            <a href={exportHref}>
                                <Download className="size-3.5" />
                                CSV
                            </a>
                        </Button>
                    </form>
                </div>

                <Card className="overflow-hidden">
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-3">Waktu</th>
                                        <th className="px-4 py-3">Aksi</th>
                                        <th className="px-4 py-3">Sumber</th>
                                        <th className="px-4 py-3">Pelaku</th>
                                        <th className="px-4 py-3">Entitas</th>
                                        <th className="px-4 py-3">
                                            Perubahan (Redacted)
                                        </th>
                                        <th className="px-4 py-3">
                                            IP / Lokasi
                                        </th>
                                        <th className="px-4 py-3 text-right">
                                            Detail
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {logs.data.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={8}
                                                className="px-4 py-8 text-center text-muted-foreground"
                                            >
                                                Belum ada catatan audit.
                                            </td>
                                        </tr>
                                    ) : (
                                        logs.data.map((log) => (
                                            <tr
                                                key={log.id}
                                                onClick={() =>
                                                    setSelectedLog(log)
                                                }
                                                className="cursor-pointer align-top transition-colors hover:bg-muted/35"
                                            >
                                                <td className="px-4 py-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                                                    {formatDateTimeId(
                                                        log.created_at,
                                                    )}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <Badge
                                                        variant="outline"
                                                        className="font-mono text-xs"
                                                    >
                                                        {log.action}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap">
                                                    <SourceBadge
                                                        source={log.source}
                                                    />
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="font-medium">
                                                        {log.actor_name}
                                                    </div>
                                                    {log.actor_email && (
                                                        <div className="text-xs text-muted-foreground">
                                                            {log.actor_email}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-xs whitespace-nowrap text-muted-foreground">
                                                    {log.entity_type ?? '-'}
                                                    {log.entity_id
                                                        ? ` #${log.entity_id}`
                                                        : ''}
                                                </td>
                                                <td className="max-w-xs px-4 py-3">
                                                    <div className="truncate rounded bg-muted/50 p-1.5 font-mono text-[11px]">
                                                        {previewJson(
                                                            log.new_values,
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-xs whitespace-nowrap">
                                                    <div className="font-mono text-muted-foreground">
                                                        {log.ip_address ?? '-'}
                                                    </div>
                                                    {hasCoords(log) && (
                                                        <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-primary">
                                                            <MapPin className="size-3" />
                                                            {log.latitude?.toFixed(
                                                                4,
                                                            )}
                                                            ,{' '}
                                                            {log.longitude?.toFixed(
                                                                4,
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 text-right">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setSelectedLog(log);
                                                        }}
                                                    >
                                                        <Eye className="size-3.5" />
                                                        Lihat
                                                    </Button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>

                {logs.last_page > 1 && (
                    <div className="flex justify-end gap-1.5">
                        {logs.links.map((l, i) => (
                            <Button
                                key={i}
                                size="sm"
                                variant={l.active ? 'default' : 'outline'}
                                disabled={!l.url}
                                onClick={() => l.url && router.visit(l.url)}
                            >
                                <span
                                    dangerouslySetInnerHTML={{
                                        __html: l.label,
                                    }}
                                />
                            </Button>
                        ))}
                    </div>
                )}
            </div>

            {/* Detail Audit Log Dialog */}
            <Dialog
                open={selectedLog !== null}
                onOpenChange={(o) => !o && setSelectedLog(null)}
            >
                <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex flex-wrap items-center gap-2 text-base">
                            Detail Audit Log #{selectedLog?.id}
                            {selectedLog && (
                                <>
                                    <Badge
                                        variant="outline"
                                        className="font-mono text-xs"
                                    >
                                        {selectedLog.action}
                                    </Badge>
                                    <SourceBadge source={selectedLog.source} />
                                </>
                            )}
                        </DialogTitle>
                        <DialogDescription>
                            {formatDateTimeId(selectedLog?.created_at)} · Jejak
                            keamanan bersifat append-only (nilai sensitif
                            otomatis disamarkan).
                        </DialogDescription>
                    </DialogHeader>

                    {selectedLog && (
                        <div className="space-y-4 text-sm">
                            <dl className="grid gap-x-4 gap-y-2.5 rounded-xl border bg-muted/25 p-3.5 text-xs sm:grid-cols-2">
                                <div>
                                    <dt className="text-muted-foreground">
                                        Pelaku
                                    </dt>
                                    <dd className="mt-0.5 font-medium">
                                        {selectedLog.actor_name}
                                        {selectedLog.actor_email
                                            ? ` (${selectedLog.actor_email})`
                                            : ''}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-muted-foreground">
                                        Entitas
                                    </dt>
                                    <dd className="mt-0.5 font-mono">
                                        {selectedLog.entity_type ?? '-'}
                                        {selectedLog.entity_id
                                            ? ` #${selectedLog.entity_id}`
                                            : ''}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-muted-foreground">
                                        Alamat IP & Sumber
                                    </dt>
                                    <dd className="mt-0.5 flex flex-wrap items-center gap-2 font-mono">
                                        <span>
                                            {selectedLog.ip_address ?? '-'}
                                        </span>
                                        <SourceBadge
                                            source={selectedLog.source}
                                        />
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-muted-foreground">
                                        Koordinat GPS (Lat, Lng)
                                    </dt>
                                    <dd className="mt-0.5">
                                        {hasCoords(selectedLog) ? (
                                            <a
                                                href={`https://maps.google.com/?q=${selectedLog.latitude},${selectedLog.longitude}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 font-mono text-primary hover:underline"
                                            >
                                                <MapPin className="size-3.5" />
                                                {selectedLog.latitude},{' '}
                                                {selectedLog.longitude}
                                                <ExternalLink className="size-3" />
                                            </a>
                                        ) : (
                                            <span className="text-muted-foreground">
                                                Tidak tercatat
                                            </span>
                                        )}
                                    </dd>
                                </div>
                                <div className="sm:col-span-2">
                                    <dt className="text-muted-foreground">
                                        Alasan / Catatan
                                    </dt>
                                    <dd className="mt-0.5">
                                        {selectedLog.reason ?? '-'}
                                    </dd>
                                </div>
                                <div className="sm:col-span-2">
                                    <dt className="text-muted-foreground">
                                        User-Agent (Browser / Perangkat)
                                    </dt>
                                    <dd className="mt-0.5 rounded bg-muted/60 px-2 py-1 font-mono text-[11px] break-all text-muted-foreground">
                                        {selectedLog.user_agent ?? '-'}
                                    </dd>
                                </div>
                            </dl>

                            <div className="grid gap-3 md:grid-cols-2">
                                <div className="space-y-1.5">
                                    <div className="text-xs font-semibold text-muted-foreground uppercase">
                                        Sebelum (Before)
                                    </div>
                                    <pre className="max-h-72 overflow-auto rounded-xl border bg-muted/40 p-3 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap">
                                        {prettyJson(selectedLog.old_values)}
                                    </pre>
                                </div>
                                <div className="space-y-1.5">
                                    <div className="text-xs font-semibold text-emerald-600 uppercase dark:text-emerald-400">
                                        Sesudah (After)
                                    </div>
                                    <pre className="max-h-72 overflow-auto rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 font-mono text-[11px] leading-relaxed break-all whitespace-pre-wrap">
                                        {prettyJson(selectedLog.new_values)}
                                    </pre>
                                </div>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}

AuditLogPage.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Audit Log', href: '/pengaturan/audit-log' },
    ],
};
