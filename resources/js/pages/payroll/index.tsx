import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Banknote,
    Calculator,
    Check,
    Download,
    FileText,
    Lock,
    Plus,
    ReceiptText,
    Settings,
    Unlock,
    Wallet,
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

type PayslipRow = {
    public_id: string;
    period_key: string;
    run_type: string;
    label: string;
    pay_date: string;
    total_earnings: number;
    total_deductions: number;
    take_home_pay: number;
    status: string;
};

type LoanRow = {
    id: number;
    loan_type: 'kasbon' | 'loan';
    principal_amount: number;
    tenor_months: number;
    installment_amount: number;
    remaining_amount: number;
    start_period: string;
    reason: string;
    status: string;
    approver_name: string | null;
    approved_at: string | null;
    employee?: { nip: string; full_name: string; branch_code: string | null };
    installments: Array<{
        id: number;
        sequence_no: number;
        period_key: string;
        amount: number;
        status: string;
    }>;
};

type RunSummary = {
    public_id: string;
    period_key: string;
    run_type: string;
    label: string;
    pay_date: string;
    status: string;
    is_tax_reconcile: boolean;
    items_count: number;
    total_thp: number;
    total_company_cost: number;
    total_pph21: number;
};

type RunItemRow = {
    public_id: string;
    nip: string;
    full_name: string;
    branch_code: string;
    ptkp_snapshot: string;
    ter_category: string | null;
    ter_rate: number | null;
    present_days: number;
    late_minutes: number;
    total_earnings: number;
    bpjs_employee: number;
    pph21_amount: number;
    total_deductions: number;
    take_home_pay: number;
    total_company_cost: number;
};

type Props = {
    activeTab: string;
    hasEmployeeProfile: boolean;
    canFinance: boolean;
    isSuperAdmin: boolean;
    defaultPeriod: string;
    myPayslips: PayslipRow[];
    myLoans: LoanRow[];
    runs: RunSummary[];
    selectedRun: {
        public_id: string;
        period_key: string;
        run_type: string;
        label: string;
        pay_date: string;
        status: string;
        is_tax_reconcile: boolean;
    } | null;
    selectedRunItems: RunItemRow[];
    allLoans: LoanRow[];
    setting: {
        payday_day: number;
        attendance_cutoff_day: number;
        prorate_divisor: number;
        late_penalty_mode: string;
        rate_per_minute: number;
        flat_per_day: number;
        absent_deduction_mode: string;
        jkk_rate: number;
        overtime_hourly_divisor: number;
    } | null;
    statutorySummary: Array<{
        rate_type: string;
        effective_from: string;
        effective_to: string | null;
        reference_doc: string | null;
        wage_cap: number | null;
        brackets_count: number | null;
        complete: boolean;
    }>;
};

const runStatusVariant = (
    status: string,
): 'success' | 'info' | 'warning' | 'outline' => {
    switch (status) {
        case 'paid':
            return 'success';
        case 'finalized':
            return 'info';
        case 'review':
            return 'warning';
        default:
            return 'outline';
    }
};

const loanStatusVariant = (
    status: string,
): 'success' | 'warning' | 'info' | 'destructive' | 'outline' => {
    switch (status) {
        case 'paid_off':
            return 'success';
        case 'active':
            return 'info';
        case 'pending':
            return 'warning';
        case 'rejected':
            return 'destructive';
        default:
            return 'outline';
    }
};

