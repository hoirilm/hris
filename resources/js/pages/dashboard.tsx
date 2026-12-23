import { Head, Link, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Building2,
    Fingerprint,
    ShieldCheck,
    Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    employmentStatusLabel,
    formatDateTimeId,
    formatRupiah,
} from '@/lib/format';

type Props = {
    stats: {
        total_employees: number;
        total_branches: number;
        expiring_contracts: number;
        missing_pin: number;
    };
    byBranch: Array<{
        id: number;
        code: string;
        name: string;
        city: string | null;
        timezone: string;
        geofence_radius_m: number;
        is_head_office: boolean;
        active_employees_count: number;
    }>;
    byDepartment: Array<{
        id: number;
        code: string;
        name: string;
        active_employees_count: number;
    }>;
    byStatus: Record<string, number>;
    statutoryCaps: {
        bpjs_kes_cap: number | null;
        bpjs_jp_cap: number | null;
        bpjs_jp_ref: string | null;
    };
    recentLogs: Array<{
        id: number;
        action: string;
        entity_type: string | null;
        actor_name: string;
        created_at: string | null;
    }>;
};

export default function Dashboard({
    stats,
    byBranch,
    byDepartment,
    byStatus,
    statutoryCaps,
    recentLogs,
}: Props) {
    const { auth, companyName } = usePage().props;
    const maxBranch = Math.max(1, ...byBranch.map((b) => b.active_employees_count));
    const maxDept = Math.max(1, ...byDepartment.map((d) => d.active_employees_count));

    return (
        <>
            <Head title="Beranda" />
            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">
                            Halo, {auth.user.name}
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Ringkasan data kepegawaian {companyName}.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        {auth.user.roles?.map((r) => (
                            <Badge key={r.slug} variant="secondary">
                                {r.name}
                            </Badge>
                        ))}
                        {auth.user.permissions?.manage_employees && (
                            <Button asChild size="sm">
                                <Link href="/karyawan/tambah">Tambah Karyawan</Link>
                            </Button>
                        )}
                    </div>
                </div>

                {/* 4 KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardDescription>Karyawan Aktif</CardDescription>
                            <Users className="size-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-semibold tabular-nums">
                                {stats.total_employees}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {Object.entries(byStatus)
                                    .map(([k, v]) => `${v} ${employmentStatusLabel[k]?.split(' ')[0] ?? k}`)
                                    .join(' · ') || 'Belum ada data'}
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardDescription>Cabang Aktif</CardDescription>
                            <Building2 className="size-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-semibold tabular-nums">
                                {stats.total_branches}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Mendukung geofence GPS WFO & WFA
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardDescription>Kontrak ≤ 60 Hari</CardDescription>
                            <AlertTriangle className="size-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-semibold tabular-nums">
                                {stats.expiring_contracts}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Karyawan PKWT/Probation perlu tinjauan
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardDescription>Belum Ada PIN Mesin</CardDescription>
                            <Fingerprint className="size-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-3xl font-semibold tabular-nums">
                                {stats.missing_pin}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Untuk cadangan impor CSV fingerprint
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Distribution Grid */}
                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Distribusi per Cabang</CardTitle>
                            <CardDescription>Jumlah karyawan aktif berdasarkan kantor cabang</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {byBranch.map((b) => (
                                <div key={b.id} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="flex items-center gap-2 font-medium">
                                            {b.name}
                                            <Badge variant="outline" className="text-[11px] font-normal">
                                                {b.code}
                                            </Badge>
                                        </span>
                                        <span className="tabular-nums text-muted-foreground">
                                            {b.active_employees_count} orang
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-primary transition-all"
                                            style={{
                                                width: `${(b.active_employees_count / maxBranch) * 100}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Distribusi per Departemen</CardTitle>
                            <CardDescription>Komposisi tim aktif lintas departemen</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {byDepartment.map((d) => (
                                <div key={d.id} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="font-medium">{d.name}</span>
                                        <span className="tabular-nums text-muted-foreground">
                                            {d.active_employees_count} orang
                                        </span>
                                    </div>
                                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full rounded-full bg-foreground/70 transition-all"
                                            style={{
                                                width: `${(d.active_employees_count / maxDept) * 100}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </CardContent>
                    </Card>
                </div>

                {/* Bottom Grid: Statutory Caps + Audit Log */}
                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <ShieldCheck className="size-4" />
                                Parameter Regulasi Aktif (2026)
                            </CardTitle>
                            <CardDescription>
                                Disimpan dinamis di database berbasis tanggal berlaku
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
                            <div className="rounded-lg border p-3">
                                <div className="text-xs text-muted-foreground">
                                    Plafon BPJS Kesehatan
                                </div>
                                <div className="mt-1 text-lg font-semibold tabular-nums">
                                    {formatRupiah(statutoryCaps.bpjs_kes_cap)}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    4% perusahaan · 1% karyawan
                                </div>
                            </div>
                            <div className="rounded-lg border p-3">
                                <div className="text-xs text-muted-foreground">
                                    Plafon BPJS JP ({statutoryCaps.bpjs_jp_ref ?? '2026'})
                                </div>
                                <div className="mt-1 text-lg font-semibold tabular-nums">
                                    {formatRupiah(statutoryCaps.bpjs_jp_cap)}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    2% perusahaan · 1% karyawan
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {auth.user.permissions?.view_audit_logs && (
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between">
                                <div>
                                    <CardTitle className="text-base">Aktivitas Audit Terbaru</CardTitle>
                                    <CardDescription>Jejak append-only sistem keamanan</CardDescription>
                                </div>
                                <Button asChild variant="outline" size="sm">
                                    <Link href="/pengaturan/audit-log">Lihat Semua</Link>
                                </Button>
                            </CardHeader>
                            <CardContent>
                                {recentLogs.length === 0 ? (
                                    <p className="text-sm text-muted-foreground">
                                        Belum ada aktivitas tercatat.
                                    </p>
                                ) : (
                                    <div className="divide-y">
                                        {recentLogs.map((log) => (
                                            <div
                                                key={log.id}
                                                className="flex items-center justify-between gap-3 py-2.5 text-sm"
                                            >
                                                <div className="min-w-0">
                                                    <div className="truncate font-medium">
                                                        {log.action}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {log.actor_name}
                                                        {log.entity_type ? ` · ${log.entity_type}` : ''}
                                                    </div>
                                                </div>
                                                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                                    {formatDateTimeId(log.created_at)}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    )}
                </div>
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Beranda', href: '/beranda' }],
};
