import { Head, Link, router } from '@inertiajs/react';
import {
    ChevronDown,
    ChevronRight,
    Maximize2,
    Minimize2,
    Network,
    Search,
    Users,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useInitials } from '@/hooks/use-initials';
import { workModeLabel } from '@/lib/format';

type OrgNode = {
    id: number;
    public_id: string;
    nip: string;
    full_name: string;
    work_email: string;
    manager_id: number | null;
    work_mode: string;
    employment_status: string;
    branch: { id: number; code: string; name: string } | null;
    department: { id: number; code: string; name: string } | null;
    job_position: {
        name: string;
        level_rank: number;
        level_name: string;
    } | null;
};

type Props = {
    nodes: OrgNode[];
    filters: { branch_id: string; department_id: string };
    options: {
        branches: Array<{ id: number; code: string; name: string }>;
        departments: Array<{ id: number; code: string; name: string }>;
    };
};

const levelTone = (rank: number | undefined): string => {
    switch (rank) {
        case 5:
        case 6:
            return 'from-teal-500 to-cyan-600 text-white dark:from-teal-400 dark:to-cyan-500 dark:text-slate-950';
        case 4:
            return 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-200';
        case 3:
            return 'bg-indigo-500/15 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200';
        default:
            return 'bg-muted text-foreground';
    }
};

