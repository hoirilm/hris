import { router } from '@inertiajs/react';
import {
    Banknote,
    Calendar,
    ChevronLeft,
    ChevronRight,
    Download,
    Info,
    RotateCcw,
    Search,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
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
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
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
import { formatDateId, formatRupiah } from '@/lib/format';
import {
    type Category,
    type ClaimRow,
    type FinanceFilters,
    type FinanceStats,
    type MonthOption,
    type Paginated,
    statusLabel,
    statusVariant,
} from './types';

type Props = {
    categories: Category[];
    availableMonths: MonthOption[];
    financeRecords: Paginated<ClaimRow>;
    financeStats: FinanceStats;
    financeFilters: FinanceFilters;
    onOpenDetail: (claim: ClaimRow) => void;
    onOpenPay: (claim: ClaimRow) => void;
    onOpenBulkPay: (publicIds: string[]) => void;
};

export function DisbursementPanel({
    categories,
    availableMonths,
    financeRecords,
    financeStats,
    financeFilters,
    onOpenDetail,
    onOpenPay,
    onOpenBulkPay,
}: Props) {
    const [searchInput, setSearchInput] = useState(financeFilters.search);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    useEffect(() => {
        setSearchInput(financeFilters.search);
    }, [financeFilters.search]);

    const payableRows = financeRecords.data.filter(
        (c) =>
            c.status === 'approved' &&
            c.payout_method === 'separate' &&
            !c.linked_payroll_run,
    );

    useEffect(() => {
        const valid = new Set(payableRows.map((c) => c.public_id));
        setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
    }, [financeRecords.data]);

    const applyFilters = (
        next: Partial<FinanceFilters> & { fin_page?: number },
    ) => {
        const merged: FinanceFilters = {
            status: next.status ?? financeFilters.status,
            search: next.search ?? financeFilters.search,
            category_id: next.category_id ?? financeFilters.category_id,
            payout_method: next.payout_method ?? financeFilters.payout_method,
            month: next.month ?? financeFilters.month,
        };
        router.get(
            '/reimbursement',
            {
                tab: 'pencairan',
                status: merged.status || undefined,
                search: merged.search || undefined,
                category_id: merged.category_id || undefined,
                payout_method: merged.payout_method || undefined,
                month: merged.month || undefined,
                fin_page:
                    next.fin_page && next.fin_page > 1
                        ? next.fin_page
                        : undefined,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const resetFilters = () => {
        setSearchInput('');
        router.get(
            '/reimbursement',
            { tab: 'pencairan' },
            { preserveState: true, preserveScroll: true },
        );
    };

    const hasActiveFilter = Boolean(
        financeFilters.status ||
        financeFilters.search ||
        financeFilters.category_id ||
        financeFilters.payout_method ||
        financeFilters.month,
    );

    const buildExportUrl = (format: 'report' | 'bank') => {
        const params = new URLSearchParams();
        if (format === 'bank') {
            params.set('format', 'bank');
        }
        if (financeFilters.status) {
            params.set('status', financeFilters.status);
        }
        if (financeFilters.search) {
            params.set('search', financeFilters.search);
        }
        if (financeFilters.category_id) {
            params.set('category_id', financeFilters.category_id);
        }
        if (financeFilters.payout_method) {
            params.set('payout_method', financeFilters.payout_method);
        }
        if (financeFilters.month) {
            params.set('month', financeFilters.month);
        }
        const qs = params.toString();
        return qs ? `/reimbursement/export?${qs}` : '/reimbursement/export';
    };

    const allPayableSelected =
        payableRows.length > 0 && selectedIds.length === payableRows.length;

    const toggleAllPayable = () => {
        setSelectedIds(
            allPayableSelected ? [] : payableRows.map((c) => c.public_id),
        );
    };

    const toggleOne = (id: string) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
    };

    return (
        <div className="space-y-5">
            {/* 4 Balanced KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Siap Dicairkan
                        </div>
                        <div className="text-2xl font-semibold tabular-nums">
                            {financeStats.awaiting_payout}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                            {formatRupiah(financeStats.awaiting_amount)}
                        </div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                            {financeStats.awaiting_separate_count} transfer ·{' '}
                            {financeStats.awaiting_payroll_count} via payroll
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Menunggu Persetujuan
                        </div>
                        <div className="text-2xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                            {financeStats.pending_approval_count}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                            {formatRupiah(financeStats.pending_approval_amount)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                            Tahap atasan & finance
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Dibayar Bulan Ini
                        </div>
                        <div className="text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                            {financeStats.paid_month_count}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                            {formatRupiah(financeStats.paid_month_amount)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                            Realisasi bulan berjalan
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Total Dibayar Tahun Ini
                        </div>
                        <div className="text-2xl font-semibold tabular-nums">
                            {financeStats.paid_year_count}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                            {formatRupiah(financeStats.paid_year_amount)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                            Akumulasi tahun berjalan
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader className="space-y-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <CardTitle className="text-base">
                                Daftar Transaksi Reimbursement
                            </CardTitle>
                            <CardDescription>
                                Tandai pencairan transfer terpisah atau ekspor
                                CSV laporan & template transfer bank.
                            </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {selectedIds.length > 0 && (
                                <Button
                                    size="sm"
                                    onClick={() => onOpenBulkPay(selectedIds)}
                                >
                                    <Banknote className="size-4" />
                                    Tandai Dibayar ({selectedIds.length})
                                </Button>
                            )}
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button size="sm" variant="outline">
                                        <Download className="size-4" />
                                        Export CSV
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem asChild>
                                        <a href={buildExportUrl('report')}>
                                            Laporan Reimbursement (CSV)
                                        </a>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <a href={buildExportUrl('bank')}>
                                            Template Transfer Bank (CSV)
                                        </a>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>

                    {/* Search & Filter Toolbar */}
                    <div className="flex flex-wrap items-center gap-2">
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                applyFilters({
                                    search: searchInput,
                                    fin_page: 1,
                                });
                            }}
                            className="relative flex-1 sm:max-w-xs"
                        >
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Cari nama, NIP, merchant, ref..."
                                className="h-9 pl-8 text-xs"
                            />
                        </form>

                        <Select
                            value={financeFilters.status || 'all'}
                            onValueChange={(v) =>
                                applyFilters({
                                    status: v === 'all' ? '' : v,
                                    fin_page: 1,
                                })
                            }
                        >
                            <SelectTrigger className="h-9 w-40 text-xs">
                                <SelectValue placeholder="Semua Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Status
                                </SelectItem>
                                <SelectItem value="pending_manager">
                                    Menunggu Atasan
                                </SelectItem>
                                <SelectItem value="pending_finance">
                                    Menunggu Finance
                                </SelectItem>
                                <SelectItem value="approved">
                                    Siap Cair
                                </SelectItem>
                                <SelectItem value="paid">
                                    Sudah Dibayar
                                </SelectItem>
                                <SelectItem value="rejected">
                                    Ditolak
                                </SelectItem>
                                <SelectItem value="cancelled">
                                    Dibatalkan
                                </SelectItem>
                            </SelectContent>
                        </Select>

                        <Select
                            value={financeFilters.category_id || 'all'}
                            onValueChange={(v) =>
                                applyFilters({
                                    category_id: v === 'all' ? '' : v,
                                    fin_page: 1,
                                })
                            }
                        >
                            <SelectTrigger className="h-9 w-40 text-xs">
                                <SelectValue placeholder="Semua Kategori" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Kategori
                                </SelectItem>
                                {categories.map((cat) => (
                                    <SelectItem
                                        key={cat.id}
                                        value={String(cat.id)}
                                    >
                                        {cat.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        <Select
                            value={financeFilters.payout_method || 'all'}
                            onValueChange={(v) =>
                                applyFilters({
                                    payout_method: v === 'all' ? '' : v,
                                    fin_page: 1,
                                })
                            }
                        >
                            <SelectTrigger className="h-9 w-36 text-xs">
                                <SelectValue placeholder="Semua Metode" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Metode
                                </SelectItem>
                                <SelectItem value="separate">
                                    Transfer Terpisah
                                </SelectItem>
                                <SelectItem value="payroll">
                                    Via Payroll
                                </SelectItem>
                            </SelectContent>
                        </Select>

                        <Select
                            value={financeFilters.month || 'all'}
                            onValueChange={(v) =>
                                applyFilters({
                                    month: v === 'all' ? '' : v,
                                    fin_page: 1,
                                })
                            }
                        >
                            <SelectTrigger
                                className="h-9 w-44 text-xs"
                                aria-label="Filter bulan transaksi"
                            >
                                <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
                                <SelectValue placeholder="Semua Bulan" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Bulan</SelectItem>
                                {availableMonths.map((m) => (
                                    <SelectItem key={m.value} value={m.value}>
                                        {m.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        {hasActiveFilter && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={resetFilters}
                            >
                                <RotateCcw className="size-3.5" />
                                Reset
                            </Button>
                        )}
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    {financeRecords.data.length === 0 ? (
                        <EmptyState
                            icon={Banknote}
                            title="Tidak ada transaksi"
                            description="Belum ada klaim yang cocok dengan filter saat ini."
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b text-left text-xs text-muted-foreground">
                                        <th className="w-8 py-2 pr-2">
                                            <Checkbox
                                                checked={allPayableSelected}
                                                disabled={
                                                    payableRows.length === 0
                                                }
                                                onCheckedChange={
                                                    toggleAllPayable
                                                }
                                                aria-label="Pilih semua siap cair transfer"
                                            />
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Karyawan
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Kategori / Merchant
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Tanggal
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Nominal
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
                                    {financeRecords.data.map((c) => {
                                        const canSelectPay =
                                            c.status === 'approved' &&
                                            c.payout_method === 'separate' &&
                                            !c.linked_payroll_run;
                                        const isPayrollLocked =
                                            c.status === 'approved' &&
                                            (c.payout_method === 'payroll' ||
                                                Boolean(c.linked_payroll_run));
                                        return (
                                            <tr key={c.public_id}>
                                                <td className="py-2.5 pr-2">
                                                    <Checkbox
                                                        checked={selectedIds.includes(
                                                            c.public_id,
                                                        )}
                                                        disabled={!canSelectPay}
                                                        onCheckedChange={() =>
                                                            toggleOne(
                                                                c.public_id,
                                                            )
                                                        }
                                                        aria-label={`Pilih ${c.merchant}`}
                                                    />
                                                </td>
                                                <td className="py-2.5 pr-3">
                                                    <div className="font-medium">
                                                        {c.employee?.full_name}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {c.employee?.nip} ·{' '}
                                                        {
                                                            c.employee
                                                                ?.branch_code
                                                        }
                                                    </div>
                                                </td>
                                                <td className="py-2.5 pr-3">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span>
                                                            {c.merchant}
                                                        </span>
                                                        {c.is_taxable && (
                                                            <Badge
                                                                variant="outline"
                                                                className="px-1.5 py-0 text-[10px]"
                                                            >
                                                                PPh 21
                                                            </Badge>
                                                        )}
                                                        {c.duplicate_hint && (
                                                            <Badge
                                                                variant="destructive"
                                                                className="px-1.5 py-0 text-[10px]"
                                                                title={
                                                                    c.duplicate_hint
                                                                }
                                                            >
                                                                Duplikat?
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {c.category_name} ·{' '}
                                                        {c.payout_method ===
                                                        'payroll'
                                                            ? 'Via Payroll'
                                                            : 'Transfer'}
                                                        {c.linked_payroll_run && (
                                                            <span className="ml-1 text-primary">
                                                                (
                                                                {
                                                                    c.linked_payroll_run
                                                                }
                                                                )
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-2.5 pr-3 whitespace-nowrap text-muted-foreground">
                                                    <div>
                                                        {formatDateId(
                                                            c.transaction_date,
                                                        )}
                                                    </div>
                                                    {c.is_old_receipt && (
                                                        <div className="text-[10px] text-amber-700 dark:text-amber-300">
                                                            Nota {c.age_days}{' '}
                                                            hari
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                                                    <div className="font-semibold">
                                                        {formatRupiah(
                                                            c.effective_amount,
                                                        )}
                                                    </div>
                                                    {c.approved_amount !==
                                                        null &&
                                                        c.approved_amount <
                                                            c.amount && (
                                                            <div className="text-[10px] text-muted-foreground line-through">
                                                                {formatRupiah(
                                                                    c.amount,
                                                                )}
                                                            </div>
                                                        )}
                                                </td>
                                                <td className="py-2.5 pr-3">
                                                    <Badge
                                                        variant={statusVariant(
                                                            c.status,
                                                        )}
                                                    >
                                                        {statusLabel[
                                                            c.status
                                                        ] ?? c.status}
                                                    </Badge>
                                                    {c.payment_reference && (
                                                        <div className="mt-0.5 text-[10px] text-muted-foreground">
                                                            Ref:{' '}
                                                            {
                                                                c.payment_reference
                                                            }
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-2.5 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() =>
                                                                onOpenDetail(c)
                                                            }
                                                        >
                                                            <Info className="size-3.5" />
                                                            Detail
                                                        </Button>
                                                        {c.status ===
                                                            'approved' && (
                                                            <Button
                                                                size="sm"
                                                                variant={
                                                                    isPayrollLocked
                                                                        ? 'outline'
                                                                        : 'default'
                                                                }
                                                                onClick={() =>
                                                                    onOpenPay(c)
                                                                }
                                                            >
                                                                <Banknote className="size-3.5" />
                                                                {isPayrollLocked
                                                                    ? 'Payroll'
                                                                    : 'Bayar'}
                                                            </Button>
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

                    {financeRecords.last_page > 1 && (
                        <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                            <span>
                                Menampilkan {financeRecords.from ?? 0}–
                                {financeRecords.to ?? 0} dari{' '}
                                {financeRecords.total} transaksi
                            </span>
                            <div className="flex items-center gap-1.5">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={financeRecords.current_page <= 1}
                                    onClick={() =>
                                        applyFilters({
                                            fin_page:
                                                financeRecords.current_page - 1,
                                        })
                                    }
                                >
                                    <ChevronLeft className="size-3.5" />
                                </Button>
                                <span className="px-2 tabular-nums">
                                    {financeRecords.current_page} /{' '}
                                    {financeRecords.last_page}
                                </span>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={
                                        financeRecords.current_page >=
                                        financeRecords.last_page
                                    }
                                    onClick={() =>
                                        applyFilters({
                                            fin_page:
                                                financeRecords.current_page + 1,
                                        })
                                    }
                                >
                                    <ChevronRight className="size-3.5" />
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
