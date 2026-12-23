import { Head, Link, router, usePage } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useState } from 'react';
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
import { employmentStatusLabel, formatDateId, workModeLabel } from '@/lib/format';

type EmployeeRow = {
    public_id: string;
    nip: string;
    fingerprint_pin: string | null;
    full_name: string;
    work_email: string;
    phone: string | null;
    branch: { id: number; code: string; name: string } | null;
    department: string | null;
    job_position: string | null;
    employment_status: string;
    work_mode: string;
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
        status: string;
    };
    options: {
        branches: Array<{ id: number; code: string; name: string }>;
        departments: Array<{ id: number; code: string; name: string }>;
    };
};

export default function KaryawanIndex({ employees, filters, options }: Props) {
    const { auth } = usePage().props;
    const [q, setQ] = useState(filters.q);

    const applyFilter = (next: Partial<typeof filters>) => {
        const merged = { ...filters, q, ...next };
        router.get(
            '/karyawan',
            Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== '')),
            { preserveState: true, replace: true },
        );
    };

    return (
        <>
            <Head title="Karyawan" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">Karyawan</h1>
                        <p className="text-sm text-muted-foreground">
                            Direktori aktif, penempatan cabang, dan PIN mesin fingerprint ({employees.total} data).
                        </p>
                    </div>
                    {auth.user.permissions?.manage_employees && (
                        <Button asChild size="sm">
                            <Link href="/karyawan/tambah">
                                <Plus className="mr-1.5 size-4" />
                                Tambah Karyawan
                            </Link>
                        </Button>
                    )}
                </div>

                <Card>
                    <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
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
                                placeholder="Cari nama, NIP, email, atau PIN fingerprint..."
                                className="pl-9"
                            />
                        </form>

                        <Select
                            value={filters.branch_id || 'all'}
                            onValueChange={(v) => applyFilter({ branch_id: v === 'all' ? '' : v })}
                        >
                            <SelectTrigger className="w-full md:w-[190px]">
                                <SelectValue placeholder="Semua Cabang" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Cabang</SelectItem>
                                {options.branches.map((b) => (
                                    <SelectItem key={b.id} value={String(b.id)}>
                                        {b.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select
                            value={filters.department_id || 'all'}
                            onValueChange={(v) => applyFilter({ department_id: v === 'all' ? '' : v })}
                        >
                            <SelectTrigger className="w-full md:w-[190px]">
                                <SelectValue placeholder="Semua Departemen" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Departemen</SelectItem>
                                {options.departments.map((d) => (
                                    <SelectItem key={d.id} value={String(d.id)}>
                                        {d.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select
                            value={filters.status || 'all'}
                            onValueChange={(v) => applyFilter({ status: v === 'all' ? '' : v })}
                        >
                            <SelectTrigger className="w-full md:w-[160px]">
                                <SelectValue placeholder="Semua Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Status</SelectItem>
                                <SelectItem value="pkwtt">Tetap (PKWTT)</SelectItem>
                                <SelectItem value="pkwt">Kontrak (PKWT)</SelectItem>
                                <SelectItem value="probation">Probation</SelectItem>
                                <SelectItem value="intern">Magang</SelectItem>
                            </SelectContent>
                        </Select>
                    </CardContent>
                </Card>

                <Card className="overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-3">Karyawan</th>
                                    <th className="px-4 py-3">Cabang</th>
                                    <th className="px-4 py-3">Departemen / Jabatan</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3">Mode</th>
                                    <th className="px-4 py-3">PIN Mesin</th>
                                    <th className="px-4 py-3">Bergabung</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {employees.data.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                                            Tidak ada karyawan yang cocok dengan filter saat ini.
                                        </td>
                                    </tr>
                                ) : (
                                    employees.data.map((emp) => (
                                        <tr
                                            key={emp.public_id}
                                            className="transition-colors hover:bg-muted/30"
                                        >
                                            <td className="px-4 py-3">
                                                <Link
                                                    href={`/karyawan/${emp.public_id}`}
                                                    className="font-medium hover:underline"
                                                >
                                                    {emp.full_name}
                                                </Link>
                                                <div className="text-xs text-muted-foreground">
                                                    {emp.nip} · {emp.work_email}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                {emp.branch ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <Badge variant="outline" className="text-[11px]">
                                                            {emp.branch.code}
                                                        </Badge>
                                                        <span className="truncate">{emp.branch.name}</span>
                                                    </div>
                                                ) : (
                                                    '-'
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div>{emp.job_position ?? '-'}</div>
                                                <div className="text-xs text-muted-foreground">
                                                    {emp.department ?? '-'}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge variant={emp.employment_status === 'pkwtt' ? 'default' : 'secondary'}>
                                                    {employmentStatusLabel[emp.employment_status] ?? emp.employment_status}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge variant="outline">
                                                    {workModeLabel[emp.work_mode] ?? emp.work_mode}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                                                {emp.fingerprint_pin ?? '-'}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground tabular-nums">
                                                {formatDateId(emp.join_date)}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>

                {employees.last_page > 1 && (
                    <div className="flex items-center justify-end gap-1.5">
                        {employees.links.map((link, idx) => (
                            <Button
                                key={idx}
                                variant={link.active ? 'default' : 'outline'}
                                size="sm"
                                disabled={!link.url}
                                onClick={() => link.url && router.visit(link.url, { preserveState: true })}
                            >
                                <span dangerouslySetInnerHTML={{ __html: link.label }} />
                            </Button>
                        ))}
                    </div>
                )}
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
