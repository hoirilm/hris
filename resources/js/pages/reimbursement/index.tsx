import { Head, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Banknote,
    Check,
    CheckSquare,
    Clock,
    Download,
    Eye,
    Info,
    Paperclip,
    Pencil,
    Plus,
    Receipt,
    Send,
    Tag,
    X,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { GroupedTabBar, type TabGroup } from '@/components/grouped-tab-bar';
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
import { ReimbursementStepper } from './stepper';

type Category = {
    id: number;
    code: string;
    name: string;
    monthly_limit: number | null;
    annual_limit: number | null;
    requires_receipt: boolean;
    is_taxable: boolean;
    is_active: boolean;
};

type UsageRow = {
    category_id: number;
    code: string;
    name: string;
    requires_receipt: boolean;
    is_taxable: boolean;
    monthly_used: number;
    monthly_limit: number | null;
    annual_used: number;
    annual_limit: number | null;
};

type ClaimRow = {
    public_id: string;
    category_name: string | null;
    category_code: string | null;
    transaction_date: string;
    merchant: string;
    amount: number;
    approved_amount: number | null;
    effective_amount: number;
    description: string;
    status: string;
    payout_method: 'separate' | 'payroll';
    receipt_name: string | null;
    receipt_url: string | null;
    receipt_inline_url: string | null;
    manager_approver_name: string | null;
    expected_manager_name: string | null;
    finance_approver_name: string | null;
    decision_note: string | null;
    paid_at: string | null;
    duplicate_hint: string | null;
    age_days: number;
    is_old_receipt: boolean;
    quota_usage: {
        monthly_used: number;
        monthly_limit: number | null;
        annual_used: number;
        annual_limit: number | null;
    } | null;
    employee?: {
        public_id: string;
        nip: string;
        full_name: string;
        branch_code: string | null;
        branch_name: string | null;
    };
};

type Props = {
    activeTab: string;
    today: string;
    hasEmployeeProfile: boolean;
    canApprove: boolean;
    isFinance: boolean;
    categories: Category[];
    myUsage: UsageRow[];
    myClaims: ClaimRow[];
    pendingQueue: ClaimRow[];
    financeRecords: ClaimRow[];
    financeStats: {
        awaiting_payout: number;
        awaiting_amount: number;
        paid_month_count: number;
        paid_month_amount: number;
    };
    statusFilter: string;
};

const statusLabel: Record<string, string> = {
    pending_manager: 'Menunggu Atasan',
    pending_finance: 'Menunggu Finance',
    approved: 'Disetujui (Siap Cair)',
    paid: 'Dibayar',
    rejected: 'Ditolak',
    cancelled: 'Dibatalkan',
};

const statusVariant = (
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

export default function ReimbursementIndex(props: Props) {
    const activeCategories = props.categories.filter((c) => c.is_active);
    const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
    const [detailClaim, setDetailClaim] = useState<ClaimRow | null>(null);
    const [cancelTarget, setCancelTarget] = useState<string | null>(null);
    const [cancelling, setCancelling] = useState(false);

    const [decisionTarget, setDecisionTarget] = useState<{
        claim: ClaimRow;
        decision: 'approve' | 'reject';
    } | null>(null);

    const [catDialogOpen, setCatDialogOpen] = useState(false);
    const [editingCat, setEditingCat] = useState<Category | null>(null);

    const claimForm = useForm<{
        category_id: string;
        transaction_date: string;
        merchant: string;
        amount: string;
        payout_method: 'separate' | 'payroll';
        description: string;
        receipt: File | null;
    }>({
        category_id: activeCategories[0] ? String(activeCategories[0].id) : '',
        transaction_date: props.today,
        merchant: '',
        amount: '',
        payout_method: 'separate',
        description: '',
        receipt: null,
    });

    const decisionForm = useForm({
        decision: 'approve' as 'approve' | 'reject',
        payout_method: 'separate' as 'separate' | 'payroll',
        approved_amount: '',
        decision_note: '',
    });

    const catForm = useForm({
        code: '',
        name: '',
        monthly_limit: '',
        annual_limit: '',
        requires_receipt: true,
        is_taxable: false,
        is_active: true,
    });

    const selectedCategory = activeCategories.find(
        (c) => String(c.id) === claimForm.data.category_id,
    );

    const tabGroups: TabGroup[] = [
        {
            id: 'personal',
            label: 'Saya',
            tone: 'personal',
            items: [{ id: 'klaim', label: 'Klaim Saya', icon: Receipt }],
        },
        {
            id: 'management',
            label: props.isFinance ? 'Tim & Finance' : 'Tim',
            tone: 'management',
            items: [
                ...(props.canApprove
                    ? [
                          {
                              id: 'persetujuan',
                              label: 'Persetujuan',
                              icon: CheckSquare,
                              badge: props.pendingQueue.length,
                          },
                      ]
                    : []),
                ...(props.isFinance
                    ? [
                          {
                              id: 'pencairan',
                              label: 'Pencairan & Laporan',
                              icon: Banknote,
                              badge: props.financeStats.awaiting_payout,
                          },
                          {
                              id: 'kategori',
                              label: 'Kategori & Plafon',
                              icon: Tag,
                          },
                      ]
                    : []),
            ],
        },
    ];

    const switchTab = (tabId: string) => {
        router.get(
            '/reimbursement',
            { tab: tabId },
            { preserveState: true, preserveScroll: true },
        );
    };

    const submitClaim = (e: React.FormEvent) => {
        e.preventDefault();
        claimForm.post('/reimbursement', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () =>
                claimForm.reset('merchant', 'amount', 'description', 'receipt'),
        });
    };

    const confirmCancel = () => {
        if (!cancelTarget) return;
        setCancelling(true);
        router.post(
            `/reimbursement/${cancelTarget}/batal`,
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setCancelling(false);
                    setCancelTarget(null);
                },
            },
        );
    };

    const openDecision = (claim: ClaimRow, decision: 'approve' | 'reject') => {
        setDecisionTarget({ claim, decision });
        decisionForm.setData({
            decision,
            payout_method: claim.payout_method,
            approved_amount: String(claim.effective_amount ?? claim.amount),
            decision_note: '',
        });
    };

    const submitDecision = (e: React.FormEvent) => {
        e.preventDefault();
        if (!decisionTarget) return;
        decisionForm.transform((d) => ({
            decision: d.decision,
            payout_method: d.payout_method,
            decision_note: d.decision_note,
            ...(decisionTarget.decision === 'approve' &&
            d.approved_amount !== ''
                ? { approved_amount: Number(d.approved_amount) }
                : {}),
        }));
        decisionForm.post(
            `/reimbursement/${decisionTarget.claim.public_id}/keputusan`,
            {
                preserveScroll: true,
                onSuccess: () => setDecisionTarget(null),
            },
        );
    };

    const openNewCat = () => {
        setEditingCat(null);
        catForm.setData({
            code: '',
            name: '',
            monthly_limit: '',
            annual_limit: '',
            requires_receipt: true,
            is_taxable: false,
            is_active: true,
        });
        setCatDialogOpen(true);
    };

    const openEditCat = (cat: Category) => {
        setEditingCat(cat);
        catForm.setData({
            code: cat.code,
            name: cat.name,
            monthly_limit:
                cat.monthly_limit !== null ? String(cat.monthly_limit) : '',
            annual_limit:
                cat.annual_limit !== null ? String(cat.annual_limit) : '',
            requires_receipt: cat.requires_receipt,
            is_taxable: cat.is_taxable,
            is_active: cat.is_active,
        });
        setCatDialogOpen(true);
    };

    const submitCat = (e: React.FormEvent) => {
        e.preventDefault();
        catForm.transform((d) => ({
            ...d,
            monthly_limit:
                d.monthly_limit === '' ? null : Number(d.monthly_limit),
            annual_limit: d.annual_limit === '' ? null : Number(d.annual_limit),
        }));
        if (editingCat) {
            catForm.put(`/reimbursement/kategori/${editingCat.id}`, {
                preserveScroll: true,
                onSuccess: () => setCatDialogOpen(false),
            });
        } else {
            catForm.post('/reimbursement/kategori', {
                preserveScroll: true,
                onSuccess: () => setCatDialogOpen(false),
            });
        }
    };

    const renderReceiptLink = (c: ClaimRow) => {
        if (!c.receipt_url) return null;
        return (
            <div className="flex flex-wrap items-center gap-3 text-xs">
                {c.receipt_inline_url && (
                    <button
                        type="button"
                        onClick={() => setReceiptPreview(c.receipt_inline_url)}
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                        <Eye className="size-3.5" />
                        Lihat Struk
                    </button>
                )}
                <a
                    href={c.receipt_url}
                    className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                    <Paperclip className="size-3.5" />
                    {c.receipt_name ?? 'Unduh Bukti'}
                </a>
            </div>
        );
    };

    return (
        <>
            <Head title="Reimbursement" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">
                        Reimbursement
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Klaim biaya operasional dengan bukti struk privat,
                        validasi plafon otomatis, dan persetujuan berjenjang.
                    </p>
                </div>

                <GroupedTabBar
                    groups={tabGroups}
                    activeTab={props.activeTab}
                    onSelect={switchTab}
                    ariaLabel="Menu Reimbursement"
                />

                {/* TAB 1: Klaim Saya */}
                {props.activeTab === 'klaim' &&
                    (!props.hasEmployeeProfile ? (
                        <Alert>
                            <AlertDescription>
                                Akun ini belum terhubung ke profil karyawan
                                sehingga tidak memiliki pengajuan klaim pribadi.
                            </AlertDescription>
                        </Alert>
                    ) : (
                        <div className="space-y-5">
                            {/* Quota usage strip */}
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                                {props.myUsage.map((u) => {
                                    const pct = u.monthly_limit
                                        ? Math.min(
                                              100,
                                              Math.round(
                                                  (u.monthly_used /
                                                      u.monthly_limit) *
                                                      100,
                                              ),
                                          )
                                        : 0;
                                    return (
                                        <Card
                                            key={u.category_id}
                                            className="gap-2 py-4"
                                        >
                                            <CardContent className="space-y-2 px-4">
                                                <div className="truncate text-xs font-semibold">
                                                    {u.name}
                                                </div>
                                                <div className="text-sm font-semibold tabular-nums">
                                                    {formatRupiah(
                                                        u.monthly_used,
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {u.monthly_limit
                                                        ? `Plafon ${formatRupiah(u.monthly_limit)}/bln`
                                                        : 'Tanpa plafon bulanan'}
                                                </div>
                                                {u.monthly_limit && (
                                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                                        <div
                                                            className={`h-full rounded-full ${
                                                                pct >= 90
                                                                    ? 'bg-rose-500'
                                                                    : pct >= 70
                                                                      ? 'bg-amber-500'
                                                                      : 'bg-teal-500'
                                                            }`}
                                                            style={{
                                                                width: `${pct}%`,
                                                            }}
                                                        />
                                                    </div>
                                                )}
                                            </CardContent>
                                        </Card>
                                    );
                                })}
                            </div>

                            <div className="grid gap-5 lg:grid-cols-5">
                                {/* Form */}
                                <Card className="lg:col-span-2">
                                    <CardHeader>
                                        <CardTitle className="text-base">
                                            Ajukan Klaim Baru
                                        </CardTitle>
                                        <CardDescription>
                                            Bukti struk disimpan terenkripsi di
                                            disk privat & diakses via tautan
                                            bertanda tangan sementara.
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <form
                                            onSubmit={submitClaim}
                                            className="space-y-3.5"
                                        >
                                            <div className="grid gap-1.5">
                                                <Label>Kategori *</Label>
                                                <Select
                                                    value={
                                                        claimForm.data
                                                            .category_id
                                                    }
                                                    onValueChange={(v) =>
                                                        claimForm.setData(
                                                            'category_id',
                                                            v,
                                                        )
                                                    }
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Pilih kategori" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {activeCategories.map(
                                                            (c) => (
                                                                <SelectItem
                                                                    key={c.id}
                                                                    value={String(
                                                                        c.id,
                                                                    )}
                                                                >
                                                                    {c.name}
                                                                </SelectItem>
                                                            ),
                                                        )}
                                                    </SelectContent>
                                                </Select>
                                                <InputError
                                                    message={
                                                        claimForm.errors
                                                            .category_id
                                                    }
                                                />
                                            </div>

                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="grid gap-1.5">
                                                    <Label htmlFor="r-date">
                                                        Tanggal *
                                                    </Label>
                                                    <Input
                                                        id="r-date"
                                                        type="date"
                                                        value={
                                                            claimForm.data
                                                                .transaction_date
                                                        }
                                                        onChange={(e) =>
                                                            claimForm.setData(
                                                                'transaction_date',
                                                                e.target.value,
                                                            )
                                                        }
                                                        required
                                                    />
                                                    <InputError
                                                        message={
                                                            claimForm.errors
                                                                .transaction_date
                                                        }
                                                    />
                                                </div>
                                                <div className="grid gap-1.5">
                                                    <Label htmlFor="r-amount">
                                                        Nominal (Rp) *
                                                    </Label>
                                                    <RupiahInput
                                                        id="r-amount"
                                                        placeholder="150.000"
                                                        value={
                                                            claimForm.data
                                                                .amount
                                                        }
                                                        onValueChange={(v) =>
                                                            claimForm.setData(
                                                                'amount',
                                                                v,
                                                            )
                                                        }
                                                        required
                                                    />
                                                    <InputError
                                                        message={
                                                            claimForm.errors
                                                                .amount
                                                        }
                                                    />
                                                </div>
                                            </div>

                                            <div className="grid gap-1.5">
                                                <Label htmlFor="r-merchant">
                                                    Merchant / Toko / Klinik *
                                                </Label>
                                                <Input
                                                    id="r-merchant"
                                                    value={
                                                        claimForm.data.merchant
                                                    }
                                                    onChange={(e) =>
                                                        claimForm.setData(
                                                            'merchant',
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Contoh: Apotek Kimia Farma / Bluebird"
                                                    required
                                                />
                                                <InputError
                                                    message={
                                                        claimForm.errors
                                                            .merchant
                                                    }
                                                />
                                            </div>

                                            <div className="grid gap-1.5">
                                                <Label>Opsi Pencairan</Label>
                                                <Select
                                                    value={
                                                        claimForm.data
                                                            .payout_method
                                                    }
                                                    onValueChange={(v) =>
                                                        claimForm.setData(
                                                            'payout_method',
                                                            v as
                                                                | 'separate'
                                                                | 'payroll',
                                                        )
                                                    }
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="separate">
                                                            Transfer Terpisah
                                                        </SelectItem>
                                                        <SelectItem value="payroll">
                                                            Digabung ke Slip
                                                            Gaji
                                                        </SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </div>

                                            <div className="grid gap-1.5">
                                                <Label htmlFor="r-desc">
                                                    Keterangan *
                                                </Label>
                                                <Input
                                                    id="r-desc"
                                                    value={
                                                        claimForm.data
                                                            .description
                                                    }
                                                    onChange={(e) =>
                                                        claimForm.setData(
                                                            'description',
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Tujuan pengeluaran dinas / medis"
                                                    required
                                                />
                                                <InputError
                                                    message={
                                                        claimForm.errors
                                                            .description
                                                    }
                                                />
                                            </div>

                                            <div className="grid gap-1.5">
                                                <Label htmlFor="r-receipt">
                                                    Bukti Struk{' '}
                                                    {selectedCategory?.requires_receipt ? (
                                                        <span className="text-destructive">
                                                            * (Wajib)
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs font-normal text-muted-foreground">
                                                            (Opsional)
                                                        </span>
                                                    )}
                                                </Label>
                                                <Input
                                                    id="r-receipt"
                                                    type="file"
                                                    accept=".pdf,image/jpeg,image/png,image/webp"
                                                    onChange={(e) =>
                                                        claimForm.setData(
                                                            'receipt',
                                                            e.target
                                                                .files?.[0] ??
                                                                null,
                                                        )
                                                    }
                                                />
                                                <InputError
                                                    message={
                                                        claimForm.errors.receipt
                                                    }
                                                />
                                            </div>

                                            <Button
                                                type="submit"
                                                className="w-full"
                                                disabled={claimForm.processing}
                                            >
                                                {claimForm.processing ? (
                                                    <Spinner />
                                                ) : (
                                                    <Send className="size-4" />
                                                )}
                                                Kirim Klaim
                                            </Button>
                                        </form>
                                    </CardContent>
                                </Card>

                                {/* My Claims History */}
                                <Card className="lg:col-span-3">
                                    <CardHeader>
                                        <CardTitle className="text-base">
                                            Riwayat Klaim Saya
                                        </CardTitle>
                                        <CardDescription>
                                            Alur: Diajukan → Atasan → Finance →
                                            Dibayar
                                        </CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        {props.myClaims.length === 0 ? (
                                            <EmptyState
                                                icon={Receipt}
                                                title="Belum ada klaim"
                                                description="Ajukan klaim operasional atau medis Anda melalui formulir di samping."
                                            />
                                        ) : (
                                            <div className="divide-y divide-border/70">
                                                {props.myClaims.map((c) => (
                                                    <div
                                                        key={c.public_id}
                                                        className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                                                    >
                                                        <div className="space-y-1 text-sm">
                                                            <div className="flex flex-wrap items-center gap-2 font-medium">
                                                                <span>
                                                                    {c.merchant}
                                                                </span>
                                                                <Badge variant="outline">
                                                                    {
                                                                        c.category_name
                                                                    }
                                                                </Badge>
                                                                <Badge
                                                                    variant={statusVariant(
                                                                        c.status,
                                                                    )}
                                                                >
                                                                    {statusLabel[
                                                                        c.status
                                                                    ] ??
                                                                        c.status}
                                                                </Badge>
                                                            </div>
                                                            <div className="text-xs text-muted-foreground">
                                                                <strong className="font-semibold text-foreground tabular-nums">
                                                                    {formatRupiah(
                                                                        c.effective_amount,
                                                                    )}
                                                                </strong>
                                                                {c.approved_amount !==
                                                                    null &&
                                                                    c.approved_amount <
                                                                        c.amount && (
                                                                        <span className="ml-1 text-[11px] text-amber-700 dark:text-amber-300">
                                                                            (diajukan{' '}
                                                                            {formatRupiah(
                                                                                c.amount,
                                                                            )}
                                                                            )
                                                                        </span>
                                                                    )}{' '}
                                                                ·{' '}
                                                                {formatDateId(
                                                                    c.transaction_date,
                                                                )}{' '}
                                                                ·{' '}
                                                                {c.payout_method ===
                                                                'payroll'
                                                                    ? 'Via Payroll'
                                                                    : 'Transfer Terpisah'}
                                                            </div>
                                                            <div className="text-xs">
                                                                {c.description}
                                                            </div>
                                                            {renderReceiptLink(
                                                                c,
                                                            )}
                                                            {c.decision_note && (
                                                                <div className="text-xs text-muted-foreground italic">
                                                                    Catatan:{' '}
                                                                    {
                                                                        c.decision_note
                                                                    }
                                                                </div>
                                                            )}
                                                            <ReimbursementStepper
                                                                status={
                                                                    c.status
                                                                }
                                                                managerName={
                                                                    c.manager_approver_name
                                                                }
                                                                expectedManagerName={
                                                                    c.expected_manager_name
                                                                }
                                                                financeName={
                                                                    c.finance_approver_name
                                                                }
                                                            />
                                                        </div>
                                                        {[
                                                            'pending_manager',
                                                            'pending_finance',
                                                        ].includes(
                                                            c.status,
                                                        ) && (
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="sm"
                                                                className="shrink-0 text-destructive hover:text-destructive"
                                                                onClick={() =>
                                                                    setCancelTarget(
                                                                        c.public_id,
                                                                    )
                                                                }
                                                            >
                                                                <X className="size-3.5" />
                                                                Batalkan
                                                            </Button>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>
                            </div>
                        </div>
                    ))}

                {/* TAB 2: Persetujuan */}
                {props.activeTab === 'persetujuan' && props.canApprove && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center justify-between text-base">
                                Antrean Persetujuan Reimbursement
                                <Badge variant="secondary">
                                    {props.pendingQueue.length}
                                </Badge>
                            </CardTitle>
                            <CardDescription>
                                Verifikasi bukti struk sebelum menyetujui klaim
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {props.pendingQueue.length === 0 ? (
                                <EmptyState
                                    icon={CheckSquare}
                                    title="Semua klaim sudah diproses"
                                    description="Tidak ada pengajuan reimbursement yang menunggu persetujuan saat ini."
                                />
                            ) : (
                                <div className="divide-y divide-border/70">
                                    {props.pendingQueue.map((c) => (
                                        <div
                                            key={c.public_id}
                                            className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                                        >
                                            <div className="space-y-1 text-sm">
                                                <div className="flex flex-wrap items-center gap-2 font-semibold">
                                                    {c.employee?.full_name}
                                                    <Badge variant="outline">
                                                        {
                                                            c.employee
                                                                ?.branch_code
                                                        }
                                                    </Badge>
                                                    <Badge variant="warning">
                                                        {statusLabel[
                                                            c.status
                                                        ] ?? c.status}
                                                    </Badge>
                                                    {c.duplicate_hint && (
                                                        <Badge
                                                            variant="destructive"
                                                            className="gap-1"
                                                        >
                                                            <AlertTriangle className="size-3" />
                                                            Indikasi Duplikat
                                                        </Badge>
                                                    )}
                                                    {c.is_old_receipt && (
                                                        <Badge
                                                            variant="warning"
                                                            className="gap-1"
                                                        >
                                                            <Clock className="size-3" />
                                                            Nota {c.age_days}{' '}
                                                            hari
                                                        </Badge>
                                                    )}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {c.category_name} ·{' '}
                                                    {c.merchant} ·{' '}
                                                    {formatDateId(
                                                        c.transaction_date,
                                                    )}{' '}
                                                    ·{' '}
                                                    <strong className="font-semibold text-foreground tabular-nums">
                                                        {formatRupiah(
                                                            c.effective_amount,
                                                        )}
                                                    </strong>
                                                    {c.approved_amount !==
                                                        null &&
                                                        c.approved_amount <
                                                            c.amount && (
                                                            <span className="ml-1 text-[11px] text-amber-700 dark:text-amber-300">
                                                                (diajukan{' '}
                                                                {formatRupiah(
                                                                    c.amount,
                                                                )}
                                                                )
                                                            </span>
                                                        )}
                                                </div>
                                                {(c.duplicate_hint ||
                                                    c.quota_usage) && (
                                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-border/70 bg-muted/35 px-2.5 py-2 text-[11px] text-muted-foreground">
                                                        {c.quota_usage && (
                                                            <span className="tabular-nums">
                                                                Plafon bln ini:{' '}
                                                                <strong className="text-foreground">
                                                                    {formatRupiah(
                                                                        c
                                                                            .quota_usage
                                                                            .monthly_used,
                                                                    )}
                                                                </strong>
                                                                {c.quota_usage
                                                                    .monthly_limit
                                                                    ? ` / ${formatRupiah(c.quota_usage.monthly_limit)}`
                                                                    : ' (tanpa batas)'}
                                                                {c.quota_usage
                                                                    .annual_limit && (
                                                                    <>
                                                                        {' '}
                                                                        ·
                                                                        Tahunan:{' '}
                                                                        <strong className="text-foreground">
                                                                            {formatRupiah(
                                                                                c
                                                                                    .quota_usage
                                                                                    .annual_used,
                                                                            )}
                                                                        </strong>
                                                                        {' / '}
                                                                        {formatRupiah(
                                                                            c
                                                                                .quota_usage
                                                                                .annual_limit,
                                                                        )}
                                                                    </>
                                                                )}
                                                            </span>
                                                        )}
                                                        {c.duplicate_hint && (
                                                            <span className="font-medium text-rose-600 dark:text-rose-300">
                                                                {
                                                                    c.duplicate_hint
                                                                }
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                                <p className="text-xs">
                                                    {c.description}
                                                </p>
                                                {renderReceiptLink(c)}
                                                <ReimbursementStepper
                                                    status={c.status}
                                                    managerName={
                                                        c.manager_approver_name
                                                    }
                                                    expectedManagerName={
                                                        c.expected_manager_name
                                                    }
                                                    financeName={
                                                        c.finance_approver_name
                                                    }
                                                />
                                            </div>
                                            <div className="flex shrink-0 gap-2">
                                                <Button
                                                    size="sm"
                                                    onClick={() =>
                                                        openDecision(
                                                            c,
                                                            'approve',
                                                        )
                                                    }
                                                >
                                                    <Check className="size-3.5" />
                                                    Setujui
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="text-destructive hover:text-destructive"
                                                    onClick={() =>
                                                        openDecision(
                                                            c,
                                                            'reject',
                                                        )
                                                    }
                                                >
                                                    <X className="size-3.5" />
                                                    Tolak
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}

                {/* TAB 3: Pencairan & Laporan Finance */}
                {props.activeTab === 'pencairan' && props.isFinance && (
                    <div className="space-y-5">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <Card>
                                <CardContent className="space-y-1">
                                    <div className="text-xs text-muted-foreground">
                                        Siap Dicairkan
                                    </div>
                                    <div className="text-2xl font-semibold tabular-nums">
                                        {props.financeStats.awaiting_payout}
                                    </div>
                                    <div className="text-xs text-muted-foreground tabular-nums">
                                        {formatRupiah(
                                            props.financeStats.awaiting_amount,
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                            <Card>
                                <CardContent className="space-y-1">
                                    <div className="text-xs text-muted-foreground">
                                        Dibayar Bulan Ini
                                    </div>
                                    <div className="text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                                        {props.financeStats.paid_month_count}
                                    </div>
                                    <div className="text-xs text-muted-foreground tabular-nums">
                                        {formatRupiah(
                                            props.financeStats
                                                .paid_month_amount,
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        <Card>
                            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <CardTitle className="text-base">
                                        Daftar Transaksi Reimbursement
                                    </CardTitle>
                                    <CardDescription>
                                        Tandai pencairan atau ekspor laporan CSV
                                        untuk batch transfer bank
                                    </CardDescription>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Select
                                        value={props.statusFilter || 'all'}
                                        onValueChange={(v) =>
                                            router.get(
                                                '/reimbursement',
                                                {
                                                    tab: 'pencairan',
                                                    status:
                                                        v === 'all'
                                                            ? undefined
                                                            : v,
                                                },
                                                { preserveState: true },
                                            )
                                        }
                                    >
                                        <SelectTrigger className="w-44">
                                            <SelectValue placeholder="Semua Status" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">
                                                Semua Status
                                            </SelectItem>
                                            <SelectItem value="approved">
                                                Siap Cair
                                            </SelectItem>
                                            <SelectItem value="paid">
                                                Sudah Dibayar
                                            </SelectItem>
                                            <SelectItem value="pending_finance">
                                                Menunggu Finance
                                            </SelectItem>
                                            <SelectItem value="rejected">
                                                Ditolak
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <Button asChild size="sm" variant="outline">
                                        <a
                                            href={
                                                props.statusFilter
                                                    ? `/reimbursement/export?status=${props.statusFilter}`
                                                    : '/reimbursement/export'
                                            }
                                        >
                                            <Download className="size-4" />
                                            Export CSV
                                        </a>
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent>
                                {props.financeRecords.length === 0 ? (
                                    <EmptyState
                                        icon={Banknote}
                                        title="Tidak ada transaksi"
                                        description="Belum ada klaim yang cocok dengan filter status saat ini."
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
                                                {props.financeRecords.map(
                                                    (c) => (
                                                        <tr key={c.public_id}>
                                                            <td className="py-2.5 pr-3">
                                                                <div className="font-medium">
                                                                    {
                                                                        c
                                                                            .employee
                                                                            ?.full_name
                                                                    }
                                                                </div>
                                                                <div className="text-xs text-muted-foreground">
                                                                    {
                                                                        c
                                                                            .employee
                                                                            ?.nip
                                                                    }{' '}
                                                                    ·{' '}
                                                                    {
                                                                        c
                                                                            .employee
                                                                            ?.branch_code
                                                                    }
                                                                </div>
                                                            </td>
                                                            <td className="py-2.5 pr-3">
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <span>
                                                                        {
                                                                            c.merchant
                                                                        }
                                                                    </span>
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
                                                                    {
                                                                        c.category_name
                                                                    }{' '}
                                                                    ·{' '}
                                                                    {c.payout_method ===
                                                                    'payroll'
                                                                        ? 'Via Payroll'
                                                                        : 'Transfer'}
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
                                                                        Nota{' '}
                                                                        {
                                                                            c.age_days
                                                                        }{' '}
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
                                                                    ] ??
                                                                        c.status}
                                                                </Badge>
                                                            </td>
                                                            <td className="py-2.5 text-right">
                                                                <div className="inline-flex items-center justify-end gap-1.5">
                                                                    {c.receipt_inline_url && (
                                                                        <Button
                                                                            type="button"
                                                                            size="sm"
                                                                            variant="ghost"
                                                                            onClick={() =>
                                                                                setReceiptPreview(
                                                                                    c.receipt_inline_url,
                                                                                )
                                                                            }
                                                                            title="Lihat struk"
                                                                        >
                                                                            <Eye className="size-3.5" />
                                                                            Struk
                                                                        </Button>
                                                                    )}
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="outline"
                                                                        onClick={() =>
                                                                            setDetailClaim(
                                                                                c,
                                                                            )
                                                                        }
                                                                    >
                                                                        <Info className="size-3.5" />
                                                                        Detail
                                                                    </Button>
                                                                    {c.status ===
                                                                        'approved' && (
                                                                        <Button
                                                                            size="sm"
                                                                            onClick={() =>
                                                                                router.post(
                                                                                    `/reimbursement/${c.public_id}/bayar`,
                                                                                    {},
                                                                                    {
                                                                                        preserveScroll: true,
                                                                                    },
                                                                                )
                                                                            }
                                                                        >
                                                                            <Banknote className="size-3.5" />
                                                                            Bayar
                                                                        </Button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ),
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* TAB 4: Kategori & Plafon */}
                {props.activeTab === 'kategori' && props.isFinance && (
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between gap-2">
                            <div>
                                <CardTitle className="text-base">
                                    Master Kategori & Plafon
                                </CardTitle>
                                <CardDescription>
                                    Mengatur batas klaim bulanan/tahunan dan
                                    kewajiban unggah struk
                                </CardDescription>
                            </div>
                            <Button size="sm" onClick={openNewCat}>
                                <Plus className="size-4" />
                                Tambah Kategori
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <div className="divide-y divide-border/70">
                                {props.categories.map((cat) => (
                                    <div
                                        key={cat.id}
                                        className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                                    >
                                        <div className="space-y-0.5">
                                            <div className="flex items-center gap-2 font-medium">
                                                {cat.name}
                                                <Badge variant="outline">
                                                    {cat.code}
                                                </Badge>
                                                {!cat.is_active && (
                                                    <Badge variant="destructive">
                                                        Nonaktif
                                                    </Badge>
                                                )}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                Bulanan:{' '}
                                                {cat.monthly_limit
                                                    ? formatRupiah(
                                                          cat.monthly_limit,
                                                      )
                                                    : 'Tanpa batas'}{' '}
                                                · Tahunan:{' '}
                                                {cat.annual_limit
                                                    ? formatRupiah(
                                                          cat.annual_limit,
                                                      )
                                                    : 'Tanpa batas'}{' '}
                                                ·{' '}
                                                {cat.requires_receipt
                                                    ? 'Wajib struk'
                                                    : 'Struk opsional'}
                                            </div>
                                        </div>
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            aria-label={`Ubah kategori ${cat.name}`}
                                            onClick={() => openEditCat(cat)}
                                        >
                                            <Pencil className="size-4" />
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Decision Dialog */}
                <Dialog
                    open={decisionTarget !== null}
                    onOpenChange={(o) => !o && setDecisionTarget(null)}
                >
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle>
                                {decisionTarget?.decision === 'approve'
                                    ? 'Setujui Klaim'
                                    : 'Tolak Klaim'}{' '}
                                — {decisionTarget?.claim.employee?.full_name}
                            </DialogTitle>
                            <DialogDescription>
                                {decisionTarget?.claim.merchant} ·{' '}
                                {formatRupiah(decisionTarget?.claim.amount)}
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={submitDecision} className="space-y-3">
                            {decisionTarget?.decision === 'approve' && (
                                <div className="grid gap-1.5">
                                    <Label htmlFor="r-approved-amount">
                                        Nominal Disetujui (Rp)
                                    </Label>
                                    <RupiahInput
                                        id="r-approved-amount"
                                        value={
                                            decisionForm.data.approved_amount
                                        }
                                        onValueChange={(v) =>
                                            decisionForm.setData(
                                                'approved_amount',
                                                v,
                                            )
                                        }
                                        required
                                    />
                                    <p className="text-[11px] text-muted-foreground">
                                        Diajukan:{' '}
                                        <strong className="text-foreground tabular-nums">
                                            {formatRupiah(
                                                decisionTarget.claim.amount,
                                            )}
                                        </strong>
                                        . Kurangi jika ada item non-dinas pada
                                        struk.
                                    </p>
                                    <InputError
                                        message={
                                            decisionForm.errors.approved_amount
                                        }
                                    />
                                </div>
                            )}
                            {props.isFinance &&
                                decisionTarget?.decision === 'approve' && (
                                    <div className="grid gap-1.5">
                                        <Label>Metode Pencairan</Label>
                                        <Select
                                            value={
                                                decisionForm.data.payout_method
                                            }
                                            onValueChange={(v) =>
                                                decisionForm.setData(
                                                    'payout_method',
                                                    v as 'separate' | 'payroll',
                                                )
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="separate">
                                                    Transfer Terpisah
                                                </SelectItem>
                                                <SelectItem value="payroll">
                                                    Digabung ke Slip Gaji
                                                </SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                )}
                            <div className="grid gap-1.5">
                                <Label htmlFor="r-note">
                                    Catatan Keputusan (Opsional)
                                </Label>
                                <Input
                                    id="r-note"
                                    value={decisionForm.data.decision_note}
                                    onChange={(e) =>
                                        decisionForm.setData(
                                            'decision_note',
                                            e.target.value,
                                        )
                                    }
                                    placeholder={
                                        decisionTarget?.decision === 'reject'
                                            ? 'Alasan penolakan'
                                            : 'Catatan verifikasi'
                                    }
                                />
                            </div>
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setDecisionTarget(null)}
                                >
                                    Batal
                                </Button>
                                <Button
                                    type="submit"
                                    variant={
                                        decisionTarget?.decision === 'reject'
                                            ? 'destructive'
                                            : 'default'
                                    }
                                    disabled={decisionForm.processing}
                                >
                                    {decisionForm.processing && <Spinner />}
                                    {decisionTarget?.decision === 'reject'
                                        ? 'Konfirmasi Tolak'
                                        : 'Konfirmasi Setujui'}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>

                {/* Category Form Dialog */}
                <Dialog open={catDialogOpen} onOpenChange={setCatDialogOpen}>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle>
                                {editingCat
                                    ? `Ubah ${editingCat.name}`
                                    : 'Tambah Kategori Baru'}
                            </DialogTitle>
                        </DialogHeader>
                        <form onSubmit={submitCat} className="space-y-3">
                            {!editingCat && (
                                <div className="grid gap-1.5">
                                    <Label htmlFor="cat-code">Kode *</Label>
                                    <Input
                                        id="cat-code"
                                        value={catForm.data.code}
                                        onChange={(e) =>
                                            catForm.setData(
                                                'code',
                                                e.target.value.toLowerCase(),
                                            )
                                        }
                                        placeholder="mis. parking"
                                        required
                                    />
                                    <InputError message={catForm.errors.code} />
                                </div>
                            )}
                            <div className="grid gap-1.5">
                                <Label htmlFor="cat-name">
                                    Nama Kategori *
                                </Label>
                                <Input
                                    id="cat-name"
                                    value={catForm.data.name}
                                    onChange={(e) =>
                                        catForm.setData('name', e.target.value)
                                    }
                                    required
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="cat-m">
                                        Plafon Bulanan (Rp)
                                    </Label>
                                    <RupiahInput
                                        id="cat-m"
                                        value={catForm.data.monthly_limit}
                                        onValueChange={(v) =>
                                            catForm.setData('monthly_limit', v)
                                        }
                                        placeholder="Kosong = bebas"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="cat-a">
                                        Plafon Tahunan (Rp)
                                    </Label>
                                    <RupiahInput
                                        id="cat-a"
                                        value={catForm.data.annual_limit}
                                        onValueChange={(v) =>
                                            catForm.setData('annual_limit', v)
                                        }
                                        placeholder="Kosong = bebas"
                                    />
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-4 pt-1">
                                <label className="flex items-center gap-2 text-sm">
                                    <Checkbox
                                        checked={catForm.data.requires_receipt}
                                        onCheckedChange={(v) =>
                                            catForm.setData(
                                                'requires_receipt',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    Wajib struk
                                </label>
                                <label className="flex items-center gap-2 text-sm">
                                    <Checkbox
                                        checked={catForm.data.is_taxable}
                                        onCheckedChange={(v) =>
                                            catForm.setData(
                                                'is_taxable',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    Kena PPh 21
                                </label>
                                {editingCat && (
                                    <label className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            checked={catForm.data.is_active}
                                            onCheckedChange={(v) =>
                                                catForm.setData(
                                                    'is_active',
                                                    Boolean(v),
                                                )
                                            }
                                        />
                                        Aktif
                                    </label>
                                )}
                            </div>
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setCatDialogOpen(false)}
                                >
                                    Batal
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={catForm.processing}
                                >
                                    {catForm.processing && <Spinner />}
                                    Simpan
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>

                {/* Claim Verification Detail Dialog */}
                <Dialog
                    open={detailClaim !== null}
                    onOpenChange={(o) => !o && setDetailClaim(null)}
                >
                    <DialogContent className="max-w-lg">
                        <DialogHeader>
                            <DialogTitle className="text-base">
                                Detail Klaim Reimbursement
                            </DialogTitle>
                            <DialogDescription>
                                {detailClaim?.employee?.full_name} (
                                {detailClaim?.employee?.nip}) ·{' '}
                                {detailClaim?.employee?.branch_code}
                            </DialogDescription>
                        </DialogHeader>
                        {detailClaim && (
                            <div className="space-y-3 text-sm">
                                {(detailClaim.duplicate_hint ||
                                    detailClaim.is_old_receipt) && (
                                    <div className="flex flex-wrap gap-2">
                                        {detailClaim.duplicate_hint && (
                                            <Badge variant="destructive">
                                                {detailClaim.duplicate_hint}
                                            </Badge>
                                        )}
                                        {detailClaim.is_old_receipt && (
                                            <Badge variant="warning">
                                                Usia nota:{' '}
                                                {detailClaim.age_days} hari
                                            </Badge>
                                        )}
                                    </div>
                                )}
                                <dl className="grid grid-cols-2 gap-y-2 rounded-xl border bg-muted/25 p-3 text-xs">
                                    <dt className="text-muted-foreground">
                                        Kategori
                                    </dt>
                                    <dd className="font-medium">
                                        {detailClaim.category_name}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        Merchant
                                    </dt>
                                    <dd className="font-medium">
                                        {detailClaim.merchant}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        Tanggal Transaksi
                                    </dt>
                                    <dd>
                                        {formatDateId(
                                            detailClaim.transaction_date,
                                        )}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        Nominal Diajukan
                                    </dt>
                                    <dd className="tabular-nums">
                                        {formatRupiah(detailClaim.amount)}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        Nominal Disetujui
                                    </dt>
                                    <dd className="font-semibold tabular-nums">
                                        {formatRupiah(
                                            detailClaim.effective_amount,
                                        )}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        Metode Pencairan
                                    </dt>
                                    <dd>
                                        {detailClaim.payout_method === 'payroll'
                                            ? 'Digabung ke Slip Gaji'
                                            : 'Transfer Terpisah'}
                                    </dd>
                                    <dt className="text-muted-foreground">
                                        Keterangan
                                    </dt>
                                    <dd>{detailClaim.description}</dd>
                                    {detailClaim.paid_at && (
                                        <>
                                            <dt className="text-muted-foreground">
                                                Tanggal Dibayar
                                            </dt>
                                            <dd>
                                                {formatDateId(
                                                    detailClaim.paid_at.slice(
                                                        0,
                                                        10,
                                                    ),
                                                )}
                                            </dd>
                                        </>
                                    )}
                                    {detailClaim.decision_note && (
                                        <>
                                            <dt className="text-muted-foreground">
                                                Catatan Approver
                                            </dt>
                                            <dd className="italic">
                                                {detailClaim.decision_note}
                                            </dd>
                                        </>
                                    )}
                                </dl>
                                {renderReceiptLink(detailClaim)}
                                <ReimbursementStepper
                                    status={detailClaim.status}
                                    managerName={
                                        detailClaim.manager_approver_name
                                    }
                                    expectedManagerName={
                                        detailClaim.expected_manager_name
                                    }
                                    financeName={
                                        detailClaim.finance_approver_name
                                    }
                                />
                            </div>
                        )}
                    </DialogContent>
                </Dialog>

                {/* Receipt Image Preview */}
                <Dialog
                    open={receiptPreview !== null}
                    onOpenChange={(o) => !o && setReceiptPreview(null)}
                >
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle>Bukti Struk Reimbursement</DialogTitle>
                        </DialogHeader>
                        {receiptPreview && (
                            <img
                                src={receiptPreview}
                                alt="Bukti struk"
                                className="max-h-[70vh] w-full rounded-lg border object-contain"
                            />
                        )}
                    </DialogContent>
                </Dialog>

                <ConfirmDialog
                    open={cancelTarget !== null}
                    onOpenChange={(o) => !o && setCancelTarget(null)}
                    title="Batalkan Klaim Reimbursement?"
                    description="Klaim yang dibatalkan tidak akan diproses lagi dan kuota plafon akan otomatis kembali."
                    confirmLabel="Ya, Batalkan"
                    loading={cancelling}
                    onConfirm={confirmCancel}
                />
            </div>
        </>
    );
}

ReimbursementIndex.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Reimbursement', href: '/reimbursement' },
    ],
};
