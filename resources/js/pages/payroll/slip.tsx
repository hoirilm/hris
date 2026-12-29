import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeft, Printer, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatDateId, formatRupiah } from '@/lib/format';

type Line = {
    id: number;
    line_type: 'earning' | 'deduction' | 'benefit';
    component_code: string;
    label: string;
    amount: number;
};

type Props = {
    company: {
        name: string;
        legal_name: string | null;
        npwp: string | null;
        address: string | null;
    } | null;
    run: {
        public_id: string;
        period_key: string;
        run_type: string;
        label: string;
        pay_date: string | null;
        status: string;
        is_tax_reconcile: boolean;
    };
    item: {
        public_id: string;
        ptkp_snapshot: string;
        ter_category: string | null;
        ter_rate: number | null;
        present_days: number;
        late_days: number;
        late_minutes: number;
        absent_days: number;
        total_earnings: number;
        gross_taxable: number;
        total_deductions: number;
        take_home_pay: number;
        total_company_cost: number;
        employee: {
            nip: string | null;
            full_name: string | null;
            branch: string | null;
            department: string | null;
            job_position: string | null;
            bank_name: string | null;
        };
        lines: Line[];
    };
};

export default function PayrollSlip({ company, run, item }: Props) {
    const { auth } = usePage().props;
    const earnings = item.lines.filter((l) => l.line_type === 'earning');
    const deductions = item.lines.filter((l) => l.line_type === 'deduction');
    const benefits = item.lines.filter((l) => l.line_type === 'benefit');

    return (
        <>
            <Head
                title={`Slip Gaji — ${item.employee.full_name} (${run.period_key})`}
            />
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                    <Button asChild variant="outline" size="sm">
                        <Link
                            href={
                                auth.user.permissions?.view_compensation
                                    ? `/payroll?tab=proses&run=${run.public_id}`
                                    : '/payroll?tab=slip'
                            }
                        >
                            <ArrowLeft className="size-4" />
                            Kembali
                        </Link>
                    </Button>
                    <Button size="sm" onClick={() => window.print()}>
                        <Printer className="size-4" />
                        Cetak / Simpan PDF
                    </Button>
                </div>

                {/* Printable Payslip Sheet */}
                <div className="rounded-2xl border bg-card p-6 shadow-sm md:p-8 print:rounded-none print:border-0 print:bg-white print:p-0 print:text-slate-900 print:shadow-none">
                    {/* Header */}
                    <div className="flex flex-col justify-between gap-4 border-b pb-5 sm:flex-row sm:items-start">
                        <div>
                            <div className="text-lg font-bold tracking-tight">
                                {company?.legal_name ??
                                    company?.name ??
                                    'KaryaHR'}
                            </div>
                            <div className="mt-0.5 max-w-md text-xs text-muted-foreground print:text-slate-600">
                                {company?.address ?? '-'}
                                {company?.npwp ? ` · NPWP ${company.npwp}` : ''}
                            </div>
                        </div>
                        <div className="sm:text-right">
                            <div className="text-base font-semibold tracking-tight">
                                SLIP GAJI
                            </div>
                            <div className="text-sm text-muted-foreground print:text-slate-600">
                                {run.label}
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 sm:justify-end">
                                <Badge
                                    variant={
                                        run.status === 'paid'
                                            ? 'success'
                                            : 'info'
                                    }
                                >
                                    {run.status === 'paid'
                                        ? 'DIBAYAR'
                                        : run.status.toUpperCase()}
                                </Badge>
                                {run.is_tax_reconcile && (
                                    <Badge variant="warning">
                                        Rekonsiliasi PPh 21
                                    </Badge>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Employee snapshot */}
                    <div className="grid gap-3 border-b py-5 text-sm sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <div className="flex justify-between gap-3 sm:justify-start">
                                <span className="w-32 text-muted-foreground">
                                    Nama
                                </span>
                                <span className="font-semibold">
                                    {item.employee.full_name}
                                </span>
                            </div>
                            <div className="flex justify-between gap-3 sm:justify-start">
                                <span className="w-32 text-muted-foreground">
                                    NIP
                                </span>
                                <span className="font-mono">
                                    {item.employee.nip}
                                </span>
                            </div>
                            <div className="flex justify-between gap-3 sm:justify-start">
                                <span className="w-32 text-muted-foreground">
                                    Jabatan
                                </span>
                                <span>
                                    {item.employee.job_position ?? '-'} (
                                    {item.employee.department ?? '-'})
                                </span>
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex justify-between gap-3 sm:justify-start">
                                <span className="w-32 text-muted-foreground">
                                    Cabang
                                </span>
                                <span>{item.employee.branch ?? '-'}</span>
                            </div>
                            <div className="flex justify-between gap-3 sm:justify-start">
                                <span className="w-32 text-muted-foreground">
                                    Tanggal Bayar
                                </span>
                                <span>{formatDateId(run.pay_date)}</span>
                            </div>
                            <div className="flex justify-between gap-3 sm:justify-start">
                                <span className="w-32 text-muted-foreground">
                                    PTKP / TER
                                </span>
                                <span>
                                    {item.ptkp_snapshot}
                                    {item.ter_category
                                        ? ` · TER ${item.ter_category} (${((item.ter_rate ?? 0) * 100).toFixed(2)}%)`
                                        : ' · Pasal 17'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Attendance summary */}
                    {run.run_type === 'regular' && (
                        <div className="flex flex-wrap gap-3 border-b py-3 text-xs text-muted-foreground">
                            <span>
                                Hadir:{' '}
                                <strong className="text-foreground">
                                    {item.present_days} hari
                                </strong>
                            </span>
                            <span>
                                Telat:{' '}
                                <strong className="text-foreground">
                                    {item.late_days}× ({item.late_minutes} mnt)
                                </strong>
                            </span>
                            <span>
                                Alpa:{' '}
                                <strong className="text-foreground">
                                    {item.absent_days} hari
                                </strong>
                            </span>
                            {item.employee.bank_name && (
                                <span>
                                    Bank Transfer:{' '}
                                    <strong className="text-foreground">
                                        {item.employee.bank_name}
                                    </strong>
                                </span>
                            )}
                        </div>
                    )}

                    {/* Earnings & Deductions side by side */}
                    <div className="grid gap-6 py-5 md:grid-cols-2">
                        <div>
                            <h2 className="mb-2 border-b pb-1.5 text-xs font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
                                Penerimaan
                            </h2>
                            <div className="space-y-2 text-sm">
                                {earnings.map((line) => (
                                    <div
                                        key={line.id}
                                        className="flex items-start justify-between gap-3"
                                    >
                                        <span>{line.label}</span>
                                        <span className="shrink-0 font-medium tabular-nums">
                                            {formatRupiah(line.amount)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-3 flex justify-between border-t pt-2 text-sm font-semibold">
                                <span>Total Penerimaan</span>
                                <span className="tabular-nums">
                                    {formatRupiah(item.total_earnings)}
                                </span>
                            </div>
                        </div>

                        <div>
                            <h2 className="mb-2 border-b pb-1.5 text-xs font-semibold tracking-wider text-rose-700 uppercase dark:text-rose-300">
                                Potongan
                            </h2>
                            <div className="space-y-2 text-sm">
                                {deductions.map((line) => (
                                    <div
                                        key={line.id}
                                        className="flex items-start justify-between gap-3"
                                    >
                                        <span>{line.label}</span>
                                        <span
                                            className={`shrink-0 font-medium tabular-nums ${line.amount < 0 ? 'text-emerald-600' : ''}`}
                                        >
                                            {line.amount < 0
                                                ? `(${formatRupiah(Math.abs(line.amount))})`
                                                : formatRupiah(line.amount)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-3 flex justify-between border-t pt-2 text-sm font-semibold">
                                <span>Total Potongan</span>
                                <span className="tabular-nums">
                                    {formatRupiah(item.total_deductions)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Take Home Pay highlight */}
                    <div className="flex flex-col items-start justify-between gap-2 rounded-xl border border-teal-200/80 bg-teal-50/70 px-5 py-4 sm:flex-row sm:items-center dark:border-teal-500/30 dark:bg-teal-500/12 print:bg-slate-100">
                        <div>
                            <div className="text-xs font-medium text-teal-800 uppercase dark:text-teal-300">
                                Gaji Bersih (Take Home Pay)
                            </div>
                            <div className="text-xs text-muted-foreground">
                                Bruto kena pajak:{' '}
                                {formatRupiah(item.gross_taxable)}
                            </div>
                        </div>
                        <div className="text-2xl font-bold tracking-tight tabular-nums">
                            {formatRupiah(item.take_home_pay)}
                        </div>
                    </div>

                    {/* Company-paid BPJS benefits info */}
                    {benefits.length > 0 && (
                        <div className="mt-5 rounded-xl border bg-muted/30 p-4 text-xs">
                            <div className="mb-2 font-semibold text-muted-foreground uppercase">
                                Iuran BPJS Ditanggung Perusahaan (Informasi)
                            </div>
                            <div className="grid gap-1.5 sm:grid-cols-2">
                                {benefits.map((b) => (
                                    <div
                                        key={b.id}
                                        className="flex justify-between gap-2"
                                    >
                                        <span className="text-muted-foreground">
                                            {b.label}
                                        </span>
                                        <span className="font-medium tabular-nums">
                                            {formatRupiah(b.amount)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="mt-6 flex items-center gap-2 border-t pt-4 text-[11px] text-muted-foreground">
                        <ShieldCheck className="size-3.5 text-primary" />
                        Dokumen ini dibuat otomatis oleh sistem HRIS internal
                        dan merupakan snapshot permanen periode {run.period_key}
                        .
                    </div>
                </div>
            </div>
        </>
    );
}

PayrollSlip.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Payroll', href: '/payroll' },
        { title: 'Slip Gaji', href: '#' },
    ],
};
