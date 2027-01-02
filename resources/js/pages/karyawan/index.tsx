import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Check,
    ChevronLeft,
    ChevronRight,
    Columns3,
    Copy,
    Download,
    Network,
    Plus,
    Search,
    UserCheck,
    UserX,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useInitials } from '@/hooks/use-initials';
import { employmentStatusLabel, formatDateId } from '@/lib/format';

type EmployeeRow = {
    public_id: string;
    nip: string;
    fingerprint_pin: string | null;
    full_name: string;
    work_email: string;
    avatar_url: string | null;
    phone: string | null;
    branch: { id: number; code: string; name: string } | null;
    department: string | null;
    job_position: string | null;
    job_position_level: string | null;
    manager: { public_id: string; full_name: string } | null;
    employment_status: string | null;
    work_mode: string;
    today_status: 'cuti' | 'wfa' | 'hadir' | null;
    tenure_label: string | null;
    join_date: string | null;
    is_active: boolean;
};

type Props = {
    employees: {
        data: EmployeeRow[];
        current_page: number;
        last_page: number;
        total: number;
        links: Array<{ url: string | null; label: string; active: boolean }>;
    };
    filters: {
        q: string;
        branch_id: string;
        department_id: string;
        job_position_id: string;
        status: string;
        sort: string;
        dir: 'asc' | 'desc';
    };
    options: {
        branches: Array<{ id: number; code: string; name: string }>;
        departments: Array<{ id: number; code: string; name: string }>;
        positions: Array<{
            id: number;
            code: string;
            name: string;
            level_name: string;
        }>;
    };
};

type ColumnKey =
    | 'branch'
    | 'department'
    | 'manager'
    | 'work_mode'
    | 'today_status'
    | 'tenure'
    | 'status'
    | 'join_date';

const columnMeta: Array<{ key: ColumnKey; label: string }> = [
    { key: 'branch', label: 'Cabang' },
    { key: 'department', label: 'Jabatan & Dept' },
    { key: 'manager', label: 'Atasan Langsung' },
    { key: 'work_mode', label: 'Mode Kerja' },
    { key: 'today_status', label: 'Hari Ini' },
    { key: 'tenure', label: 'Masa Kerja' },
    { key: 'status', label: 'Status' },
    { key: 'join_date', label: 'Bergabung' },
];

const workModeLabel: Record<string, string> = {
    wfo: 'WFO',
    wfa: 'WFA',
    hybrid: 'Hybrid',
};

const shortEmploymentStatusLabel: Record<string, string> = {
    pkwtt: 'PKWTT',
    pkwt: 'PKWT',
    probation: 'Probation',
    intern: 'Magang',
};

const todayStatusMeta: Record<
    'cuti' | 'wfa' | 'hadir',
    { label: string; variant: 'success' | 'info' | 'warning' }
> = {
    hadir: { label: 'Hadir', variant: 'success' },
    wfa: { label: 'WFA', variant: 'info' },
    cuti: { label: 'Cuti', variant: 'warning' },
};

