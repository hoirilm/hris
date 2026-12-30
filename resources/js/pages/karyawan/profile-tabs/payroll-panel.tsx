import { useForm } from '@inertiajs/react';
import {
    Building2,
    HeartPulse,
    Landmark,
    Pencil,
    Plus,
    ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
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
    DialogTrigger,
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
import { formatDateId, formatRupiah, npwpTypeLabel } from '@/lib/format';
import type {
    CompensationRow,
    EmployeeAbilities,
    EmployeeDetail,
} from './types';

const taxMethodLabel: Record<string, string> = {
    gross: 'Gross (Potong Karyawan)',
    gross_up: 'Gross-Up (Tunjangan Pajak)',
    nett: 'Nett (Ditanggung Perusahaan)',
};

const ptkpOptions = [
    'TK/0',
    'TK/1',
    'TK/2',
    'TK/3',
    'K/0',
    'K/1',
    'K/2',
    'K/3',
];

export function PayrollDetailPanel({
    employee,
    compensations,
    abilities,
    renderPiiRow,
}: {
    employee: EmployeeDetail;
    compensations: CompensationRow[];
    abilities: EmployeeAbilities;
    renderPiiRow: (
        label: string,
        field: 'nik' | 'npwp' | 'bank_account_number',
        masked: string | null,
    ) => React.ReactNode;
}) {
    const [editOpen, setEditOpen] = useState(false);
    const [compOpen, setCompOpen] = useState(false);

    const payrollForm = useForm({
        ptkp_status: employee.ptkp_status ?? 'TK/0',
        tax_method: employee.tax_method ?? 'gross',
        npwp_type: employee.npwp_type ?? 'personal',
        npwp: '',
        bank_name: employee.bank_name ?? '',
        bank_branch: employee.bank_branch ?? '',
        bank_account_holder: employee.bank_account_holder ?? '',
        bank_account_number: '',
        bpjs_kes_active: Boolean(employee.bpjs_kes_active),
        bpjs_kes_number: employee.bpjs_kes_number ?? '',
        bpjs_kes_faskes: employee.bpjs_kes_faskes ?? '',
        bpjs_kes_family_count: String(employee.bpjs_kes_family_count ?? 0),
        bpjs_tk_active: Boolean(employee.bpjs_tk_active),
        bpjs_tk_number: employee.bpjs_tk_number ?? '',
        bpjs_tk_npp: employee.bpjs_tk_npp ?? '',
        bpjs_tk_jht_active: Boolean(employee.bpjs_tk_jht_active ?? true),
        bpjs_tk_jp_active: Boolean(employee.bpjs_tk_jp_active ?? true),
        bpjs_tk_jkk_active: Boolean(employee.bpjs_tk_jkk_active ?? true),
        bpjs_tk_jkm_active: Boolean(employee.bpjs_tk_jkm_active ?? true),
    });

    const compForm = useForm({
        effective_from: new Date().toISOString().slice(0, 10),
        base_salary: String(compensations[0]?.base_salary ?? 0),
        fixed_allowance: String(compensations[0]?.fixed_allowance ?? 0),
        daily_meal_allowance: String(
            compensations[0]?.daily_meal_allowance ?? 35000,
        ),
        daily_transport_allow: String(
            compensations[0]?.daily_transport_allow ?? 25000,
        ),
        notes: '',
    });

    const submitPayrollInfo = (e: React.FormEvent) => {
        e.preventDefault();
        payrollForm.transform((d) => ({
            ...d,
            bpjs_kes_family_count: Number(d.bpjs_kes_family_count || 0),
        }));
        payrollForm.put(`/karyawan/${employee.public_id}/payroll-info`, {
            preserveScroll: true,
            onSuccess: () => {
                setEditOpen(false);
                payrollForm.setData({
                    ...payrollForm.data,
                    npwp: '',
                    bank_account_number: '',
                });
            },
        });
    };

    const submitComp = (e: React.FormEvent) => {
        e.preventDefault();
        compForm.post(`/karyawan/${employee.public_id}/kompensasi`, {
            onSuccess: () => {
                setCompOpen(false);
                compForm.setData('notes', '');
            },
        });
    };

    return (
        <div className="space-y-5">
            {/* Action Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-base font-semibold">
                        Data Payroll, BPJS, Pajak & Rekening
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        NPWP & nomor rekening terenkripsi (AES-256) dan wajib
                        konfirmasi kata sandi untuk dibuka.
                    </p>
                </div>
                {abilities.edit_payroll_info && (
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditOpen(true)}
                    >
                        <Pencil className="size-4" />
                        Ubah BPJS / NPWP / Bank
                    </Button>
                )}
            </div>

            {/* BPJS Detail Cards */}
            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center justify-between text-base">
                            <span className="inline-flex items-center gap-2">
                                <HeartPulse className="size-4 text-emerald-500" />
                                BPJS Kesehatan
                            </span>
                            <Badge
                                variant={
                                    employee.bpjs_kes_active
                                        ? 'success'
                                        : 'outline'
                                }
                            >
                                {employee.bpjs_kes_active
                                    ? 'Aktif'
                                    : 'Nonaktif'}
                            </Badge>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-y-2.5 text-sm">
                        <span className="text-muted-foreground">
                            No. Kartu BPJS
                        </span>
                        <span className="font-mono">
                            {employee.bpjs_kes_number ?? '-'}
                        </span>
                        <span className="text-muted-foreground">
                            Faskes Tingkat 1
                        </span>
                        <span>{employee.bpjs_kes_faskes ?? '-'}</span>
                        <span className="text-muted-foreground">
                            Jumlah Tanggungan
                        </span>
                        <span className="tabular-nums">
                            {employee.bpjs_kes_family_count ?? 0} orang
                        </span>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center justify-between text-base">
                            <span className="inline-flex items-center gap-2">
                                <ShieldCheck className="size-4 text-sky-500" />
                                BPJS Ketenagakerjaan
                            </span>
                            <Badge
                                variant={
                                    employee.bpjs_tk_active
                                        ? 'success'
                                        : 'outline'
                                }
                            >
                                {employee.bpjs_tk_active ? 'Aktif' : 'Nonaktif'}
                            </Badge>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-sm">
                        <div className="grid grid-cols-2 gap-y-2.5">
                            <span className="text-muted-foreground">
                                No. KPJ / Peserta
                            </span>
                            <span className="font-mono">
                                {employee.bpjs_tk_number ?? '-'}
                            </span>
                            <span className="text-muted-foreground">
                                NPP Perusahaan
                            </span>
                            <span className="font-mono">
                                {employee.bpjs_tk_npp ?? '-'}
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 border-t pt-2.5">
                            <Badge
                                variant={
                                    employee.bpjs_tk_jht_active
                                        ? 'info'
                                        : 'outline'
                                }
                            >
                                JHT {employee.bpjs_tk_jht_active ? '✓' : '—'}
                            </Badge>
                            <Badge
                                variant={
                                    employee.bpjs_tk_jp_active
                                        ? 'info'
                                        : 'outline'
                                }
                            >
                                JP {employee.bpjs_tk_jp_active ? '✓' : '—'}
                            </Badge>
                            <Badge
                                variant={
                                    employee.bpjs_tk_jkk_active
                                        ? 'info'
                                        : 'outline'
                                }
                            >
                                JKK {employee.bpjs_tk_jkk_active ? '✓' : '—'}
                            </Badge>
                            <Badge
                                variant={
                                    employee.bpjs_tk_jkm_active
                                        ? 'info'
                                        : 'outline'
                                }
                            >
                                JKM {employee.bpjs_tk_jkm_active ? '✓' : '—'}
                            </Badge>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* NPWP & Bank Account */}
            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Building2 className="size-4 text-primary" />
                            Pajak & NPWP
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 items-center gap-y-2.5 text-sm">
                        <span className="text-muted-foreground">
                            Status PTKP
                        </span>
                        <span>
                            <Badge variant="outline">
                                {employee.ptkp_status ?? '-'}
                            </Badge>
                        </span>
                        <span className="text-muted-foreground">
                            Skema Pajak
                        </span>
                        <span className="text-xs font-medium">
                            {taxMethodLabel[employee.tax_method ?? 'gross'] ??
                                'Gross'}
                        </span>
                        <span className="text-muted-foreground">
                            Jenis NPWP
                        </span>
                        <span>
                            {employee.npwp_type
                                ? (npwpTypeLabel[employee.npwp_type] ??
                                  employee.npwp_type)
                                : '-'}
                        </span>
                        {renderPiiRow('No. NPWP', 'npwp', employee.npwp_masked)}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Landmark className="size-4 text-primary" />
                            Data Rekening Bank
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 items-center gap-y-2.5 text-sm">
                        <span className="text-muted-foreground">Nama Bank</span>
                        <span className="font-medium">
                            {employee.bank_name ?? '-'}
                        </span>
                        <span className="text-muted-foreground">
                            Kantor Cabang
                        </span>
                        <span>{employee.bank_branch ?? '-'}</span>
                        <span className="text-muted-foreground">Atas Nama</span>
                        <span>{employee.bank_account_holder ?? '-'}</span>
                        {renderPiiRow(
                            'No. Rekening',
                            'bank_account_number',
                            employee.bank_account_masked,
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Riwayat Kompensasi */}
            {abilities.view_compensation && (
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-2">
                        <div>
                            <CardTitle className="text-base">
                                Riwayat Kompensasi
                            </CardTitle>
                            <CardDescription>
                                Berbasis tanggal berlaku agar slip gaji lama
                                tidak berubah.
                            </CardDescription>
                        </div>
                        {abilities.edit_compensation && (
                            <Dialog open={compOpen} onOpenChange={setCompOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm" variant="outline">
                                        <Plus className="mr-1.5 size-4" />
                                        Penyesuaian Baru
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            Catat Penyesuaian Gaji
                                        </DialogTitle>
                                        <DialogDescription>
                                            Otomatis menutup periode lama dan
                                            mencatat jejak di audit log.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <form
                                        onSubmit={submitComp}
                                        className="grid gap-3"
                                    >
                                        <div className="grid gap-1.5">
                                            <Label>Berlaku Mulai</Label>
                                            <Input
                                                type="date"
                                                value={
                                                    compForm.data.effective_from
                                                }
                                                onChange={(e) =>
                                                    compForm.setData(
                                                        'effective_from',
                                                        e.target.value,
                                                    )
                                                }
                                                required
                                            />
                                        </div>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="grid gap-1.5">
                                                <Label>Gaji Pokok (Rp)</Label>
                                                <RupiahInput
                                                    value={
                                                        compForm.data
                                                            .base_salary
                                                    }
                                                    onValueChange={(v) =>
                                                        compForm.setData(
                                                            'base_salary',
                                                            v,
                                                        )
                                                    }
                                                    required
                                                />
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label>Tunjangan Tetap</Label>
                                                <RupiahInput
                                                    value={
                                                        compForm.data
                                                            .fixed_allowance
                                                    }
                                                    onValueChange={(v) =>
                                                        compForm.setData(
                                                            'fixed_allowance',
                                                            v,
                                                        )
                                                    }
                                                    required
                                                />
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label>Uang Makan/Hari</Label>
                                                <RupiahInput
                                                    value={
                                                        compForm.data
                                                            .daily_meal_allowance
                                                    }
                                                    onValueChange={(v) =>
                                                        compForm.setData(
                                                            'daily_meal_allowance',
                                                            v,
                                                        )
                                                    }
                                                    required
                                                />
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label>Transport/Hari</Label>
                                                <RupiahInput
                                                    value={
                                                        compForm.data
                                                            .daily_transport_allow
                                                    }
                                                    onValueChange={(v) =>
                                                        compForm.setData(
                                                            'daily_transport_allow',
                                                            v,
                                                        )
                                                    }
                                                    required
                                                />
                                            </div>
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>Catatan / Alasan</Label>
                                            <Input
                                                value={compForm.data.notes}
                                                onChange={(e) =>
                                                    compForm.setData(
                                                        'notes',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Contoh: Penyesuaian tahunan 2027"
                                            />
                                        </div>
                                        <DialogFooter className="mt-2">
                                            <Button
                                                type="submit"
                                                disabled={compForm.processing}
                                            >
                                                {compForm.processing && (
                                                    <Spinner />
                                                )}
                                                Simpan
                                            </Button>
                                        </DialogFooter>
                                    </form>
                                </DialogContent>
                            </Dialog>
                        )}
                    </CardHeader>
                    <CardContent className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="border-b text-left text-xs text-muted-foreground">
                                <tr>
                                    <th className="py-2 pr-4">Berlaku</th>
                                    <th className="py-2 pr-4">Gaji Pokok</th>
                                    <th className="py-2 pr-4">
                                        Tunjangan Tetap
                                    </th>
                                    <th className="py-2 pr-4">Makan / Hari</th>
                                    <th className="py-2 pr-4">
                                        Transport / Hari
                                    </th>
                                    <th className="py-2">Catatan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {compensations.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="py-6 text-center text-muted-foreground"
                                        >
                                            Belum ada data kompensasi.
                                        </td>
                                    </tr>
                                ) : (
                                    compensations.map((c) => (
                                        <tr key={c.id}>
                                            <td className="py-2.5 pr-4 whitespace-nowrap">
                                                {formatDateId(c.effective_from)}{' '}
                                                -{' '}
                                                {c.effective_to
                                                    ? formatDateId(
                                                          c.effective_to,
                                                      )
                                                    : 'Aktif'}
                                            </td>
                                            <td className="py-2.5 pr-4 font-medium tabular-nums">
                                                {formatRupiah(c.base_salary)}
                                            </td>
                                            <td className="py-2.5 pr-4 tabular-nums">
                                                {formatRupiah(
                                                    c.fixed_allowance,
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-4 tabular-nums">
                                                {formatRupiah(
                                                    c.daily_meal_allowance,
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-4 tabular-nums">
                                                {formatRupiah(
                                                    c.daily_transport_allow,
                                                )}
                                            </td>
                                            <td className="py-2.5 text-muted-foreground">
                                                {c.notes ?? '-'}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </CardContent>
                </Card>
            )}

            {/* Edit BPJS / NPWP / Bank Dialog */}
            <Dialog open={editOpen} onOpenChange={setEditOpen}>
                <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>
                            Ubah Detail BPJS, NPWP & Rekening Bank
                        </DialogTitle>
                        <DialogDescription>
                            Kosongkan kolom NPWP atau Nomor Rekening jika tidak
                            ingin mengganti nilai terenkripsi yang tersimpan.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitPayrollInfo} className="space-y-4">
                        <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
                            <div className="text-xs font-semibold text-muted-foreground uppercase">
                                Pajak & NPWP
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>Status PTKP</Label>
                                    <Select
                                        value={payrollForm.data.ptkp_status}
                                        onValueChange={(v) =>
                                            payrollForm.setData(
                                                'ptkp_status',
                                                v,
                                            )
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {ptkpOptions.map((p) => (
                                                <SelectItem key={p} value={p}>
                                                    {p}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Skema Pajak PPh 21</Label>
                                    <Select
                                        value={payrollForm.data.tax_method}
                                        onValueChange={(v) =>
                                            payrollForm.setData('tax_method', v)
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="gross">
                                                Gross (Potong Karyawan)
                                            </SelectItem>
                                            <SelectItem value="gross_up">
                                                Gross-Up (Tunjangan Pajak)
                                            </SelectItem>
                                            <SelectItem value="nett">
                                                Nett (Ditanggung Perusahaan)
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Jenis NPWP</Label>
                                    <Select
                                        value={payrollForm.data.npwp_type}
                                        onValueChange={(v) =>
                                            payrollForm.setData('npwp_type', v)
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {Object.entries(npwpTypeLabel).map(
                                                ([k, v]) => (
                                                    <SelectItem
                                                        key={k}
                                                        value={k}
                                                    >
                                                        {v}
                                                    </SelectItem>
                                                ),
                                            )}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="grid gap-1.5">
                                <Label>No. NPWP Baru (Opsional)</Label>
                                <Input
                                    value={payrollForm.data.npwp}
                                    onChange={(e) =>
                                        payrollForm.setData(
                                            'npwp',
                                            e.target.value,
                                        )
                                    }
                                    placeholder={
                                        employee.npwp_masked ??
                                        '15/16 digit NPWP'
                                    }
                                />
                            </div>
                        </div>

                        <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
                            <div className="text-xs font-semibold text-muted-foreground uppercase">
                                Rekening Bank
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>Nama Bank</Label>
                                    <Input
                                        value={payrollForm.data.bank_name}
                                        onChange={(e) =>
                                            payrollForm.setData(
                                                'bank_name',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="BCA / Mandiri / BRI"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Kantor Cabang</Label>
                                    <Input
                                        value={payrollForm.data.bank_branch}
                                        onChange={(e) =>
                                            payrollForm.setData(
                                                'bank_branch',
                                                e.target.value,
                                            )
                                        }
                                        placeholder="KCP Sudirman"
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>Nama Pemilik Rekening</Label>
                                    <Input
                                        value={
                                            payrollForm.data.bank_account_holder
                                        }
                                        onChange={(e) =>
                                            payrollForm.setData(
                                                'bank_account_holder',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>No. Rekening Baru (Opsional)</Label>
                                    <Input
                                        value={
                                            payrollForm.data.bank_account_number
                                        }
                                        onChange={(e) =>
                                            payrollForm.setData(
                                                'bank_account_number',
                                                e.target.value,
                                            )
                                        }
                                        placeholder={
                                            employee.bank_account_masked ??
                                            'Nomor rekening'
                                        }
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
                            <div className="flex items-center justify-between">
                                <div className="text-xs font-semibold text-muted-foreground uppercase">
                                    BPJS Kesehatan
                                </div>
                                <label className="flex items-center gap-2 text-xs">
                                    <Checkbox
                                        checked={
                                            payrollForm.data.bpjs_kes_active
                                        }
                                        onCheckedChange={(v) =>
                                            payrollForm.setData(
                                                'bpjs_kes_active',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    Aktif
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>No. BPJS Kesehatan</Label>
                                    <Input
                                        value={payrollForm.data.bpjs_kes_number}
                                        onChange={(e) =>
                                            payrollForm.setData(
                                                'bpjs_kes_number',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Jumlah Tanggungan</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={10}
                                        value={
                                            payrollForm.data
                                                .bpjs_kes_family_count
                                        }
                                        onChange={(e) =>
                                            payrollForm.setData(
                                                'bpjs_kes_family_count',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Faskes Tingkat 1</Label>
                                <Input
                                    value={payrollForm.data.bpjs_kes_faskes}
                                    onChange={(e) =>
                                        payrollForm.setData(
                                            'bpjs_kes_faskes',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Klinik / Puskesmas"
                                />
                            </div>
                        </div>

                        <div className="space-y-3 rounded-xl border bg-muted/20 p-3">
                            <div className="flex items-center justify-between">
                                <div className="text-xs font-semibold text-muted-foreground uppercase">
                                    BPJS Ketenagakerjaan
                                </div>
                                <label className="flex items-center gap-2 text-xs">
                                    <Checkbox
                                        checked={
                                            payrollForm.data.bpjs_tk_active
                                        }
                                        onCheckedChange={(v) =>
                                            payrollForm.setData(
                                                'bpjs_tk_active',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    Aktif
                                </label>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>No. KPJ / Peserta</Label>
                                    <Input
                                        value={payrollForm.data.bpjs_tk_number}
                                        onChange={(e) =>
                                            payrollForm.setData(
                                                'bpjs_tk_number',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>NPP Perusahaan</Label>
                                    <Input
                                        value={payrollForm.data.bpjs_tk_npp}
                                        onChange={(e) =>
                                            payrollForm.setData(
                                                'bpjs_tk_npp',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-4 pt-1 text-xs">
                                <label className="flex items-center gap-1.5">
                                    <Checkbox
                                        checked={
                                            payrollForm.data.bpjs_tk_jht_active
                                        }
                                        onCheckedChange={(v) =>
                                            payrollForm.setData(
                                                'bpjs_tk_jht_active',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    JHT
                                </label>
                                <label className="flex items-center gap-1.5">
                                    <Checkbox
                                        checked={
                                            payrollForm.data.bpjs_tk_jp_active
                                        }
                                        onCheckedChange={(v) =>
                                            payrollForm.setData(
                                                'bpjs_tk_jp_active',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    JP
                                </label>
                                <label className="flex items-center gap-1.5">
                                    <Checkbox
                                        checked={
                                            payrollForm.data.bpjs_tk_jkk_active
                                        }
                                        onCheckedChange={(v) =>
                                            payrollForm.setData(
                                                'bpjs_tk_jkk_active',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    JKK
                                </label>
                                <label className="flex items-center gap-1.5">
                                    <Checkbox
                                        checked={
                                            payrollForm.data.bpjs_tk_jkm_active
                                        }
                                        onCheckedChange={(v) =>
                                            payrollForm.setData(
                                                'bpjs_tk_jkm_active',
                                                Boolean(v),
                                            )
                                        }
                                    />
                                    JKM
                                </label>
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEditOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={payrollForm.processing}
                            >
                                {payrollForm.processing && <Spinner />}
                                Simpan Perubahan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
