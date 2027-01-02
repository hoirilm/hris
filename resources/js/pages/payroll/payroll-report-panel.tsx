import { Link, router, usePage } from '@inertiajs/react';
import {
    BarChart3,
    Building2,
    Download,
    FileText,
    Printer,
    Users,
} from 'lucide-react';
import { useState } from 'react';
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { formatDateTimeId, formatPeriodId, formatRupiah } from '@/lib/format';

export type PayrollReportData = {
    filters: {
        year: string;
        run: string;
        branch_id: string;
        department_id: string;
        status?: string;
    };
    options: {
        years: string[];
        runs: Array<{
            public_id: string;
            period_key: string;
            label: string;
            status: string;
        }>;
        branches: Array<{ id: number; code: string; name: string }>;
        departments: Array<{ id: number; name: string }>;
    };
    summary: {
        employees_count: number;
        slips_count: number;
        total_earnings: number;
        total_deductions: number;
        total_thp: number;
        total_company_cost: number;
        total_pph21: number;
        total_bpjs_employee: number;
        total_bpjs_company: number;
    };
    statutory: {
        pph21: number;
        bpjs_kes_employee: number;
        bpjs_kes_company: number;
        bpjs_jht_employee: number;
        bpjs_jht_company: number;
        bpjs_jp_employee: number;
        bpjs_jp_company: number;
        bpjs_jkk_company: number;
        bpjs_jkm_company: number;
    };
    monthly_trend: Array<{
        period_key: string;
        slips_count: number;
        total_thp: number;
        total_pph21: number;
        total_bpjs_company: number;
        total_company_cost: number;
    }>;
    by_branch: Array<{
        name: string;
        code: string;
        employees_count: number;
        total_thp: number;
        total_company_cost: number;
        share_pct: number;
    }>;
    by_department: Array<{
        name: string;
        code: string;
        employees_count: number;
        total_thp: number;
        total_company_cost: number;
        share_pct: number;
    }>;
    earning_components: Array<{ code: string; label: string; amount: number }>;
    deduction_components: Array<{
        code: string;
        label: string;
        amount: number;
    }>;
    rows: Array<{
        employee_id: number;
        slip_public_id: string | null;
        nip: string;
        full_name: string;
        branch_code: string;
        department_name: string;
        slips_count: number;
        total_earnings: number;
        bpjs_employee: number;
        pph21_amount: number;
        total_deductions: number;
        take_home_pay: number;
        bpjs_company: number;
        total_company_cost: number;
    }>;
};

