import { Link, router, useForm } from '@inertiajs/react';
import { FileCheck2, FileText, ReceiptText, Wallet, X } from 'lucide-react';
import { useState } from 'react';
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
import { formatDateId, formatPeriodId, formatRupiah } from '@/lib/format';
import {
    loanStatusLabel,
    loanStatusVariant,
    type LoanRow,
} from './loan-management-panel';
import { runStatusVariant, type PayslipRow } from './types';

export function MyPayslipsPanel({
    hasEmployeeProfile,
    myPayslips,
    currentYear,
}: {
    hasEmployeeProfile: boolean;
    myPayslips: PayslipRow[];
    currentYear: number;
}) {
    const [bupotYear, setBupotYear] = useState(String(currentYear));
    const yearChoices = Array.from(
        { length: 4 },
        (_, i) => currentYear - 2 + i,
    );

    if (!hasEmployeeProfile) {
        return (
            <Alert>
                <AlertDescription>
                    Akun ini belum terhubung ke profil karyawan.
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <CardTitle className="text-base">
                        Riwayat Slip Gaji Saya
                    </CardTitle>
                    <CardDescription>
                        Hanya menampilkan payroll yang sudah difinalisasi atau
                        dibayar
                    </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                    <Select value={bupotYear} onValueChange={setBupotYear}>
                        <SelectTrigger
                            aria-label="Pilih tahun Bukti Potong 1721-A1"
                            className="h-9 w-28 text-xs"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {yearChoices.map((y) => (
                                <SelectItem key={y} value={String(y)}>
                                    {y}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button asChild size="sm" variant="outline">
                        <Link href={`/payroll/bupot-1721a1/${bupotYear}`}>
                            <FileCheck2 className="size-3.5" />
                            1721-A1
                        </Link>
                    </Button>
                </div>
            </CardHeader>
            <CardContent>
                {myPayslips.length === 0 ? (
                    <EmptyState
                        icon={ReceiptText}
                        title="Belum ada slip gaji"
                        description="Slip gaji akan muncul otomatis setelah tim Finance memfinalisasi payroll bulanan."
                    />
                ) : (
                    <div className="divide-y divide-border/70">
                        {myPayslips.map((slip) => (
                            <div
                                key={slip.public_id}
                                className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm"
                            >
                                <div>
                                    <div className="flex items-center gap-2 font-semibold">
                                        {slip.label}
                                        <Badge
                                            variant={runStatusVariant(
                                                slip.status,
                                            )}
                                        >
                                            {slip.status === 'paid'
                                                ? 'Dibayar'
                                                : 'Final'}
                                        </Badge>
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        Dibayar: {formatDateId(slip.pay_date)} ·
                                        THP:{' '}
                                        <strong className="text-foreground tabular-nums">
                                            {formatRupiah(slip.take_home_pay)}
                                        </strong>
                                    </div>
                                </div>
                                <Button asChild size="sm" variant="outline">
                                    <Link
                                        href={`/payroll/slip/${slip.public_id}`}
                                    >
                                        <FileText className="size-3.5" />
                                        Buka / Cetak PDF
                                    </Link>
                                </Button>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export function MyLoansPanel({
    hasEmployeeProfile,
    defaultPeriod,
    myLoans,
}: {
    hasEmployeeProfile: boolean;
    defaultPeriod: string;
    myLoans: LoanRow[];
}) {
    const [cancelLoanId, setCancelLoanId] = useState<number | null>(null);

    const loanForm = useForm({
        loan_type: 'kasbon' as 'kasbon' | 'loan',
        principal_amount: '',
        tenor_months: '1',
        start_period: defaultPeriod,
        reason: '',
    });

    const submitLoan = (e: React.FormEvent) => {
        e.preventDefault();
        loanForm.post('/payroll/kasbon', {
            preserveScroll: true,
            onSuccess: () => loanForm.reset('principal_amount', 'reason'),
        });
    };

    if (!hasEmployeeProfile) {
        return (
            <Alert>
                <AlertDescription>
                    Akun ini belum terhubung ke profil karyawan.
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <>
            <div className="grid gap-5 lg:grid-cols-5">
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="text-base">
                            Ajukan Kasbon / Pinjaman
                        </CardTitle>
                        <CardDescription>
                            Cicilan bulanan dipotong otomatis saat payroll
                            difinalisasi.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={submitLoan} className="space-y-3.5">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>Jenis</Label>
                                    <Select
                                        value={loanForm.data.loan_type}
                                        onValueChange={(v) =>
                                            loanForm.setData(
                                                'loan_type',
                                                v as 'kasbon' | 'loan',
                                            )
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="kasbon">
                                                Kasbon
                                            </SelectItem>
                                            <SelectItem value="loan">
                                                Pinjaman
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="l-tenor">
                                        Tenor (Bulan)
                                    </Label>
                                    <Input
                                        id="l-tenor"
                                        type="number"
                                        min={1}
                                        max={36}
                                        value={loanForm.data.tenor_months}
                                        onChange={(e) =>
                                            loanForm.setData(
                                                'tenor_months',
                                                e.target.value,
                                            )
                                        }
                                        required
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="l-amt">
                                        Nominal (Rp) *
                                    </Label>
                                    <RupiahInput
                                        id="l-amt"
                                        placeholder="1.000.000"
                                        value={loanForm.data.principal_amount}
                                        onValueChange={(v) =>
                                            loanForm.setData(
                                                'principal_amount',
                                                v,
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={
                                            loanForm.errors.principal_amount
                                        }
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="l-start">
                                        Mulai Potong
                                    </Label>
                                    <Input
                                        id="l-start"
                                        type="month"
                                        value={loanForm.data.start_period}
                                        onChange={(e) =>
                                            loanForm.setData(
                                                'start_period',
                                                e.target.value,
                                            )
                                        }
                                        required
                                    />
                                </div>
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="l-reason">Keperluan *</Label>
                                <Input
                                    id="l-reason"
                                    value={loanForm.data.reason}
                                    onChange={(e) =>
                                        loanForm.setData(
                                            'reason',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Kebutuhan mendesak"
                                    required
                                />
                            </div>
                            <Button
                                type="submit"
                                className="w-full"
                                disabled={loanForm.processing}
                            >
                                {loanForm.processing && <Spinner />}
                                Kirim Pengajuan
                            </Button>
                        </form>
                    </CardContent>
                </Card>

                <Card className="lg:col-span-3">
                    <CardHeader>
                        <CardTitle className="text-base">
                            Riwayat & Sisa Kasbon
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {myLoans.length === 0 ? (
                            <EmptyState
                                icon={Wallet}
                                title="Belum ada kasbon"
                                description="Tidak ada pengajuan kasbon atau pinjaman aktif."
                            />
                        ) : (
                            <div className="divide-y divide-border/70">
                                {myLoans.map((l) => (
                                    <div
                                        key={l.id}
                                        className="space-y-2 py-3 text-sm"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2 font-semibold">
                                                {formatRupiah(
                                                    l.principal_amount,
                                                )}
                                                <Badge variant="outline">
                                                    {l.tenor_months} bln
                                                </Badge>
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
                                            {l.status === 'pending' && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    className="text-destructive"
                                                    onClick={() =>
                                                        setCancelLoanId(l.id)
                                                    }
                                                >
                                                    <X className="size-3.5" />
                                                    Batal
                                                </Button>
                                            )}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            Sisa:{' '}
                                            <strong className="text-foreground">
                                                {formatRupiah(
                                                    l.remaining_amount,
                                                )}
                                            </strong>{' '}
                                            · Cicilan{' '}
                                            {formatRupiah(l.installment_amount)}
                                            /bln mulai{' '}
                                            {formatPeriodId(
                                                l.start_period,
                                            )} ·{' '}
                                            {l.reason}
                                        </div>
                                        {l.status === 'pending' ? (
                                            <p className="text-[11px] text-muted-foreground">
                                                Menunggu persetujuan Tim Finance
                                            </p>
                                        ) : l.approver_name ? (
                                            <p
                                                className={`text-[11px] ${l.status === 'rejected' ? 'text-rose-600 dark:text-rose-300' : 'text-muted-foreground'}`}
                                            >
                                                {l.status === 'rejected'
                                                    ? 'Ditolak oleh'
                                                    : 'Disetujui oleh'}
                                                : {l.approver_name} (Finance)
                                            </p>
                                        ) : null}
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <ConfirmDialog
                open={cancelLoanId !== null}
                onOpenChange={(o) => !o && setCancelLoanId(null)}
                title="Batalkan Pengajuan Kasbon?"
                description="Pengajuan kasbon pending ini akan dibatalkan."
                confirmLabel="Ya, Batalkan"
                onConfirm={() => {
                    if (cancelLoanId === null) return;
                    router.post(
                        `/payroll/kasbon/${cancelLoanId}/batal`,
                        {},
                        { onFinish: () => setCancelLoanId(null) },
                    );
                }}
            />
        </>
    );
}
