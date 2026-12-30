import { Banknote, Receipt, Wallet } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    formatDateId,
    formatPeriodId,
    formatRupiah,
    reimbursementStatusLabel,
} from '@/lib/format';
import {
    loanStatusLabel,
    loanStatusVariant,
    loanTypeLabel,
} from '../../payroll/loan-management-panel';
import type { FinanceSummaryData } from './types';

const reimbVariant = (
    status: string,
): 'success' | 'warning' | 'info' | 'destructive' | 'outline' => {
    switch (status) {
        case 'paid':
            return 'success';
        case 'approved':
            return 'info';
        case 'pending_manager':
        case 'pending_finance':
            return 'warning';
        case 'rejected':
            return 'destructive';
        default:
            return 'outline';
    }
};

export function FinancePanel({ data }: { data: FinanceSummaryData }) {
    return (
        <div className="space-y-5">
            {/* Summary Strip */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Kasbon Berjalan
                        </div>
                        <div className="text-2xl font-semibold text-sky-600 tabular-nums dark:text-sky-400">
                            {data.summary.active_loan_count}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                            Sisa{' '}
                            {formatRupiah(data.summary.active_loan_remaining)}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Kasbon Lunas
                        </div>
                        <div className="text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                            {data.summary.paid_off_loan_count}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                            Total{' '}
                            {formatRupiah(data.summary.paid_off_loan_amount)}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Klaim Diproses
                        </div>
                        <div className="text-2xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                            {data.summary.pending_reimb_count}
                        </div>
                        <div className="text-xs text-muted-foreground">
                            Menunggu / siap cair
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Total Reimbursement Dibayar
                        </div>
                        <div className="text-xl font-semibold tabular-nums">
                            {formatRupiah(data.summary.paid_reimb_amount)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                            Seluruh klaim selesai
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Kasbon & Pinjaman */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Wallet className="size-4 text-primary" />
                        Kasbon & Pinjaman Karyawan
                    </CardTitle>
                    <CardDescription>
                        Menampilkan pinjaman yang sedang berjalan, menunggu
                        persetujuan, maupun sudah lunas.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {data.loans.length === 0 ? (
                        <EmptyState
                            icon={Banknote}
                            title="Belum ada riwayat kasbon"
                            description="Karyawan belum memiliki pengajuan kasbon atau pinjaman."
                        />
                    ) : (
                        <div className="divide-y divide-border/70">
                            {data.loans.map((l) => {
                                const paidAmount = Math.max(
                                    0,
                                    l.principal_amount - l.remaining_amount,
                                );
                                const pct =
                                    l.principal_amount > 0
                                        ? Math.min(
                                              100,
                                              Math.round(
                                                  (paidAmount /
                                                      l.principal_amount) *
                                                      100,
                                              ),
                                          )
                                        : 0;
                                return (
                                    <div
                                        key={l.id}
                                        className="flex flex-col gap-2 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                                    >
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2 font-medium">
                                                <Badge variant="outline">
                                                    {loanTypeLabel[
                                                        l.loan_type
                                                    ] ?? l.loan_type}
                                                </Badge>
                                                <span className="tabular-nums">
                                                    {formatRupiah(
                                                        l.principal_amount,
                                                    )}
                                                </span>
                                                <Badge
                                                    variant={loanStatusVariant(
                                                        l.status,
                                                    )}
                                                >
                                                    {loanStatusLabel[
                                                        l.status
                                                    ] ?? l.status}
                                                </Badge>
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {l.tenor_months}×{' '}
                                                {formatRupiah(
                                                    l.installment_amount,
                                                )}{' '}
                                                mulai{' '}
                                                {formatPeriodId(l.start_period)}{' '}
                                                · {l.reason}
                                            </div>
                                            {l.approver_name && (
                                                <div className="text-[11px] text-muted-foreground">
                                                    {l.status === 'rejected'
                                                        ? 'Ditolak oleh: '
                                                        : 'Disetujui oleh: '}
                                                    {l.approver_name}
                                                </div>
                                            )}
                                        </div>
                                        <div className="shrink-0 text-left sm:text-right">
                                            <div className="text-xs text-muted-foreground">
                                                Sisa Piutang
                                            </div>
                                            <div className="font-semibold tabular-nums">
                                                {formatRupiah(
                                                    l.remaining_amount,
                                                )}
                                            </div>
                                            {['active', 'paid_off'].includes(
                                                l.status,
                                            ) && (
                                                <div className="mt-1 flex items-center gap-1.5 sm:justify-end">
                                                    <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                                                        <div
                                                            className={`h-full rounded-full ${
                                                                pct >= 100
                                                                    ? 'bg-emerald-500'
                                                                    : 'bg-sky-500'
                                                            }`}
                                                            style={{
                                                                width: `${pct}%`,
                                                            }}
                                                        />
                                                    </div>
                                                    <span className="text-[10px] text-muted-foreground tabular-nums">
                                                        {
                                                            l.paid_installments_count
                                                        }
                                                        /{l.tenor_months}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Reimbursement */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Receipt className="size-4 text-primary" />
                        Riwayat Reimbursement
                    </CardTitle>
                    <CardDescription>
                        Menampilkan klaim yang sedang diproses maupun yang sudah
                        dibayar.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {data.reimbursements.length === 0 ? (
                        <EmptyState
                            icon={Receipt}
                            title="Belum ada klaim reimbursement"
                            description="Riwayat klaim operasional/medis karyawan akan tampil di sini."
                        />
                    ) : (
                        <div className="divide-y divide-border/70">
                            {data.reimbursements.map((r) => (
                                <div
                                    key={r.public_id}
                                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                                >
                                    <div className="space-y-0.5">
                                        <div className="flex flex-wrap items-center gap-2 font-medium">
                                            <span>{r.merchant}</span>
                                            <Badge variant="outline">
                                                {r.category_name}
                                            </Badge>
                                            <Badge
                                                variant={reimbVariant(r.status)}
                                            >
                                                {reimbursementStatusLabel[
                                                    r.status
                                                ] ?? r.status}
                                            </Badge>
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {formatDateId(r.transaction_date)} ·{' '}
                                            {r.payout_method === 'payroll'
                                                ? 'Via Payroll'
                                                : 'Transfer Terpisah'}
                                            {r.paid_at
                                                ? ` · Dibayar ${formatDateId(r.paid_at)}`
                                                : ''}
                                        </div>
                                    </div>
                                    <div className="text-right tabular-nums">
                                        <div className="font-semibold">
                                            {formatRupiah(r.effective_amount)}
                                        </div>
                                        {r.approved_amount !== null &&
                                            r.approved_amount < r.amount && (
                                                <div className="text-[11px] text-muted-foreground line-through">
                                                    {formatRupiah(r.amount)}
                                                </div>
                                            )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
