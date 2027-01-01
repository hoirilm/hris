import { Link } from '@inertiajs/react';
import { ArrowUpRight, Building2, Clock, Layers, MapPin, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { educationDegreeLabel, employmentStatusLabel } from '@/lib/format';
import { cn } from '@/lib/utils';

type BranchDatum = {
    id: number;
    code: string;
    name: string;
    city: string | null;
    timezone: string;
    geofence_radius_m: number;
    is_head_office: boolean;
    active_employees_count: number;
};

type DepartmentDatum = {
    id: number;
    code: string;
    name: string;
    active_employees_count: number;
};

type BucketDatum = {
    key: string;
    label?: string;
    count: number;
};

type Props = {
    totalEmployees: number;
    byStatus: Record<string, number>;
    byBranch: BranchDatum[];
    byDepartment: DepartmentDatum[];
    byTenure?: BucketDatum[];
    byGender?: BucketDatum[];
    byAge?: BucketDatum[];
    byEducation?: BucketDatum[];
};

const statusColorMap: Record<string, string> = {
    pkwtt: 'var(--chart-1)',
    pkwt: 'var(--chart-2)',
    probation: 'var(--chart-3)',
    intern: 'var(--chart-4)',
};

const chartPalette = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
];

const tzShort = (tz: string) => {
    if (tz.includes('Makassar')) return 'WITA';
    if (tz.includes('Jayapura')) return 'WIT';
    return 'WIB';
};

