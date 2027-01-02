import { useForm, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Banknote,
    CalendarClock,
    Check,
    CheckCircle2,
    Clock,
    FastForward,
    Info,
    Search,
    Wallet,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
import {
    employmentStatusLabel,
    formatDateId,
    formatDateTimeId,
    formatPeriodId,
    formatRupiah,
} from '@/lib/format';

export type LoanInstallmentRow = {
    id: number;
    sequence_no: number;
    period_key: string;
    amount: number;
    status: string;
    paid_at?: string | null;
};

export type LoanRow = {
    id: number;
    loan_type: 'kasbon' | 'loan';
    principal_amount: number;
    tenor_months: number;
    installment_amount: number;
    remaining_amount: number;
    paid_amount: number;
    start_period: string;
    end_period: string;
    reason: string;
    status: string;
    created_at: string | null;
    approver_name: string | null;
    approved_at: string | null;
    paid_installments_count: number;
    employee?: {
        public_id: string;
        nip: string;
        full_name: string;
        branch_code: string | null;
        branch_name: string | null;
        department_name: string | null;
        job_position_name: string | null;
        employment_status: string | null;
        contract_end_date: string | null;
    };
    finance_check?: {
        base_salary: number | null;
        other_active_loans_count: number;
        other_active_remaining: number;
        total_monthly_installment: number;
        installment_ratio_pct: number | null;
        is_high_ratio: boolean;
        max_ratio_pct?: number;
        exceeds_contract: boolean;
    };
    installments: LoanInstallmentRow[];
};

export type LoanStats = {
    pending_count: number;
    pending_amount: number;
    active_count: number;
    active_remaining: number;
    disbursed_amount: number;
    paid_off_count: number;
    paid_off_amount: number;
};

export const loanStatusLabel: Record<string, string> = {
    pending: 'Menunggu',
    active: 'Aktif',
    paid_off: 'Lunas',
    rejected: 'Ditolak',
    cancelled: 'Dibatalkan',
};

export const loanTypeLabel: Record<string, string> = {
    kasbon: 'Kasbon',
    loan: 'Pinjaman',
};

export const installmentStatusLabel: Record<string, string> = {
    scheduled: 'Terjadwal',
    deducted: 'Terpotong Payroll',
    paid: 'Lunas',
    skipped: 'Dilewati',
};

export const loanStatusVariant = (
    status: string,
): 'success' | 'warning' | 'info' | 'destructive' | 'outline' => {
    switch (status) {
        case 'paid_off':
            return 'success';
        case 'active':
            return 'info';
        case 'pending':
            return 'warning';
        case 'rejected':
            return 'destructive';
        default:
            return 'outline';
    }
};

const installmentStatusVariant = (
    status: string,
): 'success' | 'info' | 'warning' | 'outline' => {
    switch (status) {
        case 'paid':
        case 'deducted':
            return 'success';
        case 'scheduled':
            return 'info';
        case 'skipped':
            return 'warning';
        default:
            return 'outline';
    }
};

function buildSimulatedSchedule(loan: LoanRow): LoanInstallmentRow[] {
    const [year, month] = loan.start_period.split('-').map(Number);
    if (!year || !month) return [];

    const rows: LoanInstallmentRow[] = [];
    let remaining = loan.principal_amount;
    for (let seq = 1; seq <= loan.tenor_months; seq++) {
        const amt =
            seq === loan.tenor_months
                ? remaining
                : Math.min(loan.installment_amount, remaining);
        remaining -= amt;
        if (amt <= 0) break;

        const d = new Date(year, month - 1 + (seq - 1), 1);
        const periodKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        rows.push({
            id: -seq,
            sequence_no: seq,
            period_key: periodKey,
            amount: amt,
            status: 'scheduled',
        });
    }
    return rows;
}

export function LoanManagementPanel({
    loans,
    stats,
}: {
    loans: LoanRow[];
    stats: LoanStats | null;
}) {
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [typeFilter, setTypeFilter] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [detailLoan, setDetailLoan] = useState<LoanRow | null>(null);
    const [actionTarget, setActionTarget] = useState<{
        loan: LoanRow;
        action: 'approve' | 'reject';
    } | null>(null);
    const [skipTarget, setSkipTarget] = useState<LoanInstallmentRow | null>(
        null,
    );
    const [payoffLoan, setPayoffLoan] = useState<LoanRow | null>(null);
    const [processing, setProcessing] = useState(false);
    const [rejectReason, setRejectReason] = useState('');

    const skipForm = useForm({ reason: '' });
    const payoffForm = useForm({ note: '' });

    const submitSkipInstallment = (e: React.FormEvent) => {
        e.preventDefault();
        if (!skipTarget) return;
        skipForm.post(`/payroll/cicilan/${skipTarget.id}/tunda`, {
            preserveScroll: true,
            onSuccess: () => {
                setSkipTarget(null);
                setDetailLoan(null);
                skipForm.reset();
            },
        });
    };

    const submitEarlyPayoff = (e: React.FormEvent) => {
        e.preventDefault();
        if (!payoffLoan) return;
        payoffForm.post(`/payroll/kasbon/${payoffLoan.id}/lunas-dini`, {
            preserveScroll: true,
            onSuccess: () => {
                setPayoffLoan(null);
                setDetailLoan(null);
                payoffForm.reset();
            },
        });
    };

    const filteredLoans = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return loans.filter((l) => {
            if (statusFilter !== 'all' && l.status !== statusFilter) {
                return false;
            }
            if (typeFilter !== 'all' && l.loan_type !== typeFilter) {
                return false;
            }
            if (q !== '') {
                const hay = [
                    l.employee?.full_name ?? '',
                    l.employee?.nip ?? '',
                    l.employee?.branch_code ?? '',
                    l.employee?.department_name ?? '',
                    l.reason,
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [loans, statusFilter, typeFilter, searchQuery]);

    const handleConfirmAction = () => {
        if (!actionTarget) return;
        setProcessing(true);
        const url =
            actionTarget.action === 'approve'
                ? `/payroll/kasbon/${actionTarget.loan.id}/setujui`
                : `/payroll/kasbon/${actionTarget.loan.id}/tolak`;

        router.post(
            url,
            actionTarget.action === 'reject' && rejectReason.trim()
                ? { reason: rejectReason.trim() }
                : {},
            {
                preserveScroll: true,
                onSuccess: () => {
                    if (detailLoan?.id === actionTarget.loan.id) {
                        setDetailLoan(null);
                    }
                    setRejectReason('');
                },
                onFinish: () => {
                    setProcessing(false);
                    setActionTarget(null);
                },
            },
        );
    };

    const effectiveStats: LoanStats = stats ?? {
        pending_count: loans.filter((l) => l.status === 'pending').length,
        pending_amount: loans
            .filter((l) => l.status === 'pending')
            .reduce((sum, l) => sum + l.principal_amount, 0),
        active_count: loans.filter((l) => l.status === 'active').length,
        active_remaining: loans
            .filter((l) => l.status === 'active')
            .reduce((sum, l) => sum + l.remaining_amount, 0),
        disbursed_amount: loans
            .filter((l) => ['active', 'paid_off'].includes(l.status))
            .reduce((sum, l) => sum + l.principal_amount, 0),
        paid_off_count: loans.filter((l) => l.status === 'paid_off').length,
        paid_off_amount: loans
            .filter((l) => l.status === 'paid_off')
            .reduce((sum, l) => sum + l.principal_amount, 0),
    };

    const scheduleRows = detailLoan
        ? detailLoan.installments.length > 0
            ? detailLoan.installments
            : detailLoan.status === 'pending'
              ? buildSimulatedSchedule(detailLoan)
              : []
        : [];

    const hasWarnings = (l: LoanRow) =>
        Boolean(
            l.finance_check &&
            (l.finance_check.is_high_ratio ||
                l.finance_check.other_active_loans_count > 0 ||
                l.finance_check.exceeds_contract),
        );

    return (
        <div className="space-y-5">
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
                <StatCard
                    label="Menunggu Persetujuan"
                    value={effectiveStats.pending_count}
                    description={formatRupiah(effectiveStats.pending_amount)}
                    hint="Perlu verifikasi Finance"
                    icon={Clock}
                    tone="amber"
                />
                <StatCard
                    label="Kasbon Aktif (Sisa Piutang)"
                    value={effectiveStats.active_count}
                    description={formatRupiah(effectiveStats.active_remaining)}
                    hint="Dipotong bertahap via payroll"
                    icon={Wallet}
                    tone="sky"
                />
                <StatCard
                    label="Total Dicairkan"
                    value={formatRupiah(effectiveStats.disbursed_amount)}
                    description="Akumulasi pokok aktif & lunas"
                    hint="Seluruh pinjaman disetujui"
                    icon={Banknote}
                    tone="teal"
                />
                <StatCard
                    label="Sudah Lunas"
                    value={effectiveStats.paid_off_count}
                    description={formatRupiah(effectiveStats.paid_off_amount)}
                    hint="Cicilan selesai dibayar"
                    icon={CheckCircle2}
                    tone="emerald"
                />
            </div>

            {/* Table Card */}
            <Card>
                <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <CardTitle className="text-base">
                            Manajemen Kasbon & Pinjaman Karyawan
                        </CardTitle>
                        <CardDescription>
                            Verifikasi rasio cicilan, riwayat kasbon aktif, dan
                            jadwal potongan payroll otomatis
                        </CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative w-full sm:w-52">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Cari nama, NIP, keperluan..."
                                className="h-9 pl-8 text-xs"
                                aria-label="Cari kasbon karyawan"
                            />
                        </div>
                        <Select
                            value={typeFilter}
                            onValueChange={setTypeFilter}
                        >
                            <SelectTrigger className="h-9 w-36 text-xs">
                                <SelectValue placeholder="Semua Jenis" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Jenis</SelectItem>
                                <SelectItem value="kasbon">Kasbon</SelectItem>
                                <SelectItem value="loan">Pinjaman</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select
                            value={statusFilter}
                            onValueChange={setStatusFilter}
                        >
                            <SelectTrigger className="h-9 w-40 text-xs">
                                <SelectValue placeholder="Semua Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Status
                                </SelectItem>
                                <SelectItem value="pending">
                                    Menunggu
                                </SelectItem>
                                <SelectItem value="active">Aktif</SelectItem>
                                <SelectItem value="paid_off">Lunas</SelectItem>
                                <SelectItem value="rejected">
                                    Ditolak
                                </SelectItem>
                                <SelectItem value="cancelled">
                                    Dibatalkan
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardHeader>
                <CardContent>
                    {filteredLoans.length === 0 ? (
                        <EmptyState
                            icon={Banknote}
                            title={
                                loans.length === 0
                                    ? 'Belum ada pengajuan kasbon'
                                    : 'Tidak ada kasbon yang sesuai filter'
                            }
                            description={
                                loans.length === 0
                                    ? 'Semua pengajuan kasbon karyawan akan muncul di sini.'
                                    : 'Coba ubah filter status, jenis, atau kata kunci pencarian.'
                            }
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b text-left text-xs text-muted-foreground">
                                        <th className="py-2 pr-3 font-medium">
                                            Karyawan
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Jenis & Keperluan
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Tenor & Cicilan
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Pokok / Sisa
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Diajukan & Cek
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Status
                                        </th>
                                        <th className="py-2 text-right font-medium">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/70">
                                    {filteredLoans.map((l) => {
                                        const progressPct =
                                            l.principal_amount > 0
                                                ? Math.min(
                                                      100,
                                                      Math.round(
                                                          (l.paid_amount /
                                                              l.principal_amount) *
                                                              100,
                                                      ),
                                                  )
                                                : 0;
                                        return (
                                            <tr key={l.id}>
                                                <td className="py-3 pr-3 align-top">
                                                    <div className="font-medium">
                                                        {l.employee?.full_name}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {l.employee?.nip}
                                                        {l.employee?.branch_code
                                                            ? ` · ${l.employee.branch_code}`
                                                            : ''}
                                                        {l.employee
                                                            ?.department_name
                                                            ? ` · ${l.employee.department_name}`
                                                            : ''}
                                                    </div>
                                                </td>
                                                <td className="max-w-52 py-3 pr-3 align-top">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <Badge variant="outline">
                                                            {loanTypeLabel[
                                                                l.loan_type
                                                            ] ?? l.loan_type}
                                                        </Badge>
                                                    </div>
                                                    <div
                                                        className="mt-1 truncate text-xs text-muted-foreground"
                                                        title={l.reason}
                                                    >
                                                        {l.reason}
                                                    </div>
                                                </td>
                                                <td className="py-3 pr-3 align-top whitespace-nowrap">
                                                    <div className="text-xs font-medium tabular-nums">
                                                        {l.tenor_months}×{' '}
                                                        {formatRupiah(
                                                            l.installment_amount,
                                                        )}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground">
                                                        {formatPeriodId(
                                                            l.start_period,
                                                        )}
                                                        {l.tenor_months > 1
                                                            ? ` – ${formatPeriodId(l.end_period)}`
                                                            : ''}
                                                    </div>
                                                    {[
                                                        'active',
                                                        'paid_off',
                                                    ].includes(l.status) && (
                                                        <div className="mt-1.5 flex items-center gap-1.5">
                                                            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                                                                <div
                                                                    className={`h-full rounded-full ${
                                                                        progressPct >=
                                                                        100
                                                                            ? 'bg-emerald-500'
                                                                            : 'bg-sky-500'
                                                                    }`}
                                                                    style={{
                                                                        width: `${progressPct}%`,
                                                                    }}
                                                                />
                                                            </div>
                                                            <span className="text-[10px] text-muted-foreground tabular-nums">
                                                                {
                                                                    l.paid_installments_count
                                                                }
                                                                /
                                                                {l.tenor_months}
                                                            </span>
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3 pr-3 text-right align-top whitespace-nowrap tabular-nums">
                                                    <div className="font-semibold">
                                                        {formatRupiah(
                                                            l.principal_amount,
                                                        )}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground">
                                                        Sisa{' '}
                                                        <span className="text-foreground">
                                                            {formatRupiah(
                                                                l.remaining_amount,
                                                            )}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="py-3 pr-3 align-top">
                                                    <div className="text-xs whitespace-nowrap text-muted-foreground">
                                                        {formatDateId(
                                                            l.created_at,
                                                        )}
                                                    </div>
                                                    {l.finance_check && (
                                                        <div className="mt-1 flex flex-wrap gap-1">
                                                            {l.finance_check
                                                                .installment_ratio_pct !==
                                                                null && (
                                                                <Badge
                                                                    variant={
                                                                        l
                                                                            .finance_check
                                                                            .is_high_ratio
                                                                            ? 'warning'
                                                                            : 'outline'
                                                                    }
                                                                    className="px-1.5 py-0 text-[10px]"
                                                                >
                                                                    {l
                                                                        .finance_check
                                                                        .is_high_ratio && (
                                                                        <AlertTriangle className="mr-0.5 size-2.5" />
                                                                    )}
                                                                    {
                                                                        l
                                                                            .finance_check
                                                                            .installment_ratio_pct
                                                                    }
                                                                    % gaji
                                                                </Badge>
                                                            )}
                                                            {l.finance_check
                                                                .other_active_loans_count >
                                                                0 && (
                                                                <Badge
                                                                    variant="warning"
                                                                    className="px-1.5 py-0 text-[10px]"
                                                                >
                                                                    +
                                                                    {
                                                                        l
                                                                            .finance_check
                                                                            .other_active_loans_count
                                                                    }{' '}
                                                                    aktif
                                                                </Badge>
                                                            )}
                                                            {l.finance_check
                                                                .exceeds_contract && (
                                                                <Badge
                                                                    variant="destructive"
                                                                    className="px-1.5 py-0 text-[10px]"
                                                                >
                                                                    &gt; kontrak
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3 pr-3 align-top">
                                                    <Badge
                                                        variant={loanStatusVariant(
                                                            l.status,
                                                        )}
                                                    >
                                                        {loanStatusLabel[
                                                            l.status
                                                        ] ?? l.status}
                                                    </Badge>
                                                    <div className="mt-1 text-[11px] text-muted-foreground">
                                                        {l.status ===
                                                        'pending' ? (
                                                            'Menunggu Finance'
                                                        ) : l.approver_name ? (
                                                            <span>
                                                                {l.status ===
                                                                'rejected'
                                                                    ? 'Ditolak: '
                                                                    : 'Oleh: '}
                                                                {
                                                                    l.approver_name
                                                                }
                                                            </span>
                                                        ) : null}
                                                    </div>
                                                </td>
                                                <td className="py-3 text-right align-top">
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() =>
                                                                setDetailLoan(l)
                                                            }
                                                        >
                                                            <Info className="size-3.5" />
                                                            Detail
                                                        </Button>
                                                        {l.status ===
                                                            'pending' && (
                                                            <>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    onClick={() =>
                                                                        setActionTarget(
                                                                            {
                                                                                loan: l,
                                                                                action: 'approve',
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <Check className="size-3.5" />
                                                                    Setujui
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="text-destructive hover:text-destructive"
                                                                    onClick={() =>
                                                                        setActionTarget(
                                                                            {
                                                                                loan: l,
                                                                                action: 'reject',
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <X className="size-3.5" />
                                                                    Tolak
                                                                </Button>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Detail Kasbon Dialog */}
            <Dialog
                open={detailLoan !== null}
                onOpenChange={(o) => !o && setDetailLoan(null)}
            >
                <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex flex-wrap items-center gap-2 text-base">
                            Detail{' '}
                            {detailLoan
                                ? (loanTypeLabel[detailLoan.loan_type] ??
                                  'Kasbon')
                                : 'Kasbon'}
                            {detailLoan && (
                                <Badge
                                    variant={loanStatusVariant(
                                        detailLoan.status,
                                    )}
                                >
                                    {loanStatusLabel[detailLoan.status] ??
                                        detailLoan.status}
                                </Badge>
                            )}
                        </DialogTitle>
                        <DialogDescription>
                            {detailLoan?.employee?.full_name} (
                            {detailLoan?.employee?.nip})
                            {detailLoan?.employee?.branch_name
                                ? ` · ${detailLoan.employee.branch_name}`
                                : ''}
                            {detailLoan?.employee?.job_position_name
                                ? ` · ${detailLoan.employee.job_position_name}`
                                : ''}
                        </DialogDescription>
                    </DialogHeader>

                    {detailLoan && (
                        <div className="space-y-4 text-sm">
                            {hasWarnings(detailLoan) && (
                                <div className="flex flex-wrap gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs">
                                    <div className="flex w-full items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                                        <AlertTriangle className="size-3.5" />
                                        Catatan Verifikasi Finance
                                    </div>
                                    {detailLoan.finance_check
                                        ?.is_high_ratio && (
                                        <Badge variant="warning">
                                            Total cicilan{' '}
                                            {
                                                detailLoan.finance_check
                                                    .installment_ratio_pct
                                            }
                                            % dari gaji pokok (&gt;{' '}
                                            {detailLoan.finance_check
                                                .max_ratio_pct ?? 30}
                                            %)
                                        </Badge>
                                    )}
                                    {(detailLoan.finance_check
                                        ?.other_active_loans_count ?? 0) >
                                        0 && (
                                        <Badge variant="warning">
                                            Masih ada{' '}
                                            {
                                                detailLoan.finance_check
                                                    ?.other_active_loans_count
                                            }{' '}
                                            kasbon aktif lain (sisa{' '}
                                            {formatRupiah(
                                                detailLoan.finance_check
                                                    ?.other_active_remaining,
                                            )}
                                            )
                                        </Badge>
                                    )}
                                    {detailLoan.finance_check
                                        ?.exceeds_contract && (
                                        <Badge variant="destructive">
                                            Cicilan terakhir melewati tanggal
                                            akhir kontrak (
                                            {formatDateId(
                                                detailLoan.employee
                                                    ?.contract_end_date,
                                            )}
                                            )
                                        </Badge>
                                    )}
                                </div>
                            )}

                            {/* Ringkasan Pengajuan */}
                            <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-xl border bg-muted/25 p-3.5 text-xs">
                                <dt className="text-muted-foreground">
                                    Jenis Pengajuan
                                </dt>
                                <dd className="font-medium">
                                    {loanTypeLabel[detailLoan.loan_type] ??
                                        detailLoan.loan_type}
                                </dd>
                                <dt className="text-muted-foreground">
                                    Tanggal Pengajuan
                                </dt>
                                <dd>
                                    {formatDateTimeId(detailLoan.created_at)}
                                </dd>
                                <dt className="text-muted-foreground">
                                    Nominal Pokok
                                </dt>
                                <dd className="font-semibold tabular-nums">
                                    {formatRupiah(detailLoan.principal_amount)}
                                </dd>
                                <dt className="text-muted-foreground">
                                    Tenor & Cicilan
                                </dt>
                                <dd className="tabular-nums">
                                    {detailLoan.tenor_months} bulan ×{' '}
                                    {formatRupiah(
                                        detailLoan.installment_amount,
                                    )}
                                </dd>
                                <dt className="text-muted-foreground">
                                    Periode Potongan
                                </dt>
                                <dd>
                                    {formatPeriodId(detailLoan.start_period)}
                                    {detailLoan.tenor_months > 1
                                        ? ` – ${formatPeriodId(detailLoan.end_period)}`
                                        : ''}
                                </dd>
                                <dt className="text-muted-foreground">
                                    Sudah Terpotong / Sisa
                                </dt>
                                <dd className="tabular-nums">
                                    <span className="text-emerald-600 dark:text-emerald-400">
                                        {formatRupiah(detailLoan.paid_amount)}
                                    </span>{' '}
                                    /{' '}
                                    <strong className="text-foreground">
                                        {formatRupiah(
                                            detailLoan.remaining_amount,
                                        )}
                                    </strong>
                                </dd>
                                <dt className="text-muted-foreground">
                                    Keperluan
                                </dt>
                                <dd className="leading-relaxed">
                                    {detailLoan.reason}
                                </dd>
                                <dt className="text-muted-foreground">
                                    Status Persetujuan
                                </dt>
                                <dd>
                                    {detailLoan.status === 'pending'
                                        ? 'Menunggu persetujuan Tim Finance'
                                        : detailLoan.approver_name
                                          ? `${
                                                detailLoan.status === 'rejected'
                                                    ? 'Ditolak'
                                                    : 'Disetujui'
                                            } oleh ${detailLoan.approver_name}${
                                                detailLoan.approved_at
                                                    ? ` (${formatDateTimeId(detailLoan.approved_at)})`
                                                    : ''
                                            }`
                                          : (loanStatusLabel[
                                                detailLoan.status
                                            ] ?? detailLoan.status)}
                                </dd>
                            </dl>

                            {/* Analisis Kelayakan Finansial */}
                            {detailLoan.finance_check && (
                                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-xl border bg-muted/20 p-3.5 text-xs">
                                    <dt className="col-span-2 mb-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                                        Analisis Kelayakan Finance
                                    </dt>
                                    <dt className="text-muted-foreground">
                                        Status Karyawan
                                    </dt>
                                    <dd>
                                        {employmentStatusLabel[
                                            detailLoan.employee
                                                ?.employment_status ?? ''
                                        ] ??
                                            detailLoan.employee
                                                ?.employment_status ??
                                            '-'}
                                        {detailLoan.employee?.contract_end_date
                                            ? ` (akhir ${formatDateId(detailLoan.employee.contract_end_date)})`
                                            : ''}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        Gaji Pokok Saat Ini
                                    </dt>
                                    <dd className="font-medium tabular-nums">
                                        {formatRupiah(
                                            detailLoan.finance_check
                                                .base_salary,
                                        )}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        Kasbon Aktif Lain
                                    </dt>
                                    <dd className="tabular-nums">
                                        {detailLoan.finance_check
                                            .other_active_loans_count > 0
                                            ? `${detailLoan.finance_check.other_active_loans_count} aktif (sisa ${formatRupiah(detailLoan.finance_check.other_active_remaining)})`
                                            : 'Tidak ada'}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        Total Cicilan / Bulan
                                    </dt>
                                    <dd className="font-medium tabular-nums">
                                        {formatRupiah(
                                            detailLoan.finance_check
                                                .total_monthly_installment,
                                        )}
                                        {detailLoan.finance_check
                                            .installment_ratio_pct !== null && (
                                            <span
                                                className={`ml-1.5 ${
                                                    detailLoan.finance_check
                                                        .is_high_ratio
                                                        ? 'text-amber-600 dark:text-amber-400'
                                                        : 'text-muted-foreground'
                                                }`}
                                            >
                                                (
                                                {
                                                    detailLoan.finance_check
                                                        .installment_ratio_pct
                                                }
                                                % gaji pokok)
                                            </span>
                                        )}
                                    </dd>
                                </dl>
                            )}

                            {/* Jadwal Cicilan Bulanan */}
                            {scheduleRows.length > 0 && (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="inline-flex items-center gap-1.5 font-semibold">
                                            <CalendarClock className="size-3.5 text-primary" />
                                            {detailLoan.installments.length > 0
                                                ? 'Jadwal Cicilan Bulanan'
                                                : 'Simulasi Jadwal Cicilan (jika disetujui)'}
                                        </span>
                                        <span className="text-muted-foreground tabular-nums">
                                            {detailLoan.paid_installments_count}{' '}
                                            / {detailLoan.tenor_months} terbayar
                                        </span>
                                    </div>
                                    <div className="overflow-x-auto rounded-xl border">
                                        <table className="w-full text-xs">
                                            <thead>
                                                <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                                                    <th className="px-3 py-2 font-medium">
                                                        No.
                                                    </th>
                                                    <th className="px-3 py-2 font-medium">
                                                        Periode Payroll
                                                    </th>
                                                    <th className="px-3 py-2 text-right font-medium">
                                                        Nominal
                                                    </th>
                                                    <th className="px-3 py-2 font-medium">
                                                        Status
                                                    </th>
                                                    <th className="px-3 py-2 font-medium">
                                                        Tgl Potong
                                                    </th>
                                                    {detailLoan.status ===
                                                        'active' && (
                                                        <th className="px-3 py-2 text-right font-medium">
                                                            Aksi
                                                        </th>
                                                    )}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border/70">
                                                {scheduleRows.map((inst) => (
                                                    <tr key={inst.id}>
                                                        <td className="px-3 py-2 tabular-nums">
                                                            #{inst.sequence_no}
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            {formatPeriodId(
                                                                inst.period_key,
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2 text-right font-medium tabular-nums">
                                                            {formatRupiah(
                                                                inst.amount,
                                                            )}
                                                        </td>
                                                        <td className="px-3 py-2">
                                                            <Badge
                                                                variant={installmentStatusVariant(
                                                                    inst.status,
                                                                )}
                                                                className="px-1.5 py-0 text-[10px]"
                                                            >
                                                                {detailLoan
                                                                    .installments
                                                                    .length > 0
                                                                    ? (installmentStatusLabel[
                                                                          inst
                                                                              .status
                                                                      ] ??
                                                                      inst.status)
                                                                    : 'Akan dijadwalkan'}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-3 py-2 text-muted-foreground">
                                                            {inst.paid_at
                                                                ? formatDateId(
                                                                      inst.paid_at,
                                                                  )
                                                                : '-'}
                                                        </td>
                                                        {detailLoan.status ===
                                                            'active' && (
                                                            <td className="px-3 py-2 text-right">
                                                                {inst.status ===
                                                                    'scheduled' &&
                                                                inst.id > 0 ? (
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="ghost"
                                                                        className="h-7 px-2 text-[11px]"
                                                                        onClick={() =>
                                                                            setSkipTarget(
                                                                                inst,
                                                                            )
                                                                        }
                                                                    >
                                                                        <FastForward className="size-3" />
                                                                        Tunda 1
                                                                        Bln
                                                                    </Button>
                                                                ) : (
                                                                    <span className="text-muted-foreground">
                                                                        -
                                                                    </span>
                                                                )}
                                                            </td>
                                                        )}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {detailLoan?.status === 'active' && (
                        <DialogFooter className="gap-2 sm:gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setPayoffLoan(detailLoan)}
                            >
                                <CheckCircle2 className="size-4" />
                                Pelunasan Dini
                            </Button>
                        </DialogFooter>
                    )}

                    {detailLoan?.status === 'pending' && (
                        <DialogFooter className="gap-2 sm:gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                className="text-destructive hover:text-destructive"
                                onClick={() =>
                                    setActionTarget({
                                        loan: detailLoan,
                                        action: 'reject',
                                    })
                                }
                            >
                                <X className="size-4" />
                                Tolak
                            </Button>
                            <Button
                                type="button"
                                onClick={() =>
                                    setActionTarget({
                                        loan: detailLoan,
                                        action: 'approve',
                                    })
                                }
                            >
                                <Check className="size-4" />
                                Setujui & Buat Jadwal
                            </Button>
                        </DialogFooter>
                    )}
                </DialogContent>
            </Dialog>

            {/* Dialog: Tunda Cicilan 1 Bulan */}
            <Dialog
                open={skipTarget !== null}
                onOpenChange={(o) => !o && setSkipTarget(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Tunda Cicilan 1 Bulan?</DialogTitle>
                        <DialogDescription>
                            Cicilan #{skipTarget?.sequence_no} (
                            {skipTarget
                                ? formatPeriodId(skipTarget.period_key)
                                : ''}{' '}
                            · {formatRupiah(skipTarget?.amount)}) akan dilewati
                            dan otomatis digeser ke akhir tenor.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        onSubmit={submitSkipInstallment}
                        className="space-y-3"
                    >
                        <div className="grid gap-1.5">
                            <Label htmlFor="skip-reason">
                                Alasan Penundaan *
                            </Label>
                            <Input
                                id="skip-reason"
                                value={skipForm.data.reason}
                                onChange={(e) =>
                                    skipForm.setData('reason', e.target.value)
                                }
                                placeholder="Contoh: Karyawan sedang cuti tidak dibayar"
                                required
                            />
                            <InputError message={skipForm.errors.reason} />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setSkipTarget(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={skipForm.processing}
                            >
                                {skipForm.processing && <Spinner />}
                                Tunda & Geser Tenor
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Dialog: Pelunasan Dini Kasbon */}
            <Dialog
                open={payoffLoan !== null}
                onOpenChange={(o) => !o && setPayoffLoan(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Catat Pelunasan Dini?</DialogTitle>
                        <DialogDescription>
                            Sisa saldo sebesar{' '}
                            <strong>
                                {formatRupiah(payoffLoan?.remaining_amount)}
                            </strong>{' '}
                            akan ditutup sebagai Lunas dan seluruh sisa cicilan
                            terjadwal dibatalkan dari payroll mendatang.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitEarlyPayoff} className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label htmlFor="payoff-note">
                                Bukti / Catatan Pelunasan *
                            </Label>
                            <Input
                                id="payoff-note"
                                value={payoffForm.data.note}
                                onChange={(e) =>
                                    payoffForm.setData('note', e.target.value)
                                }
                                placeholder="Contoh: Transfer manual BCA 30 Des 2026"
                                required
                            />
                            <InputError message={payoffForm.errors.note} />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setPayoffLoan(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={payoffForm.processing}
                            >
                                {payoffForm.processing && <Spinner />}
                                Konfirmasi Lunas
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={actionTarget?.action === 'approve'}
                onOpenChange={(o) => !o && setActionTarget(null)}
                title={
                    actionTarget
                        ? `Setujui ${loanTypeLabel[actionTarget.loan.loan_type] ?? 'Kasbon'}?`
                        : 'Setujui Kasbon?'
                }
                description={
                    actionTarget
                        ? `${actionTarget.loan.employee?.full_name} — ${formatRupiah(actionTarget.loan.principal_amount)} (${actionTarget.loan.tenor_months}× ${formatRupiah(actionTarget.loan.installment_amount)} mulai ${formatPeriodId(actionTarget.loan.start_period)}). Jadwal cicilan bulanan akan dibuat otomatis.`
                        : ''
                }
                confirmLabel="Ya, Setujui"
                loading={processing}
                onConfirm={handleConfirmAction}
            />

            <Dialog
                open={actionTarget?.action === 'reject'}
                onOpenChange={(o) => {
                    if (!o) {
                        setActionTarget(null);
                        setRejectReason('');
                    }
                }}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Tolak{' '}
                            {loanTypeLabel[
                                actionTarget?.loan.loan_type ?? 'kasbon'
                            ] ?? 'Kasbon'}
                            ?
                        </DialogTitle>
                        <DialogDescription>
                            Pengajuan {actionTarget?.loan.employee?.full_name}{' '}
                            sebesar{' '}
                            {formatRupiah(actionTarget?.loan.principal_amount)}{' '}
                            akan ditolak.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleConfirmAction();
                        }}
                        className="space-y-4"
                    >
                        <div className="grid gap-1.5">
                            <Label htmlFor="loan-reject-reason">
                                Alasan Penolakan (opsional)
                            </Label>
                            <Input
                                id="loan-reject-reason"
                                value={rejectReason}
                                maxLength={300}
                                onChange={(e) =>
                                    setRejectReason(e.target.value)
                                }
                                placeholder="Mis. rasio cicilan melebihi batas bulanan"
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={processing}
                                onClick={() => {
                                    setActionTarget(null);
                                    setRejectReason('');
                                }}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={processing}
                            >
                                Ya, Tolak
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
