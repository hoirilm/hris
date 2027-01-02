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
    X,
    ZoomIn,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { WorkforceCharts } from '@/components/workforce-charts';
import {
    attendanceStatusLabel,
    employmentStatusLabel,
    formatDateId,
    formatDateTimeId,
    formatRupiah,
} from '@/lib/format';
import { cn } from '@/lib/utils';
import { edit as editProfile } from '@/routes/profile';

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
    'employee.archived': 'Karyawan diarsipkan',
    'employee.contract_extended': 'Kontrak diperpanjang',
    'employee.promoted_pkwtt': 'Diangkat tetap (PKWTT)',
    'employee.contract_ended': 'Kontrak diakhiri / offboard',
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
    title,
    description,
    actionHref,
    actionLabel,
}: {
    icon: typeof Calendar;
    title: string;
    description: string;
    actionHref?: string;
    actionLabel?: string;
}) {
    return (
        <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-2 px-4 py-6 text-center">
            <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Icon className="size-4" />
            </span>
            <div className="space-y-0.5">
                <div className="text-sm font-medium text-foreground">
                    {title}
                </div>
                <p className="max-w-[240px] text-xs text-muted-foreground">
                    {description}
                </p>
            </div>
            {actionHref && actionLabel && (
                <Link
                    href={actionHref}
                    className="mt-1 text-xs font-medium text-primary hover:underline"
                >
                    {actionLabel}
                </Link>
            )}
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
    const page = usePage();
    const { auth, companyName } = page.props;
    const hasEmployee = Boolean(auth.user.employee_public_id);
    const canManageEmployees = Boolean(auth.user.permissions?.manage_employees);
    const [celebrationTab, setCelebrationTab] = useState<
        'birthday' | 'anniversary'
    >('birthday');
    const [avatarOpen, setAvatarOpen] = useState(false);
    const [twoFaDismissed, setTwoFaDismissed] = useState<boolean>(() => {
        if (typeof window === 'undefined') return false;
        try {
            return (
                window.sessionStorage.getItem('karyahr_dismiss_2fa_banner') ===
                '1'
            );
        } catch {
            return false;
        }
    });

    const dismissTwoFaBanner = () => {
        setTwoFaDismissed(true);
        if (typeof window !== 'undefined') {
            try {
                window.sessionStorage.setItem(
                    'karyahr_dismiss_2fa_banner',
                    '1',
                );
            } catch {
                // ignore storage errors
            }
        }
    };

    const hasRoleSection = Boolean(
        hrAnalytics || financeAnalytics || statutoryCaps || recentLogs,
    );
    const hasManagementTab = Boolean(managerSummary || hasRoleSection);
    const showTabBar = hasEmployee && hasManagementTab;

    const resolveTabFromUrl = (rawUrl: string): 'pribadi' | 'manajemen' => {
        if (!hasEmployee) return 'manajemen';
        if (!hasManagementTab) return 'pribadi';
        const query = rawUrl.split('?')[1] ?? '';
        const param = new URLSearchParams(query).get('tab');
        if (param === 'manajemen') return 'manajemen';
        if (param === 'pribadi') return 'pribadi';
        return 'pribadi';
    };

    const [activeTab, setActiveTab] = useState<'pribadi' | 'manajemen'>(() =>
        resolveTabFromUrl(page.url),
    );

    // Sync tab when navigating via navbar Mode Switcher (/beranda?tab=...)
    useEffect(() => {
        const query = page.url.split('?')[1] ?? '';
        const param = new URLSearchParams(query).get('tab');
        if (param === 'manajemen' && hasManagementTab) {
            setActiveTab('manajemen');
        } else if (param === 'pribadi' && hasEmployee) {
            setActiveTab('pribadi');
        }
    }, [page.url, hasEmployee, hasManagementTab]);

    const handleTabSelect = (next: string) => {
        const value = next === 'manajemen' ? 'manajemen' : 'pribadi';
        setActiveTab(value);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('tab', value);
            window.history.replaceState({}, '', url.toString());
        }
    };

    const pageSubtitle =
        hrAnalytics && financeAnalytics
            ? `Ringkasan kehadiran, tim, SDM, dan keuangan ${companyName}.`
            : financeAnalytics
              ? `Ringkasan kehadiran, penggajian, reimbursement, dan kasbon ${companyName}.`
              : hrAnalytics
                ? `Ringkasan kehadiran, persetujuan tim, dan SDM ${companyName}.`
                : `Ringkasan kehadiran harian, sisa cuti, dan pengajuan Anda di ${companyName}.`;

    const quickActions = [
        {
            label: 'Cuti & Izin',
            sub: 'Ajukan atau cek saldo',
            href: '/kehadiran?tab=cuti',
            icon: CalendarDays,
        },
        {
            label: 'Lembur',
            sub: 'Catat jam tambahan',
            href: '/kehadiran?tab=lembur',
            icon: Clock4,
        },
        {
            label: 'Reimbursement',
            sub: 'Klaim & pantau status',
            href: '/reimbursement?tab=klaim',
            icon: Receipt,
        },
        {
            label: 'Slip Gaji',
            sub: 'Riwayat & cetak PDF',
            href: '/payroll?tab=slip',
            icon: ReceiptText,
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
                  },
                  {
                      label: 'Cabang Aktif',
                      value: String(hrAnalytics.stats.total_branches),
                      sub: 'Geofence WFO/WFA',
                      href: auth.user.permissions?.manage_settings
                          ? '/pengaturan/cabang'
                          : '/kehadiran',
                      icon: Building2,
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
                  },
                  {
                      label: 'Kasbon Pending',
                      value: String(financeAnalytics.loans_pending_count),
                      sub: `${financeAnalytics.loans_active_count} aktif · ${formatRupiah(financeAnalytics.loans_remaining_total)}`,
                      href: '/payroll?tab=kelola_kasbon',
                      icon: Wallet,
                  },
              ]
            : []),
    ];

    const roleGridCols =
        roleCards.length >= 6
            ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6'
            : roleCards.length === 4
              ? 'grid-cols-2 lg:grid-cols-4'
              : roleCards.length === 3
                ? 'grid-cols-2 sm:grid-cols-3'
                : roleCards.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1';

    const bottomCount =
        (hrAnalytics ? 1 : 0) +
        (statutoryCaps ? 1 : 0) +
        (recentLogs && auth.user.permissions?.view_audit_logs ? 1 : 0);
    const bottomCols =
        bottomCount >= 3
            ? 'md:grid-cols-2 xl:grid-cols-3'
            : bottomCount === 2
              ? 'lg:grid-cols-2'
              : 'grid-cols-1';

    return (
        <>
            <Head title="Beranda" />
            <div className="flex flex-1 flex-col gap-6">
                {/* Clean Deel-style Page Header (no gradient, no blurred decoration, max 1 Primary CTA) */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex items-center gap-4">
                        <button
                            type="button"
                            onClick={() => setAvatarOpen(true)}
                            aria-label={`Perbesar foto profil ${auth.user.name}`}
                            title="Klik untuk memperbesar foto profil"
                            className="group relative shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
                        >
                            <Avatar className="size-16 overflow-hidden rounded-full border border-border transition-colors group-hover:border-primary/60 sm:size-[72px]">
                                <AvatarImage
                                    src={auth.user.avatar ?? undefined}
                                    alt={auth.user.name}
                                    className="object-cover"
                                />
                                <AvatarFallback className="bg-muted text-lg font-semibold text-foreground">
                                    {initialsOf(auth.user.name)}
                                </AvatarFallback>
                            </Avatar>
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-slate-900/45 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                            >
                                <ZoomIn className="size-5" />
                            </span>
                        </button>
                        <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
                                <span>{todayLabel}</span>
                                {auth.user.roles?.map((r) => (
                                    <Badge key={r.slug} variant="secondary">
                                        {r.name}
                                    </Badge>
                                ))}
                            </div>
                            <h1 className="truncate text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                                {greeting}, {auth.user.name}
                            </h1>
                            <p className="text-sm text-muted-foreground">
                                {pageSubtitle}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {financeAnalytics ? (
                            <>
                                {canManageEmployees && (
                                    <Button asChild size="sm" variant="outline">
                                        <Link href="/karyawan/tambah">
                                            <UserPlus className="size-4" />
                                            Tambah Karyawan
                                        </Link>
                                    </Button>
                                )}
                                <Button asChild size="sm">
                                    <Link href="/payroll?tab=proses">
                                        <Calculator className="size-4" />
                                        Proses Payroll
                                    </Link>
                                </Button>
                            </>
                        ) : canManageEmployees ? (
                            <Button asChild size="sm">
                                <Link href="/karyawan/tambah">
                                    <UserPlus className="size-4" />
                                    Tambah Karyawan
                                </Link>
                            </Button>
                        ) : hasEmployee ? (
                            <Button asChild size="sm">
                                <Link href="/kehadiran?tab=cuti">
                                    <CalendarDays className="size-4" />
                                    Ajukan Cuti
                                </Link>
                            </Button>
                        ) : null}
                    </div>
                </div>

                {/* Neutral 2FA Security Strip (dismissable per session) */}
                {auth.user.needs_2fa_warning && !twoFaDismissed && (
                    <div className="flex flex-col gap-3 rounded-lg border border-border border-l-4 border-l-amber-500 bg-card px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-2.5">
                            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                            <div className="text-muted-foreground">
                                <span className="font-medium text-foreground">
                                    Amankan akses data karyawan & payroll.
                                </span>{' '}
                                Autentikasi dua faktor (2FA) belum aktif pada
                                akun ini.
                            </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                            <Button asChild size="sm" variant="outline">
                                <Link href="/settings/security">Atur 2FA</Link>
                            </Button>
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                onClick={dismissTwoFaBanner}
                                aria-label="Tutup pengingat 2FA untuk sesi ini"
                                title="Ingatkan nanti"
                                className="size-8 text-muted-foreground hover:text-foreground"
                            >
                                <X className="size-4" />
                            </Button>
                        </div>
                    </div>
                )}

                {/* Underline Context Tabs (shown only for combined roles) */}
                {showTabBar && (
                    <GroupedTabBar
                        groups={dashboardTabGroups}
                        activeTab={activeTab}
                        onSelect={handleTabSelect}
                        ariaLabel="Tampilan Beranda"
                    />
                )}

                {/* TAB 1: Pribadi Saya */}
                {activeTab === 'pribadi' && hasEmployee && (
                    <div className="space-y-6">
                        <div className="grid gap-4 lg:grid-cols-2">
                            {/* Attendance Card */}
                            <Card className="py-4">
                                <CardContent className="flex h-full flex-col justify-between gap-4 sm:flex-row sm:items-center">
                                    <div className="space-y-3">
                                        <div className="flex items-center gap-2.5">
                                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                                <Clock className="size-4" />
                                            </span>
                                            <div>
                                                <div className="text-sm font-semibold text-foreground">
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
                                                                {myToday.work_mode.toUpperCase()}
                                                            </span>
                                                        </span>
                                                    ) : (
                                                        'Belum ada catatan absensi'
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-4 text-sm tabular-nums">
                                            <div className="flex items-center gap-1.5">
                                                <LogIn className="size-4 text-muted-foreground" />
                                                <span className="text-xs text-muted-foreground">
                                                    Masuk
                                                </span>
                                                <span className="font-semibold text-foreground">
                                                    {myToday?.clock_in_at ??
                                                        '--:--'}
                                                </span>
                                            </div>
                                            <div className="h-4 w-px bg-border" />
                                            <div className="flex items-center gap-1.5">
                                                <LogOut className="size-4 text-muted-foreground" />
                                                <span className="text-xs text-muted-foreground">
                                                    Pulang
                                                </span>
                                                <span className="font-semibold text-foreground">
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
                                                  : 'Riwayat'}
                                            <ArrowRight className="size-4" />
                                        </Link>
                                    </Button>
                                </CardContent>
                            </Card>

                            {/* Quick Actions Card (flat hover items, zero nested borders) */}
                            <Card className="py-4">
                                <CardContent className="grid grid-cols-2 gap-1 px-3">
                                    {quickActions.map((act) => {
                                        const Icon = act.icon;
                                        return (
                                            <Link
                                                key={act.href}
                                                href={act.href}
                                                className="flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-muted"
                                            >
                                                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                                                    <Icon className="size-4" />
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="truncate text-xs font-semibold text-foreground">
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
                            <section className="space-y-3">
                                <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                    Ringkasan Pribadi
                                </h2>

                                <div className="grid gap-4 lg:grid-cols-12">
                                    <div className="grid grid-cols-2 gap-3 lg:col-span-5 lg:grid-cols-1">
                                        <Link
                                            href="/kehadiran?tab=cuti"
                                            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5 transition-colors hover:bg-muted/40"
                                        >
                                            <div className="min-w-0 space-y-0.5">
                                                <div className="text-xs font-medium text-muted-foreground">
                                                    Sisa Cuti Tahunan
                                                </div>
                                                <div className="text-2xl font-semibold tracking-tight tabular-nums">
                                                    {ess.annual_leave_remaining ??
                                                        0}{' '}
                                                    <span className="text-xs font-normal text-muted-foreground">
                                                        hari
                                                    </span>
                                                </div>
                                            </div>
                                            <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
                                        </Link>

                                        <Link
                                            href="/kehadiran"
                                            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5 transition-colors hover:bg-muted/40"
                                        >
                                            <div className="min-w-0 space-y-0.5">
                                                <div className="text-xs font-medium text-muted-foreground">
                                                    Kehadiran Bulan Ini
                                                </div>
                                                <div className="text-2xl font-semibold tracking-tight tabular-nums">
                                                    {ess.month_attended}{' '}
                                                    <span className="text-xs font-normal text-muted-foreground">
                                                        hari
                                                    </span>
                                                </div>
                                                <p className="truncate text-[11px] text-muted-foreground">
                                                    {`${ess.month_wfa} WFA · ${ess.month_late} terlambat`}
                                                </p>
                                            </div>
                                            <Clock className="size-4 shrink-0 text-muted-foreground" />
                                        </Link>

                                        <Link
                                            href={
                                                ess.latest_payslip
                                                    ? `/payroll/slip/${ess.latest_payslip.public_id}`
                                                    : '/payroll?tab=slip'
                                            }
                                            className="col-span-2 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5 transition-colors hover:bg-muted/40 lg:col-span-1"
                                        >
                                            <div className="min-w-0 space-y-0.5">
                                                <div className="text-xs font-medium text-muted-foreground">
                                                    Slip Gaji Terakhir
                                                </div>
                                                <div className="truncate text-xl font-semibold tracking-tight tabular-nums">
                                                    {ess.latest_payslip
                                                        ?.period_key ??
                                                        'Belum ada'}
                                                </div>
                                                <p className="truncate text-[11px] text-muted-foreground">
                                                    {ess.latest_payslip
                                                        ? `Bayar ${formatDateId(ess.latest_payslip.pay_date)}`
                                                        : 'Muncul setelah finalisasi'}
                                                </p>
                                            </div>
                                            <ReceiptText className="size-4 shrink-0 text-muted-foreground" />
                                        </Link>
                                    </div>

                                    <Card className="flex h-full flex-col gap-2 py-4 lg:col-span-7">
                                        <CardHeader className="px-5 pb-2">
                                            <CardTitle className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                                                <span>
                                                    Pengajuan Terbaru Saya
                                                </span>
                                                {ess.my_pending_count > 0 ? (
                                                    <Link
                                                        href={
                                                            ess.my_pending_href
                                                        }
                                                    >
                                                        <Badge variant="warning">
                                                            {`${ess.my_pending_count} berjalan${
                                                                ess
                                                                    .my_pending_breakdown
                                                                    .length > 0
                                                                    ? ` · ${ess.my_pending_breakdown.join(', ')}`
                                                                    : ''
                                                            }`}
                                                        </Badge>
                                                    </Link>
                                                ) : (
                                                    <Badge variant="secondary">
                                                        Semua selesai
                                                    </Badge>
                                                )}
                                            </CardTitle>
                                            <CardDescription className="text-xs">
                                                Status cuti, lembur,
                                                reimbursement & kasbon Anda
                                            </CardDescription>
                                        </CardHeader>
                                        <CardContent className="flex-1 px-5">
                                            {ess.recent_requests.length ===
                                            0 ? (
                                                <FeedEmptyState
                                                    icon={CheckCircle2}
                                                    title="Belum ada pengajuan"
                                                    description="Riwayat cuti, lembur, klaim, dan kasbon akan tampil di sini."
                                                    actionHref="/kehadiran?tab=cuti"
                                                    actionLabel="Ajukan cuti atau izin"
                                                />
                                            ) : (
                                                <div className="divide-y divide-border">
                                                    {ess.recent_requests.map(
                                                        (req) => (
                                                            <Link
                                                                key={req.key}
                                                                href={req.href}
                                                                className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 text-sm transition-colors hover:bg-muted/50"
                                                            >
                                                                <div className="min-w-0">
                                                                    <div className="truncate font-medium text-foreground">
                                                                        {`${req.type} · ${req.title}`}
                                                                    </div>
                                                                    <div className="text-xs text-muted-foreground tabular-nums">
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
                                                                        req
                                                                            .status
                                                                    ] ??
                                                                        req.status}
                                                                </Badge>
                                                            </Link>
                                                        ),
                                                    )}
                                                </div>
                                            )}
                                        </CardContent>
                                    </Card>
                                </div>
                            </section>
                        )}
                    </div>
                )}

                {/* TAB 2: Tim & Manajemen */}
                {activeTab === 'manajemen' && hasManagementTab && (
                    <div className="space-y-6">
                        {!hasRoleSection && managerSummary && (
                            <Card className="py-4">
                                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2.5">
                                            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                                                <CheckSquare className="size-4" />
                                            </span>
                                            <div>
                                                <div className="text-sm font-semibold">
                                                    Antrean Persetujuan Tim
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    Tindak lanjut cuti, lembur &
                                                    reimbursement tim Anda
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {managerSummary.breakdown.length >
                                            0 ? (
                                                managerSummary.breakdown.map(
                                                    (b) => (
                                                        <Link
                                                            key={b.key}
                                                            href={b.href}
                                                        >
                                                            <Badge variant="warning">
                                                                {`${b.count} ${b.label}`}
                                                            </Badge>
                                                        </Link>
                                                    ),
                                                )
                                            ) : (
                                                <Badge variant="secondary">
                                                    Semua beres
                                                </Badge>
                                            )}
                                        </div>
                                    </div>

                                    <Button
                                        asChild
                                        size="sm"
                                        className="shrink-0"
                                    >
                                        <Link
                                            href={managerSummary.primary_href}
                                        >
                                            Buka Antrean
                                            <ArrowRight className="size-4" />
                                        </Link>
                                    </Button>
                                </CardContent>
                            </Card>
                        )}

                        {hasRoleSection && (
                            <section className="space-y-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                                            Ringkasan Sesuai Peran
                                        </h2>
                                    </div>
                                    {hrAnalytics &&
                                        hrAnalytics.stats.missing_pin > 0 && (
                                            <Link href="/karyawan?missing_pin=1">
                                                <Badge variant="warning">
                                                    <Fingerprint className="size-3" />
                                                    {`${hrAnalytics.stats.missing_pin} belum ada PIN mesin`}
                                                </Badge>
                                            </Link>
                                        )}
                                </div>

                                {roleCards.length > 0 && (
                                    <div
                                        className={cn(
                                            'grid gap-3',
                                            roleGridCols,
                                        )}
                                    >
                                        {roleCards.map((item) => {
                                            const Icon = item.icon;
                                            return (
                                                <Link
                                                    key={item.label}
                                                    href={item.href}
                                                    className="flex h-full flex-col justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-3 transition-colors hover:bg-muted/40"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="truncate text-xs font-medium text-muted-foreground">
                                                            {item.label}
                                                        </span>
                                                        <Icon className="size-4 shrink-0 text-muted-foreground" />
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
                                                </Link>
                                            );
                                        })}
                                    </div>
                                )}

                                {hrAnalytics && (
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
                                )}

                                {bottomCount > 0 && (
                                    <div
                                        className={cn('grid gap-4', bottomCols)}
                                    >
                                        {hrAnalytics && (
                                            <Card className="flex h-full flex-col gap-2 py-4">
                                                <CardHeader className="flex flex-row items-start justify-between gap-2 px-5 pb-2">
                                                    <div className="min-w-0">
                                                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                                            <AlertTriangle className="size-4 shrink-0 text-muted-foreground" />
                                                            Kontrak & Probation
                                                        </CardTitle>
                                                        <CardDescription className="text-xs">
                                                            {hrAnalytics.stats
                                                                .expiring_contracts >
                                                            0
                                                                ? `≤ 60 hari · ${[
                                                                      hrAnalytics
                                                                          .stats
                                                                          .pkwt_expiring_count >
                                                                      0
                                                                          ? `${hrAnalytics.stats.pkwt_expiring_count} PKWT`
                                                                          : null,
                                                                      hrAnalytics
                                                                          .stats
                                                                          .probation_expiring_count >
                                                                      0
                                                                          ? `${hrAnalytics.stats.probation_expiring_count} prob`
                                                                          : null,
                                                                      hrAnalytics
                                                                          .stats
                                                                          .intern_expiring_count >
                                                                      0
                                                                          ? `${hrAnalytics.stats.intern_expiring_count} magang`
                                                                          : null,
                                                                  ]
                                                                      .filter(
                                                                          Boolean,
                                                                      )
                                                                      .join(
                                                                          ' · ',
                                                                      )}`
                                                                : 'Batas 60 hari ke depan'}
                                                        </CardDescription>
                                                    </div>
                                                    <Button
                                                        asChild
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-8 shrink-0 text-xs"
                                                    >
                                                        <Link href="/karyawan?expiring=60">
                                                            Semua
                                                            <ArrowRight className="size-3.5" />
                                                        </Link>
                                                    </Button>
                                                </CardHeader>
                                                <CardContent className="flex-1 px-5">
                                                    {hrAnalytics.expiring_list
                                                        .length === 0 ? (
                                                        <FeedEmptyState
                                                            icon={ShieldCheck}
                                                            title="Semua kontrak aman"
                                                            description="Tidak ada kontrak atau probation berakhir dalam 60 hari."
                                                        />
                                                    ) : (
                                                        <div className="divide-y divide-border">
                                                            {hrAnalytics.expiring_list.map(
                                                                (emp) => (
                                                                    <Link
                                                                        key={
                                                                            emp.public_id
                                                                        }
                                                                        href={`/karyawan/${emp.public_id}`}
                                                                        className="-mx-2 flex items-center justify-between gap-2.5 rounded-md px-2 py-2 text-sm transition-colors hover:bg-muted/50"
                                                                    >
                                                                        <div className="flex min-w-0 items-center gap-2.5">
                                                                            <Avatar className="size-7 shrink-0">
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
                                                                                <AvatarFallback className="text-[10px] font-medium">
                                                                                    {initialsOf(
                                                                                        emp.full_name,
                                                                                    )}
                                                                                </AvatarFallback>
                                                                            </Avatar>
                                                                            <div className="min-w-0">
                                                                                <div className="truncate font-medium text-foreground">
                                                                                    {
                                                                                        emp.full_name
                                                                                    }
                                                                                </div>
                                                                                <div className="truncate text-[11px] text-muted-foreground tabular-nums">
                                                                                    {`${employmentStatusLabel[emp.employment_status] ?? emp.employment_status} · ${formatDateId(emp.contract_end_date)}`}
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
                                                                            className="shrink-0 tabular-nums"
                                                                        >
                                                                            {emp.days_left ===
                                                                            0
                                                                                ? 'Hari ini'
                                                                                : `${emp.days_left} hr`}
                                                                        </Badge>
                                                                    </Link>
                                                                ),
                                                            )}
                                                        </div>
                                                    )}
                                                </CardContent>
                                            </Card>
                                        )}

                                        {statutoryCaps && (
                                            <Card className="flex h-full flex-col gap-2 py-4">
                                                <CardHeader className="px-5 pb-2">
                                                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                                        <ShieldCheck className="size-4 shrink-0 text-muted-foreground" />
                                                        {`Regulasi Aktif (${statutoryCaps.effective_year})`}
                                                    </CardTitle>
                                                    <CardDescription className="text-xs">
                                                        Tarif dinamis BPJS aktif
                                                    </CardDescription>
                                                </CardHeader>
                                                <CardContent
                                                    className={cn(
                                                        'grid flex-1 content-start gap-2.5 px-5 text-sm',
                                                        bottomCount === 1 &&
                                                            'sm:grid-cols-2',
                                                    )}
                                                >
                                                    <div className="rounded-lg bg-muted/50 p-3.5">
                                                        <div className="text-xs font-medium text-muted-foreground">
                                                            Plafon BPJS
                                                            Kesehatan
                                                        </div>
                                                        <div className="mt-1 text-lg font-semibold tracking-tight tabular-nums">
                                                            {formatRupiah(
                                                                statutoryCaps.bpjs_kes_cap,
                                                            )}
                                                        </div>
                                                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                                                            {`${formatPct(statutoryCaps.bpjs_kes_company_rate)} perusahaan · ${formatPct(statutoryCaps.bpjs_kes_employee_rate)} karyawan`}
                                                        </div>
                                                    </div>
                                                    <div className="rounded-lg bg-muted/50 p-3.5">
                                                        <div className="text-xs font-medium text-muted-foreground">
                                                            {`Plafon BPJS JP (${statutoryCaps.bpjs_jp_ref ?? statutoryCaps.effective_year})`}
                                                        </div>
                                                        <div className="mt-1 text-lg font-semibold tracking-tight tabular-nums">
                                                            {formatRupiah(
                                                                statutoryCaps.bpjs_jp_cap,
                                                            )}
                                                        </div>
                                                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                                                            {`${formatPct(statutoryCaps.bpjs_jp_company_rate)} perusahaan · ${formatPct(statutoryCaps.bpjs_jp_employee_rate)} karyawan`}
                                                        </div>
                                                    </div>
                                                </CardContent>
                                            </Card>
                                        )}

                                        {recentLogs &&
                                            auth.user.permissions
                                                ?.view_audit_logs && (
                                                <Card className="flex h-full flex-col gap-2 py-4 md:col-span-2 xl:col-span-1">
                                                    <CardHeader className="flex flex-row items-start justify-between gap-2 px-5 pb-2">
                                                        <div>
                                                            <CardTitle className="text-sm font-semibold">
                                                                Aktivitas Sistem
                                                            </CardTitle>
                                                            <CardDescription className="text-xs">
                                                                Jejak audit
                                                                append-only
                                                            </CardDescription>
                                                        </div>
                                                        <Button
                                                            asChild
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-8 shrink-0 text-xs"
                                                        >
                                                            <Link href="/pengaturan/audit-log">
                                                                Semua
                                                                <ArrowRight className="size-3.5" />
                                                            </Link>
                                                        </Button>
                                                    </CardHeader>
                                                    <CardContent className="flex-1 px-5">
                                                        {recentLogs.length ===
                                                        0 ? (
                                                            <FeedEmptyState
                                                                icon={
                                                                    ShieldCheck
                                                                }
                                                                title="Belum ada aktivitas"
                                                                description="Jejak audit sistem akan muncul di sini."
                                                            />
                                                        ) : (
                                                            <div className="divide-y divide-border">
                                                                {recentLogs.map(
                                                                    (log) => (
                                                                        <Link
                                                                            key={
                                                                                log.id
                                                                            }
                                                                            href={`/pengaturan/audit-log?q=${encodeURIComponent(log.action)}`}
                                                                            className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2 text-xs transition-colors hover:bg-muted/50"
                                                                        >
                                                                            <div className="min-w-0">
                                                                                <div className="truncate font-medium text-foreground">
                                                                                    {auditActionLabel[
                                                                                        log
                                                                                            .action
                                                                                    ] ??
                                                                                        log.action}
                                                                                </div>
                                                                                <div className="truncate text-[11px] text-muted-foreground">
                                                                                    {`${log.actor_name}${log.entity_type ? ` · ${log.entity_type}` : ''}`}
                                                                                </div>
                                                                            </div>
                                                                            <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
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

                {/* Daily Feeds & Holidays (in Pribadi Saya, or pure admin without employee record) */}
                {((activeTab === 'pribadi' && hasEmployee) ||
                    (activeTab === 'manajemen' && !hasEmployee)) && (
                    <section className="space-y-3">
                        <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                            Info & Aktivitas Harian
                        </h2>
                        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                            {/* Who's Off Today */}
                            <Card className="flex h-full flex-col gap-2 py-4">
                                <CardHeader className="flex flex-row items-start justify-between gap-2 px-5 pb-2">
                                    <div>
                                        <CardTitle className="text-sm font-semibold">
                                            Yang Cuti Hari Ini
                                        </CardTitle>
                                        <CardDescription className="text-xs">
                                            Karyawan yang sedang izin atau cuti
                                        </CardDescription>
                                    </div>
                                    <Badge
                                        variant="secondary"
                                        className="shrink-0 tabular-nums"
                                    >
                                        {`${dailyFeeds.off_today_total} org`}
                                    </Badge>
                                </CardHeader>
                                <CardContent className="flex-1 px-5">
                                    {dailyFeeds.off_today.length === 0 ? (
                                        <FeedEmptyState
                                            icon={CheckCircle2}
                                            title="Semua tim hadir hari ini"
                                            description="Tidak ada jadwal cuti atau izin yang aktif hari ini."
                                        />
                                    ) : (
                                        <div className="divide-y divide-border">
                                            {dailyFeeds.off_today.map(
                                                (item) => {
                                                    const inner = (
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
                                                                    <div className="truncate font-medium text-foreground">
                                                                        {
                                                                            item.full_name
                                                                        }
                                                                    </div>
                                                                    <div className="truncate text-xs text-muted-foreground">
                                                                        {[
                                                                            item.department_name,
                                                                            item.branch_code,
                                                                        ]
                                                                            .filter(
                                                                                Boolean,
                                                                            )
                                                                            .join(
                                                                                ' · ',
                                                                            ) ||
                                                                            '—'}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <Badge
                                                                variant="warning"
                                                                className="shrink-0 text-[11px]"
                                                            >
                                                                {
                                                                    item.leave_type_name
                                                                }
                                                            </Badge>
                                                        </>
                                                    );
                                                    return canManageEmployees &&
                                                        item.public_id ? (
                                                        <Link
                                                            key={`${item.public_id}-${item.end_date}`}
                                                            href={`/karyawan/${item.public_id}`}
                                                            className="-mx-2 flex items-center justify-between gap-2.5 rounded-md px-2 py-2.5 text-sm transition-colors hover:bg-muted/50"
                                                        >
                                                            {inner}
                                                        </Link>
                                                    ) : (
                                                        <div
                                                            key={`${item.public_id ?? item.full_name}-${item.end_date}`}
                                                            className="flex items-center justify-between gap-2.5 py-2.5 text-sm"
                                                        >
                                                            {inner}
                                                        </div>
                                                    );
                                                },
                                            )}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>

                            {/* Birthdays & Work Anniversaries */}
                            <Card className="flex h-full flex-col gap-2 py-4">
                                <CardHeader className="gap-2 px-5 pb-0">
                                    <div>
                                        <CardTitle className="text-sm font-semibold">
                                            {`Momen Bulan ${dailyFeeds.month_label}`}
                                        </CardTitle>
                                        <CardDescription className="text-xs">
                                            Ulang tahun & masa kerja tim
                                        </CardDescription>
                                    </div>
                                    <div
                                        className="flex items-center gap-4 border-b border-border"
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
                                                '-mb-px inline-flex items-center gap-1.5 border-b-2 py-1.5 text-xs font-medium transition-colors',
                                                celebrationTab === 'birthday'
                                                    ? 'border-primary text-foreground'
                                                    : 'border-transparent text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            <Cake className="size-3.5" />
                                            {`Ultah (${dailyFeeds.birthdays.length})`}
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
                                                '-mb-px inline-flex items-center gap-1.5 border-b-2 py-1.5 text-xs font-medium transition-colors',
                                                celebrationTab === 'anniversary'
                                                    ? 'border-primary text-foreground'
                                                    : 'border-transparent text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            <Award className="size-3.5" />
                                            {`Anniv (${dailyFeeds.anniversaries.length})`}
                                        </button>
                                    </div>
                                </CardHeader>
                                <CardContent className="flex-1 px-5 pt-2">
                                    {celebrationTab === 'birthday' ? (
                                        dailyFeeds.birthdays.length === 0 ? (
                                            <FeedEmptyState
                                                icon={Cake}
                                                title="Belum ada ulang tahun"
                                                description={`Tidak ada perayaan di bulan ${dailyFeeds.month_label}.`}
                                            />
                                        ) : (
                                            <div className="divide-y divide-border">
                                                {dailyFeeds.birthdays.map(
                                                    (b) => (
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
                                                                    <div className="truncate font-medium text-foreground">
                                                                        {
                                                                            b.full_name
                                                                        }
                                                                    </div>
                                                                    <div className="truncate text-xs text-muted-foreground">
                                                                        {[
                                                                            b.department_name,
                                                                            b.branch_code,
                                                                        ]
                                                                            .filter(
                                                                                Boolean,
                                                                            )
                                                                            .join(
                                                                                ' · ',
                                                                            ) ||
                                                                            '—'}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <Badge
                                                                variant={
                                                                    b.is_today
                                                                        ? 'success'
                                                                        : 'secondary'
                                                                }
                                                                className="shrink-0 tabular-nums"
                                                            >
                                                                {b.is_today
                                                                    ? 'Hari Ini'
                                                                    : b.date_label}
                                                            </Badge>
                                                        </div>
                                                    ),
                                                )}
                                            </div>
                                        )
                                    ) : dailyFeeds.anniversaries.length ===
                                      0 ? (
                                        <FeedEmptyState
                                            icon={Award}
                                            title="Belum ada anniversary"
                                            description={`Tidak ada perayaan masa kerja di bulan ${dailyFeeds.month_label}.`}
                                        />
                                    ) : (
                                        <div className="divide-y divide-border">
                                            {dailyFeeds.anniversaries.map(
                                                (a) => (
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
                                                                <div className="truncate font-medium text-foreground">
                                                                    {
                                                                        a.full_name
                                                                    }
                                                                </div>
                                                                <div className="truncate text-xs text-muted-foreground tabular-nums">
                                                                    {`${a.years} tahun · ${a.date_label}`}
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
                                                ),
                                            )}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>

                            {/* Upcoming Holidays */}
                            <Card className="flex h-full flex-col gap-2 py-4 md:col-span-2 lg:col-span-1">
                                <CardHeader className="px-5 pb-2">
                                    <CardTitle className="text-sm font-semibold">
                                        Hari Libur Terdekat
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Jadwal libur nasional & cuti bersama
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="flex-1 px-5">
                                    {upcomingHolidays.length === 0 ? (
                                        <FeedEmptyState
                                            icon={Calendar}
                                            title="Belum ada libur terdekat"
                                            description="Jadwal libur nasional & cuti bersama belum tersedia."
                                        />
                                    ) : (
                                        <div className="divide-y divide-border">
                                            {upcomingHolidays.map((h) => (
                                                <div
                                                    key={h.id}
                                                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                                                >
                                                    <div className="min-w-0">
                                                        <div className="truncate font-medium text-foreground">
                                                            {h.name}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground tabular-nums">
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
            </div>

            <Dialog open={avatarOpen} onOpenChange={setAvatarOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-base">
                            {auth.user.name}
                        </DialogTitle>
                        <DialogDescription>
                            {auth.user.roles?.length
                                ? auth.user.roles.map((r) => r.name).join(', ')
                                : auth.user.email}
                            {auth.user.roles?.length && auth.user.email
                                ? ` · ${auth.user.email}`
                                : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex items-center justify-center rounded-xl border border-border bg-muted/30 p-4">
                        {auth.user.avatar ? (
                            <img
                                src={auth.user.avatar}
                                alt={`Foto profil ${auth.user.name}`}
                                className="max-h-[65vh] w-full rounded-lg object-contain"
                            />
                        ) : (
                            <div className="flex flex-col items-center gap-3 py-8 text-center">
                                <Avatar className="size-28 rounded-full ring-2 ring-border">
                                    <AvatarFallback className="bg-muted text-3xl font-semibold text-foreground">
                                        {initialsOf(auth.user.name)}
                                    </AvatarFallback>
                                </Avatar>
                                <p className="text-xs text-muted-foreground">
                                    Anda belum mengunggah foto profil.
                                </p>
                            </div>
                        )}
                    </div>
                    <DialogFooter className="gap-2 sm:justify-between">
                        <Button variant="outline" size="sm" asChild>
                            <Link
                                href={editProfile()}
                                prefetch
                                onClick={() => setAvatarOpen(false)}
                            >
                                Ubah Foto Profil
                            </Link>
                        </Button>
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setAvatarOpen(false)}
                        >
                            Tutup
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Beranda', href: '/beranda' }],
};
