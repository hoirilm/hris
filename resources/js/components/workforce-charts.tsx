import { Link } from '@inertiajs/react';
import { ArrowUpRight, Building2, Clock, Layers, Users } from 'lucide-react';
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
        <Card className="flex h-full flex-col gap-3 py-4">
            <CardHeader className="px-5 pb-0">
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <CardTitle className="text-sm font-semibold">
                            Komposisi Status
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Klik baris untuk filter karyawan
                        </CardDescription>
                    </div>
                    <Badge variant="secondary" className="shrink-0 tabular-nums">
                        {totalEmployees} aktif
                    </Badge>
                </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col items-center justify-between gap-4 px-5 pt-1">
                <div
                    className="relative flex size-32 items-center justify-center"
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
                                    strokeWidth={isActive ? 20 : 14}
                                    strokeLinecap="butt"
                                    strokeDasharray={`${seg.dashLen} ${seg.circumference}`}
                                    strokeDashoffset={seg.dashOffset}
                                    onMouseEnter={() => setActiveKey(seg.key)}
                                    onFocus={() => setActiveKey(seg.key)}
                                    onBlur={() => setActiveKey(null)}
                                    style={{
                                        opacity: isDimmed ? 0.28 : 1,
                                        transition:
                                            'stroke-width 180ms ease, opacity 180ms ease',
                                    }}
                                    className="cursor-pointer outline-none"
                                />
                            );
                        })}
                    </svg>

                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
                        <span className="text-2xl font-semibold tracking-tight tabular-nums">
                            {focused ? focused.count : totalEmployees}
                        </span>
                        <span className="text-[11px] font-medium text-muted-foreground">
                            {focused
                                ? `${focused.label.split(' ')[0]} · ${focused.pct}%`
                                : 'Total Aktif'}
                        </span>
                    </div>
                </div>

                {/* Flat legend list (no nested bordered boxes) */}
                <div className="w-full divide-y divide-border">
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
                                    'group -mx-2 flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors',
                                    isActive
                                        ? 'bg-muted text-foreground'
                                        : 'hover:bg-muted/60',
                                )}
                            >
                                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                                    <span
                                        className="size-2 shrink-0 rounded-full"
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
                                    <ArrowUpRight className="size-3.5 opacity-40 transition-opacity group-hover:text-primary group-hover:opacity-100" />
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
                      meta: `${b.city ?? b.name} · ${tzShort(b.timezone)} · ${b.geofence_radius_m}m`,
                      tag: b.is_head_office ? 'Pusat' : null,
                      href: `/karyawan?branch_id=${b.id}`,
                      color: i === 0 ? 'var(--chart-1)' : 'var(--chart-2)',
                  }))
                : byDepartment.map((d, i) => ({
                      id: d.id,
                      label: d.name.length > 10 ? d.name.split(' ')[0] : d.name,
                      fullName: d.name,
                      count: d.active_employees_count,
                      pct: Math.round(
                          (d.active_employees_count / totalSafe) * 100,
                      ),
                      meta: `Departemen ${d.name} (${d.code})`,
                      tag: null,
                      href: `/karyawan?department_id=${d.id}`,
                      color: i === 0 ? 'var(--chart-1)' : 'var(--chart-2)',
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
        <Card className="flex h-full flex-col gap-3 py-4">
            <CardHeader className="gap-2 px-5 pb-0">
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <CardTitle className="truncate text-sm font-semibold">
                            {mode === 'branch'
                                ? 'Sebaran Cabang'
                                : 'Sebaran Departemen'}
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Klik batang untuk filter karyawan
                        </CardDescription>
                    </div>
                    <button
                        type="button"
                        onClick={() =>
                            setSortBy((prev) =>
                                prev === 'count' ? 'name' : 'count',
                            )
                        }
                        className="shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        title="Ubah urutan batang"
                    >
                        {sortBy === 'count' ? 'Urut: Jml' : 'Urut: A–Z'}
                    </button>
                </div>

                {/* Underline switcher */}
                <div
                    className="flex items-center gap-4 border-b border-border"
                    role="tablist"
                    aria-label="Dimensi distribusi karyawan"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'branch'}
                        onClick={() => handleModeChange('branch')}
                        className={cn(
                            '-mb-px inline-flex items-center gap-1.5 border-b-2 py-1.5 text-xs font-medium transition-colors',
                            mode === 'branch'
                                ? 'border-primary text-foreground'
                                : 'border-transparent text-muted-foreground hover:text-foreground',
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
                            '-mb-px inline-flex items-center gap-1.5 border-b-2 py-1.5 text-xs font-medium transition-colors',
                            mode === 'department'
                                ? 'border-primary text-foreground'
                                : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <Layers className="size-3.5" />
                        Departemen
                    </button>
                </div>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col justify-between gap-3 px-5 pt-1">
                <div
                    className="relative flex h-36 items-end justify-around gap-2.5 overflow-x-auto border-b border-border px-1 pt-6 pb-2"
                    onMouseLeave={() => setHoveredId(null)}
                >
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-6 bottom-2 flex flex-col justify-between"
                    >
                        <div className="border-t border-dashed border-border/60" />
                        <div className="border-t border-dashed border-border/60" />
                        <div className="border-t border-transparent" />
                    </div>

                    {items.map((item) => {
                        const heightPct = Math.max(
                            14,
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
                                className="group relative z-1 flex h-full max-w-[84px] min-w-[48px] flex-1 flex-col items-center justify-end gap-1.5 focus:outline-none"
                            >
                                <span
                                    className={cn(
                                        'text-[11px] font-semibold tabular-nums transition-colors',
                                        isActive
                                            ? 'text-primary'
                                            : 'text-muted-foreground',
                                    )}
                                >
                                    {item.count}
                                </span>

                                <div className="flex w-full flex-1 items-end justify-center">
                                    <div
                                        style={{
                                            height: `${heightPct}%`,
                                            backgroundColor: isActive
                                                ? 'var(--chart-1)'
                                                : item.color,
                                            opacity: isDimmed ? 0.25 : 1,
                                            transition:
                                                'height 200ms ease, opacity 150ms ease',
                                        }}
                                        className="w-full max-w-[36px] rounded-t-md"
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

                {/* Borderless flat footer summary */}
                {activeItem && (
                    <Link
                        href={activeItem.href}
                        className="group flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs transition-colors hover:bg-muted"
                    >
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-medium text-foreground">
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
                        <div className="flex shrink-0 items-center gap-1.5 tabular-nums">
                            <span className="font-semibold text-foreground">
                                {activeItem.count} ({activeItem.pct}%)
                            </span>
                            <ArrowUpRight className="size-3.5 text-muted-foreground group-hover:text-primary" />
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
            <p className="py-8 text-center text-xs text-muted-foreground">
                Belum ada data yang tercatat.
            </p>
        );
    }

    return (
        <div className="space-y-3">
            {visible.map((item) => {
                const barWidth = Math.max(
                    4,
                    Math.round((item.count / maxCount) * 100),
                );
                const pct = Math.round((item.count / totalSafe) * 100);
                return (
                    <div key={item.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-medium text-foreground">
                                {item.label}
                            </span>
                            <span className="shrink-0 text-muted-foreground tabular-nums">
                                <strong className="font-semibold text-foreground">
                                    {item.count}
                                </strong>{' '}
                                ({pct}%)
                            </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <div
                                className="h-full rounded-full transition-all duration-200"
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

function WorkforceInsightsCard({
    totalEmployees,
    byTenure,
    byGender,
    byAge,
    byEducation,
}: {
    totalEmployees: number;
    byTenure: BucketDatum[];
    byGender: BucketDatum[];
    byAge: BucketDatum[];
    byEducation: BucketDatum[];
}) {
    const [tab, setTab] = useState<'tenure' | 'gender' | 'age' | 'education'>(
        'tenure',
    );

    const items = useMemo(() => {
        if (tab === 'tenure') {
            return byTenure.map((b, i) => ({
                key: b.key,
                label: b.label ?? b.key,
                count: b.count,
                color: i === 0 ? 'var(--chart-1)' : chartPalette[i % chartPalette.length],
            }));
        }
        if (tab === 'gender') {
            return byGender.map((g, i) => ({
                key: g.key,
                label: g.label ?? g.key,
                count: g.count,
                color:
                    g.key === 'male'
                        ? 'var(--chart-1)'
                        : g.key === 'female'
                          ? 'var(--chart-2)'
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
            color: i === 0 ? 'var(--chart-1)' : 'var(--chart-2)',
        }));
    }, [tab, byTenure, byGender, byAge, byEducation]);

    const titleMap = {
        tenure: 'Masa Kerja',
        gender: 'Gender',
        age: 'Rentang Usia',
        education: 'Pendidikan',
    };

    return (
        <Card className="flex h-full flex-col gap-3 py-4 md:col-span-2 xl:col-span-1">
            <CardHeader className="gap-2 px-5 pb-0">
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                            {tab === 'tenure' ? (
                                <Clock className="size-4 text-muted-foreground" />
                            ) : (
                                <Users className="size-4 text-muted-foreground" />
                            )}
                            {titleMap[tab]}
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Masa kerja & demografi karyawan
                        </CardDescription>
                    </div>
                    <Badge variant="secondary" className="shrink-0 tabular-nums">
                        {totalEmployees} aktif
                    </Badge>
                </div>

                {/* Underline tabs */}
                <div
                    className="flex items-center gap-4 overflow-x-auto border-b border-border"
                    role="tablist"
                    aria-label="Dimensi masa kerja dan demografi"
                >
                    {(
                        [
                            ['tenure', 'Masa'],
                            ['gender', 'Gender'],
                            ['age', 'Usia'],
                            ['education', 'Pend.'],
                        ] as const
                    ).map(([key, label]) => (
                        <button
                            key={key}
                            type="button"
                            role="tab"
                            aria-selected={tab === key}
                            onClick={() => setTab(key)}
                            className={cn(
                                '-mb-px shrink-0 border-b-2 py-1.5 text-xs font-medium transition-colors',
                                tab === key
                                    ? 'border-primary text-foreground'
                                    : 'border-transparent text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </CardHeader>
            <CardContent className="flex-1 px-5 pt-2">
                <HorizontalBarList
                    items={items}
                    totalEmployees={totalEmployees}
                />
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
        byTenure.length > 0 ||
        byGender.length > 0 ||
        byAge.length > 0 ||
        byEducation.length > 0;

    return (
        <div
            className={cn(
                'grid gap-4 md:grid-cols-2',
                showInsights ? 'xl:grid-cols-3' : 'xl:grid-cols-2',
            )}
        >
            <StatusDonutCard
                totalEmployees={totalEmployees}
                byStatus={byStatus}
            />
            <DistributionChartCard
                totalEmployees={totalEmployees}
                byBranch={byBranch}
                byDepartment={byDepartment}
            />
            {showInsights && (
                <WorkforceInsightsCard
                    totalEmployees={totalEmployees}
                    byTenure={byTenure}
                    byGender={byGender}
                    byAge={byAge}
                    byEducation={byEducation}
                />
            )}
        </div>
    );
}
