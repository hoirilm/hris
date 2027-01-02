import { Head, Link, router } from '@inertiajs/react';
import {
    Check,
    ChevronLeft,
    ChevronRight,
    Copy,
    Download,
    ExternalLink,
    MapPin,
    Monitor,
    RotateCcw,
    Server,
    ShieldCheck,
    Smartphone,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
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
import { cn } from '@/lib/utils';

type LogRow = {
    id: number;
    action: string;
    entity_type: string | null;
    entity_id: number | null;
    entity_url: string | null;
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
        current_page: number;
        last_page: number;
        from: number | null;
        to: number | null;
        total: number;
        prev_page_url: string | null;
        next_page_url: string | null;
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

const ACTION_PREFIXES = [
    'auth.',
    'employee.',
    'attendance.',
    'leave.',
    'payroll.',
    'reimbursement.',
    'loan.',
    'onboarding.',
    'audit_log.',
];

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

function formatCompactValue(value: unknown): string {
    if (value === undefined) return '—';
    if (value === null) return 'null';
    if (typeof value === 'string') return value;
    return JSON.stringify(value);
}

function computeChangedKeys(
    oldValues: Record<string, unknown> | null,
    newValues: Record<string, unknown> | null,
): Array<{ key: string; before: unknown; after: unknown }> {
    if (!oldValues && !newValues) return [];
    const keys = Array.from(
        new Set([
            ...Object.keys(oldValues ?? {}),
            ...Object.keys(newValues ?? {}),
        ]),
    );
    return keys
        .filter(
            (key) =>
                JSON.stringify(oldValues?.[key]) !==
                JSON.stringify(newValues?.[key]),
        )
        .map((key) => ({
            key,
            before: oldValues?.[key],
            after: newValues?.[key],
        }));
}

export default function AuditLogPage({ logs, filters }: Props) {
    const [action, setAction] = useState(filters.action);
    const [source, setSource] = useState(filters.source || 'all');
    const [actor, setActor] = useState(filters.actor || '');
    const [entityType, setEntityType] = useState(filters.entity_type || '');
    const [dateFrom, setDateFrom] = useState(filters.date_from || '');
    const [dateTo, setDateTo] = useState(filters.date_to || '');
    const [selectedLog, setSelectedLog] = useState<LogRow | null>(null);
    const [copied, setCopied] = useState(false);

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

    const activeFilterCount = useMemo(
        () =>
            [
                filters.action,
                filters.source,
                filters.actor ?? '',
                filters.entity_type ?? '',
                filters.date_from ?? '',
                filters.date_to ?? '',
            ].filter((v) => v.trim() !== '').length,
        [filters],
    );

    const applyFilters = (nextAction: string, nextSource: string) => {
        router.get(
            '/pengaturan/audit-log',
            buildParams(nextAction, nextSource),
            { preserveState: true },
        );
    };

    const resetFilters = () => {
        setAction('');
        setSource('all');
        setActor('');
        setEntityType('');
        setDateFrom('');
        setDateTo('');
        router.get('/pengaturan/audit-log', {}, { preserveState: true });
    };

    const exportHref = `/pengaturan/audit-log/export?${new URLSearchParams(buildParams()).toString()}`;

    const hasEntries = (val: Record<string, unknown> | null) =>
        val !== null && Object.keys(val).length > 0;

    const previewChange = (log: LogRow) => {
        if (hasEntries(log.new_values)) {
            return {
                label: null as string | null,
                text: JSON.stringify(log.new_values),
            };
        }
        if (hasEntries(log.old_values)) {
            return {
                label: 'Lama',
                text: JSON.stringify(log.old_values),
            };
        }
        return { label: null as string | null, text: '-' };
    };

    const prettyJson = (val: Record<string, unknown> | null) => {
        if (!hasEntries(val)) return '(kosong)';
        return JSON.stringify(val, null, 2);
    };

    const hasCoords = (log: LogRow) =>
        log.latitude !== null && log.longitude !== null;

    const changedKeys = useMemo(
        () =>
            selectedLog &&
            hasEntries(selectedLog.old_values) &&
            hasEntries(selectedLog.new_values)
                ? computeChangedKeys(
                      selectedLog.old_values,
                      selectedLog.new_values,
                  )
                : [],
        [selectedLog],
    );

    const copyLogJson = async (log: LogRow) => {
        try {
            await navigator.clipboard.writeText(
                JSON.stringify(
                    {
                        id: log.id,
                        created_at: log.created_at,
                        action: log.action,
                        source: log.source,
                        actor: {
                            name: log.actor_name,
                            email: log.actor_email,
                        },
                        entity: {
                            type: log.entity_type,
                            id: log.entity_id,
                        },
                        ip_address: log.ip_address,
                        latitude: log.latitude,
                        longitude: log.longitude,
                        user_agent: log.user_agent,
                        reason: log.reason,
                        old_values: log.old_values,
                        new_values: log.new_values,
                    },
                    null,
                    2,
                ),
            );
            setCopied(true);
            toast.success('JSON audit log disalin.');
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            toast.error('Gagal menyalin JSON ke clipboard.');
        }
    };

    const pageLinks = logs.links.slice(1, -1);

    return (
        <>
            <Head title="Audit Log" />
            <div className="flex flex-1 flex-col gap-5">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                                <ShieldCheck className="size-5 text-primary" />
                                Audit Log
                            </h1>
                            <Badge variant="secondary">Append-Only</Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Jejak keamanan sistem lengkap dengan sumber akses
                            (Web/Mobile/Sistem) dan lokasi GPS bila tersedia.
                        </p>
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        asChild
                        className="w-fit shrink-0"
                    >
                        <a href={exportHref}>
                            <Download className="size-3.5" />
                            Ekspor CSV (maks. 2.000)
                        </a>
                    </Button>
                </div>

                {/* Filter Bar */}
                <form
                    className="space-y-3 rounded-xl border border-border bg-card p-3.5"
                    onSubmit={(e) => {
                        e.preventDefault();
                        applyFilters(action, source);
                    }}
                >
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-12">
                        <Select
                            value={source}
                            onValueChange={(v) => {
                                setSource(v);
                                applyFilters(action, v);
                            }}
                        >
                            <SelectTrigger
                                aria-label="Filter sumber akses"
                                className="h-9 text-xs lg:col-span-2"
                            >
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
                            aria-label="Filter awalan aksi"
                            placeholder="Aksi (mis. employee.)"
                            className="h-9 text-xs lg:col-span-2"
                        />
                        <Input
                            value={actor}
                            onChange={(e) => setActor(e.target.value)}
                            aria-label="Filter nama atau email pelaku"
                            placeholder="Nama/email pelaku"
                            className="h-9 text-xs lg:col-span-2"
                        />
                        <Input
                            value={entityType}
                            onChange={(e) => setEntityType(e.target.value)}
                            aria-label="Filter tipe entitas"
                            placeholder="Entitas (mis. Employee)"
                            className="h-9 text-xs lg:col-span-2"
                        />
                        <Input
                            type="date"
                            value={dateFrom}
                            onChange={(e) => setDateFrom(e.target.value)}
                            aria-label="Dari tanggal"
                            className="h-9 text-xs lg:col-span-2"
                        />
                        <Input
                            type="date"
                            value={dateTo}
                            onChange={(e) => setDateTo(e.target.value)}
                            aria-label="Sampai tanggal"
                            className="h-9 text-xs lg:col-span-2"
                        />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-muted-foreground">
                                Cepat:
                            </span>
                            {ACTION_PREFIXES.map((prefix) => {
                                const isActive =
                                    action.trim().toLowerCase() === prefix;
                                return (
                                    <button
                                        key={prefix}
                                        type="button"
                                        onClick={() => {
                                            const next = isActive ? '' : prefix;
                                            setAction(next);
                                            applyFilters(next, source);
                                        }}
                                        className={cn(
                                            'rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors',
                                            isActive
                                                ? 'border-primary/40 bg-primary/10 text-primary'
                                                : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                                        )}
                                    >
                                        {prefix}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex items-center gap-2">
                            {activeFilterCount > 0 && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={resetFilters}
                                    className="h-8 text-xs text-muted-foreground hover:text-foreground"
                                >
                                    <RotateCcw className="size-3.5" />
                                    Reset ({activeFilterCount})
                                </Button>
                            )}
                            <Button
                                type="submit"
                                size="sm"
                                className="h-8 text-xs"
                            >
                                Terapkan Filter
                            </Button>
                        </div>
                    </div>
                </form>

                {/* Table */}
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
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {logs.data.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={7}
                                                className="px-4 py-10 text-center text-muted-foreground"
                                            >
                                                {activeFilterCount > 0
                                                    ? 'Tidak ada catatan audit yang sesuai filter.'
                                                    : 'Belum ada catatan audit.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        logs.data.map((log) => {
                                            const preview = previewChange(log);
                                            return (
                                                <tr
                                                    key={log.id}
                                                    tabIndex={0}
                                                    onClick={() =>
                                                        setSelectedLog(log)
                                                    }
                                                    onKeyDown={(e) => {
                                                        if (
                                                            e.key === 'Enter' ||
                                                            e.key === ' '
                                                        ) {
                                                            e.preventDefault();
                                                            setSelectedLog(log);
                                                        }
                                                    }}
                                                    className="cursor-pointer align-top transition-colors hover:bg-muted/35 focus-visible:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none focus-visible:ring-inset"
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
                                                                {
                                                                    log.actor_email
                                                                }
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-xs whitespace-nowrap text-muted-foreground">
                                                        {log.entity_url ? (
                                                            <Link
                                                                href={
                                                                    log.entity_url
                                                                }
                                                                onClick={(e) =>
                                                                    e.stopPropagation()
                                                                }
                                                                className="inline-flex items-center gap-1 text-primary hover:underline"
                                                            >
                                                                {
                                                                    log.entity_type
                                                                }
                                                                {log.entity_id
                                                                    ? ` #${log.entity_id}`
                                                                    : ''}
                                                                <ExternalLink className="size-3" />
                                                            </Link>
                                                        ) : (
                                                            <>
                                                                {log.entity_type ??
                                                                    '-'}
                                                                {log.entity_id
                                                                    ? ` #${log.entity_id}`
                                                                    : ''}
                                                            </>
                                                        )}
                                                    </td>
                                                    <td className="max-w-xs px-4 py-3">
                                                        <div className="truncate rounded bg-muted/50 px-2 py-1 font-mono text-[11px]">
                                                            {preview.label && (
                                                                <span className="mr-1.5 font-sans text-[10px] font-medium text-amber-700 uppercase dark:text-amber-300">
                                                                    {
                                                                        preview.label
                                                                    }
                                                                    :
                                                                </span>
                                                            )}
                                                            {preview.text}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                                                        <div className="font-mono text-muted-foreground tabular-nums">
                                                            {log.ip_address ??
                                                                '-'}
                                                        </div>
                                                        {hasCoords(log) && (
                                                            <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-primary tabular-nums">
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
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>

                {/* Summary & Pagination */}
                <div className="flex flex-col gap-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                    <div className="tabular-nums">
                        {logs.total > 0 ? (
                            <>
                                Menampilkan{' '}
                                <span className="font-medium text-foreground">
                                    {logs.from}–{logs.to}
                                </span>{' '}
                                dari{' '}
                                <span className="font-medium text-foreground">
                                    {logs.total.toLocaleString('id-ID')}
                                </span>{' '}
                                catatan · Klik baris untuk detail
                            </>
                        ) : (
                            '0 catatan'
                        )}
                    </div>

                    {logs.last_page > 1 && (
                        <div className="flex items-center gap-1">
                            <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="size-8"
                                aria-label="Halaman sebelumnya"
                                disabled={!logs.prev_page_url}
                                onClick={() =>
                                    logs.prev_page_url &&
                                    router.visit(logs.prev_page_url)
                                }
                            >
                                <ChevronLeft className="size-4" />
                            </Button>
                            {pageLinks.map((l, i) => (
                                <Button
                                    key={`${l.label}-${i}`}
                                    type="button"
                                    size="sm"
                                    variant={l.active ? 'default' : 'outline'}
                                    className="h-8 min-w-8 px-2 tabular-nums"
                                    disabled={!l.url}
                                    onClick={() => l.url && router.visit(l.url)}
                                >
                                    {l.label}
                                </Button>
                            ))}
                            <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="size-8"
                                aria-label="Halaman berikutnya"
                                disabled={!logs.next_page_url}
                                onClick={() =>
                                    logs.next_page_url &&
                                    router.visit(logs.next_page_url)
                                }
                            >
                                <ChevronRight className="size-4" />
                            </Button>
                        </div>
                    )}
                </div>
            </div>

            {/* Detail Audit Log Dialog */}
            <Dialog
                open={selectedLog !== null}
                onOpenChange={(o) => {
                    if (!o) {
                        setSelectedLog(null);
                        setCopied(false);
                    }
                }}
            >
                <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex flex-wrap items-center gap-2 pr-6 text-base">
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
                                        {selectedLog.entity_url ? (
                                            <Link
                                                href={selectedLog.entity_url}
                                                className="inline-flex items-center gap-1 text-primary hover:underline"
                                            >
                                                {selectedLog.entity_type}
                                                {selectedLog.entity_id
                                                    ? ` #${selectedLog.entity_id}`
                                                    : ''}
                                                <ExternalLink className="size-3" />
                                            </Link>
                                        ) : (
                                            <>
                                                {selectedLog.entity_type ?? '-'}
                                                {selectedLog.entity_id
                                                    ? ` #${selectedLog.entity_id}`
                                                    : ''}
                                            </>
                                        )}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-muted-foreground">
                                        Alamat IP
                                    </dt>
                                    <dd className="mt-0.5 font-mono tabular-nums">
                                        {selectedLog.ip_address ?? '-'}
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
                                                className="inline-flex items-center gap-1 font-mono text-primary tabular-nums hover:underline"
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

                            {changedKeys.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className="text-xs font-semibold text-foreground">
                                        Ringkasan Perubahan (
                                        {changedKeys.length} kolom)
                                    </div>
                                    <div className="overflow-hidden rounded-xl border">
                                        <table className="w-full text-xs">
                                            <thead className="border-b bg-muted/40 text-left text-muted-foreground">
                                                <tr>
                                                    <th className="px-3 py-2">
                                                        Kolom
                                                    </th>
                                                    <th className="px-3 py-2">
                                                        Sebelum
                                                    </th>
                                                    <th className="px-3 py-2">
                                                        Sesudah
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {changedKeys.map((diff) => (
                                                    <tr key={diff.key}>
                                                        <td className="px-3 py-2 font-mono font-medium">
                                                            {diff.key}
                                                        </td>
                                                        <td className="px-3 py-2 font-mono break-all text-muted-foreground">
                                                            {formatCompactValue(
                                                                diff.before,
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 font-mono break-all text-emerald-700 dark:text-emerald-300">
                                                            {formatCompactValue(
                                                                diff.after,
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-muted-foreground">
                                    Payload JSON
                                </span>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 gap-1.5 text-xs"
                                    onClick={() => copyLogJson(selectedLog)}
                                >
                                    {copied ? (
                                        <Check className="size-3.5 text-emerald-600" />
                                    ) : (
                                        <Copy className="size-3.5" />
                                    )}
                                    {copied ? 'Disalin' : 'Salin JSON'}
                                </Button>
                            </div>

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
