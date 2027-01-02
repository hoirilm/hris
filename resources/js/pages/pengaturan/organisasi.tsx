import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Briefcase,
    Building2,
    ExternalLink,
    Mail,
    MapPin,
    Network,
    Pencil,
    Phone,
    Plus,
    Search,
    ShieldCheck,
    Trash2,
    UserRoundX,
    Users,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import InputError from '@/components/input-error';
import { StatCard } from '@/components/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';

type CompanyData = {
    id: number;
    name: string;
    legal_name: string | null;
    npwp: string | null;
    bpjs_tk_code: string | null;
    bpjs_kes_code: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
};

type MemberPreview = {
    public_id: string;
    nip: string;
    full_name: string;
    branch_code: string | null;
    secondary: string | null;
};

type DepartmentRow = {
    id: number;
    code: string;
    name: string;
    is_active: boolean;
    head_employee_id: number | null;
    head_name: string | null;
    head_nip: string | null;
    active_employees_count: number;
    total_employees_count: number;
    members: MemberPreview[];
};

type PositionRow = {
    id: number;
    code: string;
    name: string;
    level_rank: number;
    level_name: string;
    active_employees_count: number;
    total_employees_count: number;
    members: MemberPreview[];
};

type HeadOption = {
    id: number;
    nip: string;
    full_name: string;
};

type Props = {
    company: CompanyData | null;
    departments: DepartmentRow[];
    positions: PositionRow[];
    headOptions: HeadOption[];
    stats: {
        active_departments: number;
        total_departments: number;
        departments_without_head: number;
        total_positions: number;
        active_employees: number;
    };
};

const LEVEL_PRESETS: Array<{ rank: string; label: string }> = [
    { rank: '1', label: 'Staff' },
    { rank: '2', label: 'Senior Staff' },
    { rank: '3', label: 'Supervisor / Team Lead' },
    { rank: '4', label: 'Manager' },
    { rank: '5', label: 'Head / VP' },
    { rank: '6', label: 'Director / C-Level' },
];

const levelBadgeVariant = (
    rank: number,
): 'success' | 'info' | 'warning' | 'secondary' | 'outline' => {
    if (rank >= 6) return 'warning';
    if (rank >= 5) return 'info';
    if (rank >= 4) return 'success';
    if (rank >= 3) return 'secondary';
    return 'outline';
};