export default function PayrollIndex(props: Props) {
    const [newRunOpen, setNewRunOpen] = useState(false);
    const [reopenOpen, setReopenOpen] = useState(false);
    const [finalizeOpen, setFinalizeOpen] = useState(false);
    const [cancelLoanId, setCancelLoanId] = useState<number | null>(null);

    const runForm = useForm({
        period_key: props.defaultPeriod,
        run_type: 'regular' as 'regular' | 'thr' | 'bonus',
        label: `Gaji ${props.defaultPeriod}`,
        cutoff_start_date: '',
        cutoff_end_date: '',
        pay_date: `${props.defaultPeriod}-25`,
        is_tax_reconcile: props.defaultPeriod.endsWith('-12'),
    });

    const reopenForm = useForm({ reason: '' });

    const loanForm = useForm({
        loan_type: 'kasbon' as 'kasbon' | 'loan',
        principal_amount: '',
        tenor_months: '1',
        start_period: props.defaultPeriod,
        reason: '',
    });

    const settingForm = useForm({
        payday_day: String(props.setting?.payday_day ?? 25),
        attendance_cutoff_day: String(
            props.setting?.attendance_cutoff_day ?? 20,
        ),
        prorate_divisor: String(props.setting?.prorate_divisor ?? 21),
        late_penalty_mode: props.setting?.late_penalty_mode ?? 'per_minute',
        rate_per_minute: String(props.setting?.rate_per_minute ?? 2000),
        flat_per_day: String(props.setting?.flat_per_day ?? 25000),
        absent_deduction_mode:
            props.setting?.absent_deduction_mode ?? 'prorate_daily',
        jkk_rate: String(props.setting?.jkk_rate ?? 0.0024),
        overtime_hourly_divisor: String(
            props.setting?.overtime_hourly_divisor ?? 173,
        ),
    });

    const tabGroups: TabGroup[] = [
        {
            id: 'personal',
            label: 'Saya',
            tone: 'personal',
            items: [
                { id: 'slip', label: 'Slip Gaji Saya', icon: ReceiptText },
                { id: 'kasbon', label: 'Kasbon Saya', icon: Wallet },
            ],
        },
        {
            id: 'management',
            label: 'Finance',
            tone: 'management',
            items: props.canFinance
                ? [
                      {
                          id: 'proses',
                          label: 'Proses Payroll',
                          icon: Calculator,
                      },
                      {
                          id: 'kelola_kasbon',
                          label: 'Kelola Kasbon',
                          icon: Banknote,
                          badge: props.allLoans.filter(
                              (l) => l.status === 'pending',
                          ).length,
                      },
                      { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
                  ]
                : [],
        },
    ];

    const switchTab = (tabId: string) => {
        router.get(
            '/payroll',
            { tab: tabId },
            { preserveState: true, preserveScroll: true },
        );
    };

    const submitNewRun = (e: React.FormEvent) => {
        e.preventDefault();
        runForm.post('/payroll/run', {
            onSuccess: () => setNewRunOpen(false),
        });
    };

    const submitReopen = (e: React.FormEvent) => {
        e.preventDefault();
        if (!props.selectedRun) return;
        reopenForm.post(
            `/payroll/run/${props.selectedRun.public_id}/buka-kembali`,
            {
                onSuccess: () => {
                    setReopenOpen(false);
                    reopenForm.reset();
                },
            },
        );
    };

    const submitLoan = (e: React.FormEvent) => {
        e.preventDefault();
        loanForm.post('/payroll/kasbon', {
            preserveScroll: true,
            onSuccess: () => loanForm.reset('principal_amount', 'reason'),
        });
    };

    const submitSettings = (e: React.FormEvent) => {
        e.preventDefault();
        settingForm.put('/payroll/pengaturan', { preserveScroll: true });
    };

    const selectedSummary = props.runs.find(
        (r) => r.public_id === props.selectedRun?.public_id,
    );

    return (
        <>
            <Head title="Payroll" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">
                            Payroll
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Slip gaji, kasbon, BPJS 2026, PPh 21 TER (PP
                            58/2023), rekonsiliasi Desember, dan ekspor transfer
                            bank.
                        </p>
                    </div>
                    {props.canFinance && (
                        <Button size="sm" onClick={() => setNewRunOpen(true)}>
                            <Plus className="size-4" />
                            Buat Payroll Run
                        </Button>
                    )}
                </div>

                <GroupedTabBar
                    groups={tabGroups}
                    activeTab={props.activeTab}
                    onSelect={switchTab}
                    ariaLabel="Menu Payroll"
                />

                {/* TAB: Proses Payroll (Finance) */}
                {props.activeTab === 'proses' && props.canFinance && (
                    <div className="space-y-5">
                        {props.runs.length === 0 ? (
                            <Card>
                                <CardContent>
                                    <EmptyState
                                        icon={Calculator}
                                        title="Belum ada proses payroll"
                                        description="Buat payroll run pertama untuk menghitung gaji bulanan, THR, atau bonus secara otomatis."
                                        action={
                                            <Button
                                                size="sm"
                                                onClick={() =>
                                                    setNewRunOpen(true)
                                                }
                                            >
                                                <Plus className="size-4" />
                                                Buat Payroll Run
                                            </Button>
                                        }
                                    />
                                </CardContent>
                            </Card>
                        ) : (
                            <>
                                {/* Run Selector Cards */}
                                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                                    {props.runs.map((r) => {
                                        const active =
                                            props.selectedRun?.public_id ===
                                            r.public_id;
                                        return (
                                            <button
                                                key={r.public_id}
                                                type="button"
                                                onClick={() =>
                                                    router.get(
                                                        '/payroll',
                                                        {
                                                            tab: 'proses',
                                                            run: r.public_id,
                                                        },
                                                        { preserveState: true },
                                                    )
                                                }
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
                                                        variant={runStatusVariant(
                                                            r.status,
                                                        )}
                                                    >
                                                        {r.status}
                                                    </Badge>
                                                </div>
                                                <div className="mt-3 flex items-baseline justify-between">
                                                    <span className="text-lg font-semibold tabular-nums">
                                                        {formatRupiah(
                                                            r.total_thp,
                                                        )}
                                                    </span>
                                                    <span className="text-xs text-muted-foreground">
                                                        {r.items_count} orang
                                                    </span>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Selected Run Detail */}
                                {props.selectedRun && (
                                    <Card>
                                        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                            <div>
                                                <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                                                    {props.selectedRun.label}
                                                    <Badge
                                                        variant={runStatusVariant(
                                                            props.selectedRun
                                                                .status,
                                                        )}
                                                    >
                                                        {
                                                            props.selectedRun
                                                                .status
                                                        }
                                                    </Badge>
                                                    {props.selectedRun
                                                        .is_tax_reconcile && (
                                                        <Badge variant="warning">
                                                            Rekonsiliasi Des
                                                        </Badge>
                                                    )}
                                                </CardTitle>
                                                <CardDescription>
                                                    Tanggal bayar:{' '}
                                                    {formatDateId(
                                                        props.selectedRun
                                                            .pay_date,
                                                    )}{' '}
                                                    · PPh 21:{' '}
                                                    {formatRupiah(
                                                        selectedSummary?.total_pph21,
                                                    )}{' '}
                                                    · Biaya Perusahaan:{' '}
                                                    {formatRupiah(
                                                        selectedSummary?.total_company_cost,
                                                    )}
                                                </CardDescription>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {['draft', 'review'].includes(
                                                    props.selectedRun.status,
                                                ) && (
                                                    <>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() =>
                                                                router.post(
                                                                    `/payroll/run/${props.selectedRun?.public_id}/hitung`,
                                                                    {},
                                                                    {
                                                                        preserveScroll: true,
                                                                    },
                                                                )
                                                            }
                                                        >
                                                            <Calculator className="size-4" />
                                                            Hitung Ulang
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            onClick={() =>
                                                                setFinalizeOpen(
                                                                    true,
                                                                )
                                                            }
                                                        >
                                                            <Lock className="size-4" />
                                                            Finalisasi & Kunci
                                                        </Button>
                                                    </>
                                                )}
                                                {props.selectedRun.status ===
                                                    'finalized' && (
                                                    <Button
                                                        size="sm"
                                                        onClick={() =>
                                                            router.post(
                                                                `/payroll/run/${props.selectedRun?.public_id}/bayar`,
                                                                {},
                                                                {
                                                                    preserveScroll: true,
                                                                },
                                                            )
                                                        }
                                                    >
                                                        <Banknote className="size-4" />
                                                        Tandai Dibayar
                                                    </Button>
                                                )}
                                                <Button
                                                    asChild
                                                    size="sm"
                                                    variant="outline"
                                                >
                                                    <a
                                                        href={`/payroll/run/${props.selectedRun.public_id}/export-bank`}
                                                    >
                                                        <Download className="size-4" />
                                                        CSV Bank
                                                    </a>
                                                </Button>
                                                {props.isSuperAdmin &&
                                                    [
                                                        'finalized',
                                                        'paid',
                                                    ].includes(
                                                        props.selectedRun
                                                            .status,
                                                    ) && (
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            className="text-destructive hover:text-destructive"
                                                            onClick={() =>
                                                                setReopenOpen(
                                                                    true,
                                                                )
                                                            }
                                                        >
                                                            <Unlock className="size-4" />
                                                            Buka Kembali
                                                        </Button>
                                                    )}
                                            </div>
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
                                                                Slip
                                                            </th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-border/70">
                                                        {props.selectedRunItems.map(
                                                            (row) => (
                                                                <tr
                                                                    key={
                                                                        row.public_id
                                                                    }
                                                                >
                                                                    <td className="py-2.5 pr-3">
                                                                        <div className="font-medium">
                                                                            {
                                                                                row.full_name
                                                                            }
                                                                        </div>
                                                                        <div className="text-xs text-muted-foreground">
                                                                            {
                                                                                row.nip
                                                                            }{' '}
                                                                            ·{' '}
                                                                            {
                                                                                row.branch_code
                                                                            }
                                                                            {props
                                                                                .selectedRun
                                                                                ?.run_type ===
                                                                            'regular'
                                                                                ? ` · ${row.present_days} hr`
                                                                                : ''}
                                                                        </div>
                                                                    </td>
                                                                    <td className="py-2.5 pr-3 text-xs">
                                                                        <div>
                                                                            {
                                                                                row.ptkp_snapshot
                                                                            }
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
                                                                        <span
                                                                            className={
                                                                                row.pph21_amount <
                                                                                0
                                                                                    ? 'text-emerald-600'
                                                                                    : ''
                                                                            }
                                                                        >
                                                                            {formatRupiah(
                                                                                row.pph21_amount,
                                                                            )}
                                                                        </span>
                                                                    </td>
                                                                    <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap tabular-nums">
                                                                        {formatRupiah(
                                                                            row.take_home_pay,
                                                                        )}
                                                                    </td>
                                                                    <td className="py-2.5 text-right">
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
                                                                    </td>
                                                                </tr>
                                                            ),
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </CardContent>
                                    </Card>
                                )}
                            </>
                        )}
                    </div>
                )}

                {/* TAB: Slip Gaji Saya */}
                {props.activeTab === 'slip' &&
                    (!props.hasEmployeeProfile ? (
                        <Alert>
                            <AlertDescription>
                                Akun ini belum terhubung ke profil karyawan.
                            </AlertDescription>
                        </Alert>
                    ) : (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">
                                    Riwayat Slip Gaji Saya
                                </CardTitle>
                                <CardDescription>
                                    Hanya menampilkan payroll yang sudah
                                    difinalisasi atau dibayar
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                {props.myPayslips.length === 0 ? (
                                    <EmptyState
                                        icon={ReceiptText}
                                        title="Belum ada slip gaji"
                                        description="Slip gaji akan muncul otomatis setelah tim Finance memfinalisasi payroll bulanan."
                                    />
                                ) : (
                                    <div className="divide-y divide-border/70">
                                        {props.myPayslips.map((slip) => (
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
                                                            {slip.status ===
                                                            'paid'
                                                                ? 'Dibayar'
                                                                : 'Final'}
                                                        </Badge>
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        Dibayar:{' '}
                                                        {formatDateId(
                                                            slip.pay_date,
                                                        )}{' '}
                                                        · THP:{' '}
                                                        <strong className="text-foreground tabular-nums">
                                                            {formatRupiah(
                                                                slip.take_home_pay,
                                                            )}
                                                        </strong>
                                                    </div>
                                                </div>
                                                <Button
                                                    asChild
                                                    size="sm"
                                                    variant="outline"
                                                >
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
                    ))}

                {/* TAB: Kasbon Saya */}
                {props.activeTab === 'kasbon' &&
                    (!props.hasEmployeeProfile ? (
                        <Alert>
                            <AlertDescription>
                                Akun ini belum terhubung ke profil karyawan.
                            </AlertDescription>
                        </Alert>
                    ) : (
                        <div className="grid gap-5 lg:grid-cols-5">
                            <Card className="lg:col-span-2">
                                <CardHeader>
                                    <CardTitle className="text-base">
                                        Ajukan Kasbon / Pinjaman
                                    </CardTitle>
                                    <CardDescription>
                                        Cicilan bulanan dipotong otomatis saat
                                        payroll difinalisasi.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <form
                                        onSubmit={submitLoan}
                                        className="space-y-3.5"
                                    >
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="grid gap-1.5">
                                                <Label>Jenis</Label>
                                                <Select
                                                    value={
                                                        loanForm.data.loan_type
                                                    }
                                                    onValueChange={(v) =>
                                                        loanForm.setData(
                                                            'loan_type',
                                                            v as
                                                                | 'kasbon'
                                                                | 'loan',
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
                                                    value={
                                                        loanForm.data
                                                            .tenor_months
                                                    }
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
                                                    value={
                                                        loanForm.data
                                                            .principal_amount
                                                    }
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
                                                        loanForm.errors
                                                            .principal_amount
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
                                                    value={
                                                        loanForm.data
                                                            .start_period
                                                    }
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
                                            <Label htmlFor="l-reason">
                                                Keperluan *
                                            </Label>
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
                                    {props.myLoans.length === 0 ? (
                                        <EmptyState
                                            icon={Wallet}
                                            title="Belum ada kasbon"
                                            description="Tidak ada pengajuan kasbon atau pinjaman aktif."
                                        />
                                    ) : (
                                        <div className="divide-y divide-border/70">
                                            {props.myLoans.map((l) => (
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
                                                                {l.tenor_months}{' '}
                                                                bln
                                                            </Badge>
                                                            <Badge
                                                                variant={loanStatusVariant(
                                                                    l.status,
                                                                )}
                                                            >
                                                                {l.status}
                                                            </Badge>
                                                        </div>
                                                        {l.status ===
                                                            'pending' && (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="ghost"
                                                                className="text-destructive"
                                                                onClick={() =>
                                                                    setCancelLoanId(
                                                                        l.id,
                                                                    )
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
                                                        {formatRupiah(
                                                            l.installment_amount,
                                                        )}
                                                        /bln mulai{' '}
                                                        {l.start_period} ·{' '}
                                                        {l.reason}
                                                    </div>
                                                    {l.status === 'pending' ? (
                                                        <p className="text-[11px] text-muted-foreground">
                                                            Menunggu persetujuan
                                                            Tim Finance
                                                        </p>
                                                    ) : l.approver_name ? (
                                                        <p
                                                            className={`text-[11px] ${l.status === 'rejected' ? 'text-rose-600 dark:text-rose-300' : 'text-muted-foreground'}`}
                                                        >
                                                            {l.status ===
                                                            'rejected'
                                                                ? 'Ditolak oleh'
                                                                : 'Disetujui oleh'}
                                                            : {l.approver_name}{' '}
                                                            (Finance)
                                                        </p>
                                                    ) : null}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </CardContent>
                            </Card>
                        </div>
                    ))}

                {/* TAB: Kelola Kasbon (Finance) */}
                {props.activeTab === 'kelola_kasbon' && props.canFinance && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                Manajemen Kasbon & Pinjaman Karyawan
                            </CardTitle>
                            <CardDescription>
                                Persetujuan otomatis membuat jadwal cicilan
                                bulanan
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {props.allLoans.length === 0 ? (
                                <EmptyState
                                    icon={Banknote}
                                    title="Belum ada pengajuan kasbon"
                                    description="Semua pengajuan kasbon karyawan akan muncul di sini."
                                />
                            ) : (
                                <div className="divide-y divide-border/70">
                                    {props.allLoans.map((l) => (
                                        <div
                                            key={l.id}
                                            className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm"
                                        >
                                            <div className="space-y-0.5">
                                                <div className="flex flex-wrap items-center gap-2 font-semibold">
                                                    {l.employee?.full_name}
                                                    <Badge variant="outline">
                                                        {
                                                            l.employee
                                                                ?.branch_code
                                                        }
                                                    </Badge>
                                                    <Badge
                                                        variant={loanStatusVariant(
                                                            l.status,
                                                        )}
                                                    >
                                                        {l.status}
                                                    </Badge>
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    Pokok{' '}
                                                    {formatRupiah(
                                                        l.principal_amount,
                                                    )}{' '}
                                                    · Sisa{' '}
                                                    {formatRupiah(
                                                        l.remaining_amount,
                                                    )}{' '}
                                                    · {l.tenor_months}×{' '}
                                                    {formatRupiah(
                                                        l.installment_amount,
                                                    )}{' '}
                                                    (mulai {l.start_period}) ·{' '}
                                                    {l.reason}
                                                </div>
                                                {l.status === 'pending' ? (
                                                    <p className="text-[11px] text-muted-foreground">
                                                        Menunggu persetujuan Tim
                                                        Finance
                                                    </p>
                                                ) : l.approver_name ? (
                                                    <p
                                                        className={`text-[11px] ${l.status === 'rejected' ? 'text-rose-600 dark:text-rose-300' : 'text-muted-foreground'}`}
                                                    >
                                                        {l.status === 'rejected'
                                                            ? 'Ditolak oleh'
                                                            : 'Disetujui oleh'}
                                                        : {l.approver_name}{' '}
                                                        (Finance)
                                                    </p>
                                                ) : null}
                                            </div>
                                            {l.status === 'pending' && (
                                                <div className="flex gap-2">
                                                    <Button
                                                        size="sm"
                                                        onClick={() =>
                                                            router.post(
                                                                `/payroll/kasbon/${l.id}/setujui`,
                                                                {},
                                                                {
                                                                    preserveScroll: true,
                                                                },
                                                            )
                                                        }
                                                    >
                                                        <Check className="size-3.5" />
                                                        Setujui
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="text-destructive"
                                                        onClick={() =>
                                                            router.post(
                                                                `/payroll/kasbon/${l.id}/tolak`,
                                                                {},
                                                                {
                                                                    preserveScroll: true,
                                                                },
                                                            )
                                                        }
                                                    >
                                                        <X className="size-3.5" />
                                                        Tolak
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}

                {/* TAB: Pengaturan Payroll */}
                {props.activeTab === 'pengaturan' &&
                    props.canFinance &&
                    props.setting && (
                        <div className="grid gap-5 lg:grid-cols-2">
                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">
                                        Aturan Hitung Payroll
                                    </CardTitle>
                                    <CardDescription>
                                        Berlaku default untuk seluruh cabang
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <form
                                        onSubmit={submitSettings}
                                        className="grid gap-3.5 sm:grid-cols-2"
                                    >
                                        <div className="grid gap-1.5">
                                            <Label>Tanggal Gajian</Label>
                                            <Input
                                                type="number"
                                                min={1}
                                                max={31}
                                                value={
                                                    settingForm.data.payday_day
                                                }
                                                onChange={(e) =>
                                                    settingForm.setData(
                                                        'payday_day',
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>Cut-off Absensi</Label>
                                            <Input
                                                type="number"
                                                min={1}
                                                max={31}
                                                value={
                                                    settingForm.data
                                                        .attendance_cutoff_day
                                                }
                                                onChange={(e) =>
                                                    settingForm.setData(
                                                        'attendance_cutoff_day',
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>
                                                Pembagi Prorata (Hari)
                                            </Label>
                                            <Input
                                                type="number"
                                                min={1}
                                                max={31}
                                                value={
                                                    settingForm.data
                                                        .prorate_divisor
                                                }
                                                onChange={(e) =>
                                                    settingForm.setData(
                                                        'prorate_divisor',
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>Pembagi Lembur (Jam)</Label>
                                            <Input
                                                type="number"
                                                step="0.01"
                                                value={
                                                    settingForm.data
                                                        .overtime_hourly_divisor
                                                }
                                                onChange={(e) =>
                                                    settingForm.setData(
                                                        'overtime_hourly_divisor',
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>Mode Denda Telat</Label>
                                            <Select
                                                value={
                                                    settingForm.data
                                                        .late_penalty_mode
                                                }
                                                onValueChange={(v) =>
                                                    settingForm.setData(
                                                        'late_penalty_mode',
                                                        v,
                                                    )
                                                }
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="none">
                                                        Tanpa Denda
                                                    </SelectItem>
                                                    <SelectItem value="per_minute">
                                                        Per Menit
                                                    </SelectItem>
                                                    <SelectItem value="flat_per_day">
                                                        Flat per Kejadian
                                                    </SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>
                                                Tarif Telat / Menit (Rp)
                                            </Label>
                                            <RupiahInput
                                                value={
                                                    settingForm.data
                                                        .rate_per_minute
                                                }
                                                onValueChange={(v) =>
                                                    settingForm.setData(
                                                        'rate_per_minute',
                                                        v,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>Tarif JKK (Desimal)</Label>
                                            <Input
                                                type="number"
                                                step="0.0001"
                                                value={
                                                    settingForm.data.jkk_rate
                                                }
                                                onChange={(e) =>
                                                    settingForm.setData(
                                                        'jkk_rate',
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>Mode Potongan Alpa</Label>
                                            <Select
                                                value={
                                                    settingForm.data
                                                        .absent_deduction_mode
                                                }
                                                onValueChange={(v) =>
                                                    settingForm.setData(
                                                        'absent_deduction_mode',
                                                        v,
                                                    )
                                                }
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="prorate_daily">
                                                        Prorata Harian
                                                    </SelectItem>
                                                    <SelectItem value="none">
                                                        Tidak Dipotong
                                                    </SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="sm:col-span-2">
                                            <Button
                                                type="submit"
                                                disabled={
                                                    settingForm.processing
                                                }
                                            >
                                                {settingForm.processing && (
                                                    <Spinner />
                                                )}
                                                Simpan Pengaturan
                                            </Button>
                                        </div>
                                    </form>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base">
                                        Tarif Regulasi di Database
                                    </CardTitle>
                                    <CardDescription>
                                        BPJS & tabel lengkap PPh 21 TER (PP
                                        58/2023)
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="divide-y divide-border/70 text-sm">
                                    {props.statutorySummary.map((r, i) => (
                                        <div
                                            key={`${r.rate_type}-${i}`}
                                            className="flex items-center justify-between gap-2 py-2.5"
                                        >
                                            <div>
                                                <div className="font-medium">
                                                    {r.rate_type}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {r.reference_doc} · mulai{' '}
                                                    {r.effective_from}
                                                </div>
                                            </div>
                                            <div className="text-right text-xs">
                                                {r.wage_cap !== null && (
                                                    <div className="font-semibold tabular-nums">
                                                        {formatRupiah(
                                                            r.wage_cap,
                                                        )}
                                                    </div>
                                                )}
                                                {r.brackets_count !== null && (
                                                    <Badge
                                                        variant={
                                                            r.complete
                                                                ? 'success'
                                                                : 'warning'
                                                        }
                                                    >
                                                        {r.brackets_count} layer
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        </div>
                    )}

                {/* Dialog: Buat Payroll Run */}
                <Dialog open={newRunOpen} onOpenChange={setNewRunOpen}>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle>Buat Payroll Run Baru</DialogTitle>
                            <DialogDescription>
                                Sistem otomatis menghitung gaji, uang
                                makan/transport, lembur disetujui, denda telat,
                                alpa, kasbon, BPJS 2026 & PPh 21.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={submitNewRun} className="space-y-3">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>Periode *</Label>
                                    <Input
                                        type="month"
                                        value={runForm.data.period_key}
                                        onChange={(e) => {
                                            const p = e.target.value;
                                            runForm.setData((prev) => ({
                                                ...prev,
                                                period_key: p,
                                                label:
                                                    prev.run_type === 'thr'
                                                        ? `THR ${p}`
                                                        : `Gaji ${p}`,
                                                pay_date: `${p}-25`,
                                                is_tax_reconcile:
                                                    p.endsWith('-12') &&
                                                    prev.run_type === 'regular',
                                            }));
                                        }}
                                        required
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Tipe Run</Label>
                                    <Select
                                        value={runForm.data.run_type}
                                        onValueChange={(v) =>
                                            runForm.setData(
                                                'run_type',
                                                v as
                                                    | 'regular'
                                                    | 'thr'
                                                    | 'bonus',
                                            )
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="regular">
                                                Gaji Reguler
                                            </SelectItem>
                                            <SelectItem value="thr">
                                                THR
                                            </SelectItem>
                                            <SelectItem value="bonus">
                                                Bonus
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Label Run *</Label>
                                <Input
                                    value={runForm.data.label}
                                    onChange={(e) =>
                                        runForm.setData('label', e.target.value)
                                    }
                                    required
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Tanggal Bayar *</Label>
                                <Input
                                    type="date"
                                    value={runForm.data.pay_date}
                                    onChange={(e) =>
                                        runForm.setData(
                                            'pay_date',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                            </div>
                            {runForm.data.run_type === 'regular' && (
                                <label className="flex items-center gap-2 text-sm">
                                    <Checkbox
                                        checked={runForm.data.is_tax_reconcile}
                                        onCheckedChange={(v) =>
                                            runForm.setData(
                                                'is_tax_reconcile',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    Aktifkan rekonsiliasi PPh 21 Desember (Pasal
                                    17)
                                </label>
                            )}
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setNewRunOpen(false)}
                                >
                                    Batal
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={runForm.processing}
                                >
                                    {runForm.processing && <Spinner />}
                                    Buat & Hitung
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
                                Hanya Super Admin. Cicilan kasbon pada run ini
                                akan dikembalikan dan alasan wajib dicatat di
                                audit log.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={submitReopen} className="space-y-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="reopen-reason">Alasan *</Label>
                                <Input
                                    id="reopen-reason"
                                    value={reopenForm.data.reason}
                                    onChange={(e) =>
                                        reopenForm.setData(
                                            'reason',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Koreksi lembur yang terlambat disetujui"
                                    required
                                />
                                <InputError
                                    message={reopenForm.errors.reason}
                                />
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

                <ConfirmDialog
                    open={finalizeOpen}
                    onOpenChange={setFinalizeOpen}
                    title="Finalisasi & Kunci Payroll?"
                    description="Snapshot slip gaji akan disimpan permanen, cicilan kasbon dipotong dari sisa saldo, dan reimbursement via payroll ditandai dibayar."
                    confirmLabel="Ya, Finalisasi"
                    destructive={false}
                    onConfirm={() => {
                        if (!props.selectedRun) return;
                        router.post(
                            `/payroll/run/${props.selectedRun.public_id}/finalisasi`,
                            {},
                            { onFinish: () => setFinalizeOpen(false) },
                        );
                    }}
                />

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
            </div>
        </>
    );
}

PayrollIndex.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Payroll', href: '/payroll' },
    ],
};
