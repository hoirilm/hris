import { useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Banknote,
    Download,
    ExternalLink,
    Eye,
    Paperclip,
} from 'lucide-react';
import { type FormEvent, useEffect } from 'react';
import InputError from '@/components/input-error';
import { RupiahInput } from '@/components/rupiah-input';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { type Category, type ClaimRow, type PreviewTarget } from './types';

export function DecisionDialog({
    target,
    isFinance,
    onClose,
}: {
    target: { claim: ClaimRow; decision: 'approve' | 'reject' } | null;
    isFinance: boolean;
    onClose: () => void;
}) {
    const form = useForm({
        decision: 'approve' as 'approve' | 'reject',
        payout_method: 'separate' as 'separate' | 'payroll',
        approved_amount: '',
        decision_note: '',
    });

    useEffect(() => {
        if (target) {
            form.setData({
                decision: target.decision,
                payout_method: target.claim.payout_method,
                approved_amount: String(target.claim.effective_amount),
                decision_note: '',
            });
            form.clearErrors();
        }
    }, [target]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!target) {
            return;
        }
        form.post(`/reimbursement/${target.claim.public_id}/keputusan`, {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    const isReject = target?.decision === 'reject';

    return (
        <Dialog open={target !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        {isReject
                            ? 'Tolak Klaim Reimbursement'
                            : 'Setujui Klaim Reimbursement'}
                    </DialogTitle>
                    <DialogDescription>
                        {target?.claim.employee?.full_name} ·{' '}
                        {target?.claim.merchant} ·{' '}
                        {target && formatRupiah(target.claim.amount)}
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    {!isReject && target?.claim.duplicate_hint && (
                        <Alert variant="destructive">
                            <AlertTriangle className="size-4" />
                            <AlertDescription className="text-xs">
                                {target.claim.duplicate_hint}. Pastikan bukan
                                pengajuan ganda sebelum menyetujui.
                            </AlertDescription>
                        </Alert>
                    )}

                    {!isReject && target?.claim.is_taxable && (
                        <Alert>
                            <AlertDescription className="text-xs">
                                Kategori ini ditandai{' '}
                                <strong>Kena PPh 21</strong>. Jika digabung ke
                                Slip Gaji, nominal otomatis menambah bruto pajak
                                bulanan.
                            </AlertDescription>
                        </Alert>
                    )}

                    {!isReject && (
                        <div className="grid gap-1.5">
                            <Label htmlFor="d-amount">
                                Nominal Disetujui (Rp)
                            </Label>
                            <RupiahInput
                                id="d-amount"
                                value={form.data.approved_amount}
                                onValueChange={(v) =>
                                    form.setData('approved_amount', v)
                                }
                                required
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Maksimal{' '}
                                {target && formatRupiah(target.claim.amount)}.
                                Bisa dikurangi untuk persetujuan parsial.
                            </p>
                            <InputError message={form.errors.approved_amount} />
                        </div>
                    )}

                    {!isReject && isFinance && (
                        <div className="grid gap-1.5">
                            <Label>Metode Pencairan</Label>
                            <Select
                                value={form.data.payout_method}
                                onValueChange={(v) =>
                                    form.setData(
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
                        <Label htmlFor="d-note">
                            {isReject
                                ? 'Alasan Penolakan *'
                                : 'Catatan Verifikasi (Opsional)'}
                        </Label>
                        <Input
                            id="d-note"
                            value={form.data.decision_note}
                            onChange={(e) =>
                                form.setData('decision_note', e.target.value)
                            }
                            placeholder={
                                isReject
                                    ? 'Jelaskan alasan penolakan klaim'
                                    : 'Catatan verifikasi nota'
                            }
                            required={isReject}
                        />
                        <InputError message={form.errors.decision_note} />
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Batal
                        </Button>
                        <Button
                            type="submit"
                            variant={isReject ? 'destructive' : 'default'}
                            disabled={form.processing}
                        >
                            {form.processing && <Spinner />}
                            {isReject
                                ? 'Konfirmasi Tolak'
                                : 'Konfirmasi Setujui'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function BulkDecisionDialog({
    target,
    isFinance,
    onClose,
}: {
    target: { publicIds: string[]; decision: 'approve' | 'reject' } | null;
    isFinance: boolean;
    onClose: () => void;
}) {
    const form = useForm({
        public_ids: [] as string[],
        decision: 'approve' as 'approve' | 'reject',
        payout_method: 'separate' as 'separate' | 'payroll',
        decision_note: '',
    });

    useEffect(() => {
        if (target) {
            form.setData({
                public_ids: target.publicIds,
                decision: target.decision,
                payout_method: 'separate',
                decision_note: '',
            });
            form.clearErrors();
        }
    }, [target]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/reimbursement/bulk-keputusan', {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    const isReject = target?.decision === 'reject';

    return (
        <Dialog open={target !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        {isReject
                            ? `Tolak ${target?.publicIds.length ?? 0} Klaim?`
                            : `Setujui ${target?.publicIds.length ?? 0} Klaim?`}
                    </DialogTitle>
                    <DialogDescription>
                        Keputusan massal akan diterapkan pada seluruh klaim
                        terpilih yang berada dalam wewenang Anda.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-4">
                    {!isReject && isFinance && (
                        <div className="grid gap-1.5">
                            <Label>Metode Pencairan</Label>
                            <Select
                                value={form.data.payout_method}
                                onValueChange={(v) =>
                                    form.setData(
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
                        <Label htmlFor="bd-note">
                            {isReject
                                ? 'Alasan Penolakan *'
                                : 'Catatan (Opsional)'}
                        </Label>
                        <Input
                            id="bd-note"
                            value={form.data.decision_note}
                            onChange={(e) =>
                                form.setData('decision_note', e.target.value)
                            }
                            placeholder={
                                isReject
                                    ? 'Alasan penolakan massal'
                                    : 'Catatan verifikasi'
                            }
                            required={isReject}
                        />
                        <InputError message={form.errors.decision_note} />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Batal
                        </Button>
                        <Button
                            type="submit"
                            variant={isReject ? 'destructive' : 'default'}
                            disabled={form.processing}
                        >
                            {form.processing && <Spinner />}
                            {isReject ? 'Tolak Terpilih' : 'Setujui Terpilih'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function PayDialog({
    claim,
    today,
    onClose,
}: {
    claim: ClaimRow | null;
    today: string;
    onClose: () => void;
}) {
    const form = useForm<{
        payout_method: 'separate' | 'payroll';
        paid_date: string;
        payment_reference: string;
        payment_note: string;
        payment_proof: File | null;
    }>({
        payout_method: 'separate',
        paid_date: today,
        payment_reference: '',
        payment_note: '',
        payment_proof: null,
    });

    useEffect(() => {
        if (claim) {
            form.setData({
                payout_method: 'separate',
                paid_date: today,
                payment_reference: '',
                payment_note: '',
                payment_proof: null,
            });
            form.clearErrors();
        }
    }, [claim, today]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!claim) {
            return;
        }
        form.post(`/reimbursement/${claim.public_id}/bayar`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    const isLinkedPayroll = Boolean(claim?.linked_payroll_run);
    const isPayrollMethod = claim?.payout_method === 'payroll';

    return (
        <Dialog open={claim !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        Konfirmasi Pencairan Reimbursement
                    </DialogTitle>
                    <DialogDescription>
                        {claim?.employee?.full_name} · {claim?.merchant}
                    </DialogDescription>
                </DialogHeader>

                {claim && (
                    <div className="space-y-4">
                        <div className="rounded-xl border bg-muted/25 p-3 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-muted-foreground">
                                    Nominal Dibayar
                                </span>
                                <span className="text-base font-semibold tabular-nums">
                                    {formatRupiah(claim.effective_amount)}
                                </span>
                            </div>
                            {claim.employee?.bank_name && (
                                <div className="mt-1.5 flex items-center justify-between border-t pt-1.5 text-muted-foreground">
                                    <span>Rekening Tujuan</span>
                                    <span className="font-medium text-foreground">
                                        {claim.employee.bank_name}{' '}
                                        {claim.employee.bank_account_masked ??
                                            ''}
                                    </span>
                                </div>
                            )}
                        </div>

                        {isLinkedPayroll ? (
                            <>
                                <Alert variant="destructive">
                                    <AlertTriangle className="size-4" />
                                    <AlertDescription className="text-xs">
                                        Klaim ini sudah masuk ke{' '}
                                        <strong>
                                            {claim.linked_payroll_run}
                                        </strong>
                                        . Pencairannya otomatis mengikuti
                                        pembayaran payroll agar tidak terjadi
                                        pembayaran ganda.
                                    </AlertDescription>
                                </Alert>
                                <DialogFooter>
                                    <Button variant="outline" onClick={onClose}>
                                        Tutup
                                    </Button>
                                </DialogFooter>
                            </>
                        ) : (
                            <form onSubmit={submit} className="space-y-3.5">
                                {isPayrollMethod && (
                                    <Alert>
                                        <AlertDescription className="text-xs">
                                            Klaim ini semula disetujui sebagai{' '}
                                            <strong>
                                                Digabung ke Slip Gaji
                                            </strong>
                                            . Konfirmasi di bawah akan
                                            mengalihkannya ke{' '}
                                            <strong>Transfer Terpisah</strong>{' '}
                                            dan menandainya sudah dibayar.
                                        </AlertDescription>
                                    </Alert>
                                )}

                                <div className="grid gap-1.5">
                                    <Label htmlFor="p-date">
                                        Tanggal Transfer *
                                    </Label>
                                    <Input
                                        id="p-date"
                                        type="date"
                                        max={today}
                                        value={form.data.paid_date}
                                        onChange={(e) =>
                                            form.setData(
                                                'paid_date',
                                                e.target.value,
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={form.errors.paid_date}
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="p-ref">
                                        No. Referensi Bank (Opsional)
                                    </Label>
                                    <Input
                                        id="p-ref"
                                        value={form.data.payment_reference}
                                        onChange={(e) =>
                                            form.setData(
                                                'payment_reference',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Contoh: TRF-BCA-20261231-01"
                                    />
                                    <InputError
                                        message={form.errors.payment_reference}
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="p-proof">
                                        Bukti Transfer (Opsional)
                                    </Label>
                                    <Input
                                        id="p-proof"
                                        type="file"
                                        accept=".pdf,image/jpeg,image/png,image/webp"
                                        onChange={(e) =>
                                            form.setData(
                                                'payment_proof',
                                                e.target.files?.[0] ?? null,
                                            )
                                        }
                                    />
                                    <InputError
                                        message={form.errors.payment_proof}
                                    />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label htmlFor="p-note">
                                        Catatan Pembayaran (Opsional)
                                    </Label>
                                    <Input
                                        id="p-note"
                                        value={form.data.payment_note}
                                        onChange={(e) =>
                                            form.setData(
                                                'payment_note',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="Contoh: Ditransfer via KlikBCA Bisnis"
                                    />
                                    <InputError
                                        message={form.errors.payment_note}
                                    />
                                </div>

                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={onClose}
                                    >
                                        Batal
                                    </Button>
                                    <Button
                                        type="submit"
                                        disabled={form.processing}
                                    >
                                        {form.processing ? (
                                            <Spinner />
                                        ) : (
                                            <Banknote className="size-4" />
                                        )}
                                        {isPayrollMethod
                                            ? 'Alihkan & Tandai Dibayar'
                                            : 'Tandai Dibayar'}
                                    </Button>
                                </DialogFooter>
                            </form>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

export function BulkPayDialog({
    publicIds,
    today,
    onClose,
}: {
    publicIds: string[] | null;
    today: string;
    onClose: () => void;
}) {
    const form = useForm({
        public_ids: [] as string[],
        paid_date: today,
        payment_reference: '',
        payment_note: '',
    });

    useEffect(() => {
        if (publicIds) {
            form.setData({
                public_ids: publicIds,
                paid_date: today,
                payment_reference: '',
                payment_note: '',
            });
            form.clearErrors();
        }
    }, [publicIds, today]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/reimbursement/bulk-bayar', {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Dialog open={publicIds !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        Tandai {publicIds?.length ?? 0} Klaim Sudah Dibayar?
                    </DialogTitle>
                    <DialogDescription>
                        Berlaku untuk klaim berstatus Siap Cair dengan metode
                        Transfer Terpisah.
                    </DialogDescription>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3.5">
                    <div className="grid gap-1.5">
                        <Label htmlFor="bp-date">Tanggal Transfer *</Label>
                        <Input
                            id="bp-date"
                            type="date"
                            max={today}
                            value={form.data.paid_date}
                            onChange={(e) =>
                                form.setData('paid_date', e.target.value)
                            }
                            required
                        />
                        <InputError message={form.errors.paid_date} />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="bp-ref">
                            No. Referensi Batch (Opsional)
                        </Label>
                        <Input
                            id="bp-ref"
                            value={form.data.payment_reference}
                            onChange={(e) =>
                                form.setData(
                                    'payment_reference',
                                    e.target.value,
                                )
                            }
                            placeholder="Contoh: BATCH-REIMB-20261231"
                        />
                    </div>
                    <div className="grid gap-1.5">
                        <Label htmlFor="bp-note">Catatan (Opsional)</Label>
                        <Input
                            id="bp-note"
                            value={form.data.payment_note}
                            onChange={(e) =>
                                form.setData('payment_note', e.target.value)
                            }
                            placeholder="Catatan transfer massal"
                        />
                    </div>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Batal
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing && <Spinner />}
                            Konfirmasi Bayar
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function CategoryDialog({
    open,
    editingCat,
    onClose,
}: {
    open: boolean;
    editingCat: Category | null;
    onClose: () => void;
}) {
    const form = useForm({
        code: '',
        name: '',
        monthly_limit: '',
        annual_limit: '',
        requires_receipt: true,
        is_taxable: false,
        is_active: true,
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        if (editingCat) {
            form.setData({
                code: editingCat.code,
                name: editingCat.name,
                monthly_limit:
                    editingCat.monthly_limit !== null
                        ? String(editingCat.monthly_limit)
                        : '',
                annual_limit:
                    editingCat.annual_limit !== null
                        ? String(editingCat.annual_limit)
                        : '',
                requires_receipt: editingCat.requires_receipt,
                is_taxable: editingCat.is_taxable,
                is_active: editingCat.is_active,
            });
        } else {
            form.setData({
                code: '',
                name: '',
                monthly_limit: '',
                annual_limit: '',
                requires_receipt: true,
                is_taxable: false,
                is_active: true,
            });
        }
        form.clearErrors();
    }, [open, editingCat]);

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editingCat) {
            form.put(`/reimbursement/kategori/${editingCat.id}`, {
                preserveScroll: true,
                onSuccess: onClose,
            });
        } else {
            form.post('/reimbursement/kategori', {
                preserveScroll: true,
                onSuccess: onClose,
            });
        }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        {editingCat
                            ? `Ubah ${editingCat.name}`
                            : 'Tambah Kategori Baru'}
                    </DialogTitle>
                </DialogHeader>
                <form onSubmit={submit} className="space-y-3">
                    {!editingCat && (
                        <div className="grid gap-1.5">
                            <Label htmlFor="cat-code">Kode *</Label>
                            <Input
                                id="cat-code"
                                value={form.data.code}
                                onChange={(e) =>
                                    form.setData(
                                        'code',
                                        e.target.value.toLowerCase(),
                                    )
                                }
                                placeholder="mis. parking"
                                required
                            />
                            <InputError message={form.errors.code} />
                        </div>
                    )}
                    <div className="grid gap-1.5">
                        <Label htmlFor="cat-name">Nama Kategori *</Label>
                        <Input
                            id="cat-name"
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            required
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="grid gap-1.5">
                            <Label htmlFor="cat-m">Plafon Bulanan (Rp)</Label>
                            <RupiahInput
                                id="cat-m"
                                value={form.data.monthly_limit}
                                onValueChange={(v) =>
                                    form.setData('monthly_limit', v)
                                }
                                placeholder="Kosong = bebas"
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="cat-a">Plafon Tahunan (Rp)</Label>
                            <RupiahInput
                                id="cat-a"
                                value={form.data.annual_limit}
                                onValueChange={(v) =>
                                    form.setData('annual_limit', v)
                                }
                                placeholder="Kosong = bebas"
                            />
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-4 pt-1">
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={form.data.requires_receipt}
                                onCheckedChange={(v) =>
                                    form.setData('requires_receipt', Boolean(v))
                                }
                            />
                            Wajib struk
                        </label>
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={form.data.is_taxable}
                                onCheckedChange={(v) =>
                                    form.setData('is_taxable', Boolean(v))
                                }
                            />
                            Kena PPh 21
                        </label>
                        {editingCat && (
                            <label className="flex items-center gap-2 text-sm">
                                <Checkbox
                                    checked={form.data.is_active}
                                    onCheckedChange={(v) =>
                                        form.setData('is_active', Boolean(v))
                                    }
                                />
                                Aktif
                            </label>
                        )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                        Jika &quot;Kena PPh 21&quot; dicentang, klaim yang
                        dicairkan via Payroll otomatis masuk ke bruto pajak.
                    </p>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={onClose}
                        >
                            Batal
                        </Button>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing && <Spinner />}
                            Simpan
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function ClaimDetailDialog({
    claim,
    onClose,
    onPreviewReceipt,
}: {
    claim: ClaimRow | null;
    onClose: () => void;
    onPreviewReceipt: (target: PreviewTarget) => void;
}) {
    return (
        <Dialog open={claim !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle className="text-base">
                        Detail Klaim Reimbursement
                    </DialogTitle>
                    <DialogDescription>
                        {claim?.employee?.full_name} ({claim?.employee?.nip}) ·{' '}
                        {claim?.employee?.branch_code}
                    </DialogDescription>
                </DialogHeader>
                {claim && (
                    <div className="space-y-3 text-sm">
                        {(claim.duplicate_hint ||
                            claim.is_old_receipt ||
                            claim.is_taxable) && (
                            <div className="flex flex-wrap gap-2">
                                {claim.duplicate_hint && (
                                    <Badge variant="destructive">
                                        {claim.duplicate_hint}
                                    </Badge>
                                )}
                                {claim.is_old_receipt && (
                                    <Badge variant="warning">
                                        Usia nota: {claim.age_days} hari
                                    </Badge>
                                )}
                                {claim.is_taxable && (
                                    <Badge variant="outline">
                                        Objek PPh 21
                                    </Badge>
                                )}
                            </div>
                        )}
                        <dl className="grid grid-cols-2 gap-y-2 rounded-xl border bg-muted/25 p-3 text-xs">
                            <dt className="text-muted-foreground">Kategori</dt>
                            <dd className="font-medium">
                                {claim.category_name}
                            </dd>
                            <dt className="text-muted-foreground">Merchant</dt>
                            <dd className="font-medium">{claim.merchant}</dd>
                            <dt className="text-muted-foreground">
                                Tanggal Transaksi
                            </dt>
                            <dd>{formatDateId(claim.transaction_date)}</dd>
                            <dt className="text-muted-foreground">
                                Nominal Diajukan
                            </dt>
                            <dd className="tabular-nums">
                                {formatRupiah(claim.amount)}
                            </dd>
                            <dt className="text-muted-foreground">
                                Nominal Disetujui
                            </dt>
                            <dd className="font-semibold tabular-nums">
                                {formatRupiah(claim.effective_amount)}
                            </dd>
                            <dt className="text-muted-foreground">
                                Metode Pencairan
                            </dt>
                            <dd>
                                {claim.payout_method === 'payroll'
                                    ? 'Digabung ke Slip Gaji'
                                    : 'Transfer Terpisah'}
                            </dd>
                            {claim.linked_payroll_run && (
                                <>
                                    <dt className="text-muted-foreground">
                                        Run Payroll
                                    </dt>
                                    <dd className="font-medium text-primary">
                                        {claim.linked_payroll_run}
                                    </dd>
                                </>
                            )}
                            <dt className="text-muted-foreground">
                                Keterangan
                            </dt>
                            <dd>{claim.description}</dd>
                            {claim.paid_at && (
                                <>
                                    <dt className="text-muted-foreground">
                                        Tanggal Dibayar
                                    </dt>
                                    <dd>
                                        {formatDateId(
                                            claim.paid_at.slice(0, 10),
                                        )}
                                    </dd>
                                </>
                            )}
                            {claim.paid_by_name && (
                                <>
                                    <dt className="text-muted-foreground">
                                        Diproses Oleh
                                    </dt>
                                    <dd>{claim.paid_by_name}</dd>
                                </>
                            )}
                            {claim.payment_reference && (
                                <>
                                    <dt className="text-muted-foreground">
                                        No. Referensi Transfer
                                    </dt>
                                    <dd className="font-mono">
                                        {claim.payment_reference}
                                    </dd>
                                </>
                            )}
                            {claim.payment_note && (
                                <>
                                    <dt className="text-muted-foreground">
                                        Catatan Pembayaran
                                    </dt>
                                    <dd>{claim.payment_note}</dd>
                                </>
                            )}
                            {claim.decision_note && (
                                <>
                                    <dt className="text-muted-foreground">
                                        Catatan Approver
                                    </dt>
                                    <dd className="italic">
                                        {claim.decision_note}
                                    </dd>
                                </>
                            )}
                        </dl>

                        <div className="flex flex-wrap items-center gap-3">
                            {claim.receipt_url &&
                                (claim.receipt_inline_url ? (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                            onPreviewReceipt({
                                                title: `Bukti Struk — ${claim.merchant}`,
                                                url: claim.receipt_inline_url!,
                                                downloadUrl: claim.receipt_url,
                                                mime: claim.receipt_mime,
                                                name: claim.receipt_name,
                                            })
                                        }
                                    >
                                        <Eye className="size-3.5" />
                                        Lihat Bukti Struk
                                    </Button>
                                ) : (
                                    <Button asChild size="sm" variant="outline">
                                        <a href={claim.receipt_url}>
                                            <Paperclip className="size-3.5" />
                                            Unduh Struk
                                        </a>
                                    </Button>
                                ))}
                            {claim.payment_proof_url &&
                                (claim.payment_proof_inline_url ? (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                            onPreviewReceipt({
                                                title: `Bukti Transfer — ${claim.merchant}`,
                                                url: claim.payment_proof_inline_url!,
                                                downloadUrl:
                                                    claim.payment_proof_url,
                                                mime: claim.payment_proof_mime,
                                                name: claim.payment_proof_name,
                                            })
                                        }
                                    >
                                        <Eye className="size-3.5" />
                                        Lihat Bukti Transfer
                                    </Button>
                                ) : (
                                    <Button asChild size="sm" variant="outline">
                                        <a href={claim.payment_proof_url}>
                                            <Paperclip className="size-3.5" />
                                            Unduh Bukti Transfer
                                        </a>
                                    </Button>
                                ))}
                        </div>

                        <ReimbursementStepper
                            status={claim.status}
                            managerName={claim.manager_approver_name}
                            expectedManagerName={claim.expected_manager_name}
                            financeName={claim.finance_approver_name}
                        />
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

export function ReceiptPreviewDialog({
    preview,
    onClose,
}: {
    preview: PreviewTarget | null;
    onClose: () => void;
}) {
    const isPdf = preview?.mime === 'application/pdf';
    const iframeSrc =
        preview && isPdf
            ? `${preview.url}${preview.url.includes('#') ? '' : '#navpanes=0&view=FitH'}`
            : preview?.url;

    return (
        <Dialog open={preview !== null} onOpenChange={(o) => !o && onClose()}>
            <DialogContent
                className={
                    isPdf ? 'w-[95vw] sm:max-w-5xl' : 'w-[95vw] sm:max-w-xl'
                }
            >
                <DialogHeader>
                    <DialogTitle>
                        {preview?.title ?? 'Pratinjau Lampiran'}
                    </DialogTitle>
                    {preview?.name && (
                        <DialogDescription>{preview.name}</DialogDescription>
                    )}
                </DialogHeader>
                {preview &&
                    (isPdf ? (
                        <div className="space-y-2">
                            <iframe
                                src={iframeSrc}
                                title={preview.title}
                                className="h-[75vh] w-full rounded-lg border bg-background"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Jika pratinjau PDF tidak tampil di browser Anda,
                                gunakan tombol &quot;Buka di Tab Baru&quot; atau
                                &quot;Unduh File&quot;.
                            </p>
                        </div>
                    ) : (
                        <img
                            src={preview.url}
                            alt={preview.title}
                            className="max-h-[70vh] w-full rounded-lg border object-contain"
                        />
                    ))}
                <DialogFooter className="flex-wrap gap-2">
                    {isPdf && preview?.url && (
                        <Button asChild variant="outline" size="sm">
                            <a
                                href={preview.url}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                <ExternalLink className="size-3.5" />
                                Buka di Tab Baru
                            </a>
                        </Button>
                    )}
                    {preview?.downloadUrl && (
                        <Button asChild variant="outline" size="sm">
                            <a href={preview.downloadUrl}>
                                <Download className="size-3.5" />
                                Unduh File
                            </a>
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