function TreeBranch({
    node,
    childrenMap,
    collapsed,
    onToggle,
    highlight,
    selectedId,
    onSelect,
    getInitials,
}: {
    node: OrgNode;
    childrenMap: Map<number, OrgNode[]>;
    collapsed: Set<number>;
    onToggle: (id: number) => void;
    highlight: string;
    selectedId: number | null;
    onSelect: (node: OrgNode) => void;
    getInitials: (name: string) => string;
}) {
    const kids = childrenMap.get(node.id) ?? [];
    const isCollapsed = collapsed.has(node.id);
    const isMatch =
        highlight !== '' &&
        (node.full_name.toLowerCase().includes(highlight) ||
            node.nip.toLowerCase().includes(highlight) ||
            (node.job_position?.name.toLowerCase().includes(highlight) ??
                false));
    const isSelected = selectedId === node.id;

    return (
        <li className="relative flex flex-col items-center">
            <div className="relative">
                <button
                    type="button"
                    onClick={() => onSelect(node)}
                    className={`group flex w-56 flex-col gap-2 rounded-2xl border bg-card p-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/50 ${
                        isSelected
                            ? 'border-primary ring-2 ring-primary/25'
                            : isMatch
                              ? 'border-amber-400 ring-2 ring-amber-400/35'
                              : 'border-border/80'
                    }`}
                >
                    <div className="flex items-start gap-2.5">
                        <span
                            className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                                (node.job_position?.level_rank ?? 1) >= 5
                                    ? `bg-gradient-to-br ${levelTone(node.job_position?.level_rank)}`
                                    : levelTone(node.job_position?.level_rank)
                            }`}
                        >
                            {getInitials(node.full_name)}
                        </span>
                        <div className="min-w-0 flex-1">
                            <div className="truncate text-sm leading-tight font-semibold group-hover:text-primary">
                                {node.full_name}
                            </div>
                            <div className="truncate text-xs text-muted-foreground">
                                {node.job_position?.name ?? 'Staff'}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                        {node.branch && (
                            <Badge
                                variant="outline"
                                className="px-1.5 py-0 text-[10px]"
                            >
                                {node.branch.code}
                            </Badge>
                        )}
                        {node.department && (
                            <Badge
                                variant="secondary"
                                className="px-1.5 py-0 text-[10px]"
                            >
                                {node.department.code}
                            </Badge>
                        )}
                        {kids.length > 0 && (
                            <span className="ml-auto inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground">
                                <Users className="size-3" />
                                {kids.length}
                            </span>
                        )}
                    </div>
                </button>

                {kids.length > 0 && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            onToggle(node.id);
                        }}
                        aria-label={
                            isCollapsed
                                ? `Tampilkan bawahan ${node.full_name}`
                                : `Sembunyikan bawahan ${node.full_name}`
                        }
                        className="absolute -bottom-3 left-1/2 z-10 flex size-6 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-xs transition-colors hover:border-primary hover:text-primary"
                    >
                        {isCollapsed ? (
                            <ChevronRight className="size-3.5" />
                        ) : (
                            <ChevronDown className="size-3.5" />
                        )}
                    </button>
                )}
            </div>

            {kids.length > 0 && !isCollapsed && (
                <>
                    <div className="h-7 w-0.5 bg-border" aria-hidden="true" />
                    <ul className="relative flex items-start gap-5 pt-0">
                        {kids.map((child, idx) => (
                            <div
                                key={child.id}
                                className="relative flex flex-col items-center pt-5"
                            >
                                {/* Horizontal connector */}
                                {kids.length > 1 && (
                                    <div
                                        aria-hidden="true"
                                        className={`absolute top-0 h-0.5 bg-border ${
                                            idx === 0
                                                ? '-right-2.5 left-1/2'
                                                : idx === kids.length - 1
                                                  ? 'right-1/2 -left-2.5'
                                                  : '-right-2.5 -left-2.5'
                                        }`}
                                    />
                                )}
                                {/* Vertical drop connector */}
                                <div
                                    aria-hidden="true"
                                    className="absolute top-0 left-1/2 h-5 w-0.5 -translate-x-1/2 bg-border"
                                />
                                <TreeBranch
                                    node={child}
                                    childrenMap={childrenMap}
                                    collapsed={collapsed}
                                    onToggle={onToggle}
                                    highlight={highlight}
                                    selectedId={selectedId}
                                    onSelect={onSelect}
                                    getInitials={getInitials}
                                />
                            </div>
                        ))}
                    </ul>
                </>
            )}
        </li>
    );
}

export default function OrgChartPage({ nodes, filters, options }: Props) {
    const getInitials = useInitials();
    const [search, setSearch] = useState('');
    const [zoom, setZoom] = useState(1);
    const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
    const [selected, setSelected] = useState<OrgNode | null>(null);

    const { roots, childrenMap } = useMemo(() => {
        const nodeIds = new Set(nodes.map((n) => n.id));
        const map = new Map<number, OrgNode[]>();
        const top: OrgNode[] = [];

        nodes.forEach((n) => {
            if (n.manager_id && nodeIds.has(n.manager_id)) {
                const list = map.get(n.manager_id) ?? [];
                list.push(n);
                map.set(n.manager_id, list);
            } else {
                top.push(n);
            }
        });

        // Sort siblings by rank desc then name
        const sortNodes = (arr: OrgNode[]) =>
            arr.sort(
                (a, b) =>
                    (b.job_position?.level_rank ?? 0) -
                        (a.job_position?.level_rank ?? 0) ||
                    a.full_name.localeCompare(b.full_name),
            );
        sortNodes(top);
        map.forEach((list) => sortNodes(list));

        return { roots: top, childrenMap: map };
    }, [nodes]);

    const toggleCollapse = (id: number) => {
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const collapseAll = () => {
        const parents = new Set<number>();
        childrenMap.forEach((kids, parentId) => {
            if (kids.length > 0) parents.add(parentId);
        });
        setCollapsed(parents);
    };

    const applyFilter = (next: Partial<typeof filters>) => {
        const merged = { ...filters, ...next };
        router.get(
            '/karyawan/bagan',
            Object.fromEntries(
                Object.entries(merged).filter(([, v]) => v !== ''),
            ),
            { preserveState: true },
        );
    };

    const needle = search.trim().toLowerCase();

    return (
        <>
            <Head title="Bagan Organisasi" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                            <Network className="size-6 text-primary" />
                            Bagan Organisasi
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Struktur pelaporan aktif ({nodes.length} karyawan).
                            Klik kartu untuk melihat ringkasan atau buka profil.
                        </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                        <Link href="/karyawan">Kembali ke Direktori</Link>
                    </Button>
                </div>

                {/* Controls Toolbar */}
                <Card>
                    <CardContent className="flex flex-col gap-3 lg:flex-row lg:items-center">
                        <div className="relative flex-1">
                            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    if (e.target.value.trim()) {
                                        setCollapsed(new Set());
                                    }
                                }}
                                placeholder="Sorot nama, NIP, atau jabatan..."
                                aria-label="Cari di bagan organisasi"
                                className="pl-9"
                            />
                        </div>

                        <Select
                            value={filters.branch_id || 'all'}
                            onValueChange={(v) =>
                                applyFilter({ branch_id: v === 'all' ? '' : v })
                            }
                        >
                            <SelectTrigger className="w-full lg:w-[170px]">
                                <SelectValue placeholder="Semua Cabang" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Cabang
                                </SelectItem>
                                {options.branches.map((b) => (
                                    <SelectItem key={b.id} value={String(b.id)}>
                                        {b.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select
                            value={filters.department_id || 'all'}
                            onValueChange={(v) =>
                                applyFilter({
                                    department_id: v === 'all' ? '' : v,
                                })
                            }
                        >
                            <SelectTrigger className="w-full lg:w-[180px]">
                                <SelectValue placeholder="Semua Departemen" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Departemen
                                </SelectItem>
                                {options.departments.map((d) => (
                                    <SelectItem key={d.id} value={String(d.id)}>
                                        {d.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <div className="flex items-center gap-1.5">
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label="Perkecil bagan"
                                onClick={() =>
                                    setZoom((z) => Math.max(0.55, z - 0.15))
                                }
                            >
                                <ZoomOut className="size-4" />
                            </Button>
                            <span className="w-12 text-center text-xs font-medium text-muted-foreground tabular-nums">
                                {Math.round(zoom * 100)}%
                            </span>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label="Perbesar bagan"
                                onClick={() =>
                                    setZoom((z) => Math.min(1.4, z + 0.15))
                                }
                            >
                                <ZoomIn className="size-4" />
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label="Bentangkan semua"
                                title="Bentangkan semua"
                                onClick={() => setCollapsed(new Set())}
                            >
                                <Maximize2 className="size-4" />
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label="Ciutkan semua"
                                title="Ciutkan semua"
                                onClick={collapseAll}
                            >
                                <Minimize2 className="size-4" />
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                {/* Canvas + Side Detail */}
                <div className="grid gap-4 xl:grid-cols-4">
                    <Card
                        className={`overflow-x-auto bg-muted/25 p-6 ${selected ? 'xl:col-span-3' : 'xl:col-span-4'}`}
                    >
                        {roots.length === 0 ? (
                            <EmptyState
                                icon={Network}
                                title="Belum ada data struktur"
                                description="Atur kolom atasan langsung pada profil karyawan untuk membentuk bagan organisasi otomatis."
                            />
                        ) : (
                            <div
                                className="flex min-w-max justify-center py-4 transition-transform duration-150"
                                style={{
                                    transform: `scale(${zoom})`,
                                    transformOrigin: 'top center',
                                }}
                            >
                                <ul className="flex items-start gap-8">
                                    {roots.map((root) => (
                                        <TreeBranch
                                            key={root.id}
                                            node={root}
                                            childrenMap={childrenMap}
                                            collapsed={collapsed}
                                            onToggle={toggleCollapse}
                                            highlight={needle}
                                            selectedId={selected?.id ?? null}
                                            onSelect={setSelected}
                                            getInitials={getInitials}
                                        />
                                    ))}
                                </ul>
                            </div>
                        )}
                    </Card>

                    {selected && (
                        <Card className="h-fit">
                            <CardContent className="space-y-4">
                                <div className="flex items-start gap-3">
                                    <span
                                        className={`flex size-11 shrink-0 items-center justify-center rounded-2xl text-sm font-bold ${
                                            (selected.job_position
                                                ?.level_rank ?? 1) >= 5
                                                ? `bg-gradient-to-br ${levelTone(selected.job_position?.level_rank)}`
                                                : levelTone(
                                                      selected.job_position
                                                          ?.level_rank,
                                                  )
                                        }`}
                                    >
                                        {getInitials(selected.full_name)}
                                    </span>
                                    <div className="min-w-0">
                                        <div className="font-semibold">
                                            {selected.full_name}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {selected.job_position?.name ??
                                                'Staff'}{' '}
                                            · {selected.nip}
                                        </div>
                                    </div>
                                </div>

                                <dl className="space-y-2 border-t pt-3 text-xs">
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-muted-foreground">
                                            Email
                                        </dt>
                                        <dd className="truncate font-medium">
                                            {selected.work_email}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-muted-foreground">
                                            Cabang
                                        </dt>
                                        <dd className="font-medium">
                                            {selected.branch?.name ?? '-'}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-muted-foreground">
                                            Departemen
                                        </dt>
                                        <dd className="font-medium">
                                            {selected.department?.name ?? '-'}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-muted-foreground">
                                            Mode Kerja
                                        </dt>
                                        <dd className="font-medium">
                                            {workModeLabel[
                                                selected.work_mode
                                            ] ?? selected.work_mode}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <dt className="text-muted-foreground">
                                            Bawahan Langsung
                                        </dt>
                                        <dd className="font-medium tabular-nums">
                                            {
                                                (
                                                    childrenMap.get(
                                                        selected.id,
                                                    ) ?? []
                                                ).length
                                            }{' '}
                                            orang
                                        </dd>
                                    </div>
                                </dl>

                                <div className="flex gap-2">
                                    <Button
                                        asChild
                                        size="sm"
                                        className="flex-1"
                                    >
                                        <Link
                                            href={`/karyawan/${selected.public_id}`}
                                        >
                                            Lihat Profil
                                        </Link>
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setSelected(null)}
                                    >
                                        Tutup
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
        </>
    );
}

OrgChartPage.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Karyawan', href: '/karyawan' },
        { title: 'Bagan Organisasi', href: '/karyawan/bagan' },
    ],
};