export default function KaryawanIndex({ employees, filters, options }: Props) {
    const { auth } = usePage().props;
    const getInitials = useInitials();
    const canManage = Boolean(auth.user.permissions?.manage_employees);

    const [q, setQ] = useState(filters.q);
    const [loading, setLoading] = useState(false);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [bulkAction, setBulkAction] = useState<
        'activate' | 'deactivate' | null
    >(null);
    const [bulkBusy, setBulkBusy] = useState(false);
    const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
    const [visibleCols, setVisibleCols] = useState<Record<ColumnKey, boolean>>({
        branch: true,
        department: true,
        manager: !canManage,
        work_mode: !canManage,
        today_status: true,
        tenure: !canManage,
        status: canManage,
        join_date: canManage,
    });
    const availableColumns = canManage
        ? columnMeta
        : columnMeta.filter(
              (col) => col.key !== 'status' && col.key !== 'join_date',
          );

    const copyEmail = async (email: string) => {
        try {
            await navigator.clipboard.writeText(email);
            setCopiedEmail(email);
            toast.success('Email kerja disalin');
            window.setTimeout(() => {
                setCopiedEmail((prev) => (prev === email ? null : prev));
            }, 1800);
        } catch {
            toast.error('Gagal menyalin email');
        }
    };

    useEffect(() => {
        setSelectedIds([]);
    }, [
        employees.current_page,
        filters.q,
        filters.branch_id,
        filters.department_id,
        filters.job_position_id,
        filters.status,
    ]);

    const applyFilter = (next: Partial<typeof filters>) => {
        const merged = { ...filters, q, ...next };
        router.get(
            '/karyawan',
            Object.fromEntries(
                Object.entries(merged).filter(([, v]) => v !== ''),
            ),
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    };

    const toggleSort = (col: string) => {
        const nextDir: 'asc' | 'desc' =
            filters.sort === col && filters.dir === 'asc' ? 'desc' : 'asc';
        applyFilter({ sort: col, dir: nextDir });
    };

    const sortIcon = (col: string) => {
        if (filters.sort !== col) {
            return <ArrowUpDown className="size-3.5 opacity-45" />;
        }
        return filters.dir === 'asc' ? (
            <ArrowUp className="size-3.5 text-primary" />
        ) : (
            <ArrowDown className="size-3.5 text-primary" />
        );
    };

    const exportHref = useMemo(() => {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (filters.branch_id) params.set('branch_id', filters.branch_id);
        if (filters.department_id)
            params.set('department_id', filters.department_id);
        if (filters.job_position_id)
            params.set('job_position_id', filters.job_position_id);
        if (filters.status) params.set('status', filters.status);
        const qs = params.toString();
        return qs ? `/karyawan/export?${qs}` : '/karyawan/export';
    }, [
        q,
        filters.branch_id,
        filters.department_id,
        filters.job_position_id,
        filters.status,
    ]);

    const pageIds = employees.data.map((e) => e.public_id);
    const allPageSelected =
        pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));

    const toggleAll = (checked: boolean) => {
        setSelectedIds(checked ? pageIds : []);
    };

    const toggleRow = (id: string, checked: boolean) => {
        setSelectedIds((prev) =>
            checked
                ? Array.from(new Set([...prev, id]))
                : prev.filter((x) => x !== id),
        );
    };

    const confirmBulk = () => {
        if (!bulkAction || selectedIds.length === 0) return;
        setBulkBusy(true);
        router.post(
            '/karyawan/bulk',
            { action: bulkAction, public_ids: selectedIds },
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
                onFinish: () => {
                    setBulkBusy(false);
                    setBulkAction(null);
                },
            },
        );
    };

    const visibleColCount =
        1 +
        (canManage ? 1 : 0) +
        Object.values(visibleCols).filter(Boolean).length;

    return (
        <>
            <Head title="Karyawan" />
            <div className="flex flex-1 flex-col gap-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                            <Users className="size-5 shrink-0 text-primary" />
                            Karyawan
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {canManage
                                ? `Direktori aktif dan penempatan cabang (${employees.total} data).`
                                : `Direktori rekan kerja aktif dan bagan organisasi (${employees.total} orang).`}
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button asChild size="sm" variant="outline">
                            <Link href="/karyawan/bagan">
                                <Network className="size-4" />
                                Bagan Organisasi
                            </Link>
                        </Button>
                        {canManage && (
                            <Button asChild size="sm" variant="outline">
                                <a href={exportHref}>
                                    <Download className="size-4" />
                                    Export CSV
                                </a>
                            </Button>
                        )}
                        {canManage && (
                            <Button asChild size="sm">
                                <Link href="/karyawan/tambah">
                                    <Plus className="size-4" />
                                    Tambah Karyawan
                                </Link>
                            </Button>
                        )}
                    </div>
                </div>

                {/* Filters + Column Toggle */}
                <Card>
                    <CardContent className="flex flex-col gap-3 md:flex-row md:items-center">
                        <form
                            className="relative flex-1"
                            onSubmit={(e) => {
                                e.preventDefault();
                                applyFilter({ q });
                            }}
                        >
                            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder={
                                    canManage
                                        ? 'Cari nama, NIP, email, atau PIN fingerprint...'
                                        : 'Cari nama, NIP, atau email kerja...'
                                }
                                aria-label="Cari karyawan"
                                className="pl-9"
                            />
                        </form>

                        <Select
                            value={filters.branch_id || 'all'}
                            onValueChange={(v) =>
                                applyFilter({ branch_id: v === 'all' ? '' : v })
                            }
                        >
                            <SelectTrigger className="w-full md:w-[175px]">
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
                            <SelectTrigger className="w-full md:w-[195px]">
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

                        <Select
                            value={filters.job_position_id || 'all'}
                            onValueChange={(v) =>
                                applyFilter({
                                    job_position_id: v === 'all' ? '' : v,
                                })
                            }
                        >
                            <SelectTrigger className="w-full md:w-[165px]">
                                <SelectValue placeholder="Semua Jabatan" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Jabatan
                                </SelectItem>
                                {options.positions.map((p) => (
                                    <SelectItem key={p.id} value={String(p.id)}>
                                        {p.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        {canManage && (
                            <Select
                                value={filters.status || 'all'}
                                onValueChange={(v) =>
                                    applyFilter({
                                        status: v === 'all' ? '' : v,
                                    })
                                }
                            >
                                <SelectTrigger className="w-full md:w-[155px]">
                                    <SelectValue placeholder="Semua Status" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        Semua Status
                                    </SelectItem>
                                    <SelectItem value="pkwtt">
                                        Tetap (PKWTT)
                                    </SelectItem>
                                    <SelectItem value="pkwt">
                                        Kontrak (PKWT)
                                    </SelectItem>
                                    <SelectItem value="probation">
                                        Probation
                                    </SelectItem>
                                    <SelectItem value="intern">
                                        Magang
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        )}

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-9 shrink-0"
                                >
                                    <Columns3 className="size-4" />
                                    Kolom
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuLabel>
                                    Tampilkan Kolom
                                </DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {availableColumns.map((col) => (
                                    <DropdownMenuCheckboxItem
                                        key={col.key}
                                        checked={visibleCols[col.key]}
                                        onCheckedChange={(checked) =>
                                            setVisibleCols((prev) => ({
                                                ...prev,
                                                [col.key]: Boolean(checked),
                                            }))
                                        }
                                    >
                                        {col.label}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </CardContent>
                </Card>

                {/* Bulk Selection Action Bar */}
                {canManage && selectedIds.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/8 px-4 py-2.5 text-sm">
                        <div className="flex items-center gap-2 font-medium">
                            <Badge variant="default">
                                {selectedIds.length} dipilih
                            </Badge>
                            <span className="text-muted-foreground">
                                Aksi massal untuk karyawan terpilih
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="bg-card"
                                onClick={() => setBulkAction('activate')}
                            >
                                <UserCheck className="size-3.5 text-emerald-600" />
                                Aktifkan
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="bg-card text-destructive hover:text-destructive"
                                onClick={() => setBulkAction('deactivate')}
                            >
                                <UserX className="size-3.5" />
                                Nonaktifkan
                            </Button>
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                aria-label="Bersihkan pilihan"
                                onClick={() => setSelectedIds([])}
                            >
                                <X className="size-4" />
                            </Button>
                        </div>
                    </div>
                )}

                {/* Mobile Card List (< 640px) */}
                <div
                    className={`space-y-3 transition-opacity sm:hidden ${
                        loading ? 'pointer-events-none opacity-60' : ''
                    }`}
                >
                    {employees.data.length === 0 ? (
                        <Card>
                            <CardContent className="p-0">
                                <EmptyState
                                    icon={Users}
                                    title="Karyawan tidak ditemukan"
                                    description="Ubah pencarian atau filter untuk menampilkan data."
                                />
                            </CardContent>
                        </Card>
                    ) : (
                        employees.data.map((emp) => (
                            <Card key={emp.public_id} className="gap-3 py-4">
                                <CardContent className="space-y-2.5 px-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <Link
                                            href={`/karyawan/${emp.public_id}`}
                                            className="flex min-w-0 flex-1 items-center gap-3"
                                        >
                                            <Avatar className="size-10 shrink-0 overflow-hidden rounded-full ring-1 ring-border">
                                                <AvatarImage
                                                    src={
                                                        emp.avatar_url ??
                                                        undefined
                                                    }
                                                    alt={emp.full_name}
                                                    className="object-cover"
                                                />
                                                <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                                                    {getInitials(emp.full_name)}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate text-sm font-semibold hover:text-primary">
                                                    {emp.full_name}
                                                </div>
                                                <div className="truncate text-xs text-muted-foreground">
                                                    {emp.nip} ·{' '}
                                                    {emp.job_position ??
                                                        'Tanpa jabatan'}
                                                </div>
                                            </div>
                                        </Link>
                                        {emp.employment_status && (
                                            <Badge
                                                variant={
                                                    emp.employment_status ===
                                                    'pkwtt'
                                                        ? 'success'
                                                        : emp.employment_status ===
                                                            'probation'
                                                          ? 'warning'
                                                          : 'info'
                                                }
                                            >
                                                {employmentStatusLabel[
                                                    emp.employment_status
                                                ]?.split(' ')[0] ??
                                                    emp.employment_status}
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                        {emp.branch && (
                                            <Badge variant="outline">
                                                {emp.branch.code}
                                            </Badge>
                                        )}
                                        <Badge variant="secondary">
                                            {workModeLabel[emp.work_mode] ??
                                                emp.work_mode.toUpperCase()}
                                        </Badge>
                                        {emp.today_status && (
                                            <Badge
                                                variant={
                                                    todayStatusMeta[
                                                        emp.today_status
                                                    ].variant
                                                }
                                            >
                                                {
                                                    todayStatusMeta[
                                                        emp.today_status
                                                    ].label
                                                }
                                            </Badge>
                                        )}
                                        {emp.department && (
                                            <span className="text-muted-foreground">
                                                {emp.department}
                                            </span>
                                        )}
                                        {emp.tenure_label && !canManage && (
                                            <span className="text-muted-foreground tabular-nums">
                                                · {emp.tenure_label}
                                            </span>
                                        )}
                                    </div>
                                    {emp.manager && (
                                        <div className="text-xs text-muted-foreground">
                                            Atasan:{' '}
                                            <Link
                                                href={`/karyawan/${emp.manager.public_id}`}
                                                className="font-medium text-foreground hover:text-primary hover:underline"
                                            >
                                                {emp.manager.full_name}
                                            </Link>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        ))
                    )}
                </div>

                {/* Desktop / Tablet Data Table */}
                <Card className="hidden overflow-hidden py-0 sm:block">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                                <tr>
                                    {canManage && (
                                        <th className="w-10 px-4 py-3">
                                            <Checkbox
                                                checked={allPageSelected}
                                                onCheckedChange={(v) =>
                                                    toggleAll(Boolean(v))
                                                }
                                                aria-label="Pilih semua baris di halaman ini"
                                            />
                                        </th>
                                    )}
                                    <th className="px-4 py-3 whitespace-nowrap">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                toggleSort('full_name')
                                            }
                                            className="inline-flex items-center gap-1 hover:text-foreground"
                                        >
                                            Karyawan {sortIcon('full_name')}
                                        </button>
                                    </th>
                                    {visibleCols.branch && (
                                        <th className="px-4 py-3 whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    toggleSort('branch_id')
                                                }
                                                className="inline-flex items-center gap-1 hover:text-foreground"
                                            >
                                                Cabang {sortIcon('branch_id')}
                                            </button>
                                        </th>
                                    )}
                                    {visibleCols.department && (
                                        <th className="px-4 py-3 whitespace-nowrap">
                                            Jabatan & Dept
                                        </th>
                                    )}
                                    {visibleCols.manager && (
                                        <th className="px-4 py-3 whitespace-nowrap">
                                            Atasan Langsung
                                        </th>
                                    )}
                                    {visibleCols.work_mode && (
                                        <th className="px-4 py-3 whitespace-nowrap">
                                            Mode Kerja
                                        </th>
                                    )}
                                    {visibleCols.today_status && (
                                        <th className="px-4 py-3 whitespace-nowrap">
                                            Hari Ini
                                        </th>
                                    )}
                                    {visibleCols.tenure && (
                                        <th className="px-4 py-3 whitespace-nowrap">
                                            Masa Kerja
                                        </th>
                                    )}
                                    {visibleCols.status && (
                                        <th className="px-4 py-3 whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    toggleSort(
                                                        'employment_status',
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 hover:text-foreground"
                                            >
                                                Status{' '}
                                                {sortIcon('employment_status')}
                                            </button>
                                        </th>
                                    )}
                                    {visibleCols.join_date && (
                                        <th className="px-4 py-3 whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    toggleSort('join_date')
                                                }
                                                className="inline-flex items-center gap-1 hover:text-foreground"
                                            >
                                                Bergabung{' '}
                                                {sortIcon('join_date')}
                                            </button>
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody
                                className={`divide-y divide-border/70 transition-opacity ${
                                    loading
                                        ? 'pointer-events-none opacity-60'
                                        : ''
                                }`}
                            >
                                {employees.data.length === 0 ? (
                                    <tr>
                                        <td colSpan={visibleColCount}>
                                            <EmptyState
                                                icon={Users}
                                                title="Karyawan tidak ditemukan"
                                                description="Tidak ada data karyawan yang cocok dengan pencarian atau filter saat ini."
                                                action={
                                                    <Button
                                                        type="button"
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => {
                                                            setQ('');
                                                            router.get(
                                                                '/karyawan',
                                                                {},
                                                                {
                                                                    preserveState: true,
                                                                    preserveScroll: true,
                                                                    onStart: () =>
                                                                        setLoading(
                                                                            true,
                                                                        ),
                                                                    onFinish: () =>
                                                                        setLoading(
                                                                            false,
                                                                        ),
                                                                },
                                                            );
                                                        }}
                                                    >
                                                        Reset Filter
                                                    </Button>
                                                }
                                            />
                                        </td>
                                    </tr>
                                ) : (
                                    employees.data.map((emp) => {
                                        const checked = selectedIds.includes(
                                            emp.public_id,
                                        );
                                        return (
                                            <tr
                                                key={emp.public_id}
                                                className={`transition-colors hover:bg-muted/35 ${
                                                    checked
                                                        ? 'bg-primary/5'
                                                        : ''
                                                }`}
                                            >
                                                {canManage && (
                                                    <td className="px-4 py-3">
                                                        <Checkbox
                                                            checked={checked}
                                                            onCheckedChange={(
                                                                v,
                                                            ) =>
                                                                toggleRow(
                                                                    emp.public_id,
                                                                    Boolean(v),
                                                                )
                                                            }
                                                            aria-label={`Pilih ${emp.full_name}`}
                                                        />
                                                    </td>
                                                )}
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-3">
                                                        <Avatar className="size-9 shrink-0 overflow-hidden rounded-full ring-1 ring-border">
                                                            <AvatarImage
                                                                src={
                                                                    emp.avatar_url ??
                                                                    undefined
                                                                }
                                                                alt={
                                                                    emp.full_name
                                                                }
                                                                className="object-cover"
                                                            />
                                                            <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                                                                {getInitials(
                                                                    emp.full_name,
                                                                )}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <Link
                                                                    href={`/karyawan/${emp.public_id}`}
                                                                    className="truncate font-medium hover:text-primary hover:underline"
                                                                >
                                                                    {
                                                                        emp.full_name
                                                                    }
                                                                </Link>
                                                                {!emp.is_active && (
                                                                    <Badge variant="outline">
                                                                        Nonaktif
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                                                                <span className="truncate">
                                                                    {emp.nip} ·{' '}
                                                                    {emp.work_email}
                                                                </span>
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        copyEmail(
                                                                            emp.work_email,
                                                                        )
                                                                    }
                                                                    aria-label={`Salin email ${emp.full_name}`}
                                                                    title="Salin email kerja"
                                                                    className="inline-flex shrink-0 items-center rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                                                >
                                                                    {copiedEmail ===
                                                                    emp.work_email ? (
                                                                        <Check className="size-3 text-emerald-600 dark:text-emerald-400" />
                                                                    ) : (
                                                                        <Copy className="size-3" />
                                                                    )}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                {visibleCols.branch && (
                                                    <td className="px-4 py-3 whitespace-nowrap">
                                                        {emp.branch ? (
                                                            <Badge
                                                                variant="outline"
                                                                className="text-[11px]"
                                                                title={
                                                                    emp.branch
                                                                        .name
                                                                }
                                                            >
                                                                {
                                                                    emp.branch
                                                                        .code
                                                                }
                                                            </Badge>
                                                        ) : (
                                                            <span className="text-muted-foreground">
                                                                —
                                                            </span>
                                                        )}
                                                    </td>
                                                )}
                                                {visibleCols.department && (
                                                    <td className="px-4 py-3">
                                                        <div className="font-medium text-foreground">
                                                            {emp.job_position ??
                                                                '-'}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {emp.department ??
                                                                '-'}
                                                            {emp.job_position_level &&
                                                            emp.job_position_level.toLowerCase() !==
                                                                (
                                                                    emp.job_position ??
                                                                    ''
                                                                ).toLowerCase()
                                                                ? ` · ${emp.job_position_level}`
                                                                : ''}
                                                        </div>
                                                    </td>
                                                )}
                                                {visibleCols.manager && (
                                                    <td className="px-4 py-3 whitespace-nowrap">
                                                        {emp.manager ? (
                                                            <Link
                                                                href={`/karyawan/${emp.manager.public_id}`}
                                                                className="text-foreground hover:text-primary hover:underline"
                                                            >
                                                                {
                                                                    emp.manager
                                                                        .full_name
                                                                }
                                                            </Link>
                                                        ) : (
                                                            <span className="text-muted-foreground">
                                                                —
                                                            </span>
                                                        )}
                                                    </td>
                                                )}
                                                {visibleCols.work_mode && (
                                                    <td className="px-4 py-3 whitespace-nowrap">
                                                        <Badge variant="secondary">
                                                            {workModeLabel[
                                                                emp.work_mode
                                                            ] ??
                                                                emp.work_mode.toUpperCase()}
                                                        </Badge>
                                                    </td>
                                                )}
                                                {visibleCols.today_status && (
                                                    <td className="px-4 py-3 whitespace-nowrap">
                                                        {emp.today_status ? (
                                                            <Badge
                                                                variant={
                                                                    todayStatusMeta[
                                                                        emp
                                                                            .today_status
                                                                    ].variant
                                                                }
                                                            >
                                                                {
                                                                    todayStatusMeta[
                                                                        emp
                                                                            .today_status
                                                                    ].label
                                                                }
                                                            </Badge>
                                                        ) : (
                                                            <span className="text-muted-foreground">
                                                                —
                                                            </span>
                                                        )}
                                                    </td>
                                                )}
                                                {visibleCols.tenure && (
                                                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground tabular-nums">
                                                        {emp.tenure_label ??
                                                            '—'}
                                                    </td>
                                                )}
                                                {visibleCols.status &&
                                                    emp.employment_status && (
                                                        <td className="px-4 py-3 whitespace-nowrap">
                                                            <Badge
                                                                title={
                                                                    employmentStatusLabel[
                                                                        emp
                                                                            .employment_status
                                                                    ] ??
                                                                    emp.employment_status
                                                                }
                                                                variant={
                                                                    emp.employment_status ===
                                                                    'pkwtt'
                                                                        ? 'success'
                                                                        : emp.employment_status ===
                                                                            'probation'
                                                                          ? 'warning'
                                                                          : 'info'
                                                                }
                                                            >
                                                                {shortEmploymentStatusLabel[
                                                                    emp
                                                                        .employment_status
                                                                ] ??
                                                                    employmentStatusLabel[
                                                                        emp
                                                                            .employment_status
                                                                    ] ??
                                                                    emp.employment_status}
                                                            </Badge>
                                                        </td>
                                                    )}
                                                {visibleCols.join_date && (
                                                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground tabular-nums">
                                                        {formatDateId(
                                                            emp.join_date,
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>

                {employees.last_page > 1 && (
                    <div className="flex flex-col gap-2 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
                        <span className="tabular-nums">
                            Halaman{' '}
                            <span className="font-medium text-foreground">
                                {employees.current_page}
                            </span>{' '}
                            dari{' '}
                            <span className="font-medium text-foreground">
                                {employees.last_page}
                            </span>{' '}
                            ({employees.total.toLocaleString('id-ID')} karyawan)
                        </span>
                        <div className="flex items-center gap-1">
                            {(() => {
                                const prevUrl = employees.links[0]?.url ?? null;
                                const nextUrl =
                                    employees.links[employees.links.length - 1]
                                        ?.url ?? null;
                                const pageLinks = employees.links.slice(1, -1);
                                const go = (url: string | null) =>
                                    url &&
                                    router.visit(url, {
                                        preserveState: true,
                                        preserveScroll: true,
                                        onStart: () => setLoading(true),
                                        onFinish: () => setLoading(false),
                                    });
                                return (
                                    <>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            className="size-8"
                                            aria-label="Halaman sebelumnya"
                                            disabled={!prevUrl}
                                            onClick={() => go(prevUrl)}
                                        >
                                            <ChevronLeft className="size-4" />
                                        </Button>
                                        {pageLinks.map((link, idx) => (
                                            <Button
                                                key={`${link.label}-${idx}`}
                                                type="button"
                                                variant={
                                                    link.active
                                                        ? 'default'
                                                        : 'outline'
                                                }
                                                size="sm"
                                                className="h-8 min-w-8 px-2 tabular-nums"
                                                disabled={!link.url}
                                                onClick={() => go(link.url)}
                                            >
                                                {link.label}
                                            </Button>
                                        ))}
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            className="size-8"
                                            aria-label="Halaman berikutnya"
                                            disabled={!nextUrl}
                                            onClick={() => go(nextUrl)}
                                        >
                                            <ChevronRight className="size-4" />
                                        </Button>
                                    </>
                                );
                            })()}
                        </div>
                    </div>
                )}

                <ConfirmDialog
                    open={bulkAction !== null}
                    onOpenChange={(open) => !open && setBulkAction(null)}
                    title={
                        bulkAction === 'activate'
                            ? `Aktifkan ${selectedIds.length} Karyawan?`
                            : `Nonaktifkan ${selectedIds.length} Karyawan?`
                    }
                    description={
                        bulkAction === 'activate'
                            ? 'Karyawan terpilih akan ditandai aktif kembali.'
                            : 'Karyawan terpilih akan ditandai nonaktif dan perubahan dicatat di audit log.'
                    }
                    confirmLabel={
                        bulkAction === 'activate'
                            ? 'Ya, Aktifkan'
                            : 'Ya, Nonaktifkan'
                    }
                    destructive={bulkAction === 'deactivate'}
                    loading={bulkBusy}
                    onConfirm={confirmBulk}
                />
            </div>
        </>
    );
}

KaryawanIndex.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Karyawan', href: '/karyawan' },
    ],
};