export function PayrollReportPanel({ data }: { data: PayrollReportData }) {
    const pageProps = usePage().props as { companyName?: string };
    const companyName = pageProps.companyName ?? 'KaryaHR';
    const [breakdownMode, setBreakdownMode] = useState<'branch' | 'department'>(
        'department',
    );
    const [hoveredPeriod, setHoveredPeriod] = useState<string | null>(null);

    const selectedRunLabel = data.filters.run
        ? (data.options.runs.find((r) => r.public_id === data.filters.run)
              ?.label ?? 'Payroll Run')
        : `Semua Run Tahun ${data.filters.year}`;
    const selectedBranchLabel = data.filters.branch_id
        ? (data.options.branches.find(
              (b) => String(b.id) === data.filters.branch_id,
          )?.name ?? 'Semua Cabang')
        : 'Semua Cabang';
    const selectedDeptLabel = data.filters.department_id
        ? (data.options.departments.find(
              (d) => String(d.id) === data.filters.department_id,
          )?.name ?? 'Semua Departemen')
        : 'Semua Departemen';
    const printedAt = formatDateTimeId(new Date().toISOString());

    const applyFilter = (next: Partial<PayrollReportData['filters']>) => {
        const merged = { ...data.filters, ...next };
        router.get(
            '/payroll',
            {
                tab: 'laporan',
                year: merged.year || undefined,
                run: merged.run || undefined,
                branch_id: merged.branch_id || undefined,
                department_id: merged.department_id || undefined,
                status:
                    merged.status && merged.status !== 'all'
                        ? merged.status
                        : undefined,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const exportHref = (() => {
        const qs = new URLSearchParams();
        if (data.filters.year) qs.set('year', data.filters.year);
        if (data.filters.run) qs.set('run', data.filters.run);
        if (data.filters.branch_id) qs.set('branch_id', data.filters.branch_id);
        if (data.filters.department_id) {
            qs.set('department_id', data.filters.department_id);
        }
        if (data.filters.status && data.filters.status !== 'all') {
            qs.set('status', data.filters.status);
        }
        return `/payroll/laporan/export?${qs.toString()}`;
    })();

    const maxTrend = Math.max(
        1,
        ...data.monthly_trend.map((m) => m.total_company_cost),
    );
    const activeTrend =
        data.monthly_trend.find((m) => m.period_key === hoveredPeriod) ??
        data.monthly_trend[data.monthly_trend.length - 1] ??
        null;

    const breakdownRows =
        breakdownMode === 'branch' ? data.by_branch : data.by_department;

    const totalKes =
        data.statutory.bpjs_kes_employee + data.statutory.bpjs_kes_company;
    const totalTk =
        data.statutory.bpjs_jht_employee +
        data.statutory.bpjs_jht_company +
        data.statutory.bpjs_jp_employee +
        data.statutory.bpjs_jp_company +
        data.statutory.bpjs_jkk_company +
        data.statutory.bpjs_jkm_company;

    return (
        <>
            {/* Interactive Web Dashboard (hidden on print) */}
            <div className="space-y-5 print:hidden">
                {/* Filter & Action Toolbar */}
                <Card className="print:hidden">
                    <CardContent className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex flex-wrap items-center gap-2">
                            <Select
                                value={data.filters.year}
                                onValueChange={(v) =>
                                    applyFilter({ year: v, run: '' })
                                }
                            >
                                <SelectTrigger className="h-9 w-32 text-xs">
                                    <SelectValue placeholder="Tahun" />
                                </SelectTrigger>
                                <SelectContent>
                                    {data.options.years.map((y) => (
                                        <SelectItem key={y} value={y}>
                                            Tahun {y}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select
                                value={data.filters.run || 'all'}
                                onValueChange={(v) =>
                                    applyFilter({ run: v === 'all' ? '' : v })
                                }
                            >
                                <SelectTrigger className="h-9 w-52 text-xs">
                                    <SelectValue placeholder="Semua Run Tahun Ini" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        Semua Run Tahun {data.filters.year}
                                    </SelectItem>
                                    {data.options.runs.map((r) => (
                                        <SelectItem
                                            key={r.public_id}
                                            value={r.public_id}
                                        >
                                            {r.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select
                                value={data.filters.branch_id || 'all'}
                                onValueChange={(v) =>
                                    applyFilter({
                                        branch_id: v === 'all' ? '' : v,
                                    })
                                }
                            >
                                <SelectTrigger className="h-9 w-44 text-xs">
                                    <SelectValue placeholder="Semua Cabang" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        Semua Cabang
                                    </SelectItem>
                                    {data.options.branches.map((b) => (
                                        <SelectItem
                                            key={b.id}
                                            value={String(b.id)}
                                        >
                                            {b.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select
                                value={data.filters.department_id || 'all'}
                                onValueChange={(v) =>
                                    applyFilter({
                                        department_id: v === 'all' ? '' : v,
                                    })
                                }
                            >
                                <SelectTrigger className="h-9 w-48 text-xs">
                                    <SelectValue placeholder="Semua Departemen" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        Semua Departemen
                                    </SelectItem>
                                    {data.options.departments.map((d) => (
                                        <SelectItem
                                            key={d.id}
                                            value={String(d.id)}
                                        >
                                            {d.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            <Select
                                value={data.filters.status || 'all'}
                                onValueChange={(v) =>
                                    applyFilter({
                                        status: v,
                                        run: '',
                                    })
                                }
                            >
                                <SelectTrigger
                                    aria-label="Filter status payroll run"
                                    className="h-9 w-48 text-xs"
                                >
                                    <SelectValue placeholder="Semua Status Run" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        Semua Status (termasuk Draft)
                                    </SelectItem>
                                    <SelectItem value="finalized_paid">
                                        Finalized &amp; Dibayar saja
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => window.print()}
                            >
                                <Printer className="size-4" />
                                Cetak Ringkasan
                            </Button>
                            <Button asChild size="sm">
                                <a href={exportHref}>
                                    <Download className="size-4" />
                                    Export CSV
                                </a>
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                {/* Print Title (removed — replaced by dedicated formal document below) */}

                {/* KPI Summary Strip */}
                <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
                    <Card>
                        <CardContent className="space-y-1">
                            <div className="text-xs text-muted-foreground">
                                Total Gaji Bersih (THP)
                            </div>
                            <div className="text-xl font-bold text-teal-600 tabular-nums dark:text-teal-400">
                                {formatRupiah(data.summary.total_thp)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                                {data.summary.employees_count} karyawan ·{' '}
                                {data.summary.slips_count} slip
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="space-y-1">
                            <div className="text-xs text-muted-foreground">
                                Total Penghasilan Bruto
                            </div>
                            <div className="text-xl font-bold tabular-nums">
                                {formatRupiah(data.summary.total_earnings)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                                Gaji, tunjangan, lembur & THR
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="space-y-1">
                            <div className="text-xs text-muted-foreground">
                                Total Potongan Karyawan
                            </div>
                            <div className="text-xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
                                {formatRupiah(data.summary.total_deductions)}
                            </div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                                PPh 21: {formatRupiah(data.summary.total_pph21)}
                            </div>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardContent className="space-y-1">
                            <div className="text-xs text-muted-foreground">
                                Total Biaya Perusahaan
                            </div>
                            <div className="text-xl font-bold tabular-nums">
                                {formatRupiah(data.summary.total_company_cost)}
                            </div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                                BPJS Perush.:{' '}
                                {formatRupiah(data.summary.total_bpjs_company)}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {data.rows.length === 0 ? (
                    <Card>
                        <CardContent>
                            <EmptyState
                                icon={BarChart3}
                                title="Belum ada data payroll untuk filter ini"
                                description="Buat dan hitung payroll run terlebih dahulu atau ubah filter tahun/cabang/departemen."
                            />
                        </CardContent>
                    </Card>
                ) : (
                    <>
                        {/* Monthly Trend & Org Breakdown */}
                        <div className="grid gap-4 lg:grid-cols-12">
                            <Card className="lg:col-span-7">
                                <CardHeader>
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <BarChart3 className="size-4 text-primary" />
                                        Tren Biaya Payroll ({data.filters.year})
                                    </CardTitle>
                                    <CardDescription>
                                        Arahkan kursor ke batang grafik untuk
                                        melihat rincian bulanan
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="flex h-44 items-end gap-3 px-1">
                                        {data.monthly_trend.map((m) => {
                                            const pct = Math.max(
                                                8,
                                                Math.round(
                                                    (m.total_company_cost /
                                                        maxTrend) *
                                                        100,
                                                ),
                                            );
                                            const isActive =
                                                activeTrend?.period_key ===
                                                m.period_key;
                                            return (
                                                <button
                                                    key={m.period_key}
                                                    type="button"
                                                    onMouseEnter={() =>
                                                        setHoveredPeriod(
                                                            m.period_key,
                                                        )
                                                    }
                                                    onFocus={() =>
                                                        setHoveredPeriod(
                                                            m.period_key,
                                                        )
                                                    }
                                                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                                                >
                                                    <div
                                                        className={`w-full max-w-14 rounded-t-lg transition-all ${
                                                            isActive
                                                                ? 'bg-primary'
                                                                : 'bg-primary/45 group-hover:bg-primary/80'
                                                        }`}
                                                        style={{
                                                            height: `${pct}%`,
                                                        }}
                                                    />
                                                    <span className="text-[11px] whitespace-nowrap text-muted-foreground">
                                                        {formatPeriodId(
                                                            m.period_key,
                                                        ).slice(0, 3)}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                    {activeTrend && (
                                        <div className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/25 p-3 text-xs sm:grid-cols-4">
                                            <div>
                                                <div className="text-muted-foreground">
                                                    Periode
                                                </div>
                                                <div className="font-semibold">
                                                    {formatPeriodId(
                                                        activeTrend.period_key,
                                                    )}
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-muted-foreground">
                                                    THP
                                                </div>
                                                <div className="font-semibold tabular-nums">
                                                    {formatRupiah(
                                                        activeTrend.total_thp,
                                                    )}
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-muted-foreground">
                                                    PPh 21
                                                </div>
                                                <div className="font-semibold tabular-nums">
                                                    {formatRupiah(
                                                        activeTrend.total_pph21,
                                                    )}
                                                </div>
                                            </div>
                                            <div>
                                                <div className="text-muted-foreground">
                                                    Biaya Perush.
                                                </div>
                                                <div className="font-semibold tabular-nums">
                                                    {formatRupiah(
                                                        activeTrend.total_company_cost,
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </CardContent>
                            </Card>

                            <Card className="lg:col-span-5">
                                <CardHeader className="flex flex-row items-center justify-between gap-2">
                                    <div>
                                        <CardTitle className="text-base">
                                            Biaya per{' '}
                                            {breakdownMode === 'branch'
                                                ? 'Cabang'
                                                : 'Departemen'}
                                        </CardTitle>
                                        <CardDescription>
                                            Proporsi total biaya perusahaan
                                        </CardDescription>
                                    </div>
                                    <div className="flex rounded-lg border bg-muted/40 p-0.5 text-xs print:hidden">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setBreakdownMode('department')
                                            }
                                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium ${
                                                breakdownMode === 'department'
                                                    ? 'border-border bg-card text-foreground'
                                                    : 'border-transparent text-muted-foreground'
                                            }`}
                                        >
                                            <Users className="size-3" />
                                            Dept
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setBreakdownMode('branch')
                                            }
                                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium ${
                                                breakdownMode === 'branch'
                                                    ? 'border-border bg-card text-foreground'
                                                    : 'border-transparent text-muted-foreground'
                                            }`}
                                        >
                                            <Building2 className="size-3" />
                                            Cabang
                                        </button>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {breakdownRows.map((item) => (
                                        <div
                                            key={item.name}
                                            className="space-y-1"
                                        >
                                            <div className="flex items-center justify-between gap-2 text-xs">
                                                <span className="truncate font-medium">
                                                    {item.name}{' '}
                                                    <span className="font-normal text-muted-foreground">
                                                        ({item.employees_count})
                                                    </span>
                                                </span>
                                                <span className="shrink-0 font-semibold tabular-nums">
                                                    {formatRupiah(
                                                        item.total_company_cost,
                                                    )}{' '}
                                                    <span className="font-normal text-muted-foreground">
                                                        · {item.share_pct}%
                                                    </span>
                                                </span>
                                            </div>
                                            <div className="h-2 overflow-hidden rounded-full bg-muted">
                                                <div
                                                    className="h-full rounded-full bg-sky-500"
                                                    style={{
                                                        width: `${Math.min(100, item.share_pct)}%`,
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        </div>

                        {/* Salary Component Breakdown & Statutory Summary */}
                        <div className="grid gap-4 lg:grid-cols-3">
                            <Card>
                                <CardHeader className="pb-3">
                                    <CardTitle className="text-base">
                                        Komponen Penerimaan
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-2 text-xs">
                                    {data.earning_components.map((c) => (
                                        <div
                                            key={c.code}
                                            className="flex justify-between gap-2"
                                        >
                                            <span className="text-muted-foreground">
                                                {c.label}
                                            </span>
                                            <span className="font-medium tabular-nums">
                                                {formatRupiah(c.amount)}
                                            </span>
                                        </div>
                                    ))}
                                    <div className="flex justify-between border-t pt-2 text-sm font-semibold">
                                        <span>Total</span>
                                        <span className="tabular-nums">
                                            {formatRupiah(
                                                data.summary.total_earnings,
                                            )}
                                        </span>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader className="pb-3">
                                    <CardTitle className="text-base">
                                        Komponen Potongan
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-2 text-xs">
                                    {data.deduction_components.map((c) => (
                                        <div
                                            key={c.code}
                                            className="flex justify-between gap-2"
                                        >
                                            <span className="text-muted-foreground">
                                                {c.label}
                                            </span>
                                            <span className="font-medium tabular-nums">
                                                {formatRupiah(c.amount)}
                                            </span>
                                        </div>
                                    ))}
                                    <div className="flex justify-between border-t pt-2 text-sm font-semibold">
                                        <span>Total</span>
                                        <span className="tabular-nums">
                                            {formatRupiah(
                                                data.summary.total_deductions,
                                            )}
                                        </span>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader className="pb-3">
                                    <CardTitle className="text-base">
                                        Rekap Pajak & BPJS
                                    </CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-2.5 text-xs">
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">
                                            PPh 21 Dipotong
                                        </span>
                                        <span className="font-semibold tabular-nums">
                                            {formatRupiah(data.statutory.pph21)}
                                        </span>
                                    </div>
                                    <div className="space-y-1 border-t pt-2">
                                        <div className="flex justify-between font-medium">
                                            <span>BPJS Kesehatan</span>
                                            <span className="tabular-nums">
                                                {formatRupiah(totalKes)}
                                            </span>
                                        </div>
                                        <div className="flex justify-between text-[11px] text-muted-foreground">
                                            <span>
                                                Karyawan 1% / Perush. 4%
                                            </span>
                                            <span className="tabular-nums">
                                                {formatRupiah(
                                                    data.statutory
                                                        .bpjs_kes_employee,
                                                )}{' '}
                                                /{' '}
                                                {formatRupiah(
                                                    data.statutory
                                                        .bpjs_kes_company,
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="space-y-1 border-t pt-2">
                                        <div className="flex justify-between font-medium">
                                            <span>BPJS Ketenagakerjaan</span>
                                            <span className="tabular-nums">
                                                {formatRupiah(totalTk)}
                                            </span>
                                        </div>
                                        <div className="flex justify-between text-[11px] text-muted-foreground">
                                            <span>JHT (Kary. / Perush.)</span>
                                            <span className="tabular-nums">
                                                {formatRupiah(
                                                    data.statutory
                                                        .bpjs_jht_employee,
                                                )}{' '}
                                                /{' '}
                                                {formatRupiah(
                                                    data.statutory
                                                        .bpjs_jht_company,
                                                )}
                                            </span>
                                        </div>
                                        <div className="flex justify-between text-[11px] text-muted-foreground">
                                            <span>JP (Kary. / Perush.)</span>
                                            <span className="tabular-nums">
                                                {formatRupiah(
                                                    data.statutory
                                                        .bpjs_jp_employee,
                                                )}{' '}
                                                /{' '}
                                                {formatRupiah(
                                                    data.statutory
                                                        .bpjs_jp_company,
                                                )}
                                            </span>
                                        </div>
                                        <div className="flex justify-between text-[11px] text-muted-foreground">
                                            <span>JKK / JKM</span>
                                            <span className="tabular-nums">
                                                {formatRupiah(
                                                    data.statutory
                                                        .bpjs_jkk_company,
                                                )}{' '}
                                                /{' '}
                                                {formatRupiah(
                                                    data.statutory
                                                        .bpjs_jkm_company,
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>

                        {/* Detailed Employee Summary Table */}
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="text-base">
                                        Rincian Payroll per Karyawan
                                    </CardTitle>
                                    <CardDescription>
                                        Rekap akumulasi penghasilan, potongan,
                                        pajak, dan biaya perusahaan
                                    </CardDescription>
                                </div>
                                <Badge variant="outline">
                                    {data.rows.length} karyawan
                                </Badge>
                            </CardHeader>
                            <CardContent>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b text-left text-xs text-muted-foreground">
                                                <th className="py-2 pr-3 font-medium">
                                                    Karyawan
                                                </th>
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Bruto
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
                                                <th className="py-2 pr-3 text-right font-medium">
                                                    Biaya Perush.
                                                </th>
                                                <th className="py-2 text-right font-medium print:hidden">
                                                    Slip
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-border/70">
                                            {data.rows.map((row) => (
                                                <tr key={row.employee_id}>
                                                    <td className="py-2.5 pr-3">
                                                        <div className="font-medium">
                                                            {row.full_name}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {row.nip} ·{' '}
                                                            {row.branch_code} ·{' '}
                                                            {
                                                                row.department_name
                                                            }
                                                            {row.slips_count > 1
                                                                ? ` · ${row.slips_count} slip`
                                                                : ''}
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
                                                        {formatRupiah(
                                                            row.pph21_amount,
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap tabular-nums">
                                                        {formatRupiah(
                                                            row.take_home_pay,
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 pr-3 text-right whitespace-nowrap tabular-nums">
                                                        {formatRupiah(
                                                            row.total_company_cost,
                                                        )}
                                                    </td>
                                                    <td className="py-2.5 text-right print:hidden">
                                                        {row.slip_public_id ? (
                                                            <Button
                                                                asChild
                                                                size="sm"
                                                                variant="ghost"
                                                            >
                                                                <Link
                                                                    href={`/payroll/slip/${row.slip_public_id}`}
                                                                >
                                                                    <FileText className="size-3.5" />
                                                                    Lihat
                                                                </Link>
                                                            </Button>
                                                        ) : (
                                                            <span className="text-xs text-muted-foreground">
                                                                -
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </CardContent>
                        </Card>
                    </>
                )}
            </div>

            {/* Dedicated Formal A4 Print Document */}
            <article className="hidden bg-white text-slate-900 print:block">
                {/* Document Header / Kop */}
                <div className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-3">
                    <div>
                        <div className="text-lg font-bold tracking-tight text-slate-950">
                            {companyName}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-slate-600">
                            Periode: {selectedRunLabel} · {selectedBranchLabel}{' '}
                            · {selectedDeptLabel}
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="text-sm font-bold tracking-wider text-slate-950 uppercase">
                            LAPORAN RINGKASAN PAYROLL
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-600">
                            Dicetak: {printedAt} · RAHASIA
                        </div>
                    </div>
                </div>

                {/* I. Ringkasan Eksekutif */}
                <section className="mt-5 break-inside-avoid">
                    <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-900 uppercase">
                        I. Ringkasan Eksekutif
                    </h3>
                    <table className="w-full border-collapse border border-slate-300 text-[11px]">
                        <tbody>
                            <tr className="border-b border-slate-300">
                                <td className="w-1/4 bg-slate-50 px-3 py-2 text-slate-600">
                                    Jumlah Karyawan
                                </td>
                                <td className="w-1/4 px-3 py-2 text-right font-semibold tabular-nums">
                                    {data.summary.employees_count} orang
                                </td>
                                <td className="w-1/4 border-l border-slate-300 bg-slate-50 px-3 py-2 text-slate-600">
                                    Total Penghasilan Bruto
                                </td>
                                <td className="w-1/4 px-3 py-2 text-right font-semibold tabular-nums">
                                    {formatRupiah(data.summary.total_earnings)}
                                </td>
                            </tr>
                            <tr className="border-b border-slate-300">
                                <td className="bg-slate-50 px-3 py-2 text-slate-600">
                                    Jumlah Slip Gaji
                                </td>
                                <td className="px-3 py-2 text-right font-semibold tabular-nums">
                                    {data.summary.slips_count} slip
                                </td>
                                <td className="border-l border-slate-300 bg-slate-50 px-3 py-2 text-slate-600">
                                    Total Potongan Karyawan
                                </td>
                                <td className="px-3 py-2 text-right font-semibold tabular-nums">
                                    {formatRupiah(
                                        data.summary.total_deductions,
                                    )}
                                </td>
                            </tr>
                            <tr className="border-b border-slate-300">
                                <td className="bg-slate-50 px-3 py-2 text-slate-600">
                                    Total PPh 21 Dipotong
                                </td>
                                <td className="px-3 py-2 text-right font-semibold tabular-nums">
                                    {formatRupiah(data.summary.total_pph21)}
                                </td>
                                <td className="border-l border-slate-300 bg-slate-50 px-3 py-2 font-semibold text-slate-900">
                                    Total Gaji Bersih (THP)
                                </td>
                                <td className="px-3 py-2 text-right font-bold text-slate-950 tabular-nums">
                                    {formatRupiah(data.summary.total_thp)}
                                </td>
                            </tr>
                            <tr>
                                <td className="bg-slate-50 px-3 py-2 text-slate-600">
                                    BPJS (Karyawan / Perush.)
                                </td>
                                <td className="px-3 py-2 text-right font-medium tabular-nums">
                                    {formatRupiah(
                                        data.summary.total_bpjs_employee,
                                    )}{' '}
                                    /{' '}
                                    {formatRupiah(
                                        data.summary.total_bpjs_company,
                                    )}
                                </td>
                                <td className="border-l border-slate-300 bg-slate-100 px-3 py-2 font-bold text-slate-950">
                                    Total Biaya Perusahaan
                                </td>
                                <td className="bg-slate-100 px-3 py-2 text-right font-bold text-slate-950 tabular-nums">
                                    {formatRupiah(
                                        data.summary.total_company_cost,
                                    )}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </section>

                {/* II. Komponen Penerimaan & Potongan */}
                <section className="mt-5 grid break-inside-avoid grid-cols-2 gap-5">
                    <div>
                        <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-900 uppercase">
                            II. Rincian Komponen Penerimaan
                        </h3>
                        <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
                            <thead>
                                <tr className="border-b border-slate-300 bg-slate-100 text-left">
                                    <th className="px-2.5 py-1.5 font-semibold">
                                        Komponen
                                    </th>
                                    <th className="px-2.5 py-1.5 text-right font-semibold">
                                        Jumlah
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.earning_components.map((c) => (
                                    <tr
                                        key={c.code}
                                        className="border-b border-slate-200"
                                    >
                                        <td className="px-2.5 py-1.5">
                                            {c.label}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                                            {formatRupiah(c.amount)}
                                        </td>
                                    </tr>
                                ))}
                                <tr className="bg-slate-50 font-bold">
                                    <td className="px-2.5 py-1.5">
                                        Total Penerimaan
                                    </td>
                                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                                        {formatRupiah(
                                            data.summary.total_earnings,
                                        )}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>

                    <div>
                        <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-900 uppercase">
                            III. Rincian Komponen Potongan
                        </h3>
                        <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
                            <thead>
                                <tr className="border-b border-slate-300 bg-slate-100 text-left">
                                    <th className="px-2.5 py-1.5 font-semibold">
                                        Komponen
                                    </th>
                                    <th className="px-2.5 py-1.5 text-right font-semibold">
                                        Jumlah
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.deduction_components.map((c) => (
                                    <tr
                                        key={c.code}
                                        className="border-b border-slate-200"
                                    >
                                        <td className="px-2.5 py-1.5">
                                            {c.label}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                                            {formatRupiah(c.amount)}
                                        </td>
                                    </tr>
                                ))}
                                <tr className="bg-slate-50 font-bold">
                                    <td className="px-2.5 py-1.5">
                                        Total Potongan
                                    </td>
                                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                                        {formatRupiah(
                                            data.summary.total_deductions,
                                        )}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* IV. Rekap Pajak & BPJS */}
                <section className="mt-5 break-inside-avoid">
                    <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-900 uppercase">
                        IV. Rekapitulasi Kewajiban Pajak & BPJS
                    </h3>
                    <table className="w-full border-collapse border border-slate-300 text-[10.5px]">
                        <thead>
                            <tr className="border-b border-slate-300 bg-slate-100 text-left">
                                <th className="px-2.5 py-1.5 font-semibold">
                                    Jenis Kewajiban
                                </th>
                                <th className="px-2.5 py-1.5 text-right font-semibold">
                                    Tanggungan Karyawan
                                </th>
                                <th className="px-2.5 py-1.5 text-right font-semibold">
                                    Tanggungan Perusahaan
                                </th>
                                <th className="px-2.5 py-1.5 text-right font-semibold">
                                    Total Setor
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr className="border-b border-slate-200">
                                <td className="px-2.5 py-1.5">PPh 21</td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(data.statutory.pph21)}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    Rp 0
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums">
                                    {formatRupiah(data.statutory.pph21)}
                                </td>
                            </tr>
                            <tr className="border-b border-slate-200">
                                <td className="px-2.5 py-1.5">
                                    BPJS Kesehatan (1% / 4%)
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_kes_employee,
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_kes_company,
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums">
                                    {formatRupiah(totalKes)}
                                </td>
                            </tr>
                            <tr className="border-b border-slate-200">
                                <td className="px-2.5 py-1.5">
                                    BPJS TK — JHT (2% / 3,7%)
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_jht_employee,
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_jht_company,
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_jht_employee +
                                            data.statutory.bpjs_jht_company,
                                    )}
                                </td>
                            </tr>
                            <tr className="border-b border-slate-200">
                                <td className="px-2.5 py-1.5">
                                    BPJS TK — JP (1% / 2%)
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_jp_employee,
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_jp_company,
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_jp_employee +
                                            data.statutory.bpjs_jp_company,
                                    )}
                                </td>
                            </tr>
                            <tr className="border-b border-slate-200">
                                <td className="px-2.5 py-1.5">
                                    BPJS TK — JKK & JKM
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    Rp 0
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_jkk_company +
                                            data.statutory.bpjs_jkm_company,
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.bpjs_jkk_company +
                                            data.statutory.bpjs_jkm_company,
                                    )}
                                </td>
                            </tr>
                            <tr className="bg-slate-50 font-bold">
                                <td className="px-2.5 py-1.5">
                                    Total Wajib Setor Pajak & BPJS
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.pph21 +
                                            data.summary.total_bpjs_employee,
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.summary.total_bpjs_company,
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.statutory.pph21 +
                                            totalKes +
                                            totalTk,
                                    )}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </section>

                {/* V. Rekapitulasi per Departemen & Cabang */}
                <section className="mt-5 grid break-inside-avoid grid-cols-2 gap-5">
                    <div>
                        <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-900 uppercase">
                            V. Biaya per Departemen
                        </h3>
                        <table className="w-full border-collapse border border-slate-300 text-[10px]">
                            <thead>
                                <tr className="border-b border-slate-300 bg-slate-100 text-left">
                                    <th className="px-2 py-1.5 font-semibold">
                                        Departemen
                                    </th>
                                    <th className="px-2 py-1.5 text-right font-semibold">
                                        Org
                                    </th>
                                    <th className="px-2 py-1.5 text-right font-semibold">
                                        Biaya Perush.
                                    </th>
                                    <th className="px-2 py-1.5 text-right font-semibold">
                                        %
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.by_department.map((d) => (
                                    <tr
                                        key={d.name}
                                        className="border-b border-slate-200"
                                    >
                                        <td className="px-2 py-1.5">
                                            {d.name}
                                        </td>
                                        <td className="px-2 py-1.5 text-right tabular-nums">
                                            {d.employees_count}
                                        </td>
                                        <td className="px-2 py-1.5 text-right tabular-nums">
                                            {formatRupiah(d.total_company_cost)}
                                        </td>
                                        <td className="px-2 py-1.5 text-right tabular-nums">
                                            {d.share_pct}%
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div>
                        <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-900 uppercase">
                            VI. Biaya per Cabang
                        </h3>
                        <table className="w-full border-collapse border border-slate-300 text-[10px]">
                            <thead>
                                <tr className="border-b border-slate-300 bg-slate-100 text-left">
                                    <th className="px-2 py-1.5 font-semibold">
                                        Cabang
                                    </th>
                                    <th className="px-2 py-1.5 text-right font-semibold">
                                        Org
                                    </th>
                                    <th className="px-2 py-1.5 text-right font-semibold">
                                        Biaya Perush.
                                    </th>
                                    <th className="px-2 py-1.5 text-right font-semibold">
                                        %
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.by_branch.map((b) => (
                                    <tr
                                        key={b.name}
                                        className="border-b border-slate-200"
                                    >
                                        <td className="px-2 py-1.5">
                                            {b.name}
                                        </td>
                                        <td className="px-2 py-1.5 text-right tabular-nums">
                                            {b.employees_count}
                                        </td>
                                        <td className="px-2 py-1.5 text-right tabular-nums">
                                            {formatRupiah(b.total_company_cost)}
                                        </td>
                                        <td className="px-2 py-1.5 text-right tabular-nums">
                                            {b.share_pct}%
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* VII. Tren Bulanan */}
                {data.monthly_trend.length > 0 && (
                    <section className="mt-5 break-inside-avoid">
                        <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-900 uppercase">
                            VII. Rekapitulasi Bulanan ({data.filters.year})
                        </h3>
                        <table className="w-full border-collapse border border-slate-300 text-[10px]">
                            <thead>
                                <tr className="border-b border-slate-300 bg-slate-100 text-left">
                                    <th className="px-2.5 py-1.5 font-semibold">
                                        Periode
                                    </th>
                                    <th className="px-2.5 py-1.5 text-right font-semibold">
                                        Slip
                                    </th>
                                    <th className="px-2.5 py-1.5 text-right font-semibold">
                                        Total THP
                                    </th>
                                    <th className="px-2.5 py-1.5 text-right font-semibold">
                                        PPh 21
                                    </th>
                                    <th className="px-2.5 py-1.5 text-right font-semibold">
                                        BPJS Perush.
                                    </th>
                                    <th className="px-2.5 py-1.5 text-right font-semibold">
                                        Biaya Perusahaan
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.monthly_trend.map((m) => (
                                    <tr
                                        key={m.period_key}
                                        className="border-b border-slate-200"
                                    >
                                        <td className="px-2.5 py-1.5">
                                            {formatPeriodId(m.period_key)}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                                            {m.slips_count}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                                            {formatRupiah(m.total_thp)}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                                            {formatRupiah(m.total_pph21)}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right tabular-nums">
                                            {formatRupiah(m.total_bpjs_company)}
                                        </td>
                                        <td className="px-2.5 py-1.5 text-right font-semibold tabular-nums">
                                            {formatRupiah(m.total_company_cost)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                )}

                {/* VIII. Rincian per Karyawan */}
                <section className="mt-5">
                    <h3 className="mb-2 text-[11px] font-bold tracking-wider text-slate-900 uppercase">
                        VIII. Rincian Payroll per Karyawan
                    </h3>
                    <table className="w-full border-collapse border border-slate-300 text-[9.5px]">
                        <thead>
                            <tr className="border-b border-slate-300 bg-slate-100 text-left">
                                <th className="px-2 py-1.5 font-semibold">
                                    NIP / Nama
                                </th>
                                <th className="px-2 py-1.5 font-semibold">
                                    Cabang / Dept
                                </th>
                                <th className="px-2 py-1.5 text-right font-semibold">
                                    Bruto
                                </th>
                                <th className="px-2 py-1.5 text-right font-semibold">
                                    BPJS Kary.
                                </th>
                                <th className="px-2 py-1.5 text-right font-semibold">
                                    PPh 21
                                </th>
                                <th className="px-2 py-1.5 text-right font-semibold">
                                    THP
                                </th>
                                <th className="px-2 py-1.5 text-right font-semibold">
                                    Biaya Perush.
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.rows.map((row) => (
                                <tr
                                    key={row.employee_id}
                                    className="break-inside-avoid border-b border-slate-200"
                                >
                                    <td className="px-2 py-1.5">
                                        <div className="font-semibold">
                                            {row.full_name}
                                        </div>
                                        <div className="text-[8.5px] text-slate-500">
                                            {row.nip}
                                            {row.slips_count > 1
                                                ? ` · ${row.slips_count} slip`
                                                : ''}
                                        </div>
                                    </td>
                                    <td className="px-2 py-1.5 text-slate-600">
                                        {row.branch_code} ·{' '}
                                        {row.department_name}
                                    </td>
                                    <td className="px-2 py-1.5 text-right tabular-nums">
                                        {formatRupiah(row.total_earnings)}
                                    </td>
                                    <td className="px-2 py-1.5 text-right tabular-nums">
                                        {formatRupiah(row.bpjs_employee)}
                                    </td>
                                    <td className="px-2 py-1.5 text-right tabular-nums">
                                        {formatRupiah(row.pph21_amount)}
                                    </td>
                                    <td className="px-2 py-1.5 text-right font-semibold tabular-nums">
                                        {formatRupiah(row.take_home_pay)}
                                    </td>
                                    <td className="px-2 py-1.5 text-right tabular-nums">
                                        {formatRupiah(row.total_company_cost)}
                                    </td>
                                </tr>
                            ))}
                            <tr className="bg-slate-100 font-bold">
                                <td className="px-2 py-1.5" colSpan={2}>
                                    GRAND TOTAL ({data.summary.employees_count}{' '}
                                    karyawan)
                                </td>
                                <td className="px-2 py-1.5 text-right tabular-nums">
                                    {formatRupiah(data.summary.total_earnings)}
                                </td>
                                <td className="px-2 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.summary.total_bpjs_employee,
                                    )}
                                </td>
                                <td className="px-2 py-1.5 text-right tabular-nums">
                                    {formatRupiah(data.summary.total_pph21)}
                                </td>
                                <td className="px-2 py-1.5 text-right tabular-nums">
                                    {formatRupiah(data.summary.total_thp)}
                                </td>
                                <td className="px-2 py-1.5 text-right tabular-nums">
                                    {formatRupiah(
                                        data.summary.total_company_cost,
                                    )}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </section>

                {/* Signature Block */}
                <div className="mt-10 grid break-inside-avoid grid-cols-3 gap-8 text-[10px] text-slate-700">
                    <div className="flex flex-col items-center">
                        <span>Disusun oleh,</span>
                        <div className="mt-14 w-36 border-t border-slate-500 pt-1 text-center font-semibold text-slate-900">
                            Payroll & Finance
                        </div>
                    </div>
                    <div className="flex flex-col items-center">
                        <span>Diperiksa oleh,</span>
                        <div className="mt-14 w-36 border-t border-slate-500 pt-1 text-center font-semibold text-slate-900">
                            HR Head
                        </div>
                    </div>
                    <div className="flex flex-col items-center">
                        <span>Disetujui oleh,</span>
                        <div className="mt-14 w-36 border-t border-slate-500 pt-1 text-center font-semibold text-slate-900">
                            Direktur
                        </div>
                    </div>
                </div>

                <div className="mt-6 border-t border-slate-300 pt-2 text-[9px] text-slate-500">
                    Dokumen ini bersifat rahasia dan diterbitkan otomatis oleh
                    sistem HRIS internal {companyName} pada {printedAt}.
                </div>
            </article>
        </>
    );
}
