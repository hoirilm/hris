import { Link, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    Banknote,
    Calculator,
    Check,
    ChevronDown,
    ChevronUp,
    Clock,
    Download,
    FileSpreadsheet,
    FileText,
    Lock,
    Plus,
    RotateCcw,
    Send,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    Unlock,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import InputError from '@/components/input-error';
import { RupiahInput } from '@/components/rupiah-input';
import { Alert, AlertDescription } from '@/components/ui/alert';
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { formatDateId, formatRupiah } from '@/lib/format';
import {
    bankTemplates,
    runStatusLabel,
    runStatusVariant,
    statutoryReports,
    type PreflightCheck,
    type RunItemRow,
    type RunSummary,
    type SelectedRunDetail,
    type VarianceComparison,
} from './types';

function formatSignedPct(pct: number | null): string {
    if (pct === null) return '';
    return `${pct > 0 ? '+' : ''}${pct}%`;
}

function formatSignedRupiah(diff: number): string {
    if (diff === 0) return formatRupiah(0);
    return `${diff > 0 ? '+' : '-'}${formatRupiah(Math.abs(diff))}`;
}

export function PayrollRunsPanel({
    runs,
    selectedRun,
    selectedRunItems,
    preflightChecks,
    varianceComparison,
    defaultBankFormat,
    canFinance,
    canApprovePayroll,
    isSuperAdmin,
    onOpenNewRun,
}: {
    runs: RunSummary[];
    selectedRun: SelectedRunDetail | null;
    selectedRunItems: RunItemRow[];
    preflightChecks: PreflightCheck[];
    varianceComparison: VarianceComparison | null;
    defaultBankFormat: string;
    canFinance: boolean;
    canApprovePayroll: boolean;
    isSuperAdmin: boolean;
    onOpenNewRun: () => void;
}) {
    const [reopenOpen, setReopenOpen] = useState(false);
    const [rejectReviewOpen, setRejectReviewOpen] = useState(false);
    const [finalizeOpen, setFinalizeOpen] = useState(false);
    const [deleteDraftOpen, setDeleteDraftOpen] = useState(false);
    const [payDialogOpen, setPayDialogOpen] = useState(false);
    const [runYearFilter, setRunYearFilter] = useState<string>('all');
    const [runStatusFilter, setRunStatusFilter] = useState<string>('all');
    const [showAllRuns, setShowAllRuns] = useState(false);
    const [expandedCheckCode, setExpandedCheckCode] = useState<string | null>(
        null,
    );
    const [showSwings, setShowSwings] = useState(false);
    const [adjustItemId, setAdjustItemId] = useState<string | null>(null);
    const [bulkBonusOpen, setBulkBonusOpen] = useState(false);
    const [busyAction, setBusyAction] = useState<
        'calculate' | 'submit_review' | null
    >(null);

    const reopenForm = useForm({ reason: '' });
    const rejectReviewForm = useForm({ reason: '' });
    const payForm = useForm({
        paid_at: new Date().toISOString().slice(0, 10),
        payment_reference: '',
        payment_notes: '',
        send_emails: false,
    });
    const adjustForm = useForm({
        line_type: 'earning' as 'earning' | 'deduction',
        label: '',
        amount: '',
        is_taxable: true,
    });
    const bulkBonusForm = useForm({
        mode: 'fixed' as 'fixed' | 'pct_fixed_wage',
        amount: '',
        percentage: '100',
        label: 'Bonus Kinerja',
        is_taxable: true,
        replace_existing: true,
    });

    const activeAdjustItem = useMemo(
        () =>
            adjustItemId
                ? (selectedRunItems.find((i) => i.public_id === adjustItemId) ??
                  null)
                : null,
        [adjustItemId, selectedRunItems],
    );

    const selectedSummary = runs.find(
        (r) => r.public_id === selectedRun?.public_id,
    );

    const availableYears = useMemo(
        () =>
            Array.from(new Set(runs.map((r) => r.period_key.slice(0, 4)))).sort(
                (a, b) => b.localeCompare(a),
            ),
        [runs],
    );

    const filteredRuns = useMemo(() => {
        const statusPriority: Record<string, number> = {
            review: 0,
            draft: 1,
            finalized: 2,
            paid: 3,
        };
        return runs
            .filter((r) => {
                if (
                    runYearFilter !== 'all' &&
                    !r.period_key.startsWith(runYearFilter)
                ) {
                    return false;
                }
                if (runStatusFilter !== 'all' && r.status !== runStatusFilter) {
                    return false;
                }
                return true;
            })
            .sort((a, b) => {
                const pa = statusPriority[a.status] ?? 9;
                const pb = statusPriority[b.status] ?? 9;
                if (pa !== pb) return pa - pb;
                return b.period_key.localeCompare(a.period_key);
            });
    }, [runs, runYearFilter, runStatusFilter]);

    const topRuns = useMemo(() => {
        const slice = filteredRuns.slice(0, 3);
        if (
            selectedRun &&
            !slice.some((r) => r.public_id === selectedRun.public_id)
        ) {
            const activeItem = filteredRuns.find(
                (r) => r.public_id === selectedRun.public_id,
            );
            if (activeItem) {
                return [activeItem, ...slice.slice(0, 2)];
            }
        }
        return slice;
    }, [filteredRuns, selectedRun]);

    const selectRun = (publicId: string) => {
        router.get(
            '/payroll',
            { tab: 'proses', run: publicId },
            { preserveState: true },
        );
    };

    const submitReopen = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedRun) return;
        reopenForm.post(`/payroll/run/${selectedRun.public_id}/buka-kembali`, {
            onSuccess: () => {
                setReopenOpen(false);
                reopenForm.reset();
            },
        });
    };

    const submitRejectReview = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedRun) return;
        rejectReviewForm.post(
            `/payroll/run/${selectedRun.public_id}/tolak-review`,
            {
                onSuccess: () => {
                    setRejectReviewOpen(false);
                    rejectReviewForm.reset();
                },
            },
        );
    };

    const submitPay = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedRun) return;
        payForm.post(`/payroll/run/${selectedRun.public_id}/bayar`, {
            preserveScroll: true,
            onSuccess: () => {
                setPayDialogOpen(false);
                payForm.reset('payment_reference', 'payment_notes');
            },
        });
    };

    const submitAdjustment = (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeAdjustItem) return;
        adjustForm.post(
            `/payroll/item/${activeAdjustItem.public_id}/penyesuaian`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    adjustForm.reset('label', 'amount');
                },
            },
        );
    };

    const removeManualLine = (itemPublicId: string, lineId: number) => {
        router.delete(`/payroll/item/${itemPublicId}/baris/${lineId}`, {
            preserveScroll: true,
        });
    };

    const submitBulkBonus = (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedRun) return;
        bulkBonusForm.post(
            `/payroll/run/${selectedRun.public_id}/bonus-massal`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setBulkBonusOpen(false);
                },
            },
        );
    };

    const hasErrorChecks = preflightChecks.some((c) => c.severity === 'error');

    if (runs.length === 0) {
        return (
            <Card>
                <CardContent>
                    <EmptyState
                        icon={Calculator}
                        title="Belum ada proses payroll"
                        description="Buat payroll run pertama untuk menghitung gaji bulanan, THR, atau bonus secara otomatis."
                        action={
                            canFinance ? (
                                <Button size="sm" onClick={onOpenNewRun}>
                                    <Plus className="size-4" />
                                    Buat Payroll Run
                                </Button>
                            ) : undefined
                        }
                    />
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-5">
            {/* Run Selector Controls & Top 3 Priority Cards */}
            <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <Select
                            value={runYearFilter}
                            onValueChange={setRunYearFilter}
                        >
                            <SelectTrigger className="h-9 w-36 text-xs">
                                <SelectValue placeholder="Semua Tahun" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Tahun</SelectItem>
                                {availableYears.map((y) => (
                                    <SelectItem key={y} value={y}>
                                        Tahun {y}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select
                            value={runStatusFilter}
                            onValueChange={setRunStatusFilter}
                        >
                            <SelectTrigger className="h-9 w-44 text-xs">
                                <SelectValue placeholder="Semua Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Status
                                </SelectItem>
                                <SelectItem value="review">
                                    Menunggu Approval
                                </SelectItem>
                                <SelectItem value="draft">Draft</SelectItem>
                                <SelectItem value="finalized">
                                    Terkunci (Final)
                                </SelectItem>
                                <SelectItem value="paid">Dibayar</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {runs.length > 3 && (
                            <Select
                                value={selectedRun?.public_id ?? ''}
                                onValueChange={selectRun}
                            >
                                <SelectTrigger className="h-9 w-52 text-xs">
                                    <SelectValue placeholder="Loncat ke periode..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {runs.map((r) => (
                                        <SelectItem
                                            key={r.public_id}
                                            value={r.public_id}
                                        >
                                            {r.label} (
                                            {runStatusLabel[r.status] ??
                                                r.status}
                                            )
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                        {filteredRuns.length > 3 && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setShowAllRuns((prev) => !prev)}
                            >
                                {showAllRuns
                                    ? 'Ringkas (3 terbaru)'
                                    : `Lihat Semua (${filteredRuns.length})`}
                            </Button>
                        )}
                    </div>
                </div>

                {topRuns.length === 0 ? (
                    <div className="rounded-2xl border border-dashed p-5 text-center text-xs text-muted-foreground">
                        Tidak ada payroll run yang cocok dengan filter
                        tahun/status.
                    </div>
                ) : showAllRuns ? (
                    <Card className="overflow-hidden py-0">
                        <div className="max-h-72 overflow-y-auto">
                            <table className="w-full text-sm">
                                <thead className="sticky top-0 border-b bg-muted/80 text-left text-xs text-muted-foreground backdrop-blur">
                                    <tr>
                                        <th className="px-4 py-2.5 font-medium">
                                            Payroll Run
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            Tipe
                                        </th>
                                        <th className="px-4 py-2.5 font-medium">
                                            Status
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Karyawan
                                        </th>
                                        <th className="px-4 py-2.5 text-right font-medium">
                                            Total THP
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/70">
                                    {filteredRuns.map((r) => {
                                        const active =
                                            selectedRun?.public_id ===
                                            r.public_id;
                                        return (
                                            <tr
                                                key={r.public_id}
                                                onClick={() =>
                                                    selectRun(r.public_id)
                                                }
                                                className={`cursor-pointer transition-colors hover:bg-muted/40 ${
                                                    active ? 'bg-primary/8' : ''
                                                }`}
                                            >
                                                <td className="px-4 py-2.5">
                                                    <div className="font-medium">
                                                        {r.label}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground">
                                                        {r.period_key}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-2.5 text-xs text-muted-foreground uppercase">
                                                    {r.run_type}
                                                    {r.is_tax_reconcile
                                                        ? ' · Pasal 17'
                                                        : ''}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <Badge
                                                        variant={runStatusVariant(
                                                            r.status,
                                                        )}
                                                    >
                                                        {runStatusLabel[
                                                            r.status
                                                        ] ?? r.status}
                                                    </Badge>
                                                </td>
                                                <td className="px-4 py-2.5 text-right text-xs tabular-nums">
                                                    {r.items_count} org
                                                </td>
                                                <td className="px-4 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums">
                                                    {formatRupiah(r.total_thp)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                ) : (
                    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                        {topRuns.map((r) => {
                            const active =
                                selectedRun?.public_id === r.public_id;
                            return (
                                <button
                                    key={r.public_id}
                                    type="button"
                                    onClick={() => selectRun(r.public_id)}
                                    className={`rounded-2xl border bg-card p-4 text-left transition-all ${
                                        active
                                            ? 'border-primary ring-2 ring-primary/20'
                                            : 'border-border/80 hover:border-primary/40'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="font-semibold">
                                                {r.label}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {r.period_key} ·{' '}
                                                {r.run_type.toUpperCase()}
                                                {r.is_tax_reconcile
                                                    ? ' · Pasal 17'
                                                    : ''}
                                            </div>
                                        </div>
                                        <Badge
                                            variant={runStatusVariant(r.status)}
                                        >
                                            {runStatusLabel[r.status] ??
                                                r.status}
                                        </Badge>
                                    </div>
                                    <div className="mt-3 flex items-end justify-between">
                                        <div>
                                            <div className="text-[10.5px] font-medium tracking-wide text-muted-foreground uppercase">
                                                Total THP (Ditransfer)
                                            </div>
                                            <span className="text-lg font-semibold tabular-nums">
                                                {formatRupiah(r.total_thp)}
                                            </span>
                                        </div>
                                        <span className="text-xs text-muted-foreground">
                                            {r.items_count} orang
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Selected Run Detail */}
            {selectedRun && (
                <Card>
                    <CardHeader className="space-y-4">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div>
                                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                                    {selectedRun.label}
                                    {selectedRun.is_tax_reconcile && (
                                        <Badge variant="warning">
                                            Rekonsiliasi Des
                                        </Badge>
                                    )}
                                </CardTitle>
                                <CardDescription className="space-y-0.5">
                                    <div>
                                        Tanggal bayar:{' '}
                                        {formatDateId(selectedRun.pay_date)}
                                        {selectedRun.cutoff_start_date &&
                                        selectedRun.cutoff_end_date
                                            ? ` · Cut-off: ${formatDateId(selectedRun.cutoff_start_date)} – ${formatDateId(selectedRun.cutoff_end_date)}`
                                            : ''}
                                    </div>
                                    <div>
                                        PPh 21:{' '}
                                        {formatRupiah(
                                            selectedSummary?.total_pph21,
                                        )}{' '}
                                        · Biaya Perusahaan:{' '}
                                        {formatRupiah(
                                            selectedSummary?.total_company_cost,
                                        )}
                                        {selectedRun.status === 'paid' &&
                                            selectedRun.payment_reference && (
                                                <>
                                                    {' '}
                                                    · Ref Transfer:{' '}
                                                    <span className="font-medium text-foreground">
                                                        {
                                                            selectedRun.payment_reference
                                                        }
                                                    </span>
                                                </>
                                            )}
                                    </div>
                                </CardDescription>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                {selectedRun.status === 'draft' &&
                                    canFinance && (
                                        <>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={busyAction !== null}
                                                onClick={() => {
                                                    setBusyAction('calculate');
                                                    router.post(
                                                        `/payroll/run/${selectedRun.public_id}/hitung`,
                                                        {},
                                                        {
                                                            preserveScroll: true,
                                                            onFinish: () =>
                                                                setBusyAction(
                                                                    null,
                                                                ),
                                                        },
                                                    );
                                                }}
                                            >
                                                {busyAction === 'calculate' ? (
                                                    <Spinner />
                                                ) : (
                                                    <Calculator className="size-4" />
                                                )}
                                                Hitung Ulang
                                            </Button>
                                            {selectedRun.run_type ===
                                                'bonus' && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={
                                                        busyAction !== null
                                                    }
                                                    onClick={() =>
                                                        setBulkBonusOpen(true)
                                                    }
                                                >
                                                    <Sparkles className="size-4" />
                                                    Isi Bonus Massal
                                                </Button>
                                            )}
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={busyAction !== null}
                                                className="text-destructive hover:text-destructive"
                                                onClick={() =>
                                                    setDeleteDraftOpen(true)
                                                }
                                            >
                                                <Trash2 className="size-4" />
                                                Hapus Draft
                                            </Button>
                                            <Button
                                                size="sm"
                                                disabled={busyAction !== null}
                                                onClick={() => {
                                                    setBusyAction(
                                                        'submit_review',
                                                    );
                                                    router.post(
                                                        `/payroll/run/${selectedRun.public_id}/ajukan-review`,
                                                        {},
                                                        {
                                                            preserveScroll: true,
                                                            onFinish: () =>
                                                                setBusyAction(
                                                                    null,
                                                                ),
                                                        },
                                                    );
                                                }}
                                            >
                                                {busyAction ===
                                                'submit_review' ? (
                                                    <Spinner />
                                                ) : (
                                                    <Send className="size-4" />
                                                )}
                                                Ajukan Approval
                                            </Button>
                                        </>
                                    )}
                                {selectedRun.status === 'review' &&
                                    canApprovePayroll && (
                                        <>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() =>
                                                    setRejectReviewOpen(true)
                                                }
                                            >
                                                <RotateCcw className="size-4" />
                                                Kembalikan Draft
                                            </Button>
                                            <Button
                                                size="sm"
                                                onClick={() =>
                                                    setFinalizeOpen(true)
                                                }
                                            >
                                                <Lock className="size-4" />
                                                Setujui & Kunci
                                            </Button>
                                        </>
                                    )}
                                {selectedRun.status === 'finalized' &&
                                    canFinance && (
                                        <Button
                                            size="sm"
                                            onClick={() =>
                                                setPayDialogOpen(true)
                                            }
                                        >
                                            <Banknote className="size-4" />
                                            Tandai Dibayar
                                        </Button>
                                    )}

                                {canFinance && (
                                    <>
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={
                                                        ![
                                                            'finalized',
                                                            'paid',
                                                        ].includes(
                                                            selectedRun.status,
                                                        ) && !isSuperAdmin
                                                    }
                                                    title={
                                                        ![
                                                            'finalized',
                                                            'paid',
                                                        ].includes(
                                                            selectedRun.status,
                                                        ) && !isSuperAdmin
                                                            ? 'Tersedia setelah payroll disetujui & dikunci'
                                                            : 'Unduh file transfer bank'
                                                    }
                                                >
                                                    <Download className="size-4" />
                                                    CSV Bank
                                                    <ChevronDown className="size-3.5 opacity-60" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent
                                                align="end"
                                                className="w-56"
                                            >
                                                <DropdownMenuLabel>
                                                    Template Transfer Bank
                                                </DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                {[...bankTemplates]
                                                    .sort(
                                                        (a, b) =>
                                                            (a.key ===
                                                            defaultBankFormat
                                                                ? -1
                                                                : 0) -
                                                            (b.key ===
                                                            defaultBankFormat
                                                                ? -1
                                                                : 0),
                                                    )
                                                    .map((tpl) => (
                                                        <DropdownMenuItem
                                                            key={tpl.key}
                                                            asChild
                                                        >
                                                            <a
                                                                href={`/payroll/run/${selectedRun.public_id}/export-bank?format=${tpl.key}`}
                                                            >
                                                                <Download className="size-3.5" />
                                                                <span className="flex-1">
                                                                    {tpl.label}
                                                                </span>
                                                                {tpl.key ===
                                                                    defaultBankFormat && (
                                                                    <Badge
                                                                        variant="info"
                                                                        className="px-1.5 py-0 text-[9px]"
                                                                    >
                                                                        Default
                                                                    </Badge>
                                                                )}
                                                            </a>
                                                        </DropdownMenuItem>
                                                    ))}
                                            </DropdownMenuContent>
                                        </DropdownMenu>

                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                >
                                                    <FileSpreadsheet className="size-4" />
                                                    Pajak & BPJS
                                                    <ChevronDown className="size-3.5 opacity-60" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent
                                                align="end"
                                                className="w-64"
                                            >
                                                <DropdownMenuLabel>
                                                    Rekap Lapor Regulasi
                                                </DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                {statutoryReports.map((rep) => (
                                                    <DropdownMenuItem
                                                        key={rep.key}
                                                        asChild
                                                    >
                                                        <a
                                                            href={`/payroll/run/${selectedRun.public_id}/export-statutory?type=${rep.key}`}
                                                        >
                                                            <FileSpreadsheet className="size-3.5" />
                                                            {rep.label}
                                                        </a>
                                                    </DropdownMenuItem>
                                                ))}
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem asChild>
                                                    <Link
                                                        href={`/payroll/bupot-1721a1/${selectedRun.period_key.slice(0, 4)}`}
                                                    >
                                                        <FileText className="size-3.5" />
                                                        Bukti Potong 1721-A1 (
                                                        {selectedRun.period_key.slice(
                                                            0,
                                                            4,
                                                        )}
                                                        )
                                                    </Link>
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </>
                                )}

                                {isSuperAdmin &&
                                    ['finalized', 'paid'].includes(
                                        selectedRun.status,
                                    ) && (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-destructive hover:text-destructive"
                                            onClick={() => setReopenOpen(true)}
                                        >
                                            <Unlock className="size-4" />
                                            Buka Kembali
                                        </Button>
                                    )}
                            </div>
                        </div>

                        {/* Approval Flow Stepper */}
                        <ol
                            aria-label="Alur persetujuan payroll"
                            className="grid grid-cols-2 gap-y-3 rounded-xl border border-border/80 bg-muted/20 px-2 py-2.5 sm:grid-cols-4"
                        >
                            {[
                                {
                                    key: 'draft',
                                    label: 'Draft & Hitung',
                                    sub: selectedRun.creator_name
                                        ? `Dibuat: ${selectedRun.creator_name}`
                                        : 'Menunggu perhitungan',
                                    state:
                                        selectedRun.status === 'draft'
                                            ? 'active'
                                            : 'done',
                                },
                                {
                                    key: 'review',
                                    label: 'Review & Approval',
                                    sub: selectedRun.submitted_by_name
                                        ? `Diajukan: ${selectedRun.submitted_by_name}`
                                        : selectedRun.status === 'review'
                                          ? 'Menunggu keputusan'
                                          : 'Belum diajukan',
                                    state:
                                        selectedRun.status === 'review'
                                            ? 'waiting'
                                            : ['finalized', 'paid'].includes(
                                                    selectedRun.status,
                                                )
                                              ? 'done'
                                              : 'upcoming',
                                },
                                {
                                    key: 'finalized',
                                    label: 'Disetujui & Kunci',
                                    sub: selectedRun.approved_by_name
                                        ? `Oleh: ${selectedRun.approved_by_name}`
                                        : selectedRun.status === 'finalized'
                                          ? 'Siap dibayarkan'
                                          : 'Belum dikunci',
                                    state:
                                        selectedRun.status === 'finalized'
                                            ? 'active'
                                            : selectedRun.status === 'paid'
                                              ? 'done'
                                              : 'upcoming',
                                },
                                {
                                    key: 'paid',
                                    label: 'Dibayar',
                                    sub:
                                        selectedRun.status === 'paid'
                                            ? selectedRun.paid_at
                                                ? formatDateId(
                                                      selectedRun.paid_at,
                                                  )
                                                : 'Slip gaji telah rilis'
                                            : 'Menunggu transfer bank',
                                    state:
                                        selectedRun.status === 'paid'
                                            ? 'done'
                                            : 'upcoming',
                                },
                            ].map((step, idx, arr) => {
                                const isDone = step.state === 'done';
                                const isWaiting = step.state === 'waiting';
                                const isActive = step.state === 'active';
                                const prevDone =
                                    idx > 0 && arr[idx - 1].state === 'done';
                                return (
                                    <li
                                        key={step.key}
                                        className="flex flex-col items-center gap-1.5 text-center"
                                    >
                                        <div className="flex w-full items-center">
                                            <span
                                                aria-hidden="true"
                                                className={`hidden h-0.5 flex-1 sm:block ${
                                                    idx === 0
                                                        ? 'bg-transparent'
                                                        : prevDone
                                                          ? 'bg-emerald-500/70'
                                                          : 'bg-border'
                                                }`}
                                            />
                                            <span
                                                className={`mx-1.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-semibold transition-colors ${
                                                    isDone
                                                        ? 'border-emerald-500 bg-emerald-500 text-white'
                                                        : isWaiting
                                                          ? 'border-amber-500 bg-amber-500/15 text-amber-500 ring-3 ring-amber-500/15'
                                                          : isActive
                                                            ? 'border-primary bg-primary/15 text-primary ring-3 ring-primary/15'
                                                            : 'border-border bg-card text-muted-foreground'
                                                }`}
                                            >
                                                {isDone ? (
                                                    <Check className="size-3 stroke-[2.75]" />
                                                ) : isWaiting ? (
                                                    <Clock className="size-3" />
                                                ) : (
                                                    idx + 1
                                                )}
                                            </span>
                                            <span
                                                aria-hidden="true"
                                                className={`hidden h-0.5 flex-1 sm:block ${
                                                    idx === arr.length - 1
                                                        ? 'bg-transparent'
                                                        : isDone
                                                          ? 'bg-emerald-500/70'
                                                          : 'bg-border'
                                                }`}
                                            />
                                        </div>
                                        <div className="min-w-0 px-1">
                                            <div
                                                className={`truncate text-[11.5px] leading-tight font-semibold ${
                                                    isWaiting
                                                        ? 'text-amber-600 dark:text-amber-400'
                                                        : isActive
                                                          ? 'text-primary'
                                                          : isDone
                                                            ? 'text-foreground'
                                                            : 'text-muted-foreground'
                                                }`}
                                            >
                                                {step.label}
                                            </div>
                                            <div className="mt-0.5 truncate text-[10.5px] text-muted-foreground">
                                                {step.sub}
                                            </div>
                                        </div>
                                    </li>
                                );
                            })}
                        </ol>

                        {selectedRun.rejection_reason && (
                            <Alert className="border-amber-500/40 bg-amber-500/10 py-2.5 text-xs">
                                <AlertTriangle className="size-4 text-amber-600" />
                                <AlertDescription>
                                    <strong>Dikembalikan ke Draft:</strong>{' '}
                                    {selectedRun.rejection_reason}
                                </AlertDescription>
                            </Alert>
                        )}

                        {selectedRun.status === 'paid' &&
                            selectedRun.payment_notes && (
                                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3 py-2 text-xs text-muted-foreground">
                                    <strong className="text-foreground">
                                        Catatan Pembayaran:
                                    </strong>{' '}
                                    {selectedRun.payment_notes}
                                </div>
                            )}

                        {/* Pre-flight Anomaly Checks */}
                        {preflightChecks.length > 0 && (
                            <div
                                className={`space-y-1.5 rounded-xl border p-3 text-xs ${
                                    hasErrorChecks
                                        ? 'border-destructive/40 bg-destructive/8'
                                        : 'border-amber-500/35 bg-amber-500/8'
                                }`}
                            >
                                <div
                                    className={`flex items-center gap-1.5 font-semibold ${
                                        hasErrorChecks
                                            ? 'text-destructive'
                                            : 'text-amber-700 dark:text-amber-300'
                                    }`}
                                >
                                    <AlertTriangle className="size-3.5" />
                                    Pemeriksaan Pra-Approval (
                                    {preflightChecks.length} temuan)
                                </div>
                                <div className="space-y-1">
                                    {preflightChecks.map((check) => {
                                        const isExpanded =
                                            expandedCheckCode === check.code;
                                        return (
                                            <div key={check.code}>
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span className="flex items-center gap-1.5">
                                                        <Badge
                                                            variant={
                                                                check.severity ===
                                                                'error'
                                                                    ? 'destructive'
                                                                    : 'warning'
                                                            }
                                                            className="px-1.5 py-0 text-[9.5px]"
                                                        >
                                                            {check.severity ===
                                                            'error'
                                                                ? 'Periksa'
                                                                : 'Info'}
                                                        </Badge>
                                                        <span>
                                                            {check.message}
                                                        </span>
                                                    </span>
                                                    {check.employees.length >
                                                        0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setExpandedCheckCode(
                                                                    isExpanded
                                                                        ? null
                                                                        : check.code,
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                                                        >
                                                            {isExpanded
                                                                ? 'Sembunyikan'
                                                                : `Lihat (${check.employees.length})`}
                                                            {isExpanded ? (
                                                                <ChevronUp className="size-3" />
                                                            ) : (
                                                                <ChevronDown className="size-3" />
                                                            )}
                                                        </button>
                                                    )}
                                                </div>
                                                {isExpanded && (
                                                    <div className="mt-1 rounded-lg bg-background/70 px-2.5 py-1.5 text-[11px] text-muted-foreground">
                                                        {check.employees.join(
                                                            ', ',
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Month-over-Month Variance Summary */}
                        {varianceComparison && (
                            <div className="space-y-2 rounded-xl border bg-muted/20 p-3 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="font-medium text-muted-foreground">
                                        Perbandingan vs{' '}
                                        <span className="text-foreground">
                                            {varianceComparison.prev_label}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-3 tabular-nums">
                                        <span className="inline-flex items-center gap-1">
                                            THP:
                                            <strong
                                                className={
                                                    varianceComparison.thp_diff >
                                                    0
                                                        ? 'text-amber-600 dark:text-amber-400'
                                                        : varianceComparison.thp_diff <
                                                            0
                                                          ? 'text-emerald-600 dark:text-emerald-400'
                                                          : ''
                                                }
                                            >
                                                {varianceComparison.thp_diff >
                                                    0 && (
                                                    <ArrowUpRight className="inline size-3" />
                                                )}
                                                {varianceComparison.thp_diff <
                                                    0 && (
                                                    <ArrowDownRight className="inline size-3" />
                                                )}
                                                {formatSignedRupiah(
                                                    varianceComparison.thp_diff,
                                                )}
                                            </strong>
                                            {varianceComparison.thp_diff_pct !==
                                                null && (
                                                <span className="text-muted-foreground">
                                                    (
                                                    {formatSignedPct(
                                                        varianceComparison.thp_diff_pct,
                                                    )}
                                                    )
                                                </span>
                                            )}
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            Biaya:
                                            <strong>
                                                {formatSignedRupiah(
                                                    varianceComparison.cost_diff,
                                                )}
                                            </strong>
                                            {varianceComparison.cost_diff_pct !==
                                                null && (
                                                <span className="text-muted-foreground">
                                                    (
                                                    {formatSignedPct(
                                                        varianceComparison.cost_diff_pct,
                                                    )}
                                                    )
                                                </span>
                                            )}
                                        </span>
                                        {varianceComparison.new_employees
                                            .length > 0 && (
                                            <Badge
                                                variant="info"
                                                className="px-1.5 py-0 text-[11px]"
                                            >
                                                +
                                                {
                                                    varianceComparison
                                                        .new_employees.length
                                                }{' '}
                                                baru
                                            </Badge>
                                        )}
                                        {varianceComparison.removed_employees
                                            .length > 0 && (
                                            <Badge
                                                variant="outline"
                                                className="px-1.5 py-0 text-[11px]"
                                            >
                                                -
                                                {
                                                    varianceComparison
                                                        .removed_employees
                                                        .length
                                                }{' '}
                                                keluar
                                            </Badge>
                                        )}
                                        {varianceComparison.swings.length >
                                            0 && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setShowSwings(
                                                        (prev) => !prev,
                                                    )
                                                }
                                                className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                                            >
                                                {
                                                    varianceComparison.swings
                                                        .length
                                                }{' '}
                                                selisih ≥10%
                                                {showSwings ? (
                                                    <ChevronUp className="size-3" />
                                                ) : (
                                                    <ChevronDown className="size-3" />
                                                )}
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {showSwings &&
                                    varianceComparison.swings.length > 0 && (
                                        <div className="divide-y divide-border/60 rounded-lg border bg-card">
                                            {varianceComparison.swings.map(
                                                (sw) => (
                                                    <div
                                                        key={sw.nip}
                                                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 tabular-nums"
                                                    >
                                                        <span>
                                                            <strong className="font-medium">
                                                                {sw.name}
                                                            </strong>{' '}
                                                            <span className="text-muted-foreground">
                                                                ({sw.nip})
                                                            </span>
                                                        </span>
                                                        <span className="flex items-center gap-2">
                                                            <span className="text-muted-foreground">
                                                                {formatRupiah(
                                                                    sw.prev_thp,
                                                                )}{' '}
                                                                →{' '}
                                                                {formatRupiah(
                                                                    sw.curr_thp,
                                                                )}
                                                            </span>
                                                            <Badge
                                                                variant={
                                                                    sw.diff > 0
                                                                        ? 'warning'
                                                                        : 'info'
                                                                }
                                                                className="px-1.5 py-0 text-[11px]"
                                                            >
                                                                {formatSignedPct(
                                                                    sw.pct,
                                                                )}
                                                            </Badge>
                                                        </span>
                                                    </div>
                                                ),
                                            )}
                                        </div>
                                    )}
                            </div>
                        )}
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b text-left text-xs text-muted-foreground">
                                        <th className="py-2 pr-3 font-medium">
                                            Karyawan
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            PTKP / TER
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Penerimaan
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            BPJS Kary.
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            PPh 21
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            THP
                                        </th>
                                        <th className="py-2 text-right font-medium">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/70">
                                    {selectedRunItems.map((row) => (
                                        <tr key={row.public_id}>
                                            <td className="py-2.5 pr-3">
                                                <div className="flex flex-wrap items-center gap-1.5 font-medium">
                                                    <span>{row.full_name}</span>
                                                    {row.manual_lines.length >
                                                        0 && (
                                                        <Badge
                                                            variant="info"
                                                            className="px-1.5 py-0 text-[9.5px]"
                                                        >
                                                            +
                                                            {
                                                                row.manual_lines
                                                                    .length
                                                            }{' '}
                                                            manual
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {row.nip} ·{' '}
                                                    {row.branch_code}
                                                    {selectedRun.run_type ===
                                                    'regular'
                                                        ? ` · ${row.present_days} hr`
                                                        : ''}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-3 text-xs">
                                                <div className="flex items-center gap-1">
                                                    <span>
                                                        {row.ptkp_snapshot}
                                                    </span>
                                                    {row.tax_method_snapshot ===
                                                        'gross_up' && (
                                                        <Badge
                                                            variant="info"
                                                            className="px-1 py-0 text-[9px]"
                                                        >
                                                            Gross-Up
                                                        </Badge>
                                                    )}
                                                    {row.tax_method_snapshot ===
                                                        'nett' && (
                                                        <Badge
                                                            variant="success"
                                                            className="px-1 py-0 text-[9px]"
                                                        >
                                                            Nett
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="text-muted-foreground">
                                                    {row.ter_category
                                                        ? `TER ${row.ter_category} ${((row.ter_rate ?? 0) * 100).toFixed(2)}%`
                                                        : 'Pasal 17'}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                                                {formatRupiah(
                                                    row.total_earnings,
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                                                {formatRupiah(
                                                    row.bpjs_employee,
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                                                <div
                                                    className={
                                                        row.pph21_amount < 0
                                                            ? 'text-emerald-600 dark:text-emerald-400'
                                                            : ''
                                                    }
                                                    title={
                                                        row.pph21_amount < 0
                                                            ? 'PPh 21 lebih bayar: kelebihan potong pajak sebelumnya dikembalikan dan menambah Take Home Pay karyawan.'
                                                            : undefined
                                                    }
                                                >
                                                    <div>
                                                        {formatRupiah(
                                                            row.pph21_amount,
                                                        )}
                                                    </div>
                                                    {row.pph21_amount < 0 && (
                                                        <div className="text-[10.5px] font-medium">
                                                            Lebih bayar
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap tabular-nums">
                                                <span
                                                    className={
                                                        row.take_home_pay < 0
                                                            ? 'text-destructive'
                                                            : ''
                                                    }
                                                >
                                                    {formatRupiah(
                                                        row.take_home_pay,
                                                    )}
                                                </span>
                                            </td>
                                            <td className="py-2.5 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1">
                                                    {selectedRun.status ===
                                                        'draft' &&
                                                        canFinance && (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={() =>
                                                                    setAdjustItemId(
                                                                        row.public_id,
                                                                    )
                                                                }
                                                            >
                                                                <SlidersHorizontal className="size-3.5" />
                                                                {selectedRun.run_type ===
                                                                'bonus'
                                                                    ? 'Bonus'
                                                                    : 'Sesuaikan'}
                                                            </Button>
                                                        )}
                                                    <Button
                                                        asChild
                                                        size="sm"
                                                        variant="ghost"
                                                    >
                                                        <Link
                                                            href={`/payroll/slip/${row.public_id}`}
                                                        >
                                                            <FileText className="size-3.5" />
                                                            Lihat
                                                        </Link>
                                                    </Button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Dialog: Penyesuaian Manual / Bonus */}
            <Dialog
                open={activeAdjustItem !== null}
                onOpenChange={(o) => !o && setAdjustItemId(null)}
            >
                <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>
                            {selectedRun?.run_type === 'bonus'
                                ? 'Input Bonus'
                                : selectedRun?.run_type === 'correction'
                                  ? 'Koreksi Off-Cycle'
                                  : 'Penyesuaian Tambahan'}{' '}
                            — {activeAdjustItem?.full_name}
                        </DialogTitle>
                        <DialogDescription>
                            {selectedRun?.run_type === 'thr'
                                ? 'THR otomatis dihitung sistem (lihat ringkasan di bawah). Form ini untuk menambah tunjangan/potongan di luar THR otomatis.'
                                : selectedRun?.run_type === 'bonus'
                                  ? 'Tambahkan bonus atau potongan untuk karyawan ini. PPh 21 & THP otomatis dihitung ulang.'
                                  : 'Tambahkan pendapatan atau potongan manual. PPh 21 & THP otomatis dihitung ulang dan tetap tersimpan saat "Hitung Ulang".'}
                        </DialogDescription>
                    </DialogHeader>

                    {activeAdjustItem && (
                        <div className="space-y-4">
                            {activeAdjustItem.auto_lines.length > 0 && (
                                <div className="space-y-1.5 rounded-xl border bg-muted/20 p-3 text-xs">
                                    <div className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                                        Komponen Otomatis Saat Ini (Read-Only)
                                    </div>
                                    <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                                        {activeAdjustItem.auto_lines.map(
                                            (line) => (
                                                <div
                                                    key={line.id}
                                                    className="flex items-center justify-between gap-2 tabular-nums"
                                                >
                                                    <span className="truncate text-muted-foreground">
                                                        {line.label}
                                                    </span>
                                                    <span
                                                        className={`shrink-0 font-medium ${
                                                            line.line_type ===
                                                            'deduction'
                                                                ? 'text-rose-600 dark:text-rose-400'
                                                                : line.line_type ===
                                                                    'benefit'
                                                                  ? 'text-muted-foreground'
                                                                  : ''
                                                        }`}
                                                    >
                                                        {line.line_type ===
                                                        'deduction'
                                                            ? '-'
                                                            : line.line_type ===
                                                                'earning'
                                                              ? '+'
                                                              : ''}
                                                        {formatRupiah(
                                                            line.amount,
                                                        )}
                                                    </span>
                                                </div>
                                            ),
                                        )}
                                    </div>
                                    <div className="flex items-center justify-between border-t pt-1.5 font-semibold tabular-nums">
                                        <span>Take Home Pay Saat Ini</span>
                                        <span>
                                            {formatRupiah(
                                                activeAdjustItem.take_home_pay,
                                            )}
                                        </span>
                                    </div>
                                </div>
                            )}

                            {activeAdjustItem.manual_lines.length > 0 && (
                                <div className="divide-y divide-border/70 rounded-xl border text-xs">
                                    {activeAdjustItem.manual_lines.map(
                                        (line) => (
                                            <div
                                                key={line.id}
                                                className="flex items-center justify-between gap-2 px-3 py-2"
                                            >
                                                <div>
                                                    <div className="font-medium">
                                                        {line.label}
                                                    </div>
                                                    <div className="text-[11px] text-muted-foreground">
                                                        {line.line_type ===
                                                        'earning'
                                                            ? 'Pendapatan'
                                                            : 'Potongan'}
                                                        {line.line_type ===
                                                        'earning'
                                                            ? line.is_taxable
                                                                ? ' · Kena PPh 21'
                                                                : ' · Non-Pajak'
                                                            : ''}
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className={`font-semibold tabular-nums ${
                                                            line.line_type ===
                                                            'earning'
                                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                                : 'text-rose-600 dark:text-rose-400'
                                                        }`}
                                                    >
                                                        {line.line_type ===
                                                        'earning'
                                                            ? '+'
                                                            : '-'}
                                                        {formatRupiah(
                                                            line.amount,
                                                        )}
                                                    </span>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="size-7 text-destructive hover:text-destructive"
                                                        onClick={() =>
                                                            removeManualLine(
                                                                activeAdjustItem.public_id,
                                                                line.id,
                                                            )
                                                        }
                                                    >
                                                        <Trash2 className="size-3.5" />
                                                    </Button>
                                                </div>
                                            </div>
                                        ),
                                    )}
                                </div>
                            )}

                            <form
                                onSubmit={submitAdjustment}
                                className="space-y-3"
                            >
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="grid gap-1.5">
                                        <Label>Jenis Komponen</Label>
                                        <Select
                                            value={adjustForm.data.line_type}
                                            onValueChange={(v) =>
                                                adjustForm.setData(
                                                    'line_type',
                                                    v as
                                                        | 'earning'
                                                        | 'deduction',
                                                )
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="earning">
                                                    Pendapatan / Bonus
                                                </SelectItem>
                                                <SelectItem value="deduction">
                                                    Potongan Khusus
                                                </SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="adj-amount">
                                            Nominal (Rp) *
                                        </Label>
                                        <RupiahInput
                                            id="adj-amount"
                                            value={adjustForm.data.amount}
                                            onValueChange={(v) =>
                                                adjustForm.setData('amount', v)
                                            }
                                            placeholder={
                                                selectedRun?.run_type === 'thr'
                                                    ? '250.000'
                                                    : '500.000'
                                            }
                                            required
                                        />
                                        <InputError
                                            message={adjustForm.errors.amount}
                                        />
                                    </div>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="adj-label">
                                        Keterangan *
                                    </Label>
                                    <Input
                                        id="adj-label"
                                        value={adjustForm.data.label}
                                        onChange={(e) =>
                                            adjustForm.setData(
                                                'label',
                                                e.target.value,
                                            )
                                        }
                                        placeholder={
                                            selectedRun?.run_type === 'thr'
                                                ? 'Contoh: Bingkisan Lebaran / Tambahan THR'
                                                : selectedRun?.run_type ===
                                                    'correction'
                                                  ? 'Contoh: Rapel Gaji / Koreksi Lembur'
                                                  : 'Contoh: Bonus Kinerja Q4 / Rapel Uang Makan'
                                        }
                                        required
                                    />
                                    <InputError
                                        message={adjustForm.errors.label}
                                    />
                                </div>
                                {adjustForm.data.line_type === 'earning' && (
                                    <label className="flex items-center gap-2 text-xs">
                                        <Checkbox
                                            checked={adjustForm.data.is_taxable}
                                            onCheckedChange={(v) =>
                                                adjustForm.setData(
                                                    'is_taxable',
                                                    Boolean(v),
                                                )
                                            }
                                        />
                                        Masukkan ke perhitungan Bruto PPh 21
                                    </label>
                                )}
                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setAdjustItemId(null)}
                                    >
                                        Tutup
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={adjustForm.processing}
                                    >
                                        {adjustForm.processing && <Spinner />}
                                        Tambah Komponen
                                    </Button>
                                </DialogFooter>
                            </form>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* Dialog: Tandai Dibayar */}
            <Dialog open={payDialogOpen} onOpenChange={setPayDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Tandai Payroll Sudah Dibayar</DialogTitle>
                        <DialogDescription>
                            Catat tanggal transfer dan nomor referensi batch
                            bank (opsional) untuk arsip rekonsiliasi Finance.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitPay} className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label htmlFor="pay-date-actual">
                                Tanggal Transfer
                            </Label>
                            <Input
                                id="pay-date-actual"
                                type="date"
                                value={payForm.data.paid_at}
                                onChange={(e) =>
                                    payForm.setData('paid_at', e.target.value)
                                }
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="pay-ref">
                                Nomor Referensi Bank (Opsional)
                            </Label>
                            <Input
                                id="pay-ref"
                                value={payForm.data.payment_reference}
                                onChange={(e) =>
                                    payForm.setData(
                                        'payment_reference',
                                        e.target.value,
                                    )
                                }
                                placeholder="Contoh: BCA-PYR-202612-001"
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="pay-notes">
                                Catatan (Opsional)
                            </Label>
                            <Input
                                id="pay-notes"
                                value={payForm.data.payment_notes}
                                onChange={(e) =>
                                    payForm.setData(
                                        'payment_notes',
                                        e.target.value,
                                    )
                                }
                                placeholder="Transfer batch KlikBCA pukul 09.15 WIB"
                            />
                        </div>
                        <label className="flex items-center gap-2 text-xs">
                            <Checkbox
                                checked={payForm.data.send_emails}
                                onCheckedChange={(v) =>
                                    payForm.setData('send_emails', Boolean(v))
                                }
                            />
                            Kirim email notifikasi slip gaji ke seluruh karyawan
                        </label>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setPayDialogOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={payForm.processing}>
                                {payForm.processing && <Spinner />}
                                Konfirmasi Dibayar
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Dialog: Isi Bonus Massal */}
            <Dialog open={bulkBonusOpen} onOpenChange={setBulkBonusOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Isi Bonus Massal</DialogTitle>
                        <DialogDescription>
                            Terapkan bonus ke seluruh{' '}
                            <strong>{selectedRunItems.length} karyawan</strong>{' '}
                            sekaligus. PPh 21 &amp; THP otomatis dihitung ulang.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitBulkBonus} className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label>Metode Perhitungan</Label>
                            <Select
                                value={bulkBonusForm.data.mode}
                                onValueChange={(v) =>
                                    bulkBonusForm.setData(
                                        'mode',
                                        v as 'fixed' | 'pct_fixed_wage',
                                    )
                                }
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="fixed">
                                        Nominal Tetap per Karyawan (Rp)
                                    </SelectItem>
                                    <SelectItem value="pct_fixed_wage">
                                        Persentase Upah Tetap (% Gaji + Tunj.
                                        Tetap)
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {bulkBonusForm.data.mode === 'fixed' ? (
                            <div className="grid gap-1.5">
                                <Label htmlFor="bulk-bonus-amount">
                                    Nominal Bonus (Rp) *
                                </Label>
                                <RupiahInput
                                    id="bulk-bonus-amount"
                                    value={bulkBonusForm.data.amount}
                                    onValueChange={(v) =>
                                        bulkBonusForm.setData('amount', v)
                                    }
                                    placeholder="2.000.000"
                                    required
                                />
                                <InputError
                                    message={bulkBonusForm.errors.amount}
                                />
                            </div>
                        ) : (
                            <div className="grid gap-1.5">
                                <Label htmlFor="bulk-bonus-pct">
                                    Persentase Upah Tetap (%) *
                                </Label>
                                <Input
                                    id="bulk-bonus-pct"
                                    type="number"
                                    min={1}
                                    max={1000}
                                    step="0.5"
                                    value={bulkBonusForm.data.percentage}
                                    onChange={(e) =>
                                        bulkBonusForm.setData(
                                            'percentage',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="100"
                                    required
                                />
                                <p className="text-[11px] text-muted-foreground">
                                    Contoh: <code>100</code> = 1× gaji pokok +
                                    tunjangan tetap, <code>50</code> = 0,5×.
                                </p>
                                <InputError
                                    message={bulkBonusForm.errors.percentage}
                                />
                            </div>
                        )}
                        <div className="grid gap-1.5">
                            <Label htmlFor="bulk-bonus-label">
                                Keterangan Slip *
                            </Label>
                            <Input
                                id="bulk-bonus-label"
                                value={bulkBonusForm.data.label}
                                onChange={(e) =>
                                    bulkBonusForm.setData(
                                        'label',
                                        e.target.value,
                                    )
                                }
                                placeholder="Bonus Akhir Tahun 2026"
                                required
                            />
                            <InputError message={bulkBonusForm.errors.label} />
                        </div>
                        <div className="space-y-2 pt-1 text-xs">
                            <label className="flex items-center gap-2">
                                <Checkbox
                                    checked={bulkBonusForm.data.is_taxable}
                                    onCheckedChange={(v) =>
                                        bulkBonusForm.setData(
                                            'is_taxable',
                                            Boolean(v),
                                        )
                                    }
                                />
                                Masukkan ke perhitungan Bruto PPh 21
                            </label>
                            <label className="flex items-center gap-2">
                                <Checkbox
                                    checked={
                                        bulkBonusForm.data.replace_existing
                                    }
                                    onCheckedChange={(v) =>
                                        bulkBonusForm.setData(
                                            'replace_existing',
                                            Boolean(v),
                                        )
                                    }
                                />
                                Ganti baris bonus manual yang sudah ada
                                sebelumnya
                            </label>
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setBulkBonusOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={bulkBonusForm.processing}
                            >
                                {bulkBonusForm.processing && <Spinner />}
                                Terapkan ke Semua
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Dialog: Reopen (Super Admin only) */}
            <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Buka Kembali Payroll?</DialogTitle>
                        <DialogDescription>
                            Hanya Super Admin. Cicilan kasbon & reimbursement
                            pada run ini akan dikembalikan dan alasan wajib
                            dicatat di audit log.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitReopen} className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label htmlFor="reopen-reason">Alasan *</Label>
                            <Input
                                id="reopen-reason"
                                value={reopenForm.data.reason}
                                onChange={(e) =>
                                    reopenForm.setData('reason', e.target.value)
                                }
                                placeholder="Koreksi lembur yang terlambat disetujui"
                                required
                            />
                            <InputError message={reopenForm.errors.reason} />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setReopenOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={reopenForm.processing}
                            >
                                {reopenForm.processing && <Spinner />}
                                Buka Kembali
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Dialog: Return review to draft */}
            <Dialog open={rejectReviewOpen} onOpenChange={setRejectReviewOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Kembalikan Payroll ke Draft?</DialogTitle>
                        <DialogDescription>
                            Catatan koreksi wajib diisi agar Tim Finance
                            mengetahui bagian yang perlu diperbaiki.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitRejectReview} className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label htmlFor="reject-review-reason">
                                Alasan Pengembalian *
                            </Label>
                            <Input
                                id="reject-review-reason"
                                value={rejectReviewForm.data.reason}
                                onChange={(e) =>
                                    rejectReviewForm.setData(
                                        'reason',
                                        e.target.value,
                                    )
                                }
                                placeholder="Contoh: Lembur cabang BDG belum masuk"
                                required
                            />
                            <InputError
                                message={rejectReviewForm.errors.reason}
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setRejectReviewOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={rejectReviewForm.processing}
                            >
                                {rejectReviewForm.processing && <Spinner />}
                                Kembalikan ke Draft
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={finalizeOpen}
                onOpenChange={setFinalizeOpen}
                title="Finalisasi & Kunci Payroll?"
                description="Snapshot slip gaji akan disimpan permanen, cicilan kasbon dipotong dari sisa saldo, dan reimbursement via payroll ditandai dibayar."
                confirmLabel="Ya, Finalisasi"
                destructive={false}
                onConfirm={() => {
                    if (!selectedRun) return;
                    router.post(
                        `/payroll/run/${selectedRun.public_id}/finalisasi`,
                        {},
                        { onFinish: () => setFinalizeOpen(false) },
                    );
                }}
            />

            <ConfirmDialog
                open={deleteDraftOpen}
                onOpenChange={setDeleteDraftOpen}
                title={`Hapus Draft "${selectedRun?.label ?? ''}"?`}
                description="Seluruh item hitungan draft akan dihapus dan cicilan kasbon yang sempat tertahan akan dikembalikan ke status terjadwal."
                confirmLabel="Ya, Hapus Draft"
                onConfirm={() => {
                    if (!selectedRun) return;
                    router.delete(`/payroll/run/${selectedRun.public_id}`, {
                        onFinish: () => setDeleteDraftOpen(false),
                    });
                }}
            />
        </div>
    );
}