export default function PengaturanOrganisasi({
    company,
    departments,
    positions,
    headOptions,
    stats,
}: Props) {
    const [companyDialogOpen, setCompanyDialogOpen] = useState(false);

    const [deptDialogOpen, setDeptDialogOpen] = useState(false);
    const [editingDept, setEditingDept] = useState<DepartmentRow | null>(null);
    const [deptSearch, setDeptSearch] = useState('');
    const [deptStatus, setDeptStatus] = useState<'all' | 'active' | 'inactive'>(
        'all',
    );

    const [posDialogOpen, setPosDialogOpen] = useState(false);
    const [editingPos, setEditingPos] = useState<PositionRow | null>(null);
    const [posSearch, setPosSearch] = useState('');

    const [deleteTarget, setDeleteTarget] = useState<{
        kind: 'department' | 'position';
        id: number;
        name: string;
    } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const [membersDialog, setMembersDialog] = useState<{
        title: string;
        subtitle: string;
        filterHref: string;
        members: MemberPreview[];
    } | null>(null);

    const companyForm = useForm({
        name: '',
        legal_name: '',
        npwp: '',
        bpjs_tk_code: '',
        bpjs_kes_code: '',
        address: '',
        phone: '',
        email: '',
    });

    const deptForm = useForm({
        code: '',
        name: '',
        head_employee_id: 'none',
        is_active: true,
    });

    const posForm = useForm({
        code: '',
        name: '',
        level_rank: '1',
        level_name: 'Staff',
    });

    useEffect(() => {
        if (companyDialogOpen && company) {
            companyForm.setData({
                name: company.name ?? '',
                legal_name: company.legal_name ?? '',
                npwp: company.npwp ?? '',
                bpjs_tk_code: company.bpjs_tk_code ?? '',
                bpjs_kes_code: company.bpjs_kes_code ?? '',
                address: company.address ?? '',
                phone: company.phone ?? '',
                email: company.email ?? '',
            });
            companyForm.clearErrors();
        }
    }, [companyDialogOpen, company]);

    useEffect(() => {
        if (!deptDialogOpen) return;
        if (editingDept) {
            deptForm.setData({
                code: editingDept.code,
                name: editingDept.name,
                head_employee_id: editingDept.head_employee_id
                    ? String(editingDept.head_employee_id)
                    : 'none',
                is_active: editingDept.is_active,
            });
        } else {
            deptForm.setData({
                code: '',
                name: '',
                head_employee_id: 'none',
                is_active: true,
            });
        }
        deptForm.clearErrors();
    }, [deptDialogOpen, editingDept]);

    useEffect(() => {
        if (!posDialogOpen) return;
        if (editingPos) {
            posForm.setData({
                code: editingPos.code,
                name: editingPos.name,
                level_rank: String(editingPos.level_rank),
                level_name: editingPos.level_name,
            });
        } else {
            posForm.setData({
                code: '',
                name: '',
                level_rank: '1',
                level_name: 'Staff',
            });
        }
        posForm.clearErrors();
    }, [posDialogOpen, editingPos]);

    const filteredDepartments = useMemo(() => {
        const q = deptSearch.trim().toLowerCase();
        return departments.filter((d) => {
            if (deptStatus === 'active' && !d.is_active) return false;
            if (deptStatus === 'inactive' && d.is_active) return false;
            if (!q) return true;
            return (
                d.name.toLowerCase().includes(q) ||
                d.code.toLowerCase().includes(q) ||
                (d.head_name ?? '').toLowerCase().includes(q)
            );
        });
    }, [departments, deptSearch, deptStatus]);

    const filteredPositions = useMemo(() => {
        const q = posSearch.trim().toLowerCase();
        if (!q) return positions;
        return positions.filter(
            (p) =>
                p.name.toLowerCase().includes(q) ||
                p.code.toLowerCase().includes(q) ||
                p.level_name.toLowerCase().includes(q),
        );
    }, [positions, posSearch]);

    const submitCompany = (e: FormEvent) => {
        e.preventDefault();
        companyForm.put('/pengaturan/organisasi/perusahaan', {
            preserveScroll: true,
            onSuccess: () => setCompanyDialogOpen(false),
        });
    };

    const submitDept = (e: FormEvent) => {
        e.preventDefault();
        deptForm.transform((d) => ({
            ...d,
            head_employee_id:
                d.head_employee_id === 'none'
                    ? null
                    : Number(d.head_employee_id),
        }));
        if (editingDept) {
            deptForm.put(
                `/pengaturan/organisasi/departemen/${editingDept.id}`,
                {
                    preserveScroll: true,
                    onSuccess: () => setDeptDialogOpen(false),
                },
            );
        } else {
            deptForm.post('/pengaturan/organisasi/departemen', {
                preserveScroll: true,
                onSuccess: () => setDeptDialogOpen(false),
            });
        }
    };

    const submitPos = (e: FormEvent) => {
        e.preventDefault();
        posForm.transform((d) => ({
            ...d,
            level_rank: Number(d.level_rank),
        }));
        if (editingPos) {
            posForm.put(`/pengaturan/organisasi/jabatan/${editingPos.id}`, {
                preserveScroll: true,
                onSuccess: () => setPosDialogOpen(false),
            });
        } else {
            posForm.post('/pengaturan/organisasi/jabatan', {
                preserveScroll: true,
                onSuccess: () => setPosDialogOpen(false),
            });
        }
    };

    const confirmDelete = () => {
        if (!deleteTarget) return;
        setDeleting(true);
        const url =
            deleteTarget.kind === 'department'
                ? `/pengaturan/organisasi/departemen/${deleteTarget.id}`
                : `/pengaturan/organisasi/jabatan/${deleteTarget.id}`;
        router.delete(url, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    };

    return (
        <>
            <Head title="Organisasi" />
            <div className="flex flex-1 flex-col gap-5">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                            <Network className="size-5 shrink-0 text-primary" />
                            Organisasi
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Profil perusahaan, master departemen, kepala unit,
                            dan jenjang jabatan.
                        </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                        <Link href="/karyawan/bagan">
                            <Network className="size-4" />
                            Buka Bagan Organisasi
                        </Link>
                    </Button>
                </div>

                {/* KPI Summary Cards */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
                    <StatCard
                        label="Departemen Aktif"
                        value={stats.active_departments}
                        description={`Dari ${stats.total_departments} departemen terdaftar`}
                        icon={Building2}
                        tone="teal"
                    />
                    <StatCard
                        label="Jabatan Terdaftar"
                        value={stats.total_positions}
                        description="Jenjang Level 1–6"
                        icon={Briefcase}
                        tone="sky"
                    />
                    <StatCard
                        label="Karyawan Aktif"
                        value={stats.active_employees}
                        description="Tersebar di seluruh unit"
                        icon={Users}
                        tone="emerald"
                    />
                    <StatCard
                        label="Tanpa Kepala Dept"
                        value={stats.departments_without_head}
                        description={
                            stats.departments_without_head > 0
                                ? 'Perlu ditetapkan'
                                : 'Semua unit terisi'
                        }
                        icon={UserRoundX}
                        tone={
                            stats.departments_without_head > 0
                                ? 'amber'
                                : 'emerald'
                        }
                    />
                </div>

                {/* Company Profile Card */}
                {company && (
                    <Card>
                        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                                <CardTitle className="text-base">
                                    {company.name}
                                </CardTitle>
                                <CardDescription>
                                    {company.legal_name ??
                                        'Identitas hukum belum diisi'}
                                </CardDescription>
                            </div>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setCompanyDialogOpen(true)}
                            >
                                <Pencil className="size-3.5" />
                                Ubah Profil Perusahaan
                            </Button>
                        </CardHeader>
                        <CardContent className="grid gap-4 border-t pt-4 text-xs md:grid-cols-3">
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                                    <MapPin className="size-3.5" />
                                    Alamat Kantor
                                </div>
                                <p className="text-foreground">
                                    {company.address ?? '-'}
                                </p>
                            </div>
                            <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
                                    <ShieldCheck className="size-3.5" />
                                    Pajak & BPJS
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    <Badge variant="outline">
                                        NPWP: {company.npwp ?? '-'}
                                    </Badge>
                                    <Badge variant="outline">
                                        BPJS TK: {company.bpjs_tk_code ?? '-'}
                                    </Badge>
                                    <Badge variant="outline">
                                        BPJS Kes: {company.bpjs_kes_code ?? '-'}
                                    </Badge>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <div className="font-medium text-muted-foreground">
                                    Kontak Perusahaan
                                </div>
                                <div className="space-y-1 text-foreground">
                                    <div className="flex items-center gap-1.5">
                                        <Phone className="size-3 text-muted-foreground" />
                                        {company.phone ?? '-'}
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <Mail className="size-3 text-muted-foreground" />
                                        {company.email ?? '-'}
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Master Departments & Positions */}
                <div className="grid gap-4 lg:grid-cols-2">
                    {/* Departments */}
                    <Card>
                        <CardHeader className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-base">
                                        Departemen ({departments.length})
                                    </CardTitle>
                                    <CardDescription>
                                        Klik jumlah karyawan untuk melihat
                                        anggota unit
                                    </CardDescription>
                                </div>
                                <Button
                                    size="sm"
                                    onClick={() => {
                                        setEditingDept(null);
                                        setDeptDialogOpen(true);
                                    }}
                                >
                                    <Plus className="size-4" />
                                    Tambah
                                </Button>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <div className="relative flex-1">
                                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        value={deptSearch}
                                        onChange={(e) =>
                                            setDeptSearch(e.target.value)
                                        }
                                        placeholder="Cari kode, nama, atau kepala..."
                                        className="h-8 pl-8 text-xs"
                                    />
                                </div>
                                <Select
                                    value={deptStatus}
                                    onValueChange={(v) =>
                                        setDeptStatus(
                                            v as 'all' | 'active' | 'inactive',
                                        )
                                    }
                                >
                                    <SelectTrigger className="h-8 w-32 text-xs">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            Semua
                                        </SelectItem>
                                        <SelectItem value="active">
                                            Aktif
                                        </SelectItem>
                                        <SelectItem value="inactive">
                                            Nonaktif
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {filteredDepartments.length === 0 ? (
                                <EmptyState
                                    icon={Building2}
                                    title="Tidak ada departemen"
                                    description="Belum ada departemen yang cocok dengan filter."
                                />
                            ) : (
                                <div className="divide-y text-sm">
                                    {filteredDepartments.map((d) => (
                                        <div
                                            key={d.id}
                                            className="flex items-start justify-between gap-3 py-3"
                                        >
                                            <div className="min-w-0 space-y-0.5">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-medium">
                                                        {d.name}
                                                    </span>
                                                    <Badge
                                                        variant="outline"
                                                        className="font-mono text-[10px]"
                                                    >
                                                        {d.code}
                                                    </Badge>
                                                    {!d.is_active && (
                                                        <Badge variant="outline">
                                                            Nonaktif
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {d.head_name ? (
                                                        <>
                                                            Kepala:{' '}
                                                            <span className="font-medium text-foreground">
                                                                {d.head_name}
                                                            </span>
                                                        </>
                                                    ) : (
                                                        <span className="text-amber-600 dark:text-amber-400">
                                                            Belum ada kepala
                                                            departemen
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setMembersDialog({
                                                            title: `Anggota ${d.name}`,
                                                            subtitle: `${d.active_employees_count} karyawan aktif · Kode ${d.code}`,
                                                            filterHref: `/karyawan?department_id=${d.id}`,
                                                            members: d.members,
                                                        })
                                                    }
                                                    title={
                                                        d.members.length > 0
                                                            ? d.members
                                                                  .slice(0, 5)
                                                                  .map(
                                                                      (m) =>
                                                                          m.full_name,
                                                                  )
                                                                  .join(', ') +
                                                              (d.members
                                                                  .length > 5
                                                                  ? ', ...'
                                                                  : '')
                                                            : 'Belum ada karyawan aktif'
                                                    }
                                                >
                                                    <Badge
                                                        variant="secondary"
                                                        className="cursor-pointer hover:bg-primary/15"
                                                    >
                                                        {
                                                            d.active_employees_count
                                                        }{' '}
                                                        org
                                                    </Badge>
                                                </button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="size-8 p-0"
                                                    onClick={() => {
                                                        setEditingDept(d);
                                                        setDeptDialogOpen(true);
                                                    }}
                                                    title={`Ubah ${d.name}`}
                                                >
                                                    <Pencil className="size-3.5" />
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="size-8 p-0 text-destructive hover:text-destructive"
                                                    disabled={
                                                        d.total_employees_count >
                                                        0
                                                    }
                                                    onClick={() =>
                                                        setDeleteTarget({
                                                            kind: 'department',
                                                            id: d.id,
                                                            name: d.name,
                                                        })
                                                    }
                                                    title={
                                                        d.total_employees_count >
                                                        0
                                                            ? 'Masih memiliki karyawan — nonaktifkan saja'
                                                            : `Hapus ${d.name}`
                                                    }
                                                >
                                                    <Trash2 className="size-3.5" />
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* Job Positions */}
                    <Card>
                        <CardHeader className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-base">
                                        Jabatan & Level ({positions.length})
                                    </CardTitle>
                                    <CardDescription>
                                        Diurutkan dari level tertinggi ke
                                        terendah
                                    </CardDescription>
                                </div>
                                <Button
                                    size="sm"
                                    onClick={() => {
                                        setEditingPos(null);
                                        setPosDialogOpen(true);
                                    }}
                                >
                                    <Plus className="size-4" />
                                    Tambah
                                </Button>
                            </div>
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={posSearch}
                                    onChange={(e) =>
                                        setPosSearch(e.target.value)
                                    }
                                    placeholder="Cari kode, nama jabatan, atau level..."
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>
                        </CardHeader>
                        <CardContent>
                            {filteredPositions.length === 0 ? (
                                <EmptyState
                                    icon={Briefcase}
                                    title="Tidak ada jabatan"
                                    description="Belum ada jabatan yang cocok dengan pencarian."
                                />
                            ) : (
                                <div className="divide-y text-sm">
                                    {filteredPositions.map((p) => (
                                        <div
                                            key={p.id}
                                            className="flex items-start justify-between gap-3 py-3"
                                        >
                                            <div className="min-w-0 space-y-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-medium">
                                                        {p.name}
                                                    </span>
                                                    <Badge
                                                        variant="outline"
                                                        className="font-mono text-[10px]"
                                                    >
                                                        {p.code}
                                                    </Badge>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <Badge
                                                        variant={levelBadgeVariant(
                                                            p.level_rank,
                                                        )}
                                                        className="text-[10px]"
                                                    >
                                                        Level {p.level_rank} ·{' '}
                                                        {p.level_name}
                                                    </Badge>
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setMembersDialog({
                                                            title: `Pemegang Jabatan ${p.name}`,
                                                            subtitle: `${p.active_employees_count} karyawan aktif · Level ${p.level_rank} · ${p.level_name}`,
                                                            filterHref: `/karyawan?job_position_id=${p.id}`,
                                                            members: p.members,
                                                        })
                                                    }
                                                    title={
                                                        p.members.length > 0
                                                            ? p.members
                                                                  .slice(0, 5)
                                                                  .map(
                                                                      (m) =>
                                                                          m.full_name,
                                                                  )
                                                                  .join(', ') +
                                                              (p.members
                                                                  .length > 5
                                                                  ? ', ...'
                                                                  : '')
                                                            : 'Belum ada karyawan aktif'
                                                    }
                                                >
                                                    <Badge
                                                        variant="secondary"
                                                        className="cursor-pointer hover:bg-primary/15"
                                                    >
                                                        {
                                                            p.active_employees_count
                                                        }{' '}
                                                        org
                                                    </Badge>
                                                </button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="size-8 p-0"
                                                    onClick={() => {
                                                        setEditingPos(p);
                                                        setPosDialogOpen(true);
                                                    }}
                                                    title={`Ubah ${p.name}`}
                                                >
                                                    <Pencil className="size-3.5" />
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="size-8 p-0 text-destructive hover:text-destructive"
                                                    disabled={
                                                        p.total_employees_count >
                                                        0
                                                    }
                                                    onClick={() =>
                                                        setDeleteTarget({
                                                            kind: 'position',
                                                            id: p.id,
                                                            name: p.name,
                                                        })
                                                    }
                                                    title={
                                                        p.total_employees_count >
                                                        0
                                                            ? 'Masih digunakan oleh karyawan'
                                                            : `Hapus ${p.name}`
                                                    }
                                                >
                                                    <Trash2 className="size-3.5" />
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Company Profile Dialog */}
            <Dialog
                open={companyDialogOpen}
                onOpenChange={setCompanyDialogOpen}
            >
                <DialogContent className="w-[95vw] sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>Ubah Profil Perusahaan</DialogTitle>
                        <DialogDescription>
                            Data identitas, NPWP, dan kode BPJS digunakan pada
                            slip gaji, bukti potong 1721-A1, dan laporan resmi.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitCompany} className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="grid gap-1.5">
                                <Label htmlFor="co-name">
                                    Nama Perusahaan *
                                </Label>
                                <Input
                                    id="co-name"
                                    value={companyForm.data.name}
                                    onChange={(e) =>
                                        companyForm.setData(
                                            'name',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError message={companyForm.errors.name} />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="co-legal">Nama Hukum</Label>
                                <Input
                                    id="co-legal"
                                    value={companyForm.data.legal_name}
                                    onChange={(e) =>
                                        companyForm.setData(
                                            'legal_name',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="PT Contoh Nusantara Tbk"
                                />
                                <InputError
                                    message={companyForm.errors.legal_name}
                                />
                            </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="co-npwp">NPWP Perusahaan</Label>
                                <Input
                                    id="co-npwp"
                                    value={companyForm.data.npwp}
                                    onChange={(e) =>
                                        companyForm.setData(
                                            'npwp',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError message={companyForm.errors.npwp} />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="co-bpjs-tk">Kode BPJS TK</Label>
                                <Input
                                    id="co-bpjs-tk"
                                    value={companyForm.data.bpjs_tk_code}
                                    onChange={(e) =>
                                        companyForm.setData(
                                            'bpjs_tk_code',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="co-bpjs-kes">
                                    Kode BPJS Kes
                                </Label>
                                <Input
                                    id="co-bpjs-kes"
                                    value={companyForm.data.bpjs_kes_code}
                                    onChange={(e) =>
                                        companyForm.setData(
                                            'bpjs_kes_code',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="co-address">Alamat Lengkap</Label>
                            <Input
                                id="co-address"
                                value={companyForm.data.address}
                                onChange={(e) =>
                                    companyForm.setData(
                                        'address',
                                        e.target.value,
                                    )
                                }
                            />
                            <InputError message={companyForm.errors.address} />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="grid gap-1.5">
                                <Label htmlFor="co-phone">Telepon</Label>
                                <Input
                                    id="co-phone"
                                    value={companyForm.data.phone}
                                    onChange={(e) =>
                                        companyForm.setData(
                                            'phone',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="co-email">Email Resmi</Label>
                                <Input
                                    id="co-email"
                                    type="email"
                                    value={companyForm.data.email}
                                    onChange={(e) =>
                                        companyForm.setData(
                                            'email',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError
                                    message={companyForm.errors.email}
                                />
                            </div>
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCompanyDialogOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={companyForm.processing}
                            >
                                {companyForm.processing && <Spinner />}
                                Simpan Profil
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Department Dialog */}
            <Dialog open={deptDialogOpen} onOpenChange={setDeptDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingDept
                                ? `Ubah Departemen — ${editingDept.name}`
                                : 'Tambah Departemen Baru'}
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submitDept} className="space-y-3.5">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="dept-code">Kode *</Label>
                                <Input
                                    id="dept-code"
                                    value={deptForm.data.code}
                                    onChange={(e) =>
                                        deptForm.setData(
                                            'code',
                                            e.target.value.toUpperCase(),
                                        )
                                    }
                                    placeholder="ENG"
                                    required
                                />
                                <InputError message={deptForm.errors.code} />
                            </div>
                            <div className="col-span-2 grid gap-1.5">
                                <Label htmlFor="dept-name">
                                    Nama Departemen *
                                </Label>
                                <Input
                                    id="dept-name"
                                    value={deptForm.data.name}
                                    onChange={(e) =>
                                        deptForm.setData('name', e.target.value)
                                    }
                                    placeholder="Engineering & IT"
                                    required
                                />
                                <InputError message={deptForm.errors.name} />
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Kepala Departemen (Opsional)</Label>
                            <Select
                                value={deptForm.data.head_employee_id}
                                onValueChange={(v) =>
                                    deptForm.setData('head_employee_id', v)
                                }
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Pilih kepala departemen" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">
                                        Belum ditetapkan
                                    </SelectItem>
                                    {headOptions.map((emp) => (
                                        <SelectItem
                                            key={emp.id}
                                            value={String(emp.id)}
                                        >
                                            {emp.full_name} ({emp.nip})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <InputError
                                message={deptForm.errors.head_employee_id}
                            />
                        </div>
                        {editingDept && (
                            <label className="flex items-center gap-2 text-sm">
                                <Checkbox
                                    checked={deptForm.data.is_active}
                                    onCheckedChange={(v) =>
                                        deptForm.setData(
                                            'is_active',
                                            Boolean(v),
                                        )
                                    }
                                />
                                Departemen aktif
                            </label>
                        )}
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDeptDialogOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={deptForm.processing}
                            >
                                {deptForm.processing && <Spinner />}
                                Simpan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Position Dialog */}
            <Dialog open={posDialogOpen} onOpenChange={setPosDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingPos
                                ? `Ubah Jabatan — ${editingPos.name}`
                                : 'Tambah Jabatan Baru'}
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submitPos} className="space-y-3.5">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="pos-code">Kode *</Label>
                                <Input
                                    id="pos-code"
                                    value={posForm.data.code}
                                    onChange={(e) =>
                                        posForm.setData(
                                            'code',
                                            e.target.value.toUpperCase(),
                                        )
                                    }
                                    placeholder="DIR"
                                    required
                                />
                                <InputError message={posForm.errors.code} />
                            </div>
                            <div className="col-span-2 grid gap-1.5">
                                <Label htmlFor="pos-name">Nama Jabatan *</Label>
                                <Input
                                    id="pos-name"
                                    value={posForm.data.name}
                                    onChange={(e) =>
                                        posForm.setData('name', e.target.value)
                                    }
                                    placeholder="Engineering Director"
                                    required
                                />
                                <InputError message={posForm.errors.name} />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Jenjang Level *</Label>
                                <Select
                                    value={posForm.data.level_rank}
                                    onValueChange={(v) => {
                                        const preset = LEVEL_PRESETS.find(
                                            (l) => l.rank === v,
                                        );
                                        posForm.setData({
                                            ...posForm.data,
                                            level_rank: v,
                                            level_name:
                                                preset?.label ??
                                                posForm.data.level_name,
                                        });
                                    }}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {LEVEL_PRESETS.map((l) => (
                                            <SelectItem
                                                key={l.rank}
                                                value={l.rank}
                                            >
                                                Level {l.rank} — {l.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    message={posForm.errors.level_rank}
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="pos-level-name">
                                    Label Level *
                                </Label>
                                <Input
                                    id="pos-level-name"
                                    value={posForm.data.level_name}
                                    onChange={(e) =>
                                        posForm.setData(
                                            'level_name',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={posForm.errors.level_name}
                                />
                            </div>
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setPosDialogOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={posForm.processing}>
                                {posForm.processing && <Spinner />}
                                Simpan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Members Preview Dialog */}
            <Dialog
                open={membersDialog !== null}
                onOpenChange={(o) => !o && setMembersDialog(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{membersDialog?.title}</DialogTitle>
                        <DialogDescription>
                            {membersDialog?.subtitle}
                        </DialogDescription>
                    </DialogHeader>
                    {membersDialog && membersDialog.members.length === 0 ? (
                        <p className="py-4 text-center text-sm text-muted-foreground">
                            Belum ada karyawan aktif di sini.
                        </p>
                    ) : (
                        <div className="max-h-72 divide-y overflow-y-auto text-sm">
                            {membersDialog?.members.map((m) => (
                                <Link
                                    key={m.public_id}
                                    href={`/karyawan/${m.public_id}`}
                                    className="flex items-center justify-between gap-2 rounded-md px-2 py-2.5 transition-colors hover:bg-accent/50"
                                >
                                    <div className="min-w-0">
                                        <div className="truncate font-medium">
                                            {m.full_name}
                                        </div>
                                        <div className="truncate text-xs text-muted-foreground">
                                            {m.nip}
                                            {m.secondary
                                                ? ` · ${m.secondary}`
                                                : ''}
                                        </div>
                                    </div>
                                    {m.branch_code && (
                                        <Badge
                                            variant="outline"
                                            className="shrink-0 font-mono text-[10px]"
                                        >
                                            {m.branch_code}
                                        </Badge>
                                    )}
                                </Link>
                            ))}
                        </div>
                    )}
                    <DialogFooter className="flex-wrap gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setMembersDialog(null)}
                        >
                            Tutup
                        </Button>
                        {membersDialog && (
                            <Button asChild>
                                <Link href={membersDialog.filterHref}>
                                    <ExternalLink className="size-3.5" />
                                    Lihat di Data Karyawan
                                </Link>
                            </Button>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={deleteTarget !== null}
                onOpenChange={(o) => !o && setDeleteTarget(null)}
                title={`Hapus ${deleteTarget?.kind === 'department' ? 'Departemen' : 'Jabatan'}?`}
                description={`"${deleteTarget?.name}" akan dihapus permanen dari master organisasi.`}
                confirmLabel="Ya, Hapus"
                loading={deleting}
                onConfirm={confirmDelete}
            />
        </>
    );
}

PengaturanOrganisasi.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Organisasi', href: '/pengaturan/organisasi' },
    ],
};
