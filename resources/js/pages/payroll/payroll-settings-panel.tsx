import { router, useForm } from '@inertiajs/react';
import { Pencil, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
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
import { formatRupiah } from '@/lib/format';
import {
    bankTemplates,
    rateTypeLabel,
    type BranchOption,
    type PayrollSettingData,
    type StatutorySummaryRow,
} from './types';

export function PayrollSettingsPanel({
    setting,
    branches,
    branchSettingOverrides,
    settingBranchId,
    statutorySummary,
    isSuperAdmin,
}: {
    setting: PayrollSettingData;
    branches: BranchOption[];
    branchSettingOverrides: Record<string, { id: number; branch_id: number }>;
    settingBranchId: number | null;
    statutorySummary: StatutorySummaryRow[];
    isSuperAdmin: boolean;
}) {
    const isBranchScope = settingBranchId !== null;
    const [editingRate, setEditingRate] = useState<StatutorySummaryRow | null>(
        null,
    );
    const [resetOpen, setResetOpen] = useState(false);
    const [resetting, setResetting] = useState(false);

    const settingForm = useForm({
        branch_id: settingBranchId ? String(settingBranchId) : '',
        payday_day: String(setting.payday_day ?? 25),
        attendance_cutoff_day: String(setting.attendance_cutoff_day ?? 20),
        prorate_divisor: String(setting.prorate_divisor ?? 21),
        late_penalty_mode: setting.late_penalty_mode ?? 'per_minute',
        rate_per_minute: String(setting.rate_per_minute ?? 2000),
        flat_per_day: String(setting.flat_per_day ?? 25000),
        absent_deduction_mode: setting.absent_deduction_mode ?? 'prorate_daily',
        absent_fixed_amount: String(setting.absent_fixed_amount ?? 0),
        jkk_rate: String(setting.jkk_rate ?? 0.0024),
        overtime_hourly_divisor: String(setting.overtime_hourly_divisor ?? 173),
        max_loan_ratio_pct: String(setting.max_loan_ratio_pct ?? 30),
        default_bank_format: setting.default_bank_format ?? 'generic',
        payroll_approver_mode:
            setting.payroll_approver_mode ?? 'hr_or_director',
        prevent_self_approval: Boolean(setting.prevent_self_approval),
    });

    useEffect(() => {
        settingForm.setData({
            branch_id: settingBranchId ? String(settingBranchId) : '',
            payday_day: String(setting.payday_day ?? 25),
            attendance_cutoff_day: String(setting.attendance_cutoff_day ?? 20),
            prorate_divisor: String(setting.prorate_divisor ?? 21),
            late_penalty_mode: setting.late_penalty_mode ?? 'per_minute',
            rate_per_minute: String(setting.rate_per_minute ?? 2000),
            flat_per_day: String(setting.flat_per_day ?? 25000),
            absent_deduction_mode:
                setting.absent_deduction_mode ?? 'prorate_daily',
            absent_fixed_amount: String(setting.absent_fixed_amount ?? 0),
            jkk_rate: String(setting.jkk_rate ?? 0.0024),
            overtime_hourly_divisor: String(
                setting.overtime_hourly_divisor ?? 173,
            ),
            max_loan_ratio_pct: String(setting.max_loan_ratio_pct ?? 30),
            default_bank_format: setting.default_bank_format ?? 'generic',
            payroll_approver_mode:
                setting.payroll_approver_mode ?? 'hr_or_director',
            prevent_self_approval: Boolean(setting.prevent_self_approval),
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [settingBranchId, setting]);

    const rateForm = useForm({
        effective_from: '',
        effective_to: '',
        reference_doc: '',
        wage_cap: '',
        company_rate: '',
        employee_rate: '',
        brackets_json: '',
    });

    const openEditRate = (rate: StatutorySummaryRow) => {
        setEditingRate(rate);
        rateForm.setData({
            effective_from: rate.effective_from,
            effective_to: rate.effective_to ?? '',
            reference_doc: rate.reference_doc ?? '',
            wage_cap: rate.wage_cap !== null ? String(rate.wage_cap) : '',
            company_rate:
                rate.company_rate !== null ? String(rate.company_rate) : '',
            employee_rate:
                rate.employee_rate !== null ? String(rate.employee_rate) : '',
            brackets_json: rate.brackets
                ? JSON.stringify(rate.brackets, null, 2)
                : '',
        });
    };

    const submitRate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingRate) return;
        rateForm.put(`/payroll/tarif/${editingRate.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditingRate(null),
        });
    };

    const switchScope = (val: string) => {
        router.get(
            '/payroll',
            val === 'default'
                ? { tab: 'pengaturan' }
                : { tab: 'pengaturan', setting_branch_id: val },
            { preserveState: true, preserveScroll: true },
        );
    };

    const resetBranchOverride = () => {
        if (!setting.id || !setting.has_branch_override) return;
        setResetting(true);
        router.delete(`/payroll/pengaturan/${setting.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setResetting(false);
                setResetOpen(false);
            },
        });
    };

    const submitSettings = (e: React.FormEvent) => {
        e.preventDefault();
        settingForm.put('/payroll/pengaturan', { preserveScroll: true });
    };

    return (
        <div className="grid gap-5 lg:grid-cols-2">
            <Card>
                <CardHeader className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <CardTitle className="text-base">
                                Aturan Hitung Payroll
                            </CardTitle>
                            <CardDescription>
                                {isBranchScope
                                    ? setting.has_branch_override
                                        ? 'Cabang ini memiliki pengaturan khusus (override).'
                                        : 'Belum ada override — nilai saat ini mewarisi default perusahaan.'
                                    : 'Berlaku default untuk seluruh cabang'}
                            </CardDescription>
                        </div>
                        {setting.has_branch_override && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setResetOpen(true)}
                            >
                                <RotateCcw className="size-3.5" />
                                Reset Default
                            </Button>
                        )}
                    </div>

                    {branches.length > 0 && (
                        <div className="grid gap-1.5">
                            <Label className="text-xs text-muted-foreground">
                                Lingkup Pengaturan
                            </Label>
                            <Select
                                value={
                                    settingBranchId
                                        ? String(settingBranchId)
                                        : 'default'
                                }
                                onValueChange={switchScope}
                            >
                                <SelectTrigger className="h-9 text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="default">
                                        Default Perusahaan (Semua Cabang)
                                    </SelectItem>
                                    {branches.map((b) => (
                                        <SelectItem
                                            key={b.id}
                                            value={String(b.id)}
                                        >
                                            Cabang {b.name} ({b.code})
                                            {branchSettingOverrides[
                                                String(b.id)
                                            ]
                                                ? ' — Override aktif'
                                                : ''}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}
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
                                value={settingForm.data.payday_day}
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
                                value={settingForm.data.attendance_cutoff_day}
                                onChange={(e) =>
                                    settingForm.setData(
                                        'attendance_cutoff_day',
                                        e.target.value,
                                    )
                                }
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Pembagi Prorata (Hari)</Label>
                            <Input
                                type="number"
                                min={1}
                                max={31}
                                value={settingForm.data.prorate_divisor}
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
                                value={settingForm.data.overtime_hourly_divisor}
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
                                value={settingForm.data.late_penalty_mode}
                                onValueChange={(v) =>
                                    settingForm.setData('late_penalty_mode', v)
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
                        {settingForm.data.late_penalty_mode ===
                            'per_minute' && (
                            <div className="grid gap-1.5">
                                <Label>Tarif Telat / Menit (Rp)</Label>
                                <RupiahInput
                                    value={settingForm.data.rate_per_minute}
                                    onValueChange={(v) =>
                                        settingForm.setData(
                                            'rate_per_minute',
                                            v,
                                        )
                                    }
                                />
                            </div>
                        )}
                        {settingForm.data.late_penalty_mode ===
                            'flat_per_day' && (
                            <div className="grid gap-1.5">
                                <Label>Denda Flat / Kejadian (Rp)</Label>
                                <RupiahInput
                                    value={settingForm.data.flat_per_day}
                                    onValueChange={(v) =>
                                        settingForm.setData('flat_per_day', v)
                                    }
                                />
                            </div>
                        )}
                        <div className="grid gap-1.5">
                            <Label>Tarif JKK (Desimal)</Label>
                            <Input
                                type="number"
                                step="0.0001"
                                value={settingForm.data.jkk_rate}
                                onChange={(e) =>
                                    settingForm.setData(
                                        'jkk_rate',
                                        e.target.value,
                                    )
                                }
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Mode Potongan Alpa / Cuti Tanpa Gaji</Label>
                            <Select
                                value={settingForm.data.absent_deduction_mode}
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
                                    <SelectItem value="fixed">
                                        Nominal Tetap per Hari
                                    </SelectItem>
                                    <SelectItem value="none">
                                        Tidak Dipotong
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {settingForm.data.absent_deduction_mode === 'fixed' && (
                            <div className="grid gap-1.5">
                                <Label>Potongan Alpa Tetap / Hari (Rp)</Label>
                                <RupiahInput
                                    value={settingForm.data.absent_fixed_amount}
                                    onValueChange={(v) =>
                                        settingForm.setData(
                                            'absent_fixed_amount',
                                            v,
                                        )
                                    }
                                />
                            </div>
                        )}

                        {!isBranchScope && (
                            <div className="grid gap-3 border-t pt-3.5 sm:col-span-2 sm:grid-cols-2">
                                <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase sm:col-span-2">
                                    Kebijakan Approval, Bank & Kasbon
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>
                                        Batas Rasio Cicilan Kasbon (%)
                                    </Label>
                                    <Input
                                        type="number"
                                        min={5}
                                        max={100}
                                        value={
                                            settingForm.data.max_loan_ratio_pct
                                        }
                                        onChange={(e) =>
                                            settingForm.setData(
                                                'max_loan_ratio_pct',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Template CSV Bank Default</Label>
                                    <Select
                                        value={
                                            settingForm.data.default_bank_format
                                        }
                                        onValueChange={(v) =>
                                            settingForm.setData(
                                                'default_bank_format',
                                                v,
                                            )
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {bankTemplates.map((tpl) => (
                                                <SelectItem
                                                    key={tpl.key}
                                                    value={tpl.key}
                                                >
                                                    {tpl.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-1.5 sm:col-span-2">
                                    <Label>Approver Finalisasi Payroll</Label>
                                    <Select
                                        value={
                                            settingForm.data
                                                .payroll_approver_mode
                                        }
                                        onValueChange={(v) =>
                                            settingForm.setData(
                                                'payroll_approver_mode',
                                                v,
                                            )
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="hr_or_director">
                                                HR Head atau Direktur (Super
                                                Admin)
                                            </SelectItem>
                                            <SelectItem value="director_only">
                                                Wajib Direktur (Super Admin
                                                saja)
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <label className="flex items-center gap-2 text-xs sm:col-span-2">
                                    <Checkbox
                                        checked={
                                            settingForm.data
                                                .prevent_self_approval
                                        }
                                        onCheckedChange={(v) =>
                                            settingForm.setData(
                                                'prevent_self_approval',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    Larang pembuat/pengaju payroll menyetujui
                                    payroll sendiri (Segregation of Duties)
                                </label>
                            </div>
                        )}

                        <div className="sm:col-span-2">
                            <Button
                                type="submit"
                                disabled={settingForm.processing}
                            >
                                {settingForm.processing && <Spinner />}
                                {isBranchScope
                                    ? 'Simpan Override Cabang'
                                    : 'Simpan Pengaturan'}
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
                        BPJS & tabel lengkap PPh 21 TER (PP 58/2023)
                        {isSuperAdmin
                            ? ' — Super Admin dapat memperbarui plafon & tarif BPJS.'
                            : ''}
                    </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-border/70 text-sm">
                    {statutorySummary.map((r) => (
                        <div
                            key={r.id}
                            className="flex items-center justify-between gap-2 py-2.5"
                        >
                            <div>
                                <div className="font-medium">
                                    {rateTypeLabel[r.rate_type] ?? r.rate_type}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    {r.reference_doc} · mulai {r.effective_from}
                                </div>
                                {(r.company_rate !== null ||
                                    r.employee_rate !== null) && (
                                    <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                                        {r.company_rate !== null
                                            ? `Perush. ${(r.company_rate * 100).toFixed(2)}%`
                                            : ''}
                                        {r.company_rate !== null &&
                                        r.employee_rate !== null
                                            ? ' · '
                                            : ''}
                                        {r.employee_rate !== null
                                            ? `Kary. ${(r.employee_rate * 100).toFixed(2)}%`
                                            : ''}
                                    </div>
                                )}
                            </div>
                            <div className="flex items-center gap-2 text-right text-xs">
                                <div>
                                    {r.wage_cap !== null && (
                                        <div className="font-semibold tabular-nums">
                                            {formatRupiah(r.wage_cap)}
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
                                {isSuperAdmin && (
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="size-7"
                                        title="Ubah tarif regulasi"
                                        onClick={() => openEditRate(r)}
                                    >
                                        <Pencil className="size-3.5" />
                                    </Button>
                                )}
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            {/* Dialog: Edit Tarif Regulasi (Super Admin) */}
            <Dialog
                open={editingRate !== null}
                onOpenChange={(o) => !o && setEditingRate(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Ubah Tarif Regulasi</DialogTitle>
                        <DialogDescription>
                            {editingRate
                                ? (rateTypeLabel[editingRate.rate_type] ??
                                  editingRate.rate_type)
                                : ''}
                            . Perubahan dicatat permanen di audit log.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitRate} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Berlaku Mulai *</Label>
                                <Input
                                    type="date"
                                    value={rateForm.data.effective_from}
                                    onChange={(e) =>
                                        rateForm.setData(
                                            'effective_from',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Berakhir (Opsional)</Label>
                                <Input
                                    type="date"
                                    value={rateForm.data.effective_to}
                                    onChange={(e) =>
                                        rateForm.setData(
                                            'effective_to',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Dokumen Referensi</Label>
                            <Input
                                value={rateForm.data.reference_doc}
                                onChange={(e) =>
                                    rateForm.setData(
                                        'reference_doc',
                                        e.target.value,
                                    )
                                }
                            />
                        </div>
                        {editingRate?.wage_cap !== null && (
                            <div className="grid gap-1.5">
                                <Label>Plafon Upah (Rp)</Label>
                                <RupiahInput
                                    value={rateForm.data.wage_cap}
                                    onValueChange={(v) =>
                                        rateForm.setData('wage_cap', v)
                                    }
                                />
                            </div>
                        )}
                        {(editingRate?.company_rate !== null ||
                            editingRate?.employee_rate !== null) && (
                            <div className="grid grid-cols-2 gap-3">
                                {editingRate?.company_rate !== null && (
                                    <div className="grid gap-1.5">
                                        <Label>
                                            Tarif Perusahaan (Desimal)
                                        </Label>
                                        <Input
                                            type="number"
                                            step="0.0001"
                                            value={rateForm.data.company_rate}
                                            onChange={(e) =>
                                                rateForm.setData(
                                                    'company_rate',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                )}
                                {editingRate?.employee_rate !== null && (
                                    <div className="grid gap-1.5">
                                        <Label>Tarif Karyawan (Desimal)</Label>
                                        <Input
                                            type="number"
                                            step="0.0001"
                                            value={rateForm.data.employee_rate}
                                            onChange={(e) =>
                                                rateForm.setData(
                                                    'employee_rate',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                        {editingRate?.brackets && (
                            <div className="grid gap-1.5">
                                <Label htmlFor="rate-brackets-json">
                                    Layer Bracket (JSON)
                                </Label>
                                <textarea
                                    id="rate-brackets-json"
                                    rows={7}
                                    value={rateForm.data.brackets_json}
                                    onChange={(e) =>
                                        rateForm.setData(
                                            'brackets_json',
                                            e.target.value,
                                        )
                                    }
                                    className="w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-[11px] leading-relaxed ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                    spellCheck={false}
                                />
                                <p className="text-[11px] text-muted-foreground">
                                    Array objek dengan <code>rate</code>{' '}
                                    (desimal 0–0.6), <code>max</code> (angka
                                    atau <code>null</code>), dan{' '}
                                    <code>min</code> untuk Pasal 17.
                                </p>
                                <InputError
                                    message={rateForm.errors.brackets_json}
                                />
                            </div>
                        )}
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEditingRate(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={rateForm.processing}
                            >
                                {rateForm.processing && <Spinner />}
                                Simpan Tarif
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={resetOpen}
                onOpenChange={setResetOpen}
                title="Reset Pengaturan Cabang?"
                description="Override aturan payroll khusus cabang ini akan dihapus dan kembali mengikuti pengaturan default perusahaan."
                confirmLabel="Ya, Reset Default"
                destructive
                loading={resetting}
                onConfirm={resetBranchOverride}
            />
        </div>
    );
}
