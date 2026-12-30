import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { formatRupiah } from '@/lib/format';

type Props = {
    company: {
        name: string;
        legal_name: string | null;
        npwp: string | null;
        address: string | null;
    } | null;
    employee: {
        public_id: string;
        nip: string;
        full_name: string;
        npwp_masked: string | null;
        nik_masked: string | null;
        address: string | null;
        gender: string | null;
        branch: string | null;
        department: string | null;
        job_position: string | null;
        tax_method: string;
    };
    bupot: {
        year: number;
        period_start_month: number;
        period_end_month: number;
        worked_months: number;
        runs_count: number;
        regular_months_count: number;
        ptkp_status: string;
        ptkp_annual: number;
        regular_earnings: number;
        pph21_allowance: number;
        bpjs_taxable_benefits: number;
        bonus_and_thr: number;
        annual_gross_taxable: number;
        biaya_jabatan: number;
        max_biaya_jabatan: number;
        annual_pension: number;
        total_deductions: number;
        net_income: number;
        pkp: number;
        annual_tax_due: number;
        pph21_withheld: number;
        tax_difference: number;
    };
    canSelectEmployee: boolean;
    employeeOptions: Array<{
        public_id: string;
        nip: string;
        full_name: string;
    }>;
};

const monthNames = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
];

