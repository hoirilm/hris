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

    const statusText =
        run.status === 'paid'
            ? 'DIBAYAR'
            : run.status === 'finalized'
              ? 'FINAL'
              : run.status === 'review'
                ? 'MENUNGGU APPROVAL'
                : 'DRAFT';
    const companyDisplayName =
        company?.legal_name ?? company?.name ?? 'KaryaHR';

    return (
        <>
            <Head
                title={`Slip Gaji — ${item.employee.full_name} (${run.period_key})`}
            />
            <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 print:max-w-none print:gap-0">
                <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                    <Button asChild variant="outline" size="sm">
                        <Link
                            href={
                                auth.user.permissions?.view_compensation ||
                                auth.user.roles?.some(
                                    (r) => r.slug === 'hr_admin',
                                )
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

                {/* Printable Formal Payslip Sheet */}
                <article className="rounded-2xl border bg-card p-6 md:p-8 print:rounded-none print:border print:border-slate-300 print:bg-white print:p-8 print:text-slate-900">
                    {/* Formal Letterhead */}
                    <div className="flex flex-col justify-between gap-4 border-b-2 border-border pb-5 sm:flex-row sm:items-start print:flex-row print:items-start print:border-slate-900 print:pb-4">
                        <div className="space-y-1">
                            <div className="text-lg font-bold tracking-tight print:text-lg print:text-slate-950">
                                {companyDisplayName}
                            </div>
                            <div className="max-w-md text-xs leading-relaxed text-muted-foreground print:text-[10.5px] print:text-slate-600">
                                {company?.address ?? '-'}
                                {company?.npwp ? ` · NPWP ${company.npwp}` : ''}
                            </div>
                        </div>
                        <div className="space-y-0.5 sm:text-right print:text-right">
                            <div className="text-base font-bold tracking-wider uppercase print:text-sm print:text-slate-950">
                                SLIP GAJI KARYAWAN
                            </div>
                            <div className="text-sm font-medium text-muted-foreground print:text-[11.5px] print:text-slate-800">
                                {run.label}
                                {run.is_tax_reconcile
                                    ? ' · Rekonsiliasi PPh 21'
                                    : ''}
                            </div>
                            <div className="mt-1.5 flex items-center gap-1.5 sm:justify-end print:hidden">
                                <Badge
                                    variant={
                                        run.status === 'paid'
                                            ? 'success'
                                            : 'info'
                                    }
                                >
                                    {statusText}
                                </Badge>
                                {run.is_tax_reconcile && (
                                    <Badge variant="warning">
                                        Rekonsiliasi PPh 21
                                    </Badge>
                                )}
                            </div>
                            <div className="hidden pt-1 text-[10px] font-semibold tracking-wider text-slate-600 uppercase print:block">
                                Status: {statusText} · Rahasia
                            </div>
                        </div>
                    </div>

                    {/* Employee Identity Grid */}
                    <div className="grid gap-3 border-b py-5 text-sm sm:grid-cols-2 print:grid-cols-2 print:gap-x-10 print:gap-y-1.5 print:border-slate-300 print:py-4 print:text-[11.5px]">
                        <dl className="space-y-2 print:space-y-1.5">
                            <div className="flex gap-3">
                                <dt className="w-28 shrink-0 text-muted-foreground print:w-24 print:text-slate-500">
                                    Nama
                                </dt>
                                <dd className="font-semibold print:text-slate-950">
                                    {item.employee.full_name}
                                </dd>
                            </div>
                            <div className="flex gap-3">
                                <dt className="w-28 shrink-0 text-muted-foreground print:w-24 print:text-slate-500">
                                    NIP
                                </dt>
                                <dd className="font-mono print:text-slate-900">
                                    {item.employee.nip}
                                </dd>
                            </div>
                            <div className="flex gap-3">
                                <dt className="w-28 shrink-0 text-muted-foreground print:w-24 print:text-slate-500">
                                    Jabatan
                                </dt>
                                <dd className="print:text-slate-900">
                                    {item.employee.job_position ?? '-'} (
                                    {item.employee.department ?? '-'})
                                </dd>
                            </div>
                        </dl>
                        <dl className="space-y-2 print:space-y-1.5">
                            <div className="flex gap-3">
                                <dt className="w-28 shrink-0 text-muted-foreground print:w-24 print:text-slate-500">
                                    Cabang
                                </dt>
                                <dd className="print:text-slate-900">
                                    {item.employee.branch ?? '-'}
                                </dd>
                            </div>
                            <div className="flex gap-3">
                                <dt className="w-28 shrink-0 text-muted-foreground print:w-24 print:text-slate-500">
                                    Tanggal Bayar
                                </dt>
                                <dd className="print:text-slate-900">
                                    {formatDateId(run.pay_date)}
                                </dd>
                            </div>
                            <div className="flex gap-3">
                                <dt className="w-28 shrink-0 text-muted-foreground print:w-24 print:text-slate-500">
                                    PTKP / TER
                                </dt>
                                <dd className="print:text-slate-900">
                                    {item.ptkp_snapshot}
                                    {item.ter_category
                                        ? ` · TER ${item.ter_category} (${((item.ter_rate ?? 0) * 100).toFixed(2)}%)`
                                        : ' · Pasal 17'}
                                </dd>
                            </div>
                        </dl>
                    </div>

                    {/* Attendance Summary */}
                    {run.run_type === 'regular' && (
                        <div className="flex flex-wrap gap-x-6 gap-y-1 border-b py-3 text-xs text-muted-foreground print:border-slate-300 print:py-2.5 print:text-[10.5px] print:text-slate-600">
                            <span>
                                Hadir:{' '}
                                <strong className="text-foreground print:text-slate-950">
                                    {item.present_days} hari
                                </strong>
                            </span>
                            <span>
                                Telat:{' '}
                                <strong className="text-foreground print:text-slate-950">
                                    {item.late_days}× ({item.late_minutes} mnt)
                                </strong>
                            </span>
                            <span>
                                Alpa:{' '}
                                <strong className="text-foreground print:text-slate-950">
                                    {item.absent_days} hari
                                </strong>
                            </span>
                            {item.employee.bank_name && (
                                <span>
                                    Bank Transfer:{' '}
                                    <strong className="text-foreground print:text-slate-950">
                                        {item.employee.bank_name}
                                    </strong>
                                </span>
                            )}
                        </div>
                    )}

                    {/* Earnings & Deductions Side by Side (also side by side on A4 print) */}
                    <div className="grid gap-6 py-6 md:grid-cols-2 md:gap-0 md:divide-x md:divide-border print:grid-cols-2 print:gap-0 print:divide-x print:divide-slate-300 print:py-5">
                        <div className="flex flex-col md:pr-7 print:pr-6">
                            <h2 className="mb-3 border-b pb-2 text-xs font-semibold tracking-wider text-emerald-700 uppercase dark:text-emerald-300 print:mb-2.5 print:border-slate-800 print:pb-1.5 print:text-[10.5px] print:text-slate-950">
                                Penerimaan
                            </h2>
                            <div className="flex-1 space-y-2.5 text-sm print:space-y-2 print:text-[11px]">
                                {earnings.map((line) => (
                                    <div
                                        key={line.id}
                                        className="flex items-start justify-between gap-4"
                                    >
                                        <span className="print:text-slate-800">
                                            {line.label}
                                        </span>
                                        <span className="shrink-0 font-medium tabular-nums print:text-slate-950">
                                            {formatRupiah(line.amount)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-4 flex justify-between border-t pt-2.5 text-sm font-bold print:mt-4 print:border-slate-800 print:pt-2 print:text-[11.5px] print:text-slate-950">
                                <span>Total Penerimaan</span>
                                <span className="tabular-nums">
                                    {formatRupiah(item.total_earnings)}
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-col md:pl-7 print:pl-6">
                            <h2 className="mb-3 border-b pb-2 text-xs font-semibold tracking-wider text-rose-700 uppercase dark:text-rose-300 print:mb-2.5 print:border-slate-800 print:pb-1.5 print:text-[10.5px] print:text-slate-950">
                                Potongan
                            </h2>
                            <div className="flex-1 space-y-2.5 text-sm print:space-y-2 print:text-[11px]">
                                {deductions.map((line) => (
                                    <div
                                        key={line.id}
                                        className="flex items-start justify-between gap-4"
                                    >
                                        <span className="print:text-slate-800">
                                            {line.label}
                                        </span>
                                        <div
                                            className={`shrink-0 text-right font-medium tabular-nums ${line.amount < 0 ? 'text-emerald-600 dark:text-emerald-400 print:text-slate-900' : 'print:text-slate-950'}`}
                                            title={
                                                line.amount < 0
                                                    ? 'Lebih bayar: pengembalian pajak yang menambah THP karyawan.'
                                                    : undefined
                                            }
                                        >
                                            <div>
                                                {line.amount < 0
                                                    ? `(${formatRupiah(Math.abs(line.amount))})`
                                                    : formatRupiah(line.amount)}
                                            </div>
                                            {line.amount < 0 && (
                                                <div className="text-[10px] font-medium print:text-[9px] print:text-slate-600">
                                                    Lebih bayar
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-4 flex justify-between border-t pt-2.5 text-sm font-bold print:mt-4 print:border-slate-800 print:pt-2 print:text-[11.5px] print:text-slate-950">
                                <span>Total Potongan</span>
                                <span className="tabular-nums">
                                    {formatRupiah(item.total_deductions)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Take Home Pay Summary Box */}
                    <div className="flex flex-col items-start justify-between gap-2 rounded-xl border border-teal-200/80 bg-teal-50/70 px-5 py-4 sm:flex-row sm:items-center dark:border-teal-500/30 dark:bg-teal-500/12 print:mt-1 print:break-inside-avoid print:flex-row print:items-center print:rounded-md print:border-slate-900 print:bg-slate-100 print:px-5 print:py-4">
                        <div>
                            <div className="text-xs font-bold tracking-wider text-teal-800 uppercase dark:text-teal-300 print:text-[11px] print:text-slate-950">
                                Gaji Bersih (Take Home Pay)
                            </div>
                            <div className="mt-0.5 text-xs text-muted-foreground print:text-[10px] print:text-slate-600">
                                Bruto kena pajak:{' '}
                                {formatRupiah(item.gross_taxable)}
                            </div>
                        </div>
                        <div className="text-2xl font-bold tracking-tight tabular-nums print:text-xl print:text-slate-950">
                            {formatRupiah(item.take_home_pay)}
                        </div>
                    </div>

                    {/* Company-paid BPJS benefits info */}
                    {benefits.length > 0 && (
                        <div className="mt-5 rounded-xl border bg-muted/30 p-4 text-xs print:mt-5 print:break-inside-avoid print:rounded-md print:border-slate-300 print:bg-slate-50 print:p-4 print:text-[10.5px]">
                            <div className="mb-2 font-semibold tracking-wider text-muted-foreground uppercase print:text-slate-700">
                                Iuran BPJS Ditanggung Perusahaan (Informasi)
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2 print:grid-cols-2 print:gap-x-10 print:gap-y-1.5">
                                {benefits.map((b) => (
                                    <div
                                        key={b.id}
                                        className="flex justify-between gap-3"
                                    >
                                        <span className="text-muted-foreground print:text-slate-600">
                                            {b.label}
                                        </span>
                                        <span className="font-medium tabular-nums print:text-slate-900">
                                            {formatRupiah(b.amount)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Formal Signature Block (Print only) */}
                    <div className="mt-10 hidden grid-cols-2 gap-12 text-[11px] text-slate-700 print:grid print:break-inside-avoid">
                        <div className="flex flex-col items-center">
                            <span>Diterima oleh,</span>
                            <div className="mt-16 w-48 border-t border-slate-500 pt-1.5 text-center font-semibold text-slate-900">
                                {item.employee.full_name}
                            </div>
                            <span className="text-[10px] text-slate-500">
                                NIP {item.employee.nip ?? '-'}
                            </span>
                        </div>
                        <div className="flex flex-col items-center">
                            <span>Diterbitkan oleh HR & Finance,</span>
                            <div className="mt-16 w-48 border-t border-slate-500 pt-1.5 text-center font-semibold text-slate-900">
                                {companyDisplayName}
                            </div>
                            <span className="text-[10px] text-slate-500">
                                {formatDateId(run.pay_date)}
                            </span>
                        </div>
                    </div>

                    {/* Footer */}
                    <div className="mt-6 flex items-center gap-2 border-t pt-4 text-[11px] text-muted-foreground print:mt-8 print:border-slate-300 print:pt-3 print:text-[9.5px] print:text-slate-500">
                        <ShieldCheck className="size-3.5 text-primary print:hidden" />
                        <span>
                            Dokumen ini bersifat rahasia, diterbitkan otomatis
                            oleh sistem HRIS internal sebagai snapshot permanen
                            periode {run.period_key} (tanpa memerlukan tanda
                            tangan basah).
                        </span>
                    </div>
                </article>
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
