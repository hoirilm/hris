import { Head, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Banknote,
    BarChart3,
    Calculator,
    Plus,
    ReceiptText,
    Settings,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { GroupedTabBar, type TabGroup } from '@/components/grouped-tab-bar';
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
import { LoanManagementPanel } from './loan-management-panel';
import { MyLoansPanel, MyPayslipsPanel } from './my-payroll-panel';
import { PayrollReportPanel } from './payroll-report-panel';
import { PayrollRunsPanel } from './payroll-runs-panel';
import { PayrollSettingsPanel } from './payroll-settings-panel';
import type { PayrollPageProps } from './types';

function computeCutoffRange(
    periodKey: string,
    cutoffDay: number,
): { start: string; end: string } {
    const [year, month] = periodKey.split('-').map(Number);
    if (!year || !month) return { start: '', end: '' };

    const safeCutoff = Math.max(1, Math.min(31, cutoffDay));
    const daysInMonth = new Date(year, month, 0).getDate();

    if (safeCutoff >= 28) {
        return {
            start: `${periodKey}-01`,
            end: `${periodKey}-${String(daysInMonth).padStart(2, '0')}`,
        };
    }

    const prevDate = new Date(year, month - 2, 1);
    const prevYear = prevDate.getFullYear();
    const prevMonth = prevDate.getMonth() + 1;
    const daysInPrev = new Date(prevYear, prevMonth, 0).getDate();

    const startDay = Math.min(safeCutoff + 1, daysInPrev);
    const endDay = Math.min(safeCutoff, daysInMonth);

    return {
        start: `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`,
        end: `${year}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
    };
}

export default function PayrollIndex(props: PayrollPageProps) {
    const canViewRuns = props.canFinance || props.canApprovePayroll;
    const [newRunOpen, setNewRunOpen] = useState(false);

    const runForm = useForm({
        period_key: props.defaultPeriod,
        run_type: 'regular' as 'regular' | 'thr' | 'bonus' | 'correction',
        label: `Gaji ${props.defaultPeriod}`,
        cutoff_start_date: props.defaultCutoff.start,
        cutoff_end_date: props.defaultCutoff.end,
        pay_date: `${props.defaultPeriod}-25`,
        is_tax_reconcile: props.defaultPeriod.endsWith('-12'),
        confirm_non_december_reconcile: false,
    });

    const isDecemberRegular =
        runForm.data.run_type === 'regular' &&
        runForm.data.period_key.endsWith('-12');
    const needsNonDecConfirm =
        runForm.data.run_type === 'regular' &&
        runForm.data.is_tax_reconcile &&
        !isDecemberRegular;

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
            label: props.canFinance ? 'Finance' : 'Approval Payroll',
            tone: 'management',
            items: [
                ...(canViewRuns
                    ? [
                          {
                              id: 'proses',
                              label: 'Proses Payroll',
                              icon: Calculator,
                              badge: props.canApprovePayroll
                                  ? props.runs.filter(
                                        (r) => r.status === 'review',
                                    ).length
                                  : 0,
                          },
                      ]
                    : []),
                ...(props.canFinance
                    ? [
                          {
                              id: 'kelola_kasbon',
                              label: 'Kelola Kasbon',
                              icon: Banknote,
                              badge: props.allLoans.filter(
                                  (l) => l.status === 'pending',
                              ).length,
                          },
                          {
                              id: 'laporan',
                              label: 'Laporan',
                              icon: BarChart3,
                          },
                          {
                              id: 'pengaturan',
                              label: 'Pengaturan',
                              icon: Settings,
                          },
                      ]
                    : []),
            ],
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

    return (
        <>
            <Head title="Payroll" />
            <div className="flex flex-1 flex-col gap-5 print:gap-0">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                            <Wallet className="size-5 shrink-0 text-primary" />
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

                <div className="print:hidden">
                    <GroupedTabBar
                        groups={tabGroups}
                        activeTab={props.activeTab}
                        onSelect={switchTab}
                        ariaLabel="Menu Payroll"
                    />
                </div>

                {props.activeTab === 'proses' && canViewRuns && (
                    <PayrollRunsPanel
                        runs={props.runs}
                        selectedRun={props.selectedRun}
                        selectedRunItems={props.selectedRunItems}
                        preflightChecks={props.preflightChecks}
                        varianceComparison={props.varianceComparison}
                        defaultBankFormat={props.defaultBankFormat}
                        canFinance={props.canFinance}
                        canApprovePayroll={props.canApprovePayroll}
                        isSuperAdmin={props.isSuperAdmin}
                        onOpenNewRun={() => setNewRunOpen(true)}
                    />
                )}

                {props.activeTab === 'slip' && (
                    <MyPayslipsPanel
                        hasEmployeeProfile={props.hasEmployeeProfile}
                        myPayslips={props.myPayslips}
                        currentYear={props.currentYear}
                    />
                )}

                {props.activeTab === 'kasbon' && (
                    <MyLoansPanel
                        hasEmployeeProfile={props.hasEmployeeProfile}
                        defaultPeriod={props.defaultPeriod}
                        myLoans={props.myLoans}
                    />
                )}

                {props.activeTab === 'kelola_kasbon' && props.canFinance && (
                    <LoanManagementPanel
                        loans={props.allLoans}
                        stats={props.loanStats}
                    />
                )}

                {props.activeTab === 'laporan' &&
                    props.canFinance &&
                    props.report && <PayrollReportPanel data={props.report} />}

                {props.activeTab === 'pengaturan' &&
                    props.canFinance &&
                    props.setting && (
                        <PayrollSettingsPanel
                            setting={props.setting}
                            branches={props.branches}
                            branchSettingOverrides={
                                props.branchSettingOverrides
                            }
                            settingBranchId={props.settingBranchId}
                            statutorySummary={props.statutorySummary}
                            isSuperAdmin={props.isSuperAdmin}
                        />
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
                                            const range = computeCutoffRange(
                                                p,
                                                props.attendanceCutoffDay,
                                            );
                                            runForm.setData((prev) => ({
                                                ...prev,
                                                period_key: p,
                                                label:
                                                    prev.run_type === 'thr'
                                                        ? `THR ${p}`
                                                        : prev.run_type ===
                                                            'bonus'
                                                          ? `Bonus ${p}`
                                                          : prev.run_type ===
                                                              'correction'
                                                            ? `Koreksi ${p}`
                                                            : `Gaji ${p}`,
                                                cutoff_start_date: range.start,
                                                cutoff_end_date: range.end,
                                                pay_date: `${p}-25`,
                                                is_tax_reconcile:
                                                    p.endsWith('-12') &&
                                                    prev.run_type === 'regular',
                                                confirm_non_december_reconcile: false,
                                            }));
                                        }}
                                        required
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Tipe Run</Label>
                                    <Select
                                        value={runForm.data.run_type}
                                        onValueChange={(v) => {
                                            const rt = v as
                                                | 'regular'
                                                | 'thr'
                                                | 'bonus'
                                                | 'correction';
                                            runForm.setData((prev) => ({
                                                ...prev,
                                                run_type: rt,
                                                label:
                                                    rt === 'thr'
                                                        ? `THR ${prev.period_key}`
                                                        : rt === 'bonus'
                                                          ? `Bonus ${prev.period_key}`
                                                          : rt === 'correction'
                                                            ? `Koreksi ${prev.period_key}`
                                                            : `Gaji ${prev.period_key}`,
                                                is_tax_reconcile:
                                                    rt === 'regular' &&
                                                    prev.period_key.endsWith(
                                                        '-12',
                                                    ),
                                                confirm_non_december_reconcile: false,
                                            }));
                                        }}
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
                                            <SelectItem value="correction">
                                                Koreksi Off-Cycle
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
                            {runForm.data.run_type === 'regular' && (
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="grid gap-1.5">
                                        <Label>Cut-off Mulai</Label>
                                        <Input
                                            type="date"
                                            value={
                                                runForm.data.cutoff_start_date
                                            }
                                            onChange={(e) =>
                                                runForm.setData(
                                                    'cutoff_start_date',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label>Cut-off Selesai</Label>
                                        <Input
                                            type="date"
                                            value={runForm.data.cutoff_end_date}
                                            onChange={(e) =>
                                                runForm.setData(
                                                    'cutoff_end_date',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                </div>
                            )}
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
                                <div className="space-y-2">
                                    <label className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            checked={
                                                runForm.data.is_tax_reconcile
                                            }
                                            onCheckedChange={(v) =>
                                                runForm.setData((prev) => ({
                                                    ...prev,
                                                    is_tax_reconcile:
                                                        Boolean(v),
                                                    confirm_non_december_reconcile:
                                                        Boolean(v)
                                                            ? prev.confirm_non_december_reconcile
                                                            : false,
                                                }))
                                            }
                                        />
                                        Aktifkan rekonsiliasi PPh 21 Desember
                                        (Pasal 17)
                                    </label>
                                    {needsNonDecConfirm && (
                                        <div className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs">
                                            <div className="flex items-start gap-1.5 text-amber-700 dark:text-amber-300">
                                                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                                                <span>
                                                    Periode ini bukan Desember.
                                                    Mengaktifkan Pasal 17 di
                                                    luar Desember berisiko
                                                    membuat PPh 21 menjadi
                                                    negatif (lebih bayar).
                                                </span>
                                            </div>
                                            <label className="flex items-center gap-2 font-medium text-foreground">
                                                <Checkbox
                                                    checked={
                                                        runForm.data
                                                            .confirm_non_december_reconcile
                                                    }
                                                    onCheckedChange={(v) =>
                                                        runForm.setData(
                                                            'confirm_non_december_reconcile',
                                                            Boolean(v),
                                                        )
                                                    }
                                                />
                                                Saya memahami risiko & tetap
                                                aktifkan Pasal 17
                                            </label>
                                        </div>
                                    )}
                                </div>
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
                                    disabled={
                                        runForm.processing ||
                                        (needsNonDecConfirm &&
                                            !runForm.data
                                                .confirm_non_december_reconcile)
                                    }
                                >
                                    {runForm.processing && <Spinner />}
                                    Buat & Hitung
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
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