function StatusDonutCard({
    totalEmployees,
    byStatus,
}: {
    totalEmployees: number;
    byStatus: Record<string, number>;
}) {
    const [activeKey, setActiveKey] = useState<string | null>(null);

    const segments = useMemo(() => {
        const entries = Object.entries(byStatus)
            .map(([key, count]) => ({
                key,
                label: employmentStatusLabel[key] ?? key,
                count: Number(count || 0),
                color: statusColorMap[key] ?? 'var(--chart-1)',
            }))
            .filter((item) => item.count > 0)
            .sort((a, b) => b.count - a.count);

        const total = Math.max(
            1,
            entries.reduce((sum, item) => sum + item.count, 0),
        );
        const radius = 64;
        const circumference = 2 * Math.PI * radius;
        const gap = entries.length > 1 ? 2 : 0;

        let offset = 0;
        return entries.map((item) => {
            const pct = item.count / total;
            const rawLen = pct * circumference;
            const dashLen = Math.max(2, rawLen - gap);
            const dashOffset = -(offset + gap / 2);
            offset += rawLen;
            return {
                ...item,
                pct: Math.round(pct * 100),
                dashLen,
                dashOffset,
                circumference,
            };
        });
    }, [byStatus]);

    const focused = segments.find((s) => s.key === activeKey) ?? null;

    return (
        <Card className="flex h-full flex-col lg:col-span-5">
            <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <CardTitle className="text-base">
                            Komposisi Status
                        </CardTitle>
                        <CardDescription>
                            Arahkan atau klik untuk filter karyawan
                        </CardDescription>
                    </div>
                    <Badge variant="outline" className="shrink-0 tabular-nums">
                        {totalEmployees} aktif
                    </Badge>
                </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col items-center justify-between gap-5 pt-2">
                {/* Interactive SVG Donut */}
                <div
                    className="relative flex size-44 items-center justify-center"
                    onMouseLeave={() => setActiveKey(null)}
                >
                    <svg
                        viewBox="0 0 160 160"
                        className="size-full -rotate-90"
                        role="img"
                        aria-label={`Diagram komposisi status dari ${totalEmployees} karyawan aktif`}
                    >
                        {segments.length === 0 && (
                            <circle
                                cx="80"
                                cy="80"
                                r="64"
                                fill="none"
                                stroke="var(--muted)"
                                strokeWidth="16"
                            />
                        )}
                        {segments.map((seg) => {
                            const isActive = activeKey === seg.key;
                            const isDimmed =
                                activeKey !== null && activeKey !== seg.key;
                            return (
                                <circle
                                    key={seg.key}
                                    cx="80"
                                    cy="80"
                                    r="64"
                                    fill="none"
                                    stroke={seg.color}
                                    strokeWidth={isActive ? 22 : 16}
                                    strokeLinecap="butt"
                                    strokeDasharray={`${seg.dashLen} ${seg.circumference}`}
                                    strokeDashoffset={seg.dashOffset}
                                    onMouseEnter={() => setActiveKey(seg.key)}
                                    onFocus={() => setActiveKey(seg.key)}
                                    onBlur={() => setActiveKey(null)}
                                    style={{
                                        opacity: isDimmed ? 0.28 : 1,
                                        transition:
                                            'stroke-width 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                                    }}
                                    className="cursor-pointer outline-none"
                                />
                            );
                        })}
                    </svg>

                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
                        <span className="text-3xl font-semibold tracking-tight tabular-nums transition-all">
                            {focused ? focused.count : totalEmployees}
                        </span>
                        <span className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                            {focused
                                ? `${focused.label.split(' ')[0]} · ${focused.pct}%`
                                : 'Total Aktif'}
                        </span>
                    </div>
                </div>

                {/* Clickable Legend Pills */}
                <div className="grid w-full gap-2">
                    {segments.map((seg) => {
                        const isActive = activeKey === seg.key;
                        return (
                            <Link
                                key={seg.key}
                                href={`/karyawan?status=${seg.key}`}
                                onMouseEnter={() => setActiveKey(seg.key)}
                                onMouseLeave={() => setActiveKey(null)}
                                onFocus={() => setActiveKey(seg.key)}
                                onBlur={() => setActiveKey(null)}
                                className={cn(
                                    'group flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-all',
                                    isActive
                                        ? 'border-primary/40 bg-muted/70'
                                        : 'border-border/60 bg-muted/25 hover:border-primary/40 hover:bg-muted/60',
                                )}
                            >
                                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                                    <span
                                        className="size-2.5 shrink-0 rounded-full"
                                        style={{ backgroundColor: seg.color }}
                                    />
                                    <span className="truncate">
                                        {seg.label}
                                    </span>
                                </span>
                                <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground tabular-nums">
                                    <strong className="font-semibold text-foreground">
                                        {seg.count}
                                    </strong>
                                    <span>({seg.pct}%)</span>
                                    <ArrowUpRight className="size-3.5 opacity-45 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary group-hover:opacity-100" />
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </CardContent>
        </Card>
    );
}

function DistributionChartCard({
    totalEmployees,
    byBranch,
    byDepartment,
}: {
    totalEmployees: number;
    byBranch: BranchDatum[];
    byDepartment: DepartmentDatum[];
}) {
    const [mode, setMode] = useState<'branch' | 'department'>('branch');
    const [sortBy, setSortBy] = useState<'count' | 'name'>('count');
    const [hoveredId, setHoveredId] = useState<number | null>(null);

    const totalSafe = Math.max(1, totalEmployees);

    const items = useMemo(() => {
        const mapped =
            mode === 'branch'
                ? byBranch.map((b, i) => ({
                      id: b.id,
                      label: b.code,
                      fullName: b.name,
                      count: b.active_employees_count,
                      pct: Math.round(
                          (b.active_employees_count / totalSafe) * 100,
                      ),
                      meta: `${b.city ?? b.name} · ${tzShort(b.timezone)} · Geofence ${b.geofence_radius_m}m`,
                      tag: b.is_head_office ? 'Pusat' : null,
                      href: `/karyawan?branch_id=${b.id}`,
                      color: chartPalette[i % chartPalette.length],
                  }))
                : byDepartment.map((d, i) => ({
                      id: d.id,
                      label: d.name.length > 12 ? d.name.split(' ')[0] : d.name,
                      fullName: d.name,
                      count: d.active_employees_count,
                      pct: Math.round(
                          (d.active_employees_count / totalSafe) * 100,
                      ),
                      meta: `Departemen ${d.name} (${d.code})`,
                      tag: null,
                      href: `/karyawan?department_id=${d.id}`,
                      color: chartPalette[(i + 1) % chartPalette.length],
                  }));

        return [...mapped].sort((a, b) =>
            sortBy === 'count'
                ? b.count - a.count
                : a.fullName.localeCompare(b.fullName, 'id'),
        );
    }, [mode, sortBy, byBranch, byDepartment, totalSafe]);

    const maxCount = Math.max(1, ...items.map((item) => item.count));
    const activeItem =
        items.find((i) => i.id === hoveredId) ?? items[0] ?? null;

    const handleModeChange = (next: 'branch' | 'department') => {
        setMode(next);
        setHoveredId(null);
    };

    return (
        <Card className="flex h-full flex-col lg:col-span-7">
            <CardHeader className="gap-3 pb-2">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <CardTitle className="text-base">
                            {mode === 'branch'
                                ? 'Sebaran Karyawan per Cabang'
                                : 'Sebaran Karyawan per Departemen'}
                        </CardTitle>
                        <CardDescription>
                            Klik batang grafik untuk membuka daftar karyawan
                            terkait
                        </CardDescription>
                    </div>

                    <div className="flex items-center gap-2">
                        {/* Segmented Mode Switcher */}
                        <div
                            className="inline-flex rounded-xl border border-border/80 bg-muted/40 p-1"
                            role="tablist"
                            aria-label="Dimensi distribusi karyawan"
                        >
                            <button
                                type="button"
                                role="tab"
                                aria-selected={mode === 'branch'}
                                onClick={() => handleModeChange('branch')}
                                className={cn(
                                    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all',
                                    mode === 'branch'
                                        ? 'bg-card text-foreground shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                <Building2 className="size-3.5" />
                                Cabang
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={mode === 'department'}
                                onClick={() => handleModeChange('department')}
                                className={cn(
                                    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all',
                                    mode === 'department'
                                        ? 'bg-card text-foreground shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                <Layers className="size-3.5" />
                                Departemen
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() =>
                                setSortBy((prev) =>
                                    prev === 'count' ? 'name' : 'count',
                                )
                            }
                            className="rounded-lg border border-border/80 bg-card px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                            title="Ubah urutan batang"
                        >
                            {sortBy === 'count' ? 'Urut: Jml' : 'Urut: A–Z'}
                        </button>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-2">
                {/* Interactive Vertical Column Chart */}
                <div
                    className="relative flex h-56 items-end justify-around gap-3 overflow-x-auto border-b border-border/70 px-2 pt-8 pb-2"
                    onMouseLeave={() => setHoveredId(null)}
                >
                    {/* Subtle horizontal guide lines */}
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-8 bottom-2 flex flex-col justify-between"
                    >
                        <div className="border-t border-dashed border-border/50" />
                        <div className="border-t border-dashed border-border/50" />
                        <div className="border-t border-dashed border-border/50" />
                        <div className="border-t border-transparent" />
                    </div>

                    {items.map((item) => {
                        const heightPct = Math.max(
                            12,
                            Math.round((item.count / maxCount) * 100),
                        );
                        const isActive =
                            hoveredId === item.id ||
                            (hoveredId === null && activeItem?.id === item.id);
                        const isDimmed =
                            hoveredId !== null && hoveredId !== item.id;

                        return (
                            <Link
                                key={item.id}
                                href={item.href}
                                onMouseEnter={() => setHoveredId(item.id)}
                                onFocus={() => setHoveredId(item.id)}
                                onBlur={() => setHoveredId(null)}
                                aria-label={`${item.fullName}: ${item.count} karyawan (${item.pct}%)`}
                                className="group relative z-1 flex h-full max-w-[96px] min-w-[54px] flex-1 flex-col items-center justify-end gap-2 focus:outline-none"
                            >
                                <span
                                    className={cn(
                                        'rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-all',
                                        isActive
                                            ? 'bg-primary text-primary-foreground shadow-xs'
                                            : 'text-muted-foreground',
                                    )}
                                >
                                    {item.count}
                                </span>

                                <div className="flex w-full flex-1 items-end justify-center">
                                    <div
                                        style={{
                                            height: `${heightPct}%`,
                                            backgroundColor: item.color,
                                            opacity: isDimmed ? 0.3 : 1,
                                            transition:
                                                'height 260ms ease, opacity 180ms ease, transform 180ms ease',
                                        }}
                                        className={cn(
                                            'w-full max-w-[44px] rounded-t-xl shadow-xs',
                                            isActive &&
                                                '-translate-y-0.5 ring-2 ring-ring/40',
                                        )}
                                    />
                                </div>

                                <span
                                    className={cn(
                                        'max-w-full truncate text-[11px] font-medium transition-colors',
                                        isActive
                                            ? 'text-foreground'
                                            : 'text-muted-foreground',
                                    )}
                                    title={item.fullName}
                                >
                                    {item.label}
                                </span>
                            </Link>
                        );
                    })}
                </div>

                {/* Live Detail Footer */}
                {activeItem && (
                    <Link
                        href={activeItem.href}
                        className="group flex flex-col justify-between gap-2 rounded-xl border border-border/70 bg-muted/35 px-3.5 py-2.5 text-xs transition-colors hover:border-primary/40 hover:bg-muted/60 sm:flex-row sm:items-center"
                    >
                        <div className="flex min-w-0 items-center gap-2.5">
                            <span
                                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white shadow-xs"
                                style={{ backgroundColor: activeItem.color }}
                            >
                                {mode === 'branch' ? (
                                    <MapPin className="size-4" />
                                ) : (
                                    <Layers className="size-4" />
                                )}
                            </span>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                                    <span className="truncate">
                                        {activeItem.fullName}
                                    </span>
                                    {activeItem.tag && (
                                        <Badge
                                            variant="info"
                                            className="px-1.5 py-0 text-[10px]"
                                        >
                                            {activeItem.tag}
                                        </Badge>
                                    )}
                                </div>
                                <div className="truncate text-[11px] text-muted-foreground">
                                    {activeItem.meta}
                                </div>
                            </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2 tabular-nums">
                            <span className="font-semibold text-foreground">
                                {activeItem.count} org ({activeItem.pct}%)
                            </span>
                            <span className="inline-flex items-center gap-0.5 font-medium text-primary">
                                Filter
                                <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                            </span>
                        </div>
                    </Link>
                )}
            </CardContent>
        </Card>
    );
}

function HorizontalBarList({
    items,
    totalEmployees,
}: {
    items: Array<{ key: string; label: string; count: number; color: string }>;
    totalEmployees: number;
}) {
    const visible = items.filter((item) => item.count > 0);
    const maxCount = Math.max(1, ...visible.map((i) => i.count));
    const totalSafe = Math.max(1, totalEmployees);

    if (visible.length === 0) {
        return (
            <p className="py-6 text-center text-sm text-muted-foreground">
                Belum ada data karyawan yang tercatat.
            </p>
        );
    }

    return (
        <div className="space-y-3">
            {visible.map((item) => {
                const barWidth = Math.max(4, Math.round((item.count / maxCount) * 100));
                const pct = Math.round((item.count / totalSafe) * 100);
                return (
                    <div key={item.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                                <span
                                    className="size-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: item.color }}
                                />
                                <span className="truncate">{item.label}</span>
                            </span>
                            <span className="shrink-0 text-muted-foreground tabular-nums">
                                <strong className="font-semibold text-foreground">
                                    {item.count}
                                </strong>{' '}
                                org ({pct}%)
                            </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-muted/70">
                            <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                    width: `${barWidth}%`,
                                    backgroundColor: item.color,
                                }}
                            />
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

function TenureCard({
    totalEmployees,
    byTenure,
}: {
    totalEmployees: number;
    byTenure: BucketDatum[];
}) {
    const items = byTenure.map((b, i) => ({
        key: b.key,
        label: b.label ?? b.key,
        count: b.count,
        color: chartPalette[i % chartPalette.length],
    }));

    return (
        <Card className="flex h-full flex-col">
            <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <span className="flex size-7 items-center justify-center rounded-lg bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300">
                                <Clock className="size-3.5" />
                            </span>
                            Masa Kerja Karyawan
                        </CardTitle>
                        <CardDescription className="mt-1">
                            Distribusi lama bekerja berdasarkan tanggal bergabung
                        </CardDescription>
                    </div>
                    <Badge variant="outline" className="shrink-0 tabular-nums">
                        {totalEmployees} aktif
                    </Badge>
                </div>
            </CardHeader>
            <CardContent className="flex-1 pt-1">
                <HorizontalBarList items={items} totalEmployees={totalEmployees} />
            </CardContent>
        </Card>
    );
}

function DemographicsCard({
    totalEmployees,
    byGender,
    byAge,
    byEducation,
}: {
    totalEmployees: number;
    byGender: BucketDatum[];
    byAge: BucketDatum[];
    byEducation: BucketDatum[];
}) {
    const [tab, setTab] = useState<'gender' | 'age' | 'education'>('gender');

    const items = useMemo(() => {
        if (tab === 'gender') {
            return byGender.map((g, i) => ({
                key: g.key,
                label: g.label ?? g.key,
                count: g.count,
                color:
                    g.key === 'male'
                        ? 'var(--chart-2)'
                        : g.key === 'female'
                          ? 'var(--chart-4)'
                          : chartPalette[i % chartPalette.length],
            }));
        }
        if (tab === 'age') {
            return byAge.map((a, i) => ({
                key: a.key,
                label: a.label ?? a.key,
                count: a.count,
                color: chartPalette[i % chartPalette.length],
            }));
        }
        return byEducation.map((e, i) => ({
            key: e.key,
            label:
                e.key === 'unknown'
                    ? 'Belum diisi'
                    : (educationDegreeLabel[e.key] ?? e.key.toUpperCase()),
            count: e.count,
            color: chartPalette[(i + 1) % chartPalette.length],
        }));
    }, [tab, byGender, byAge, byEducation]);

    return (
        <Card className="flex h-full flex-col">
            <CardHeader className="gap-3 pb-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <span className="flex size-7 items-center justify-center rounded-lg bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300">
                                <Users className="size-3.5" />
                            </span>
                            Demografi Karyawan
                        </CardTitle>
                        <CardDescription className="mt-1">
                            Agregat gender, rentang usia & pendidikan terakhir
                        </CardDescription>
                    </div>
                    <div
                        className="inline-flex self-start rounded-xl border border-border/80 bg-muted/40 p-1"
                        role="tablist"
                        aria-label="Dimensi demografi karyawan"
                    >
                        {(
                            [
                                ['gender', 'Gender'],
                                ['age', 'Usia'],
                                ['education', 'Pendidikan'],
                            ] as const
                        ).map(([key, label]) => (
                            <button
                                key={key}
                                type="button"
                                role="tab"
                                aria-selected={tab === key}
                                onClick={() => setTab(key)}
                                className={cn(
                                    'rounded-lg px-2.5 py-1 text-xs font-medium transition-all',
                                    tab === key
                                        ? 'bg-card text-foreground shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
            </CardHeader>
            <CardContent className="flex-1 pt-1">
                <HorizontalBarList items={items} totalEmployees={totalEmployees} />
            </CardContent>
        </Card>
    );
}

export function WorkforceCharts({
    totalEmployees,
    byStatus,
    byBranch,
    byDepartment,
    byTenure = [],
    byGender = [],
    byAge = [],
    byEducation = [],
}: Props) {
    const showInsights =
        byTenure.length > 0 || byGender.length > 0 || byAge.length > 0 || byEducation.length > 0;

    return (
        <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-12">
                <StatusDonutCard
                    totalEmployees={totalEmployees}
                    byStatus={byStatus}
                />
                <DistributionChartCard
                    totalEmployees={totalEmployees}
                    byBranch={byBranch}
                    byDepartment={byDepartment}
                />
            </div>

            {showInsights && (
                <div className="grid gap-4 lg:grid-cols-2">
                    <TenureCard
                        totalEmployees={totalEmployees}
                        byTenure={byTenure}
                    />
                    <DemographicsCard
                        totalEmployees={totalEmployees}
                        byGender={byGender}
                        byAge={byAge}
                        byEducation={byEducation}
                    />
                </div>
            )}
        </div>
    );
}
