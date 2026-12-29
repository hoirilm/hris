import { Head, Link, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    Building2,
    Calendar,
    CheckSquare,
    Clock,
    Fingerprint,
    LogIn,
    LogOut,
    ShieldCheck,
    UserPlus,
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
    attendanceStatusLabel,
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
        present_today: number;
        review_today: number;
        pending_approvals: number;
    };
    myToday: {
        status: string;
        work_mode: string;
        clock_in_at: string | null;
        clock_out_at: string | null;
        needs_review: boolean;
    } | null;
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

const barPalette = [
    'bg-teal-500 dark:bg-teal-400',
    'bg-sky-500 dark:bg-sky-400',
    'bg-indigo-500 dark:bg-indigo-400',
    'bg-emerald-500 dark:bg-emerald-400',
    'bg-amber-500 dark:bg-amber-400',
];

const statusSegmentColor: Record<string, string> = {
    pkwtt: 'bg-teal-500 dark:bg-teal-400',
    pkwt: 'bg-sky-500 dark:bg-sky-400',
    probation: 'bg-amber-500 dark:bg-amber-400',
    intern: 'bg-violet-500 dark:bg-violet-400',
};

function todayLabelId(): string {
    return new Intl.DateTimeFormat('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(new Date());
}

export default function Dashboard({
    stats,
    myToday,
    byBranch,
    byDepartment,
    byStatus,
    statutoryCaps,
    recentLogs,
}: Props) {
    const { auth, companyName } = usePage().props;
    const totalEmpSafe = Math.max(1, stats.total_employees);
    const maxDept = Math.max(
        1,
        ...byDepartment.map((d) => d.active_employees_count),
    );
    const statusTotal = Math.max(
        1,
        Object.values(byStatus).reduce((sum, n) => sum + Number(n || 0), 0),
    );

    const kpiCards = [
        {
            label: 'Karyawan Aktif',
            value: stats.total_employees,
            sub: `${byStatus.pkwtt ?? 0} tetap · ${(byStatus.pkwt ?? 0) + (byStatus.probation ?? 0)} kontrak/probation`,
            href: '/karyawan',
            icon: Users,
            tone: 'bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300',
        },
        {
            label: 'Cabang Aktif',
            value: stats.total_branches,
            sub: 'Geofence WFO & mode WFA siap',
            href: auth.user.permissions?.manage_settings
                ? '/pengaturan/cabang'
                : '/kehadiran',
            icon: Building2,
            tone: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300',
        },
        {
            label: 'Kontrak ≤ 60 Hari',
            value: stats.expiring_contracts,
            sub:
                stats.expiring_contracts > 0
                    ? 'Perlu tinjauan perpanjangan segera'
                    : 'Semua kontrak aman saat ini',
            href: '/karyawan?status=pkwt',
            icon: AlertTriangle,
            tone: 'bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300',
        },
        {
            label: 'Belum Ada PIN Mesin',
            value: stats.missing_pin,
            sub:
                stats.missing_pin > 0
                    ? 'Lengkapi untuk impor CSV fingerprint'
                    : 'Semua karyawan siap fingerprint',
            href: '/karyawan',
            icon: Fingerprint,
            tone: 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/18 dark:text-violet-300',
        },
    ];

    return (
        <>
            <Head title="Beranda" />
            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                {/* 2FA Recommendation Banner for Privileged Roles */}
                {auth.user.needs_2fa_warning && (
                    <div className="flex flex-col gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/80 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-400/35 dark:bg-amber-400/12 dark:text-amber-200">
                        <div className="flex items-start gap-2.5">
                            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-300" />
                            <div>
                                <span className="font-semibold">
                                    Amankan akun istimewa Anda:
                                </span>{' '}
                                Autentikasi 2 Faktor (2FA) belum aktif. Aktifkan
                                2FA/Passkey untuk melindungi data kepegawaian &
                                payroll.
                            </div>
                        </div>
                        <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="shrink-0 border-amber-300 bg-card/90 text-amber-900 hover:bg-amber-100 dark:border-amber-400/40 dark:text-amber-100"
                        >
                            <Link href="/settings/security">Aktifkan 2FA</Link>
                        </Button>
                    </div>
                )}

                {/* Warm Hero Welcome Banner */}
                <section className="relative overflow-hidden rounded-2xl border border-teal-200/70 bg-gradient-to-br from-teal-50 via-card to-sky-50/80 p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6 dark:border-teal-500/25 dark:from-[#21333b] dark:via-card dark:to-[#223042]">
                    <div className="pointer-events-none absolute -top-14 -right-14 size-48 rounded-full bg-teal-400/15 blur-2xl dark:bg-teal-400/12" />
                    <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-background/80 px-2.5 py-1 font-medium text-foreground shadow-xs ring-1 ring-border/70">
                                    <Calendar className="size-3.5 text-primary" />
                                    {todayLabelId()}
                                </span>
                                {auth.user.roles?.map((r) => (
                                    <Badge
                                        key={r.slug}
                                        variant="info"
                                        className="font-medium"
                                    >
                                        {r.name}
                                    </Badge>
                                ))}
                            </div>
                            <h1 className="text-2xl font-semibold tracking-tight md:text-[26px]">
                                Selamat datang, {auth.user.name}
                            </h1>
                            <p className="max-w-xl text-sm text-muted-foreground">
                                Pantau kehadiran harian, persetujuan tim, dan
                                ringkasan SDM {companyName} dalam satu tempat.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            {auth.user.employee_public_id && (
                                <Button asChild size="default">
                                    <Link href="/kehadiran">
                                        <Clock className="size-4" />
                                        {!myToday
                                            ? 'Clock-In Sekarang'
                                            : !myToday.clock_out_at
                                              ? 'Clock-Out Sekarang'
                                              : 'Buka Kehadiran'}
                                    </Link>
                                </Button>
                            )}
                            {auth.user.permissions?.manage_employees && (
                                <Button
                                    asChild
                                    size="default"
                                    variant="outline"
                                    className="bg-card/90"
                                >
                                    <Link href="/karyawan/tambah">
                                        <UserPlus className="size-4" />
                                        Tambah Karyawan
                                    </Link>
                                </Button>
                            )}
                        </div>
                    </div>
                </section>

                {/* Spotlight Row: Personal Attendance + Approval Queue */}
                {(auth.user.employee_public_id ||
                    auth.user.permissions?.approve_team) && (
                    <div className="grid gap-4 lg:grid-cols-2">
                        {auth.user.employee_public_id && (
                            <Card className="gap-4">
                                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="space-y-2.5">
                                        <div className="flex items-center gap-2">
                                            <span className="flex size-9 items-center justify-center rounded-xl bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300">
                                                <Clock className="size-4.5" />
                                            </span>
                                            <div>
                                                <div className="text-sm font-semibold">
                                                    Absensi Anda Hari Ini
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {myToday ? (
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <Badge
                                                                variant={
                                                                    myToday.status ===
                                                                    'late'
                                                                        ? 'warning'
                                                                        : myToday.status ===
                                                                            'wfa'
                                                                          ? 'info'
                                                                          : 'success'
                                                                }
                                                            >
                                                                {attendanceStatusLabel[
                                                                    myToday
                                                                        .status
                                                                ] ??
                                                                    myToday.status}
                                                            </Badge>
                                                            <span>
                                                                Mode{' '}
                                                                {myToday.work_mode.toUpperCase()}
                                                            </span>
                                                        </span>
                                                    ) : (
                                                        'Belum ada catatan absensi hari ini'
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-3 text-sm">
                                            <div className="inline-flex items-center gap-1.5 rounded-xl bg-muted/70 px-3 py-1.5 tabular-nums">
                                                <LogIn className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                                                <span className="text-xs text-muted-foreground">
                                                    Masuk
                                                </span>
                                                <span className="font-semibold">
                                                    {myToday?.clock_in_at ??
                                                        '--:--'}
                                                </span>
                                            </div>
                                            <div className="inline-flex items-center gap-1.5 rounded-xl bg-muted/70 px-3 py-1.5 tabular-nums">
                                                <LogOut className="size-3.5 text-sky-600 dark:text-sky-400" />
                                                <span className="text-xs text-muted-foreground">
                                                    Pulang
                                                </span>
                                                <span className="font-semibold">
                                                    {myToday?.clock_out_at ??
                                                        '--:--'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <Button
                                        asChild
                                        size="sm"
                                        variant={
                                            myToday?.clock_out_at
                                                ? 'outline'
                                                : 'default'
                                        }
                                        className="shrink-0"
                                    >
                                        <Link href="/kehadiran">
                                            {!myToday
                                                ? 'Clock-In'
                                                : !myToday.clock_out_at
                                                  ? 'Clock-Out'
                                                  : 'Lihat Riwayat'}
                                            <ArrowRight className="size-3.5" />
                                        </Link>
                                    </Button>
                                </CardContent>
                            </Card>
                        )}

                        {auth.user.permissions?.approve_team && (
                            <Card className="gap-4">
                                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="space-y-2.5">
                                        <div className="flex items-center gap-2">
                                            <span className="flex size-9 items-center justify-center rounded-xl bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300">
                                                <CheckSquare className="size-4.5" />
                                            </span>
                                            <div>
                                                <div className="text-sm font-semibold">
                                                    Ringkasan Operasional Hari
                                                    Ini
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    Tindak lanjut cuti, lembur &
                                                    kehadiran tim
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <Badge variant="success">
                                                {stats.present_today} hadir
                                            </Badge>
                                            <Badge
                                                variant={
                                                    stats.pending_approvals > 0
                                                        ? 'warning'
                                                        : 'secondary'
                                                }
                                            >
                                                {stats.pending_approvals}{' '}
                                                menunggu approval
                                            </Badge>
                                            {stats.review_today > 0 && (
                                                <Badge variant="destructive">
                                                    {stats.review_today} perlu
                                                    review
                                                </Badge>
                                            )}
                                        </div>
                                    </div>

                                    <Button
                                        asChild
                                        size="sm"
                                        variant="outline"
                                        className="shrink-0"
                                    >
                                        <Link href="/kehadiran?tab=persetujuan">
                                            Buka Antrean
                                            <ArrowRight className="size-3.5" />
                                        </Link>
                                    </Button>
                                </CardContent>
                            </Card>
                        )}
                    </div>
                )}

                {/* 4 Friendly KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {kpiCards.map((item) => {
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.label}
                                href={item.href}
                                className="group block rounded-2xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <Card className="h-full gap-3 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/40">
                                    <CardContent className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm font-medium text-muted-foreground">
                                                {item.label}
                                            </span>
                                            <span
                                                className={`flex size-9 items-center justify-center rounded-xl ${item.tone}`}
                                            >
                                                <Icon className="size-4" />
                                            </span>
                                        </div>
                                        <div className="text-3xl font-semibold tracking-tight tabular-nums">
                                            {item.value}
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {item.sub}
                                        </p>
                                    </CardContent>
                                </Card>
                            </Link>
                        );
                    })}
                </div>

                {/* Employee Status Segmented Bar */}
                <Card className="gap-4">
                    <CardHeader className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <CardTitle className="text-base">
                                Komposisi Status Karyawan
                            </CardTitle>
                            <CardDescription>
                                Proporsi hubungan kerja aktif di seluruh cabang
                            </CardDescription>
                        </div>
                        <span className="text-xs font-medium text-muted-foreground">
                            Total {stats.total_employees} orang
                        </span>
                    </CardHeader>
                    <CardContent className="space-y-3.5">
                        <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                            {Object.entries(byStatus).map(([key, count]) => (
                                <div
                                    key={key}
                                    className={`h-full transition-all ${statusSegmentColor[key] ?? 'bg-primary'}`}
                                    style={{
                                        width: `${(Number(count) / statusTotal) * 100}%`,
                                    }}
                                    title={`${employmentStatusLabel[key] ?? key}: ${count}`}
                                />
                            ))}
                        </div>
                        <div className="flex flex-wrap gap-3 text-xs">
                            {Object.entries(byStatus).map(([key, count]) => {
                                const pct = Math.round(
                                    (Number(count) / statusTotal) * 100,
                                );
                                return (
                                    <div
                                        key={key}
                                        className="inline-flex items-center gap-2 rounded-full bg-muted/60 px-3 py-1"
                                    >
                                        <span
                                            className={`size-2 rounded-full ${statusSegmentColor[key] ?? 'bg-primary'}`}
                                        />
                                        <span className="font-medium text-foreground">
                                            {employmentStatusLabel[key] ?? key}
                                        </span>
                                        <span className="text-muted-foreground tabular-nums">
                                            {count} ({pct}%)
                                        </span>
                                    </div>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>

                {/* Distribution Grid */}
                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                Distribusi per Cabang
                            </CardTitle>
                            <CardDescription>
                                Sebaran tim aktif dan kode zona waktu kantor
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {byBranch.map((b, i) => {
                                const pct = Math.round(
                                    (b.active_employees_count / totalEmpSafe) *
                                        100,
                                );
                                return (
                                    <div key={b.id} className="space-y-2">
                                        <div className="flex items-center justify-between gap-2 text-sm">
                                            <span className="flex min-w-0 items-center gap-2 font-medium">
                                                <span className="truncate">
                                                    {b.name}
                                                </span>
                                                <Badge
                                                    variant="outline"
                                                    className="px-2 py-0 text-[11px] font-normal"
                                                >
                                                    {b.code}
                                                </Badge>
                                                {b.is_head_office && (
                                                    <Badge
                                                        variant="info"
                                                        className="px-2 py-0 text-[11px]"
                                                    >
                                                        Pusat
                                                    </Badge>
                                                )}
                                            </span>
                                            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                                <strong className="font-semibold text-foreground">
                                                    {b.active_employees_count}
                                                </strong>{' '}
                                                org · {pct}%
                                            </span>
                                        </div>
                                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                                            <div
                                                className={`h-full rounded-full transition-all ${barPalette[i % barPalette.length]}`}
                                                style={{
                                                    width: `${Math.max(4, pct)}%`,
                                                }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                Distribusi per Departemen
                            </CardTitle>
                            <CardDescription>
                                Jumlah personel aktif lintas fungsi kerja
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {byDepartment.map((d, i) => (
                                <div key={d.id} className="space-y-2">
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="font-medium">
                                            {d.name}
                                        </span>
                                        <span className="text-xs text-muted-foreground tabular-nums">
                                            <strong className="font-semibold text-foreground">
                                                {d.active_employees_count}
                                            </strong>{' '}
                                            orang
                                        </span>
                                    </div>
                                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className={`h-full rounded-full transition-all ${barPalette[(i + 1) % barPalette.length]}`}
                                            style={{
                                                width: `${Math.max(
                                                    4,
                                                    (d.active_employees_count /
                                                        maxDept) *
                                                        100,
                                                )}%`,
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
                                <span className="flex size-8 items-center justify-center rounded-lg bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300">
                                    <ShieldCheck className="size-4" />
                                </span>
                                Parameter Regulasi Aktif (2026)
                            </CardTitle>
                            <CardDescription>
                                Tarif dinamis di database berdasarkan tanggal
                                berlaku
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
                            <div className="rounded-xl border border-teal-200/70 bg-teal-50/50 p-3.5 dark:border-teal-500/25 dark:bg-teal-500/10">
                                <div className="text-xs font-medium text-teal-800 dark:text-teal-300">
                                    Plafon BPJS Kesehatan
                                </div>
                                <div className="mt-1 text-xl font-semibold tabular-nums">
                                    {formatRupiah(statutoryCaps.bpjs_kes_cap)}
                                </div>
                                <div className="mt-0.5 text-xs text-muted-foreground">
                                    4% perusahaan · 1% karyawan
                                </div>
                            </div>
                            <div className="rounded-xl border border-sky-200/70 bg-sky-50/50 p-3.5 dark:border-sky-500/25 dark:bg-sky-500/10">
                                <div className="text-xs font-medium text-sky-800 dark:text-sky-300">
                                    Plafon BPJS JP (
                                    {statutoryCaps.bpjs_jp_ref ?? '2026'})
                                </div>
                                <div className="mt-1 text-xl font-semibold tabular-nums">
                                    {formatRupiah(statutoryCaps.bpjs_jp_cap)}
                                </div>
                                <div className="mt-0.5 text-xs text-muted-foreground">
                                    2% perusahaan · 1% karyawan
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {auth.user.permissions?.view_audit_logs && (
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-base">
                                        Aktivitas Sistem Terbaru
                                    </CardTitle>
                                    <CardDescription>
                                        Jejak audit append-only
                                    </CardDescription>
                                </div>
                                <Button asChild variant="outline" size="sm">
                                    <Link href="/pengaturan/audit-log">
                                        Semua
                                        <ArrowRight className="size-3.5" />
                                    </Link>
                                </Button>
                            </CardHeader>
                            <CardContent>
                                {recentLogs.length === 0 ? (
                                    <p className="py-4 text-sm text-muted-foreground">
                                        Belum ada aktivitas tercatat.
                                    </p>
                                ) : (
                                    <div className="divide-y divide-border/70">
                                        {recentLogs.map((log) => (
                                            <div
                                                key={log.id}
                                                className="flex items-center justify-between gap-3 py-2.5 text-sm"
                                            >
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <span className="size-2 shrink-0 rounded-full bg-primary/70" />
                                                    <div className="min-w-0">
                                                        <div className="truncate font-medium">
                                                            {log.action}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {log.actor_name}
                                                            {log.entity_type
                                                                ? ` · ${log.entity_type}`
                                                                : ''}
                                                        </div>
                                                    </div>
                                                </div>
                                                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                                    {formatDateTimeId(
                                                        log.created_at,
                                                    )}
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