export default function Bupot1721A1({
    company,
    employee,
    bupot,
    canSelectEmployee,
    employeeOptions,
}: Props) {
    const yearOptions = Array.from({ length: 5 }, (_, i) => bupot.year - 2 + i);

    const navigate = (nextYear: number, empId?: string) => {
        const params: Record<string, string> = {};
        if (empId) params.employee = empId;
        router.get(`/payroll/bupot-1721a1/${nextYear}`, params);
    };

    const row = (no: string, label: string, value: number, bold = false) => (
        <tr
            className={
                bold ? 'bg-muted/30 font-semibold print:bg-slate-100' : ''
            }
        >
            <td className="w-10 border px-2.5 py-1.5 text-center text-xs print:border-slate-400">
                {no}
            </td>
            <td className="border px-3 py-1.5 text-xs print:border-slate-400">
                {label}
            </td>
            <td className="w-44 border px-3 py-1.5 text-right text-xs tabular-nums print:border-slate-400">
                {formatRupiah(value)}
            </td>
        </tr>
    );

    return (
        <>
            <Head
                title={`Formulir 1721-A1 (${bupot.year}) — ${employee.full_name}`}
            />
            <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-4 md:p-6 print:max-w-none print:gap-0 print:p-0">
                {/* Action Bar (hidden when printing) */}
                <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                    <Button asChild variant="outline" size="sm">
                        <Link href="/payroll?tab=slip">
                            <ArrowLeft className="size-4" />
                            Kembali ke Payroll
                        </Link>
                    </Button>
                    <div className="flex flex-wrap items-center gap-2">
                        {canSelectEmployee && employeeOptions.length > 0 && (
                            <Select
                                value={employee.public_id}
                                onValueChange={(v) => navigate(bupot.year, v)}
                            >
                                <SelectTrigger className="h-9 w-56 text-xs">
                                    <SelectValue placeholder="Pilih karyawan" />
                                </SelectTrigger>
                                <SelectContent>
                                    {employeeOptions.map((opt) => (
                                        <SelectItem
                                            key={opt.public_id}
                                            value={opt.public_id}
                                        >
                                            {opt.full_name} ({opt.nip})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        )}
                        <Select
                            value={String(bupot.year)}
                            onValueChange={(v) =>
                                navigate(
                                    Number(v),
                                    canSelectEmployee
                                        ? employee.public_id
                                        : undefined,
                                )
                            }
                        >
                            <SelectTrigger className="h-9 w-28 text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {yearOptions.map((y) => (
                                    <SelectItem key={y} value={String(y)}>
                                        Tahun {y}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button size="sm" onClick={() => window.print()}>
                            <Printer className="size-4" />
                            Cetak / Simpan PDF
                        </Button>
                    </div>
                </div>

                {/* Formal A4 Document */}
                <article className="rounded-2xl border bg-card p-6 text-foreground shadow-sm md:p-8 print:rounded-none print:border-0 print:bg-white print:p-6 print:text-slate-950 print:shadow-none">
                    <header className="flex flex-col justify-between gap-2 border-b-2 border-foreground pb-4 sm:flex-row sm:items-start print:border-slate-900">
                        <div>
                            <div className="text-xs font-semibold tracking-wider text-muted-foreground uppercase print:text-slate-600">
                                Ringkasan Bukti Pemotongan PPh Pasal 21 (BPA1 /
                                1721-A1)
                            </div>
                            <h1 className="mt-0.5 text-xl font-bold tracking-tight">
                                {company?.legal_name ||
                                    company?.name ||
                                    'Perusahaan'}
                            </h1>
                            <div className="text-xs text-muted-foreground print:text-slate-600">
                                {company?.address ?? '-'} · NPWP:{' '}
                                {company?.npwp ?? '-'}
                            </div>
                        </div>
                        <div className="text-left sm:text-right">
                            <div className="text-sm font-bold">
                                FORMULIR 1721-A1
                            </div>
                            <div className="text-xs text-muted-foreground print:text-slate-700">
                                Tahun Pajak: <strong>{bupot.year}</strong>
                            </div>
                            <div className="text-xs text-muted-foreground print:text-slate-700">
                                Masa Perolehan:{' '}
                                {monthNames[bupot.period_start_month - 1]} –{' '}
                                {monthNames[bupot.period_end_month - 1]} (
                                {bupot.worked_months} bln)
                            </div>
                        </div>
                    </header>

                    {/* Identity Section */}
                    <section className="grid gap-3 border-b py-4 text-xs sm:grid-cols-2 print:border-slate-400">
                        <dl className="space-y-1">
                            <div className="flex gap-2">
                                <dt className="w-28 text-muted-foreground print:text-slate-600">
                                    Nama Karyawan
                                </dt>
                                <dd className="font-semibold">
                                    {employee.full_name}
                                </dd>
                            </div>
                            <div className="flex gap-2">
                                <dt className="w-28 text-muted-foreground print:text-slate-600">
                                    NIP
                                </dt>
                                <dd>{employee.nip}</dd>
                            </div>
                            <div className="flex gap-2">
                                <dt className="w-28 text-muted-foreground print:text-slate-600">
                                    Jabatan
                                </dt>
                                <dd>
                                    {employee.job_position ?? '-'} (
                                    {employee.department ?? '-'})
                                </dd>
                            </div>
                        </dl>
                        <dl className="space-y-1">
                            <div className="flex gap-2">
                                <dt className="w-28 text-muted-foreground print:text-slate-600">
                                    NIK / NPWP
                                </dt>
                                <dd>
                                    {employee.nik_masked ?? '-'} /{' '}
                                    {employee.npwp_masked ?? '-'}
                                </dd>
                            </div>
                            <div className="flex gap-2">
                                <dt className="w-28 text-muted-foreground print:text-slate-600">
                                    Status PTKP
                                </dt>
                                <dd className="font-semibold">
                                    {bupot.ptkp_status}
                                </dd>
                            </div>
                            <div className="flex gap-2">
                                <dt className="w-28 text-muted-foreground print:text-slate-600">
                                    Slip Final/Dibayar
                                </dt>
                                <dd>
                                    {bupot.runs_count} run (
                                    {bupot.regular_months_count} bulan reguler)
                                </dd>
                            </div>
                        </dl>
                    </section>

                    {/* Details Table */}
                    <section className="py-4">
                        <table className="w-full border-collapse">
                            <thead>
                                <tr className="bg-muted/50 text-left text-xs print:bg-slate-200">
                                    <th className="w-10 border px-2.5 py-2 text-center print:border-slate-400">
                                        No.
                                    </th>
                                    <th className="border px-3 py-2 print:border-slate-400">
                                        Uraian Penghasilan &amp; Perhitungan PPh
                                        21
                                    </th>
                                    <th className="w-44 border px-3 py-2 text-right print:border-slate-400">
                                        Jumlah (Rp)
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {row(
                                    '1',
                                    'Gaji Pokok, Tunjangan Tetap, Makan, Transport & Lembur',
                                    bupot.regular_earnings,
                                )}
                                {row(
                                    '2',
                                    'Tunjangan PPh 21 (Gross-Up)',
                                    bupot.pph21_allowance,
                                )}
                                {row(
                                    '3',
                                    'Premi Asuransi Dibayar Pemberi Kerja (BPJS Kes, JKK, JKM)',
                                    bupot.bpjs_taxable_benefits,
                                )}
                                {row(
                                    '4',
                                    'Tantiem, Bonus, THR & Koreksi Penghasilan',
                                    bupot.bonus_and_thr,
                                )}
                                {row(
                                    '5',
                                    'Jumlah Penghasilan Bruto (Setahun / Disetahunkan)',
                                    bupot.annual_gross_taxable,
                                    true,
                                )}
                                {row(
                                    '6',
                                    `Pengurangan: Biaya Jabatan (maks. 5% / ${formatRupiah(bupot.max_biaya_jabatan)})`,
                                    bupot.biaya_jabatan,
                                )}
                                {row(
                                    '7',
                                    'Pengurangan: Iuran Pensiun / JHT & JP Karyawan',
                                    bupot.annual_pension,
                                )}
                                {row(
                                    '8',
                                    'Jumlah Pengurangan',
                                    bupot.total_deductions,
                                    true,
                                )}
                                {row(
                                    '9',
                                    'Penghasilan Neto Setahun',
                                    bupot.net_income,
                                )}
                                {row(
                                    '10',
                                    `Penghasilan Tidak Kena Pajak (PTKP ${bupot.ptkp_status})`,
                                    bupot.ptkp_annual,
                                )}
                                {row(
                                    '11',
                                    'Penghasilan Kena Pajak (PKP — pembulatan ribuan ke bawah)',
                                    bupot.pkp,
                                    true,
                                )}
                                {row(
                                    '12',
                                    'PPh Pasal 21 Terutang (Tarif Progresif Pasal 17)',
                                    bupot.annual_tax_due,
                                )}
                                {row(
                                    '13',
                                    'PPh Pasal 21 yang Telah Dipotong (TER / Rekonsiliasi)',
                                    bupot.pph21_withheld,
                                )}
                                {row(
                                    '14',
                                    bupot.tax_difference < 0
                                        ? 'Selisih PPh 21 — Lebih Bayar'
                                        : bupot.tax_difference > 0
                                          ? 'Selisih PPh 21 — Kurang Bayar'
                                          : 'Selisih PPh 21 (Nihil)',
                                    bupot.tax_difference,
                                    true,
                                )}
                            </tbody>
                        </table>
                    </section>

                    <footer className="mt-4 flex flex-col justify-between gap-6 border-t pt-4 text-xs sm:flex-row print:border-slate-400">
                        <p className="max-w-md text-muted-foreground print:text-slate-600">
                            Dokumen ini merupakan ringkasan internal bukti
                            potong tahunan berbasis seluruh payroll berstatus{' '}
                            <strong>Finalized / Dibayar</strong> pada tahun{' '}
                            {bupot.year}. Untuk pelaporan resmi SPT Tahunan,
                            gunakan dokumen e-Bupot 21 dari Coretax DJP.
                        </p>
                        <div className="text-center sm:w-52">
                            <div className="text-muted-foreground print:text-slate-600">
                                Pemotong Pajak
                            </div>
                            <div className="h-14" />
                            <div className="border-t pt-1 font-semibold print:border-slate-600">
                                {company?.legal_name ||
                                    company?.name ||
                                    'HR & Finance'}
                            </div>
                        </div>
                    </footer>
                </article>
            </div>
        </>
    );
}

Bupot1721A1.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Payroll', href: '/payroll' },
        { title: 'Bukti Potong 1721-A1', href: '#' },
    ],
};
