import { Head, Link, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    Banknote,
    Building2,
    Calculator,
    Calendar,
    CalendarDays,
    CheckSquare,
    Clock,
    Clock4,
    FileText,
    Fingerprint,
    LogIn,
    LogOut,
    Receipt,
    ReceiptText,
    ShieldCheck,
    UserPlus,
    Users,
    Wallet,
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
import { WorkforceCharts } from '@/components/workforce-charts';
import {
    attendanceStatusLabel,
    formatDateId,
    formatDateTimeId,
    formatRupiah,
} from '@/lib/format';

type Props = {
    myToday: {
        status: string;
        work_mode: string;
        clock_in_at: string | null;
        clock_out_at: string | null;
        needs_review: boolean;
    } | null;
    ess: {
        annual_leave_remaining: number | null;
        month_attended: number;
        month_late: number;
        month_wfa: number;
        my_pending_count: number;
        latest_payslip: {
            public_id: string;
            period_key: string | null;
            label: string | null;
            pay_date: string | null;
        } | null;
        recent_requests: Array<{
            key: string;
            type: string;
            title: string;
            date: string;
            status: string;
            href: string;
        }>;
        upcoming_holidays: Array<{
            id: number;
            name: string;
            date: string;
            is_joint_leave: boolean;
        }>;
    } | null;
    managerSummary: {
        pending_approvals: number;
        present_today: number | null;
        review_today: number | null;
        primary_href: string;
    } | null;
    hrAnalytics: {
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
    } | null;
    financeAnalytics: {
        latest_run: {
            public_id: string;
            period_key: string;
            label: string;
            status: string;
            pay_date: string;
            items_count: number;
            total_thp: number;
        } | null;
        reimbursement_pending_count: number;
        reimbursement_pending_amount: number;
        reimbursement_approved_count: number;
        reimbursement_approved_amount: number;
        loans_pending_count: number;
        loans_active_count: number;
        loans_remaining_total: number;
    } | null;
    statutoryCaps: {
        bpjs_kes_cap: number | null;
        bpjs_jp_cap: number | null;
        bpjs_jp_ref: string | null;
    } | null;
    recentLogs: Array<{
        id: number;
        action: string;
        entity_type: string | null;
        actor_name: string;
        created_at: string | null;
    }> | null;
};

const requestStatusLabel: Record<string, string> = {
    pending_manager: 'Menunggu Atasan',
    pending_hr: 'Menunggu HR',
    pending_finance: 'Menunggu Finance',
    pending: 'Menunggu',
    approved: 'Disetujui',
    active: 'Aktif',
    paid: 'Dibayar',
    paid_off: 'Lunas',
    rejected: 'Ditolak',
    cancelled: 'Dibatalkan',
};

const requestStatusVariant = (
    status: string,
): 'success' | 'warning' | 'info' | 'destructive' | 'outline' => {
    if (['paid', 'paid_off'].includes(status)) return 'success';
    if (['approved', 'active'].includes(status)) return 'info';
    if (
        [
            'pending',
            'pending_manager',
            'pending_hr',
            'pending_finance',
        ].includes(status)
    ) {
        return 'warning';
    }
    if (status === 'rejected') return 'destructive';
    return 'outline';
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
    myToday,
    ess,
    managerSummary,
    hrAnalytics,
    financeAnalytics,
    statutoryCaps,
    recentLogs,
}: Props) {
    const { auth, companyName } = usePage().props;
    const hasEmployee = Boolean(auth.user.employee_public_id);
    const hasRoleSection = Boolean(
        hrAnalytics || financeAnalytics || statutoryCaps || recentLogs,
    );

    const heroSubtitle =
        hrAnalytics && financeAnalytics
            ? `Pantau kehadiran harian, persetujuan tim, ringkasan SDM, dan keuangan ${companyName} dalam satu tempat.`
            : financeAnalytics
              ? `Pantau kehadiran pribadi, proses penggajian, reimbursement, dan kasbon ${companyName}.`
              : hrAnalytics
                ? `Pantau kehadiran harian, persetujuan tim, dan ringkasan SDM ${companyName}.`
                : managerSummary
                  ? `Pantau kehadiran pribadi, sisa cuti, dan persetujuan tim Anda di ${companyName}.`
                  : `Ringkasan kehadiran harian, sisa cuti, dan pengajuan pribadi Anda di ${companyName}.`;

    const quickActions = [
        {
            label: 'Cuti & Izin',
            sub: 'Ajukan atau cek saldo',
            href: '/kehadiran?tab=cuti',
            icon: CalendarDays,
            tone: 'bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300',
        },
        {
            label: 'Lembur',
            sub: 'Catat jam tambahan',
            href: '/kehadiran?tab=lembur',
            icon: Clock4,
            tone: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300',
        },
        {
            label: 'Reimbursement',
            sub: 'Klaim & pantau status',
            href: '/reimbursement?tab=klaim',
            icon: Receipt,
            tone: 'bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300',
        },
        {
            label: 'Slip Gaji',
            sub: 'Riwayat & cetak PDF',
            href: '/payroll?tab=slip',
            icon: ReceiptText,
            tone: 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/18 dark:text-violet-300',
        },
    ];

    const showSpotlightRight = Boolean(managerSummary) || hasEmployee;

    const kpiCards = hrAnalytics
        ? [
              {
                  label: 'Karyawan Aktif',
                  value: hrAnalytics.stats.total_employees,
                  sub: `${hrAnalytics.byStatus.pkwtt ?? 0} tetap · ${(hrAnalytics.byStatus.pkwt ?? 0) + (hrAnalytics.byStatus.probation ?? 0)} kontrak/probation`,
                  href: '/karyawan',
                  icon: Users,
                  tone: 'bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300',
              },
              {
                  label: 'Cabang Aktif',
                  value: hrAnalytics.stats.total_branches,
                  sub: 'Geofence WFO & mode WFA siap',
                  href: auth.user.permissions?.manage_settings
                      ? '/pengaturan/cabang'
                      : '/kehadiran',
                  icon: Building2,
                  tone: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300',
              },
              {
                  label: 'Kontrak ≤ 60 Hari',
                  value: hrAnalytics.stats.expiring_contracts,
                  sub:
                      hrAnalytics.stats.expiring_contracts > 0
                          ? 'Perlu tinjauan perpanjangan segera'
                          : 'Semua kontrak aman saat ini',
                  href: '/karyawan?status=pkwt',
                  icon: AlertTriangle,
                  tone: 'bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300',
              },
              {
                  label: 'Belum Ada PIN Mesin',
                  value: hrAnalytics.stats.missing_pin,
                  sub:
                      hrAnalytics.stats.missing_pin > 0
                          ? 'Lengkapi untuk impor CSV fingerprint'
                          : 'Semua karyawan siap fingerprint',
                  href: '/karyawan',
                  icon: Fingerprint,
                  tone: 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/18 dark:text-violet-300',
              },
          ]
        : [];

    const financeCards = financeAnalytics
        ? [
              {
                  label: 'Payroll Run Terakhir',
                  value: financeAnalytics.latest_run
                      ? financeAnalytics.latest_run.period_key
                      : 'Belum ada',
                  sub: financeAnalytics.latest_run
                      ? `${financeAnalytics.latest_run.status.toUpperCase()} · ${formatRupiah(financeAnalytics.latest_run.total_thp)}`
                      : 'Buat payroll run pertama Anda',
                  href: financeAnalytics.latest_run
                      ? `/payroll?tab=proses&run=${financeAnalytics.latest_run.public_id}`
                      : '/payroll?tab=proses',
                  icon: Calculator,
                  tone: 'bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300',
              },
              {
                  label: 'Reimbursement Menunggu',
                  value: financeAnalytics.reimbursement_pending_count,
                  sub:
                      financeAnalytics.reimbursement_pending_count > 0
                          ? `Total ${formatRupiah(financeAnalytics.reimbursement_pending_amount)}`
                          : 'Semua klaim sudah ditinjau',
                  href: '/reimbursement?tab=persetujuan',
                  icon: Receipt,
                  tone: 'bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300',
              },
              {
                  label: 'Siap Dicairkan',
                  value: financeAnalytics.reimbursement_approved_count,
                  sub:
                      financeAnalytics.reimbursement_approved_count > 0
                          ? `Total ${formatRupiah(financeAnalytics.reimbursement_approved_amount)}`
                          : 'Tidak ada klaim siap bayar',
                  href: '/reimbursement?tab=pencairan&status=approved',
                  icon: Banknote,
                  tone: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300',
              },
              {
                  label: 'Kasbon Pending',
                  value: financeAnalytics.loans_pending_count,
                  sub: `${financeAnalytics.loans_active_count} aktif · sisa ${formatRupiah(financeAnalytics.loans_remaining_total)}`,
                  href: '/payroll?tab=kelola_kasbon',
                  icon: Wallet,
                  tone: 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/18 dark:text-violet-300',
              },
          ]
        : [];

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

                {/* Hero Welcome Banner */}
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
                                {heroSubtitle}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            {hasEmployee && (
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

                {/* Spotlight Row — Always Balanced (no empty half-row!) */}
                {(hasEmployee || managerSummary) && (
                    <div
                        className={`grid gap-4 ${hasEmployee && showSpotlightRight ? 'lg:grid-cols-2' : 'grid-cols-1'}`}
                    >
                        {hasEmployee && (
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

                        {managerSummary ? (
                            <Card className="gap-4">
                                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="space-y-2.5">
                                        <div className="flex items-center gap-2">
                                            <span className="flex size-9 items-center justify-center rounded-xl bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300">
                                                <CheckSquare className="size-4.5" />
                                            </span>
                                            <div>
                                                <div className="text-sm font-semibold">
                                                    {managerSummary.present_today !==
                                                    null
                                                        ? 'Ringkasan Operasional Hari Ini'
                                                        : 'Antrean Persetujuan Tim'}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    Tindak lanjut cuti, lembur &
                                                    reimbursement tim
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            {managerSummary.present_today !==
                                                null && (
                                                <Badge variant="success">
                                                    {
                                                        managerSummary.present_today
                                                    }{' '}
                                                    hadir
                                                </Badge>
                                            )}
                                            <Badge
                                                variant={
                                                    managerSummary.pending_approvals >
                                                    0
                                                        ? 'warning'
                                                        : 'secondary'
                                                }
                                            >
                                                {
                                                    managerSummary.pending_approvals
                                                }{' '}
                                                menunggu approval
                                            </Badge>
                                            {(managerSummary.review_today ??
                                                0) > 0 && (
                                                <Badge variant="destructive">
                                                    {
                                                        managerSummary.review_today
                                                    }{' '}
                                                    perlu review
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
                                        <Link
                                            href={managerSummary.primary_href}
                                        >
                                            Buka Antrean
                                            <ArrowRight className="size-3.5" />
                                        </Link>
                                    </Button>
                                </CardContent>
                            </Card>
                        ) : (
                            hasEmployee && (
                                <Card className="gap-3">
                                    <CardContent className="grid grid-cols-2 gap-2.5">
                                        {quickActions.map((act) => {
                                            const Icon = act.icon;
                                            return (
                                                <Link
                                                    key={act.href}
                                                    href={act.href}
                                                    className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-muted/30 p-2.5 transition-colors hover:border-primary/40 hover:bg-muted/60"
                                                >
                                                    <span
                                                        className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${act.tone}`}
                                                    >
                                                        <Icon className="size-4" />
                                                    </span>
                                                    <div className="min-w-0">
                                                        <div className="truncate text-xs font-semibold">
                                                            {act.label}
                                                        </div>
                                                        <div className="truncate text-[11px] text-muted-foreground">
                                                            {act.sub}
                                                        </div>
                                                    </div>
                                                </Link>
                                            );
                                        })}
                                    </CardContent>
                                </Card>
                            )
                        )}
                    </div>
                )}

                {/* Personal ESS Widgets (shown for EVERY role that has an employee profile) */}
                {ess && (
                    <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
                                Kebutuhan Pribadi Saya
                            </h2>
                            {managerSummary && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <Button
                                        asChild
                                        size="sm"
                                        variant="outline"
                                        className="h-7 rounded-full px-2.5 text-xs"
                                    >
                                        <Link href="/kehadiran?tab=cuti">
                                            Ajukan Cuti
                                        </Link>
                                    </Button>
                                    <Button
                                        asChild
                                        size="sm"
                                        variant="outline"
                                        className="h-7 rounded-full px-2.5 text-xs"
                                    >
                                        <Link href="/kehadiran?tab=lembur">
                                            Lembur
                                        </Link>
                                    </Button>
                                    <Button
                                        asChild
                                        size="sm"
                                        variant="outline"
                                        className="h-7 rounded-full px-2.5 text-xs"
                                    >
                                        <Link href="/reimbursement?tab=klaim">
                                            Klaim
                                        </Link>
                                    </Button>
                                </div>
                            )}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Link
                                href="/kehadiran?tab=cuti"
                                className="group block rounded-2xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <Card className="h-full gap-3 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/40">
                                    <CardContent className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm font-medium text-muted-foreground">
                                                Sisa Cuti Tahunan
                                            </span>
                                            <span className="flex size-9 items-center justify-center rounded-xl bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300">
                                                <CalendarDays className="size-4" />
                                            </span>
                                        </div>
                                        <div className="text-3xl font-semibold tracking-tight tabular-nums">
                                            {ess.annual_leave_remaining ?? 0}{' '}
                                            <span className="text-base font-normal text-muted-foreground">
                                                hari
                                            </span>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            Saldo tersedia tahun berjalan
                                        </p>
                                    </CardContent>
                                </Card>
                            </Link>

                            <Link
                                href="/kehadiran"
                                className="group block rounded-2xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <Card className="h-full gap-3 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/40">
                                    <CardContent className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm font-medium text-muted-foreground">
                                                Kehadiran Bulan Ini
                                            </span>
                                            <span className="flex size-9 items-center justify-center rounded-xl bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300">
                                                <Clock className="size-4" />
                                            </span>
                                        </div>
                                        <div className="text-3xl font-semibold tracking-tight tabular-nums">
                                            {ess.month_attended}{' '}
                                            <span className="text-base font-normal text-muted-foreground">
                                                hari
                                            </span>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {ess.month_wfa} WFA ·{' '}
                                            {ess.month_late} terlambat
                                        </p>
                                    </CardContent>
                                </Card>
                            </Link>

                            <Link
                                href="/kehadiran?tab=cuti"
                                className="group block rounded-2xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <Card className="h-full gap-3 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/40">
                                    <CardContent className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm font-medium text-muted-foreground">
                                                Pengajuan Berjalan
                                            </span>
                                            <span className="flex size-9 items-center justify-center rounded-xl bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300">
                                                <FileText className="size-4" />
                                            </span>
                                        </div>
                                        <div className="text-3xl font-semibold tracking-tight tabular-nums">
                                            {ess.my_pending_count}
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {ess.my_pending_count > 0
                                                ? 'Menunggu persetujuan'
                                                : 'Tidak ada pengajuan tertunda'}
                                        </p>
                                    </CardContent>
                                </Card>
                            </Link>

                            <Link
                                href={
                                    ess.latest_payslip
                                        ? `/payroll/slip/${ess.latest_payslip.public_id}`
                                        : '/payroll?tab=slip'
                                }
                                className="group block rounded-2xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <Card className="h-full gap-3 transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/40">
                                    <CardContent className="space-y-3">
                                        <div className="flex items-center justify-between">
                                            <span className="text-sm font-medium text-muted-foreground">
                                                Slip Gaji Terakhir
                                            </span>
                                            <span className="flex size-9 items-center justify-center rounded-xl bg-violet-500/12 text-violet-700 dark:bg-violet-400/18 dark:text-violet-300">
                                                <ReceiptText className="size-4" />
                                            </span>
                                        </div>
                                        <div className="truncate text-xl font-semibold tracking-tight">
                                            {ess.latest_payslip?.period_key ??
                                                'Belum ada'}
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            {ess.latest_payslip
                                                ? `Bayar ${formatDateId(ess.latest_payslip.pay_date)} · Klik untuk buka`
                                                : 'Slip gaji akan muncul setelah finalisasi'}
                                        </p>
                                    </CardContent>
                                </Card>
                            </Link>
                        </div>

                        <div className="grid gap-4 lg:grid-cols-2">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">
                                        Pengajuan Terbaru Saya
                                    </CardTitle>
                                    <CardDescription>
                                        Status cuti, lembur, reimbursement &
                                        kasbon Anda
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    {ess.recent_requests.length === 0 ? (
                                        <p className="py-4 text-sm text-muted-foreground">
                                            Belum ada pengajuan yang tercatat.
                                        </p>
                                    ) : (
                                        <div className="divide-y divide-border/70">
                                            {ess.recent_requests.map((req) => (
                                                <Link
                                                    key={req.key}
                                                    href={req.href}
                                                    className="flex items-center justify-between gap-3 py-2.5 text-sm transition-colors hover:text-primary"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="truncate font-medium">
                                                            {req.type} ·{' '}
                                                            {req.title}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {formatDateId(
                                                                req.date,
                                                            )}
                                                        </div>
                                                    </div>
                                                    <Badge
                                                        variant={requestStatusVariant(
                                                            req.status,
                                                        )}
                                                        className="shrink-0"
                                                    >
                                                        {requestStatusLabel[
                                                            req.status
                                                        ] ?? req.status}
                                                    </Badge>
                                                </Link>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">
                                        Hari Libur Terdekat
                                    </CardTitle>
                                    <CardDescription>
                                        Jadwal libur nasional & cabang Anda
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    {ess.upcoming_holidays.length === 0 ? (
                                        <p className="py-4 text-sm text-muted-foreground">
                                            Belum ada jadwal hari libur
                                            mendatang.
                                        </p>
                                    ) : (
                                        <div className="divide-y divide-border/70">
                                            {ess.upcoming_holidays.map((h) => (
                                                <div
                                                    key={h.id}
                                                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="truncate font-medium">
                                                            {h.name}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {formatDateId(
                                                                h.date,
                                                            )}
                                                        </div>
                                                    </div>
                                                    <Badge
                                                        variant={
                                                            h.is_joint_leave
                                                                ? 'warning'
                                                                : 'info'
                                                        }
                                                        className="shrink-0"
                                                    >
                                                        {h.is_joint_leave
                                                            ? 'Cuti Bersama'
                                                            : 'Libur Nasional'}
                                                    </Badge>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    </section>
                )}

                {/* Role-specific analytics (strictly scoped: HR / Finance / Super Admin) */}
                {hasRoleSection && (
                    <section className="space-y-5 border-t border-border/70 pt-6">
                        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-end sm:justify-between">
                            <div>
                                <h2 className="text-sm font-semibold tracking-wider text-amber-700 uppercase dark:text-amber-300/90">
                                    Ringkasan Sesuai Peran
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    {hrAnalytics && financeAnalytics
                                        ? 'Ringkasan SDM, keuangan, parameter regulasi, dan audit sistem'
                                        : financeAnalytics
                                          ? 'Ringkasan penggajian, reimbursement, kasbon, dan parameter BPJS aktif'
                                          : 'Data SDM dan operasional cabang sesuai hak akses akun Anda'}
                                </p>
                            </div>
                        </div>

                        {financeAnalytics && (
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                {financeCards.map((item) => {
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
                                                    <div className="truncate text-3xl font-semibold tracking-tight tabular-nums">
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
                        )}

                        {hrAnalytics && (
                            <>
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

                                <WorkforceCharts
                                    totalEmployees={
                                        hrAnalytics.stats.total_employees
                                    }
                                    byStatus={hrAnalytics.byStatus}
                                    byBranch={hrAnalytics.byBranch}
                                    byDepartment={hrAnalytics.byDepartment}
                                />
                            </>
                        )}

                        {(statutoryCaps || recentLogs) && (
                            <div
                                className={`grid gap-4 ${statutoryCaps && recentLogs ? 'lg:grid-cols-2' : 'grid-cols-1'}`}
                            >
                                {statutoryCaps && (
                                    <Card>
                                        <CardHeader>
                                            <CardTitle className="flex items-center gap-2 text-base">
                                                <span className="flex size-8 items-center justify-center rounded-lg bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300">
                                                    <ShieldCheck className="size-4" />
                                                </span>
                                                Parameter Regulasi Aktif (2026)
                                            </CardTitle>
                                            <CardDescription>
                                                Tarif dinamis di database
                                                berdasarkan tanggal berlaku
                                            </CardDescription>
                                        </CardHeader>
                                        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
                                            <div className="rounded-xl border border-teal-200/70 bg-teal-50/50 p-3.5 dark:border-teal-500/25 dark:bg-teal-500/10">
                                                <div className="text-xs font-medium text-teal-800 dark:text-teal-300">
                                                    Plafon BPJS Kesehatan
                                                </div>
                                                <div className="mt-1 text-xl font-semibold tabular-nums">
                                                    {formatRupiah(
                                                        statutoryCaps.bpjs_kes_cap,
                                                    )}
                                                </div>
                                                <div className="mt-0.5 text-xs text-muted-foreground">
                                                    4% perusahaan · 1% karyawan
                                                </div>
                                            </div>
                                            <div className="rounded-xl border border-sky-200/70 bg-sky-50/50 p-3.5 dark:border-sky-500/25 dark:bg-sky-500/10">
                                                <div className="text-xs font-medium text-sky-800 dark:text-sky-300">
                                                    Plafon BPJS JP (
                                                    {statutoryCaps.bpjs_jp_ref ??
                                                        '2026'}
                                                    )
                                                </div>
                                                <div className="mt-1 text-xl font-semibold tabular-nums">
                                                    {formatRupiah(
                                                        statutoryCaps.bpjs_jp_cap,
                                                    )}
                                                </div>
                                                <div className="mt-0.5 text-xs text-muted-foreground">
                                                    2% perusahaan · 1% karyawan
                                                </div>
                                            </div>
                                        </CardContent>
                                    </Card>
                                )}

                                {recentLogs &&
                                    auth.user.permissions?.view_audit_logs && (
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
                                                <Button
                                                    asChild
                                                    variant="outline"
                                                    size="sm"
                                                >
                                                    <Link href="/pengaturan/audit-log">
                                                        Semua
                                                        <ArrowRight className="size-3.5" />
                                                    </Link>
                                                </Button>
                                            </CardHeader>
                                            <CardContent>
                                                {recentLogs.length === 0 ? (
                                                    <p className="py-4 text-sm text-muted-foreground">
                                                        Belum ada aktivitas
                                                        tercatat.
                                                    </p>
                                                ) : (
                                                    <div className="divide-y divide-border/70">
                                                        {recentLogs.map(
                                                            (log) => (
                                                                <div
                                                                    key={log.id}
                                                                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                                                                >
                                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                                        <span className="size-2 shrink-0 rounded-full bg-primary/70" />
                                                                        <div className="min-w-0">
                                                                            <div className="truncate font-medium">
                                                                                {
                                                                                    log.action
                                                                                }
                                                                            </div>
                                                                            <div className="text-xs text-muted-foreground">
                                                                                {
                                                                                    log.actor_name
                                                                                }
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
                                                            ),
                                                        )}
                                                    </div>
                                                )}
                                            </CardContent>
                                        </Card>
                                    )}
                            </div>
                        )}
                    </section>
                )}
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Beranda', href: '/beranda' }],
};
