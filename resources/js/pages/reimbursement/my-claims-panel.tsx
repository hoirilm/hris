import { router, useForm } from '@inertiajs/react';
import {
    BedDouble,
    Car,
    ChevronLeft,
    ChevronRight,
    Dumbbell,
    Eye,
    Laptop,
    type LucideIcon,
    Paperclip,
    Receipt,
    Search,
    Send,
    Stethoscope,
    UtensilsCrossed,
    Wifi,
    X,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import InputError from '@/components/input-error';
import { RupiahInput } from '@/components/rupiah-input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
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
import { cn } from '@/lib/utils';
import { ReimbursementStepper } from './stepper';
import {
    type Category,
    type ClaimRow,
    type MyFilters,
    type Paginated,
    type PreviewTarget,
    statusLabel,
    statusVariant,
    type UsageRow,
} from './types';

type Props = {
    today: string;
    activeCategories: Category[];
    myUsage: UsageRow[];
    myClaims: Paginated<ClaimRow>;
    myFilters: MyFilters;
    onPreviewReceipt: (target: PreviewTarget) => void;
    onCancelClaim: (publicId: string) => void;
};

function getCategoryVisual(
    code: string,
    name: string,
): { icon: LucideIcon; colorClass: string } {
    const key = `${code} ${name}`.toLowerCase();
    if (
        key.includes('internet') ||
        key.includes('pulsa') ||
        key.includes('telecom') ||
        key.includes('wifi')
    ) {
        return { icon: Wifi, colorClass: 'text-sky-600 dark:text-sky-400' };
    }
    if (
        key.includes('client') ||
        key.includes('entertain') ||
        key.includes('jamuan') ||
        key.includes('meal') ||
        key.includes('makan')
    ) {
        return {
            icon: UtensilsCrossed,
            colorClass: 'text-amber-600 dark:text-amber-400',
        };
    }
    if (
        key.includes('medical') ||
        key.includes('health') ||
        key.includes('kesehatan') ||
        key.includes('medis')
    ) {
        return {
            icon: Stethoscope,
            colorClass: 'text-rose-500 dark:text-rose-400',
        };
    }
    if (
        key.includes('equipment') ||
        key.includes('perlengkapan') ||
        key.includes('laptop') ||
        key.includes('office') ||
        key.includes('gear')
    ) {
        return {
            icon: Laptop,
            colorClass: 'text-teal-600 dark:text-teal-400',
        };
    }
    if (
        key.includes('transport') ||
        key.includes('travel') ||
        key.includes('dinas') ||
        key.includes('parkir') ||
        key.includes('parking')
    ) {
        return {
            icon: Car,
            colorClass: 'text-emerald-600 dark:text-emerald-400',
        };
    }
    if (
        key.includes('hotel') ||
        key.includes('lodging') ||
        key.includes('penginapan')
    ) {
        return {
            icon: BedDouble,
            colorClass: 'text-indigo-500 dark:text-indigo-400',
        };
    }
    if (
        key.includes('wellness') ||
        key.includes('sport') ||
        key.includes('gym') ||
        key.includes('olahraga')
    ) {
        return {
            icon: Dumbbell,
            colorClass: 'text-purple-500 dark:text-purple-400',
        };
    }
    return { icon: Receipt, colorClass: 'text-primary' };
}

export function MyClaimsPanel({
    today,
    activeCategories,
    myUsage,
    myClaims,
    myFilters,
    onPreviewReceipt,
    onCancelClaim,
}: Props) {
    const [searchInput, setSearchInput] = useState(myFilters.search);

    const claimForm = useForm<{
        category_id: string;
        transaction_date: string;
        merchant: string;
        amount: string;
        description: string;
        receipt: File | null;
    }>({
        category_id: activeCategories[0] ? String(activeCategories[0].id) : '',
        transaction_date: today,
        merchant: '',
        amount: '',
        description: '',
        receipt: null,
    });

    const selectedCategory = activeCategories.find(
        (c) => String(c.id) === claimForm.data.category_id,
    );

    const submitClaim = (e: FormEvent) => {
        e.preventDefault();
        claimForm.post('/reimbursement', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                claimForm.reset('merchant', 'amount', 'description', 'receipt');
            },
        });
    };

    const applyMyFilters = (
        next: Partial<MyFilters> & { my_page?: number },
    ) => {
        const nextSearch = next.search ?? myFilters.search;
        const nextStatus = next.status ?? myFilters.status;
        router.get(
            '/reimbursement',
            {
                tab: 'klaim',
                my_search: nextSearch || undefined,
                my_status: nextStatus || undefined,
                my_page:
                    next.my_page && next.my_page > 1 ? next.my_page : undefined,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const renderReceiptTrigger = (c: ClaimRow) => {
        if (!c.receipt_url) {
            return null;
        }
        if (c.receipt_inline_url) {
            return (
                <button
                    type="button"
                    onClick={() =>
                        onPreviewReceipt({
                            title: `Bukti Struk — ${c.merchant}`,
                            url: c.receipt_inline_url!,
                            downloadUrl: c.receipt_url,
                            mime: c.receipt_mime,
                            name: c.receipt_name,
                        })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                    <Eye className="size-3.5" />
                    Lihat Struk
                </button>
            );
        }
        return (
            <a
                href={c.receipt_url}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
                <Paperclip className="size-3.5" />
                {c.receipt_name ?? 'Unduh Struk'}
            </a>
        );
    };

    const limitedUsage = myUsage.filter((u) => u.monthly_limit !== null);
    const totalLimit = limitedUsage.reduce(
        (acc, u) => acc + (u.monthly_limit ?? 0),
        0,
    );
    const totalUsed = limitedUsage.reduce((acc, u) => acc + u.monthly_used, 0);
    const totalRemain = Math.max(0, totalLimit - totalUsed);
    const totalPct =
        totalLimit > 0
            ? Math.min(100, Math.round((totalUsed / totalLimit) * 100))
            : 0;
    const totalBarColor =
        totalPct >= 100
            ? 'bg-destructive'
            : totalPct >= 80
              ? 'bg-amber-500'
              : 'bg-primary';

    return (
        <div className="space-y-5">
            {/* Opsi 4: Compact Asymmetric Summary Header + 2-Col Category Bars */}
            {myUsage.length > 0 && (
                <Card>
                    <CardContent className="flex flex-col gap-4 py-4 lg:flex-row lg:items-center lg:gap-6">
                        {/* Left: Overall Total Summary */}
                        <div className="space-y-1.5 lg:w-64 lg:shrink-0 lg:border-r lg:pr-6">
                            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                                <span>Total Sisa Plafon</span>
                                {totalLimit > 0 && (
                                    <span className="tabular-nums">
                                        {totalPct}% terpakai
                                    </span>
                                )}
                            </div>
                            <div className="text-xl font-semibold tracking-tight tabular-nums">
                                {totalLimit > 0
                                    ? formatRupiah(totalRemain)
                                    : 'Tanpa Plafon'}
                            </div>
                            {totalLimit > 0 && (
                                <>
                                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                                        <div
                                            className={cn(
                                                'h-full rounded-full transition-all',
                                                totalBarColor,
                                            )}
                                            style={{ width: `${totalPct}%` }}
                                        />
                                    </div>
                                    <div className="text-[11px] text-muted-foreground tabular-nums">
                                        {formatRupiah(totalUsed)} /{' '}
                                        {formatRupiah(totalLimit)} bln ini
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Right: Borderless 2-Column Category Breakdown */}
                        <div className="grid flex-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
                            {myUsage.map((u) => {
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
                                const remain = u.monthly_limit
                                    ? Math.max(
                                          0,
                                          u.monthly_limit - u.monthly_used,
                                      )
                                    : null;
                                const isSelected =
                                    claimForm.data.category_id ===
                                    String(u.category_id);
                                const barColor =
                                    pct >= 100
                                        ? 'bg-destructive'
                                        : pct >= 80
                                          ? 'bg-amber-500'
                                          : 'bg-primary';
                                const { icon: CategoryIcon, colorClass } =
                                    getCategoryVisual(u.code, u.name);
                                return (
                                    <button
                                        key={u.category_id}
                                        type="button"
                                        onClick={() =>
                                            claimForm.setData(
                                                'category_id',
                                                String(u.category_id),
                                            )
                                        }
                                        title={`Pilih kategori ${u.name}`}
                                        className={cn(
                                            'space-y-1 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-accent/50',
                                            isSelected &&
                                                'bg-primary/8 ring-1 ring-primary/40',
                                        )}
                                    >
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <div className="flex min-w-0 items-center gap-1.5">
                                                <CategoryIcon
                                                    className={cn(
                                                        'size-3.5 shrink-0',
                                                        colorClass,
                                                    )}
                                                />
                                                <span className="truncate font-medium">
                                                    {u.name}
                                                </span>
                                                {u.is_taxable && (
                                                    <span className="shrink-0 rounded border px-1 text-[9px] leading-tight text-muted-foreground">
                                                        PPh
                                                    </span>
                                                )}
                                                {u.requires_receipt && (
                                                    <Paperclip
                                                        className="size-3 shrink-0 text-muted-foreground/75"
                                                        aria-label="Wajib struk"
                                                    />
                                                )}
                                            </div>
                                            <div className="shrink-0 text-right tabular-nums">
                                                <span className="font-semibold">
                                                    {remain !== null
                                                        ? formatRupiah(remain)
                                                        : 'Bebas'}
                                                </span>
                                                {u.monthly_limit !== null && (
                                                    <span className="ml-1.5 text-[11px] text-muted-foreground">
                                                        /{' '}
                                                        {formatRupiah(
                                                            u.monthly_limit,
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <div className="h-1 overflow-hidden rounded-full bg-muted">
                                            <div
                                                className={cn(
                                                    'h-full rounded-full transition-all',
                                                    barColor,
                                                )}
                                                style={{
                                                    width: `${u.monthly_limit ? pct : 0}%`,
                                                }}
                                            />
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>
            )}

            <div className="grid gap-6 lg:grid-cols-5">
                {/* Submit Form */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="text-base">
                            Ajukan Klaim Baru
                        </CardTitle>
                        <CardDescription>
                            Metode pencairan (Transfer atau Slip Gaji) akan
                            ditentukan Finance saat verifikasi.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={submitClaim} className="space-y-4">
                            <div className="grid gap-1.5">
                                <Label>Kategori Klaim *</Label>
                                <Select
                                    value={claimForm.data.category_id}
                                    onValueChange={(v) =>
                                        claimForm.setData('category_id', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih kategori" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {activeCategories.map((c) => (
                                            <SelectItem
                                                key={c.id}
                                                value={String(c.id)}
                                            >
                                                {c.name}
                                                {c.is_taxable
                                                    ? ' (Objek PPh 21)'
                                                    : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    message={claimForm.errors.category_id}
                                />
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="r-date">
                                        Tanggal Transaksi *
                                    </Label>
                                    <Input
                                        id="r-date"
                                        type="date"
                                        max={today}
                                        value={claimForm.data.transaction_date}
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
                                            claimForm.errors.transaction_date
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
                                        value={claimForm.data.amount}
                                        onValueChange={(v) =>
                                            claimForm.setData('amount', v)
                                        }
                                        required
                                    />
                                    <InputError
                                        message={claimForm.errors.amount}
                                    />
                                </div>
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="r-merchant">
                                    Merchant / Toko / Klinik *
                                </Label>
                                <Input
                                    id="r-merchant"
                                    value={claimForm.data.merchant}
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
                                    message={claimForm.errors.merchant}
                                />
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="r-desc">Keterangan *</Label>
                                <Input
                                    id="r-desc"
                                    value={claimForm.data.description}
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
                                    message={claimForm.errors.description}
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
                                            e.target.files?.[0] ?? null,
                                        )
                                    }
                                />
                                <p className="text-[11px] text-muted-foreground">
                                    Format JPG, PNG, WebP, atau PDF maks. 5 MB.
                                </p>
                                <InputError
                                    message={claimForm.errors.receipt}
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
                    <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <CardTitle className="text-base">
                                Riwayat Klaim Saya
                            </CardTitle>
                            <CardDescription>
                                Alur: Diajukan → Atasan → Finance → Dibayar
                            </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    applyMyFilters({
                                        search: searchInput,
                                        my_page: 1,
                                    });
                                }}
                                className="relative"
                            >
                                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    value={searchInput}
                                    onChange={(e) =>
                                        setSearchInput(e.target.value)
                                    }
                                    placeholder="Cari merchant..."
                                    className="h-8 w-40 pl-8 text-xs"
                                />
                            </form>
                            <Select
                                value={myFilters.status || 'all'}
                                onValueChange={(v) =>
                                    applyMyFilters({
                                        status: v === 'all' ? '' : v,
                                        my_page: 1,
                                    })
                                }
                            >
                                <SelectTrigger className="h-8 w-36 text-xs">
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
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {myClaims.data.length === 0 ? (
                            <EmptyState
                                icon={Receipt}
                                title="Tidak ada klaim"
                                description={
                                    myFilters.search || myFilters.status
                                        ? 'Tidak ada klaim yang cocok dengan pencarian atau filter.'
                                        : 'Ajukan klaim operasional atau medis Anda melalui formulir di samping.'
                                }
                            />
                        ) : (
                            <div className="divide-y divide-border/70">
                                {myClaims.data.map((c) => (
                                    <div
                                        key={c.public_id}
                                        className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                                    >
                                        <div className="space-y-1 text-sm">
                                            <div className="flex flex-wrap items-center gap-2 font-medium">
                                                <span>{c.merchant}</span>
                                                <Badge variant="outline">
                                                    {c.category_name}
                                                </Badge>
                                                <Badge
                                                    variant={statusVariant(
                                                        c.status,
                                                    )}
                                                >
                                                    {statusLabel[c.status] ??
                                                        c.status}
                                                </Badge>
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                <strong className="font-semibold text-foreground tabular-nums">
                                                    {formatRupiah(
                                                        c.effective_amount,
                                                    )}
                                                </strong>
                                                {c.approved_amount !== null &&
                                                    c.approved_amount <
                                                        c.amount && (
                                                        <span className="ml-1.5 tabular-nums line-through">
                                                            {formatRupiah(
                                                                c.amount,
                                                            )}
                                                        </span>
                                                    )}{' '}
                                                ·{' '}
                                                {formatDateId(
                                                    c.transaction_date,
                                                )}{' '}
                                                ·{' '}
                                                {c.payout_method === 'payroll'
                                                    ? 'Via Payroll'
                                                    : 'Transfer Terpisah'}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {c.description}
                                            </div>
                                            {c.payment_reference && (
                                                <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                                    Ref. Bayar:{' '}
                                                    {c.payment_reference}
                                                    {c.paid_at
                                                        ? ` · ${formatDateId(c.paid_at.slice(0, 10))}`
                                                        : ''}
                                                </div>
                                            )}
                                            {c.decision_note && (
                                                <div className="text-xs text-muted-foreground italic">
                                                    Catatan: {c.decision_note}
                                                </div>
                                            )}
                                            <div className="flex flex-wrap items-center gap-3 pt-0.5">
                                                {renderReceiptTrigger(c)}
                                                {c.payment_proof_url &&
                                                    (c.payment_proof_inline_url ? (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                onPreviewReceipt(
                                                                    {
                                                                        title: `Bukti Transfer — ${c.merchant}`,
                                                                        url: c.payment_proof_inline_url!,
                                                                        downloadUrl:
                                                                            c.payment_proof_url,
                                                                        mime: c.payment_proof_mime,
                                                                        name: c.payment_proof_name,
                                                                    },
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                                        >
                                                            <Eye className="size-3.5" />
                                                            Bukti Transfer
                                                        </button>
                                                    ) : (
                                                        <a
                                                            href={
                                                                c.payment_proof_url
                                                            }
                                                            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                                                        >
                                                            <Paperclip className="size-3.5" />
                                                            Bukti Transfer
                                                        </a>
                                                    ))}
                                            </div>
                                            <div className="pt-1.5">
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
                                        </div>
                                        {(c.status === 'pending_manager' ||
                                            c.status === 'pending_finance') && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                className="shrink-0 text-destructive hover:text-destructive"
                                                onClick={() =>
                                                    onCancelClaim(c.public_id)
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

                        {myClaims.last_page > 1 && (
                            <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                                <span>
                                    Menampilkan {myClaims.from ?? 0}–
                                    {myClaims.to ?? 0} dari {myClaims.total}{' '}
                                    klaim
                                </span>
                                <div className="flex items-center gap-1.5">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={myClaims.current_page <= 1}
                                        onClick={() =>
                                            applyMyFilters({
                                                my_page:
                                                    myClaims.current_page - 1,
                                            })
                                        }
                                    >
                                        <ChevronLeft className="size-3.5" />
                                    </Button>
                                    <span className="px-2 tabular-nums">
                                        {myClaims.current_page} /{' '}
                                        {myClaims.last_page}
                                    </span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        disabled={
                                            myClaims.current_page >=
                                            myClaims.last_page
                                        }
                                        onClick={() =>
                                            applyMyFilters({
                                                my_page:
                                                    myClaims.current_page + 1,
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
        </div>
    );
}
