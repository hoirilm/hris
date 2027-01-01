import { Head, Link, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowRight,
    Award,
    Banknote,
    Building2,
    Cake,
    Calculator,
    Calendar,
    CalendarDays,
    CalendarOff,
    CheckCircle2,
    CheckSquare,
    Clock,
    Clock4,
    Fingerprint,
    LayoutDashboard,
    LogIn,
    LogOut,
    Receipt,
    ReceiptText,
    ShieldCheck,
    User,
    UserPlus,
    Users,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { GroupedTabBar } from '@/components/grouped-tab-bar';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
    employmentStatusLabel,
    formatDateId,
    formatDateTimeId,
    formatRupiah,
} from '@/lib/format';
import { cn } from '@/lib/utils';

type Props = {
    greeting: string;
    todayLabel: string;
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
        my_pending_href: string;
        my_pending_breakdown: string[];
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
    upcomingHolidays: Array<{
        id: number;
        name: string;
        date: string;
        is_joint_leave: boolean;
    }>;
    dailyFeeds: {
        month_label: string;
        off_today: Array<{
            public_id: string | null;
            full_name: string;
            avatar_url: string | null;
            department_name: string | null;
            branch_code: string | null;
            leave_type_name: string;
            end_date: string;
        }>;
        off_today_total: number;
        birthdays: Array<{
            public_id: string;
            full_name: string;
            avatar_url: string | null;
            department_name: string | null;
            branch_code: string | null;
            day: number;
            date_label: string;
            is_today: boolean;
        }>;
        anniversaries: Array<{
            public_id: string;
            full_name: string;
            avatar_url: string | null;
            department_name: string | null;
            branch_code: string | null;
            day: number;
            years: number;
            date_label: string;
            is_today: boolean;
        }>;
    };
    managerSummary: {
        pending_approvals: number;
        breakdown: Array<{
            key: string;
            label: string;
            count: number;
            href: string;
        }>;
        present_today: number | null;
        review_today: number | null;
        primary_href: string;
    } | null;
    hrAnalytics: {
        stats: {
            total_employees: number;
            total_branches: number;
            expiring_contracts: number;
            pkwt_expiring_count: number;
            probation_expiring_count: number;
            intern_expiring_count: number;
            missing_pin: number;
        };
        expiring_list: Array<{
            public_id: string;
            full_name: string;
            avatar_url: string | null;
            employment_status: string;
            contract_end_date: string;
            days_left: number;
            department_name: string | null;
            branch_code: string | null;
        }>;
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
        byTenure: Array<{ key: string; label: string; count: number }>;
        byGender: Array<{ key: string; label: string; count: number }>;
        byAge: Array<{ key: string; label: string; count: number }>;
        byEducation: Array<{ key: string; count: number }>;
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
        effective_year: number;
        bpjs_kes_cap: number | null;
        bpjs_kes_company_rate: number;
        bpjs_kes_employee_rate: number;
        bpjs_jp_cap: number | null;
        bpjs_jp_company_rate: number;
        bpjs_jp_employee_rate: number;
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

const payrollRunStatusLabel: Record<string, string> = {
    draft: 'Draft',
    review: 'Menunggu Approval',
    finalized: 'Terkunci (Final)',
    paid: 'Dibayar',
};

const auditActionLabel: Record<string, string> = {
    'payroll.generated': 'Payroll dihitung',
    'payroll.submitted_for_review': 'Payroll diajukan approval',
    'payroll.review_rejected': 'Review payroll dikembalikan',
    'payroll.finalized': 'Payroll disetujui & dikunci',
    'payroll.paid': 'Payroll ditandai dibayar',
    'payroll.reopened': 'Payroll dibuka kembali',
    'payroll.draft_deleted': 'Draft payroll dihapus',
    'payroll.adjustment_added': 'Penyesuaian payroll ditambah',
    'payroll.adjustment_removed': 'Penyesuaian payroll dihapus',
    'payroll.bulk_bonus_applied': 'Bonus massal diterapkan',
    'payroll.bank_exported': 'CSV transfer bank diekspor',
    'payroll.statutory_exported': 'Rekap pajak/BPJS diekspor',
    'payroll.settings_updated': 'Pengaturan payroll diubah',
    'payroll.branch_settings_updated': 'Override payroll cabang diubah',
    'payroll.branch_settings_reset': 'Override payroll cabang direset',
    'payroll.statutory_rate_updated': 'Tarif regulasi diperbarui',
    'loan.requested': 'Kasbon diajukan',
    'loan.approved': 'Kasbon disetujui',
    'loan.rejected': 'Kasbon ditolak',
    'loan.cancelled': 'Kasbon dibatalkan',
    'loan.installment_skipped': 'Cicilan kasbon ditunda',
    'loan.early_payoff': 'Pelunasan dini kasbon dicatat',
    'employee.created': 'Karyawan baru ditambahkan',
    'employee.updated': 'Data karyawan diperbarui',
    'employee.deleted': 'Data karyawan dihapus',
    'employee.exported': 'Data karyawan diekspor',
    'employee.payroll_info_updated': 'Info pajak/BPJS diubah',
    'employee.salary_updated': 'Kompensasi karyawan diubah',
    'user.avatar_updated': 'Foto profil diperbarui',
};

function formatPct(decimal: number): string {
    return `${(decimal * 100)
        .toFixed(2)
        .replace(/\.?0+$/, '')
        .replace('.', ',')}%`;
}

function initialsOf(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function FeedEmptyState({
    icon: Icon,
    tone,
    title,
    description,
}: {
    icon: typeof Calendar;
    tone: string;
    title: string;
    description: string;
}) {
    return (
        <div className="flex h-full min-h-[140px] flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-border/70 bg-muted/20 px-4 py-6 text-center">
            <span
                className={cn(
                    'flex size-10 items-center justify-center rounded-2xl',
                    tone,
                )}
            >
                <Icon className="size-4.5" />
            </span>
            <div className="space-y-0.5">
                <div className="text-sm font-medium text-foreground">
                    {title}
                </div>
                <p className="max-w-[240px] text-xs text-muted-foreground">
                    {description}
                </p>
            </div>
        </div>
    );
}

export default function Dashboard({
    greeting,
    todayLabel,
    myToday,
    ess,
    upcomingHolidays,
    dailyFeeds,
    managerSummary,
    hrAnalytics,
    financeAnalytics,
    statutoryCaps,
    recentLogs,
}: Props) {
    const { auth, companyName } = usePage().props;
    const hasEmployee = Boolean(auth.user.employee_public_id);
    const canManageEmployees = Boolean(auth.user.permissions?.manage_employees);
    const [celebrationTab, setCelebrationTab] = useState<'birthday' | 'anniversary'>('birthday');
    const hasRoleSection = Boolean(
        hrAnalytics || financeAnalytics || statutoryCaps || recentLogs,
    );
    const hasManagementTab = Boolean(managerSummary || hasRoleSection);
    const showTabBar = hasEmployee && hasManagementTab;

    const getInitialTab = (): 'pribadi' | 'manajemen' => {
        if (!hasEmployee) return 'manajemen';
        if (!hasManagementTab) return 'pribadi';
        if (typeof window !== 'undefined') {
            const param = new URLSearchParams(window.location.search).get('tab');
            if (param === 'manajemen') return 'manajemen';
            if (param === 'pribadi') return 'pribadi';
        }
        return 'pribadi';
    };

    const [activeTab, setActiveTab] = useState<'pribadi' | 'manajemen'>(
        getInitialTab,
    );

    const handleTabSelect = (next: string) => {
        const value = next === 'manajemen' ? 'manajemen' : 'pribadi';
        setActiveTab(value);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('tab', value);
            window.history.replaceState({}, '', url.toString());
        }
    };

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

    const dashboardTabGroups = [
        {
            id: 'personal',
            label: 'Saya',
            tone: 'personal' as const,
            items: hasEmployee
                ? [
                      {
                          id: 'pribadi',
                          label: 'Pribadi Saya',
                          icon: User,
                      },
                  ]
                : [],
        },
        {
            id: 'management',
            label: 'Tim & Manajemen',
            tone: 'management' as const,
            items: hasManagementTab
                ? [
                      {
                          id: 'manajemen',
                          label: 'Tim & Manajemen',
                          icon: LayoutDashboard,
                          badge: managerSummary?.pending_approvals ?? 0,
                      },
                  ]
                : [],
        },
    ];

    const roleCards = [
        ...(hrAnalytics
            ? [
                  {
                      label: 'Karyawan Aktif',
                      value: String(hrAnalytics.stats.total_employees),
                      sub: [
                          `${hrAnalytics.byStatus.pkwtt ?? 0} tetap`,
                          `${hrAnalytics.byStatus.pkwt ?? 0} PKWT`,
                          (hrAnalytics.byStatus.probation ?? 0) > 0
                              ? `${hrAnalytics.byStatus.probation} prob`
                              : null,
                          (hrAnalytics.byStatus.intern ?? 0) > 0
                              ? `${hrAnalytics.byStatus.intern} magang`
                              : null,
                      ]
                          .filter(Boolean)
                          .join(' · '),
                      href: '/karyawan',
                      icon: Users,
                      tone: 'bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300',
                  },
                  {
                      label: 'Cabang Aktif',
                      value: String(hrAnalytics.stats.total_branches),
                      sub: 'Geofence WFO/WFA',
                      href: auth.user.permissions?.manage_settings
                          ? '/pengaturan/cabang'
                          : '/kehadiran',
                      icon: Building2,
                      tone: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300',
                  },
              ]
            : []),
        ...(financeAnalytics
            ? [
                  {
                      label: 'Payroll Terakhir',
                      value: financeAnalytics.latest_run
                          ? financeAnalytics.latest_run.period_key
                          : 'Belum ada',
                      sub: financeAnalytics.latest_run
                          ? `${payrollRunStatusLabel[financeAnalytics.latest_run.status] ?? financeAnalytics.latest_run.status} · ${formatRupiah(financeAnalytics.latest_run.total_thp)}`
                          : 'Buat run pertama',
                      href: financeAnalytics.latest_run
                          ? `/payroll?tab=proses&run=${financeAnalytics.latest_run.public_id}`
                          : '/payroll?tab=proses',
                      icon: Calculator,
                      tone: 'bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300',
                  },
                  {
                      label: 'Reimburse Pending',
                      value: String(
                          financeAnalytics.reimbursement_pending_count,
                      ),
                      sub:
                          financeAnalytics.reimbursement_pending_count > 0
                              ? formatRupiah(
                                    financeAnalytics.reimbursement_pending_amount,
                                )
                              : 'Semua ditinjau',
                      href: '/reimbursement?tab=persetujuan',
                      icon: Receipt,
                      tone: 'bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300',
                  },
                  {
                      label: 'Siap Dicairkan',
                      value: String(
                          financeAnalytics.reimbursement_approved_count,
                      ),
                      sub:
                          financeAnalytics.reimbursement_approved_count > 0
                              ? formatRupiah(
                                    financeAnalytics.reimbursement_approved_amount,
                                )
                              : 'Tidak ada antrean',
                      href: '/reimbursement?tab=pencairan&status=approved',
                      icon: Banknote,
                      tone: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300',
                  },
                  {
                      label: 'Kasbon Pending',
                      value: String(financeAnalytics.loans_pending_count),
                      sub: `${financeAnalytics.loans_active_count} aktif · ${formatRupiah(financeAnalytics.loans_remaining_total)}`,
                      href: '/payroll?tab=kelola_kasbon',
                      icon: Wallet,
                      tone: 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/18 dark:text-violet-300',
                  },
              ]
            : []),
    ];

    const roleGridCols =
        roleCards.length >= 6
            ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6'
            : roleCards.length === 4
              ? 'grid-cols-2 lg:grid-cols-4'
              : 'grid-cols-2 sm:grid-cols-3';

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
                                    {todayLabel}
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
                                {greeting}, {auth.user.name}
                            </h1>
                            <p className="max-w-xl text-sm text-muted-foreground">
                                {heroSubtitle}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            {financeAnalytics && (
                                <Button asChild size="default">
                                    <Link href="/payroll?tab=proses">
                                        <Calculator className="size-4" />
                                        Proses Payroll
                                    </Link>
                                </Button>
                            )}
                            {auth.user.permissions?.manage_employees && (
                                <Button
                                    asChild
                                    size="default"
                                    variant={
                                        financeAnalytics ? 'outline' : 'default'
                                    }
                                    className={
                                        financeAnalytics
                                            ? 'bg-card/90'
                                            : undefined
                                    }
                                >
                                    <Link href="/karyawan/tambah">
                                        <UserPlus className="size-4" />
                                        Tambah Karyawan
                                    </Link>
                                </Button>
                            )}
                            {hasEmployee &&
                                !financeAnalytics &&
                                !auth.user.permissions?.manage_employees && (
                                    <Button asChild size="default">
                                        <Link href="/kehadiran?tab=cuti">
                                            <CalendarDays className="size-4" />
                                            Ajukan Cuti
                                        </Link>
                                    </Button>
                                )}
                        </div>
                    </div>
                </section>

                {/* Dashboard Context Tabs (shown only for combined roles) */}
                {showTabBar && (
                    <GroupedTabBar
                        groups={dashboardTabGroups}
                        activeTab={activeTab}
                        onSelect={handleTabSelect}
                        ariaLabel="Tampilan Beranda"
                    />
                )}

                {/* TAB 1: Pribadi Saya (Attendance, Quick Actions, 3 Core KPIs, Recent Requests, Daily Feeds) */}
                {activeTab === 'pribadi' && hasEmployee && (
                    <div className="space-y-6">
                        <div className="grid gap-4 lg:grid-cols-2">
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
                        </div>

                        {ess && (
                            <section className="space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
                                        Kebutuhan Pribadi Saya
                                    </h2>
                                    <Button
                                        asChild
                                        size="sm"
                                        variant="outline"
                                        className="h-7 rounded-full px-2.5 text-xs"
                                    >
                                        <Link href="/payroll?tab=kasbon">
                                            Ajukan Kasbon
                                        </Link>
                                    </Button>
                                </div>

                                <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:grid-cols-3">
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
                                                    {ess.annual_leave_remaining ??
                                                        0}{' '}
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
                                        href={
                                            ess.latest_payslip
                                                ? `/payroll/slip/${ess.latest_payslip.public_id}`
                                                : '/payroll?tab=slip'
                                        }
                                        className="group col-span-2 block rounded-2xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:col-span-1"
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
                                                    {ess.latest_payslip
                                                        ?.period_key ??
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

                                <Card>
                                    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 pb-3">
                                        <div>
                                            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                                                Pengajuan Terbaru Saya
                                                {ess.my_pending_count > 0 ? (
                                                    <Link
                                                        href={
                                                            ess.my_pending_href
                                                        }
                                                    >
                                                        <Badge
                                                            variant="warning"
                                                            className="cursor-pointer hover:opacity-85"
                                                        >
                                                            {
                                                                ess.my_pending_count
                                                            }{' '}
                                                            berjalan
                                                            {ess
                                                                .my_pending_breakdown
                                                                .length > 0
                                                                ? ` · ${ess.my_pending_breakdown.join(', ')}`
                                                                : ''}
                                                        </Badge>
                                                    </Link>
                                                ) : (
                                                    <Badge variant="secondary">
                                                        Semua selesai
                                                    </Badge>
                                                )}
                                            </CardTitle>
                                            <CardDescription className="mt-1">
                                                Status cuti, lembur,
                                                reimbursement & kasbon Anda
                                            </CardDescription>
                                        </div>
                                    </CardHeader>
                                    <CardContent>
                                        {ess.recent_requests.length === 0 ? (
                                            <FeedEmptyState
                                                icon={CheckCircle2}
                                                tone="bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-300"
                                                title="Belum ada pengajuan"
                                                description="Riwayat cuti, lembur, klaim, dan kasbon Anda akan muncul di sini."
                                            />
                                        ) : (
                                            <div className="divide-y divide-border/70">
                                                {ess.recent_requests.map(
                                                    (req) => (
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
                                                    ),
                                                )}
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            </section>
                        )}

                    </div>
                )}

                {/* TAB 2: Tim & Manajemen (Operational Queue, Role Summary, Analytics, Contract Reminder, Audit) */}
                {activeTab === 'manajemen' && hasManagementTab && (
                    <div className="space-y-6">
                        {managerSummary && (
                            <Card className="border-amber-500/25 bg-amber-500/[0.03] dark:border-amber-400/20 dark:bg-amber-400/[0.04]">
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
                                                    persetujuan tim
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {managerSummary.present_today !==
                                                null && (
                                                <Badge variant="success">
                                                    {
                                                        managerSummary.present_today
                                                    }{' '}
                                                    hadir
                                                </Badge>
                                            )}
                                            {managerSummary.breakdown.length >
                                            0 ? (
                                                managerSummary.breakdown.map(
                                                    (b) => (
                                                        <Link
                                                            key={b.key}
                                                            href={b.href}
                                                        >
                                                            <Badge
                                                                variant={
                                                                    b.key ===
                                                                    'payroll'
                                                                        ? 'info'
                                                                        : 'warning'
                                                                }
                                                                className="cursor-pointer hover:opacity-85"
                                                            >
                                                                {b.count}{' '}
                                                                {b.label}
                                                            </Badge>
                                                        </Link>
                                                    ),
                                                )
                                            ) : (
                                                <Badge variant="secondary">
                                                    Semua beres
                                                </Badge>
                                            )}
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
                                        className="shrink-0 bg-card"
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
                        )}

                {hasRoleSection && (
                    <section className="space-y-4">
                        <div className="flex flex-wrap items-end justify-between gap-2">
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
                            {hrAnalytics && hrAnalytics.stats.missing_pin > 0 && (
                                <Link href="/karyawan?missing_pin=1">
                                    <Badge
                                        variant="warning"
                                        className="cursor-pointer gap-1.5 hover:opacity-85"
                                    >
                                        <Fingerprint className="size-3" />
                                        {hrAnalytics.stats.missing_pin} belum
                                        ada PIN mesin
                                    </Badge>
                                </Link>
                            )}
                        </div>

                        {roleCards.length > 0 && (
                            <div className={cn('grid gap-2.5', roleGridCols)}>
                                {roleCards.map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <Link
                                            key={item.label}
                                            href={item.href}
                                            className="group block rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                        >
                                            <div className="flex h-full flex-col justify-between gap-2 rounded-xl border border-border/80 bg-card px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-primary/40">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="truncate text-xs font-medium text-muted-foreground">
                                                        {item.label}
                                                    </span>
                                                    <span
                                                        className={cn(
                                                            'flex size-7 shrink-0 items-center justify-center rounded-lg',
                                                            item.tone,
                                                        )}
                                                    >
                                                        <Icon className="size-3.5" />
                                                    </span>
                                                </div>
                                                <div className="space-y-0.5">
                                                    <div className="truncate text-xl font-semibold tracking-tight tabular-nums">
                                                        {item.value}
                                                    </div>
                                                    <p
                                                        className="truncate text-[11px] text-muted-foreground"
                                                        title={item.sub}
                                                    >
                                                        {item.sub}
                                                    </p>
                                                </div>
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        )}

                        {hrAnalytics && (
                            <>
                                <WorkforceCharts
                                    totalEmployees={
                                        hrAnalytics.stats.total_employees
                                    }
                                    byStatus={hrAnalytics.byStatus}
                                    byBranch={hrAnalytics.byBranch}
                                    byDepartment={hrAnalytics.byDepartment}
                                    byTenure={hrAnalytics.byTenure}
                                    byGender={hrAnalytics.byGender}
                                    byAge={hrAnalytics.byAge}
                                    byEducation={hrAnalytics.byEducation}
                                />

                                <Card>
                                    <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
                                        <div>
                                            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                                                <span className="flex size-7 items-center justify-center rounded-lg bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300">
                                                    <AlertTriangle className="size-3.5" />
                                                </span>
                                                <span>
                                                    Pengingat Kontrak & Probation
                                                    (≤ 60 Hari)
                                                </span>
                                                {hrAnalytics.stats
                                                    .expiring_contracts > 0 && (
                                                    <Badge
                                                        variant="warning"
                                                        className="tabular-nums"
                                                    >
                                                        {[
                                                            hrAnalytics.stats
                                                                .pkwt_expiring_count >
                                                            0
                                                                ? `${hrAnalytics.stats.pkwt_expiring_count} PKWT`
                                                                : null,
                                                            hrAnalytics.stats
                                                                .probation_expiring_count >
                                                            0
                                                                ? `${hrAnalytics.stats.probation_expiring_count} probation`
                                                                : null,
                                                            hrAnalytics.stats
                                                                .intern_expiring_count >
                                                            0
                                                                ? `${hrAnalytics.stats.intern_expiring_count} magang`
                                                                : null,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' · ')}
                                                    </Badge>
                                                )}
                                            </CardTitle>
                                            <CardDescription className="mt-1">
                                                Daftar karyawan PKWT, probation &
                                                magang yang mendekati akhir masa
                                                kontrak
                                            </CardDescription>
                                        </div>
                                        <Button
                                            asChild
                                            variant="outline"
                                            size="sm"
                                            className="shrink-0"
                                        >
                                            <Link href="/karyawan?expiring=60">
                                                Lihat Semua
                                                <ArrowRight className="size-3.5" />
                                            </Link>
                                        </Button>
                                    </CardHeader>
                                    <CardContent>
                                        {hrAnalytics.expiring_list.length ===
                                        0 ? (
                                            <FeedEmptyState
                                                icon={ShieldCheck}
                                                tone="bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-300"
                                                title="Semua kontrak aman"
                                                description="Tidak ada kontrak PKWT, probation, atau magang yang berakhir dalam 60 hari ke depan."
                                            />
                                        ) : (
                                            <div className="divide-y divide-border/70">
                                                {hrAnalytics.expiring_list.map(
                                                    (emp) => (
                                                        <Link
                                                            key={emp.public_id}
                                                            href={`/karyawan/${emp.public_id}`}
                                                            className="flex flex-col gap-2 py-2.5 text-sm transition-colors hover:text-primary sm:flex-row sm:items-center sm:justify-between"
                                                        >
                                                            <div className="flex min-w-0 items-center gap-2.5">
                                                                <Avatar className="size-8 shrink-0">
                                                                    {emp.avatar_url && (
                                                                        <AvatarImage
                                                                            src={
                                                                                emp.avatar_url
                                                                            }
                                                                            alt={
                                                                                emp.full_name
                                                                            }
                                                                        />
                                                                    )}
                                                                    <AvatarFallback className="text-[11px] font-medium">
                                                                        {initialsOf(
                                                                            emp.full_name,
                                                                        )}
                                                                    </AvatarFallback>
                                                                </Avatar>
                                                                <div className="min-w-0">
                                                                    <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                                                        <span className="truncate">
                                                                            {
                                                                                emp.full_name
                                                                            }
                                                                        </span>
                                                                        <Badge
                                                                            variant={
                                                                                emp.employment_status ===
                                                                                'probation'
                                                                                    ? 'info'
                                                                                    : 'outline'
                                                                            }
                                                                            className="px-1.5 py-0 text-[10px]"
                                                                        >
                                                                            {employmentStatusLabel[
                                                                                emp
                                                                                    .employment_status
                                                                            ] ??
                                                                                emp.employment_status}
                                                                        </Badge>
                                                                    </div>
                                                                    <div className="truncate text-xs text-muted-foreground">
                                                                        {[
                                                                            emp.department_name,
                                                                            emp.branch_code,
                                                                            `Berakhir ${formatDateId(emp.contract_end_date)}`,
                                                                        ]
                                                                            .filter(
                                                                                Boolean,
                                                                            )
                                                                            .join(
                                                                                ' · ',
                                                                            )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <Badge
                                                                variant={
                                                                    emp.days_left <=
                                                                    14
                                                                        ? 'destructive'
                                                                        : 'warning'
                                                                }
                                                                className="w-fit shrink-0 tabular-nums"
                                                            >
                                                                {emp.days_left ===
                                                                0
                                                                    ? 'Hari ini'
                                                                    : `${emp.days_left} hari lagi`}
                                                            </Badge>
                                                        </Link>
                                                    ),
                                                )}
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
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
                                                Parameter Regulasi Aktif (
                                                {statutoryCaps.effective_year})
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
                                                    {formatPct(
                                                        statutoryCaps.bpjs_kes_company_rate,
                                                    )}{' '}
                                                    perusahaan ·{' '}
                                                    {formatPct(
                                                        statutoryCaps.bpjs_kes_employee_rate,
                                                    )}{' '}
                                                    karyawan
                                                </div>
                                            </div>
                                            <div className="rounded-xl border border-sky-200/70 bg-sky-50/50 p-3.5 dark:border-sky-500/25 dark:bg-sky-500/10">
                                                <div className="text-xs font-medium text-sky-800 dark:text-sky-300">
                                                    Plafon BPJS JP (
                                                    {statutoryCaps.bpjs_jp_ref ??
                                                        statutoryCaps.effective_year}
                                                    )
                                                </div>
                                                <div className="mt-1 text-xl font-semibold tabular-nums">
                                                    {formatRupiah(
                                                        statutoryCaps.bpjs_jp_cap,
                                                    )}
                                                </div>
                                                <div className="mt-0.5 text-xs text-muted-foreground">
                                                    {formatPct(
                                                        statutoryCaps.bpjs_jp_company_rate,
                                                    )}{' '}
                                                    perusahaan ·{' '}
                                                    {formatPct(
                                                        statutoryCaps.bpjs_jp_employee_rate,
                                                    )}{' '}
                                                    karyawan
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
                                                                <Link
                                                                    key={log.id}
                                                                    href={`/pengaturan/audit-log?q=${encodeURIComponent(log.action)}`}
                                                                    className="flex items-center justify-between gap-3 py-2.5 text-sm transition-colors hover:text-primary"
                                                                >
                                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                                        <span className="size-2 shrink-0 rounded-full bg-primary/70" />
                                                                        <div className="min-w-0">
                                                                            <div className="truncate font-medium">
                                                                                {auditActionLabel[
                                                                                    log
                                                                                        .action
                                                                                ] ??
                                                                                    log.action}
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
                                                                </Link>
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
                )}

                {/* Daily Feeds & Company Calendar (Pribadi Saya, or pure admin without employee profile) */}
                {((activeTab === 'pribadi' && hasEmployee) ||
                    (activeTab === 'manajemen' && !hasEmployee)) && (
                        <section className="space-y-4">
                    <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">
                        Info & Aktivitas Harian
                    </h2>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {/* Who's Off Today */}
                        <Card className="flex h-full flex-col">
                            <CardHeader className="pb-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <CardTitle className="flex items-center gap-2 text-base">
                                            <span className="flex size-7 items-center justify-center rounded-lg bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300">
                                                <CalendarOff className="size-3.5" />
                                            </span>
                                            Yang Cuti Hari Ini
                                        </CardTitle>
                                        <CardDescription className="mt-1">
                                            Karyawan yang sedang izin atau cuti
                                        </CardDescription>
                                    </div>
                                    <Badge
                                        variant="outline"
                                        className="shrink-0 tabular-nums"
                                    >
                                        {dailyFeeds.off_today_total} org
                                    </Badge>
                                </div>
                            </CardHeader>
                            <CardContent className="flex-1">
                                {dailyFeeds.off_today.length === 0 ? (
                                    <FeedEmptyState
                                        icon={CheckCircle2}
                                        tone="bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-300"
                                        title="Semua tim hadir hari ini"
                                        description="Tidak ada jadwal cuti atau izin yang aktif hari ini."
                                    />
                                ) : (
                                    <div className="divide-y divide-border/70">
                                        {dailyFeeds.off_today.map((item) => {
                                            const rowInner = (
                                                <>
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <Avatar className="size-8 shrink-0">
                                                            {item.avatar_url && (
                                                                <AvatarImage
                                                                    src={
                                                                        item.avatar_url
                                                                    }
                                                                    alt={
                                                                        item.full_name
                                                                    }
                                                                />
                                                            )}
                                                            <AvatarFallback className="text-[11px] font-medium">
                                                                {initialsOf(
                                                                    item.full_name,
                                                                )}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <div className="min-w-0">
                                                            <div className="truncate font-medium">
                                                                {item.full_name}
                                                            </div>
                                                            <div className="truncate text-xs text-muted-foreground">
                                                                {[
                                                                    item.department_name,
                                                                    item.branch_code,
                                                                ]
                                                                    .filter(
                                                                        Boolean,
                                                                    )
                                                                    .join(' · ') ||
                                                                    '—'}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <Badge
                                                        variant="warning"
                                                        className="shrink-0 text-[11px]"
                                                    >
                                                        {item.leave_type_name}
                                                    </Badge>
                                                </>
                                            );
                                            return canManageEmployees &&
                                                item.public_id ? (
                                                <Link
                                                    key={`${item.public_id}-${item.end_date}`}
                                                    href={`/karyawan/${item.public_id}`}
                                                    className="flex items-center justify-between gap-2.5 py-2.5 text-sm transition-colors hover:text-primary"
                                                >
                                                    {rowInner}
                                                </Link>
                                            ) : (
                                                <div
                                                    key={`${item.public_id ?? item.full_name}-${item.end_date}`}
                                                    className="flex items-center justify-between gap-2.5 py-2.5 text-sm"
                                                >
                                                    {rowInner}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Birthdays & Work Anniversaries */}
                        <Card className="flex h-full flex-col">
                            <CardHeader className="gap-3 pb-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <CardTitle className="flex items-center gap-2 text-base">
                                            <span className="flex size-7 items-center justify-center rounded-lg bg-violet-500/12 text-violet-700 dark:bg-violet-400/18 dark:text-violet-300">
                                                {celebrationTab ===
                                                'birthday' ? (
                                                    <Cake className="size-3.5" />
                                                ) : (
                                                    <Award className="size-3.5" />
                                                )}
                                            </span>
                                            Momen Bulan {dailyFeeds.month_label}
                                        </CardTitle>
                                        <CardDescription className="mt-1">
                                            Ulang tahun & masa kerja tim
                                        </CardDescription>
                                    </div>
                                </div>
                                <div
                                    className="inline-flex self-start rounded-xl border border-border/80 bg-muted/40 p-1"
                                    role="tablist"
                                    aria-label="Momen karyawan bulan ini"
                                >
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={
                                            celebrationTab === 'birthday'
                                        }
                                        onClick={() =>
                                            setCelebrationTab('birthday')
                                        }
                                        className={cn(
                                            'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all',
                                            celebrationTab === 'birthday'
                                                ? 'bg-card text-foreground shadow-xs'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        <Cake className="size-3" />
                                        Ultah ({dailyFeeds.birthdays.length})
                                    </button>
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={
                                            celebrationTab === 'anniversary'
                                        }
                                        onClick={() =>
                                            setCelebrationTab('anniversary')
                                        }
                                        className={cn(
                                            'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all',
                                            celebrationTab === 'anniversary'
                                                ? 'bg-card text-foreground shadow-xs'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        <Award className="size-3" />
                                        Anniv (
                                        {dailyFeeds.anniversaries.length})
                                    </button>
                                </div>
                            </CardHeader>
                            <CardContent className="flex-1">
                                {celebrationTab === 'birthday' ? (
                                    dailyFeeds.birthdays.length === 0 ? (
                                        <FeedEmptyState
                                            icon={Cake}
                                            tone="bg-violet-500/12 text-violet-700 dark:bg-violet-400/18 dark:text-violet-300"
                                            title="Belum ada ulang tahun"
                                            description={`Tidak ada perayaan ulang tahun di bulan ${dailyFeeds.month_label}.`}
                                        />
                                    ) : (
                                        <div className="divide-y divide-border/70">
                                            {dailyFeeds.birthdays.map((b) => (
                                                <div
                                                    key={b.public_id}
                                                    className="flex items-center justify-between gap-2.5 py-2.5 text-sm"
                                                >
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <Avatar className="size-8 shrink-0">
                                                            {b.avatar_url && (
                                                                <AvatarImage
                                                                    src={
                                                                        b.avatar_url
                                                                    }
                                                                    alt={
                                                                        b.full_name
                                                                    }
                                                                />
                                                            )}
                                                            <AvatarFallback className="text-[11px] font-medium">
                                                                {initialsOf(
                                                                    b.full_name,
                                                                )}
                                                            </AvatarFallback>
                                                        </Avatar>
                                                        <div className="min-w-0">
                                                            <div className="truncate font-medium">
                                                                {b.full_name}
                                                            </div>
                                                            <div className="truncate text-xs text-muted-foreground">
                                                                {[
                                                                    b.department_name,
                                                                    b.branch_code,
                                                                ]
                                                                    .filter(
                                                                        Boolean,
                                                                    )
                                                                    .join(' · ') ||
                                                                    '—'}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <Badge
                                                        variant={
                                                            b.is_today
                                                                ? 'success'
                                                                : 'outline'
                                                        }
                                                        className="shrink-0 tabular-nums"
                                                    >
                                                        {b.is_today
                                                            ? 'Hari Ini'
                                                            : b.date_label}
                                                    </Badge>
                                                </div>
                                            ))}
                                        </div>
                                    )
                                ) : dailyFeeds.anniversaries.length === 0 ? (
                                    <FeedEmptyState
                                        icon={Award}
                                        tone="bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300"
                                        title="Belum ada anniversary"
                                        description={`Tidak ada perayaan masa kerja di bulan ${dailyFeeds.month_label}.`}
                                    />
                                ) : (
                                    <div className="divide-y divide-border/70">
                                        {dailyFeeds.anniversaries.map((a) => (
                                            <div
                                                key={a.public_id}
                                                className="flex items-center justify-between gap-2.5 py-2.5 text-sm"
                                            >
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <Avatar className="size-8 shrink-0">
                                                        {a.avatar_url && (
                                                            <AvatarImage
                                                                src={
                                                                    a.avatar_url
                                                                }
                                                                alt={
                                                                    a.full_name
                                                                }
                                                            />
                                                        )}
                                                        <AvatarFallback className="text-[11px] font-medium">
                                                            {initialsOf(
                                                                a.full_name,
                                                            )}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <div className="min-w-0">
                                                        <div className="truncate font-medium">
                                                            {a.full_name}
                                                        </div>
                                                        <div className="truncate text-xs text-muted-foreground">
                                                            {a.years} tahun ·{' '}
                                                            {a.date_label}
                                                        </div>
                                                    </div>
                                                </div>
                                                <Badge
                                                    variant={
                                                        a.is_today
                                                            ? 'success'
                                                            : 'info'
                                                    }
                                                    className="shrink-0 tabular-nums"
                                                >
                                                    {a.is_today
                                                        ? 'Hari Ini'
                                                        : `${a.years} thn`}
                                                </Badge>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Upcoming Holidays (visible to ALL users including pure admins) */}
                        <Card className="flex h-full flex-col md:col-span-2 lg:col-span-1">
                            <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <span className="flex size-7 items-center justify-center rounded-lg bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300">
                                        <Calendar className="size-3.5" />
                                    </span>
                                    Hari Libur Terdekat
                                </CardTitle>
                                <CardDescription className="mt-1">
                                    Jadwal libur nasional & cuti bersama
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="flex-1">
                                {upcomingHolidays.length === 0 ? (
                                    <FeedEmptyState
                                        icon={Calendar}
                                        tone="bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300"
                                        title="Belum ada libur terdekat"
                                        description="Jadwal libur nasional & cuti bersama belum tersedia."
                                    />
                                ) : (
                                    <div className="divide-y divide-border/70">
                                        {upcomingHolidays.map((h) => (
                                            <div
                                                key={h.id}
                                                className="flex items-center justify-between gap-3 py-2.5 text-sm"
                                            >
                                                <div className="min-w-0">
                                                    <div className="truncate font-medium">
                                                        {h.name}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {formatDateId(h.date)}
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
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Beranda', href: '/beranda' }],
};
