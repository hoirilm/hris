import { router, useForm } from '@inertiajs/react';
import { CalendarDays, Paperclip, Send, X } from 'lucide-react';
import { useState } from 'react';
import { ApprovalStepper } from '@/components/approval-stepper';
import { ConfirmDialog } from '@/components/confirm-dialog';
import InputError from '@/components/input-error';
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
import { approvalStatusLabel, formatDateId } from '@/lib/format';
import type {
    DelegateOption,
    EmployeeProfile,
    LeaveBalanceRow,
    LeaveRequestRow,
    LeaveTypeOption,
} from './types';

function approvalVariant(
    status: string,
): 'success' | 'warning' | 'destructive' | 'outline' | 'secondary' {
    switch (status) {
        case 'approved':
            return 'success';
        case 'pending_manager':
        case 'pending_hr':
            return 'warning';
        case 'rejected':
            return 'destructive';
        case 'cancelled':
            return 'outline';
        default:
            return 'secondary';
    }
}

export function LeavePanel({
    employeeProfile,
    leaveBalances,
    leaveTypes,
    delegateOptions,
    myRequests,
}: {
    employeeProfile: EmployeeProfile | null;
    leaveBalances: LeaveBalanceRow[];
    leaveTypes: LeaveTypeOption[];
    delegateOptions: DelegateOption[];
    myRequests: LeaveRequestRow[];
}) {
    const defaultTypeId = leaveTypes[0] ? String(leaveTypes[0].id) : '';
    const [cancelTargetId, setCancelTargetId] = useState<number | null>(null);
    const [cancelling, setCancelling] = useState(false);
    const form = useForm<{
        leave_type_id: string;
        start_date: string;
        end_date: string;
        delegate_employee_id: string;
        reason: string;
        attachment: File | null;
    }>({
        leave_type_id: defaultTypeId,
        start_date: '',
        end_date: '',
        delegate_employee_id: 'none',
        reason: '',
        attachment: null,
    });

    if (!employeeProfile) {
        return (
            <Alert>
                <AlertDescription>
                    Akun ini belum terhubung ke profil karyawan sehingga tidak
                    memiliki pengajuan cuti pribadi.
                </AlertDescription>
            </Alert>
        );
    }

    const selectedType = leaveTypes.find(
        (lt) => String(lt.id) === form.data.leave_type_id,
    );

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            ...data,
            delegate_employee_id:
                data.delegate_employee_id === 'none'
                    ? ''
                    : data.delegate_employee_id,
        }));
        form.post('/kehadiran/cuti', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                form.reset('start_date', 'end_date', 'reason', 'attachment');
                form.setData('delegate_employee_id', 'none');
            },
        });
    };

    const confirmCancel = () => {
        if (cancelTargetId === null) return;
        setCancelling(true);
        router.post(
            `/kehadiran/cuti/${cancelTargetId}/batal`,
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setCancelling(false);
                    setCancelTargetId(null);
                },
            },
        );
    };

    return (
        <div className="space-y-5">
            {/* Leave Balance Summary */}
            {leaveBalances.map((bal) => (
                <Card key={`${bal.leave_type}-${bal.year}`}>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
                        <div className="flex items-center gap-3">
                            <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <CalendarDays className="size-5" />
                            </div>
                            <div>
                                <div className="text-sm font-semibold">
                                    {bal.leave_type} ({bal.year})
                                </div>
                                <div className="text-xs text-muted-foreground">
                                    Kuota {bal.quota_days} hari · Carry-over{' '}
                                    {bal.carry_over} hari · Terpakai{' '}
                                    {bal.used_days} hari
                                </div>
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-2xl font-semibold tabular-nums">
                                {bal.remaining_days} hari
                            </div>
                            <div className="text-xs text-muted-foreground">
                                Sisa tersedia
                            </div>
                        </div>
                    </CardContent>
                </Card>
            ))}

            <div className="grid gap-5 lg:grid-cols-5">
                {/* Form */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="text-base">
                            Ajukan Cuti / Izin
                        </CardTitle>
                        <CardDescription>
                            Akhir pekan & hari libur otomatis tidak memotong
                            kuota cuti.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={submit} className="space-y-3.5">
                            <div className="grid gap-1.5">
                                <Label>Jenis Cuti / Izin *</Label>
                                <Select
                                    value={form.data.leave_type_id}
                                    onValueChange={(v) =>
                                        form.setData('leave_type_id', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih jenis cuti" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {leaveTypes.map((lt) => (
                                            <SelectItem
                                                key={lt.id}
                                                value={String(lt.id)}
                                            >
                                                {lt.name}{' '}
                                                {!lt.is_paid ? '(Unpaid)' : ''}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError
                                    message={form.errors.leave_type_id}
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="leave-start">Mulai *</Label>
                                    <Input
                                        id="leave-start"
                                        type="date"
                                        value={form.data.start_date}
                                        onChange={(e) => {
                                            form.setData(
                                                'start_date',
                                                e.target.value,
                                            );
                                            if (
                                                !form.data.end_date ||
                                                form.data.end_date <
                                                    e.target.value
                                            ) {
                                                form.setData(
                                                    'end_date',
                                                    e.target.value,
                                                );
                                            }
                                        }}
                                        required
                                    />
                                    <InputError
                                        message={form.errors.start_date}
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="leave-end">Sampai *</Label>
                                    <Input
                                        id="leave-end"
                                        type="date"
                                        value={form.data.end_date}
                                        min={form.data.start_date || undefined}
                                        onChange={(e) =>
                                            form.setData(
                                                'end_date',
                                                e.target.value,
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={form.errors.end_date}
                                    />
                                </div>
                            </div>

                            <div className="grid gap-1.5">
                                <Label>Delegasi Pekerjaan (Opsional)</Label>
                                <Select
                                    value={form.data.delegate_employee_id}
                                    onValueChange={(v) =>
                                        form.setData('delegate_employee_id', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih rekan pengganti" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            Tidak ada delegasi
                                        </SelectItem>
                                        {delegateOptions.map((d) => (
                                            <SelectItem
                                                key={d.id}
                                                value={String(d.id)}
                                            >
                                                {d.full_name} ({d.nip})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="leave-reason">Alasan *</Label>
                                <Input
                                    id="leave-reason"
                                    value={form.data.reason}
                                    onChange={(e) =>
                                        form.setData('reason', e.target.value)
                                    }
                                    placeholder="Keperluan cuti / keterangan sakit"
                                    required
                                />
                                <InputError message={form.errors.reason} />
                            </div>

                            <div className="grid gap-1.5">
                                <Label htmlFor="leave-attachment">
                                    Lampiran{' '}
                                    {selectedType?.requires_attachment ? (
                                        <span className="text-destructive">
                                            * (Wajib)
                                        </span>
                                    ) : (
                                        <span className="text-xs font-normal text-muted-foreground">
                                            (Opsional)
                                        </span>
                                    )}
                                </Label>
                                <Input
                                    id="leave-attachment"
                                    type="file"
                                    accept=".pdf,image/jpeg,image/png,image/webp"
                                    onChange={(e) =>
                                        form.setData(
                                            'attachment',
                                            e.target.files?.[0] ?? null,
                                        )
                                    }
                                />
                                <InputError message={form.errors.attachment} />
                            </div>

                            <Button
                                type="submit"
                                className="w-full"
                                disabled={form.processing}
                            >
                                {form.processing ? (
                                    <Spinner />
                                ) : (
                                    <Send className="mr-1.5 size-4" />
                                )}
                                Kirim Pengajuan
                            </Button>
                        </form>
                    </CardContent>
                </Card>

                {/* History */}
                <Card className="lg:col-span-3">
                    <CardHeader>
                        <CardTitle className="text-base">
                            Riwayat Pengajuan Cuti & Izin
                        </CardTitle>
                        <CardDescription>
                            Alur persetujuan 2 tahap (Atasan → HR)
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {myRequests.length === 0 ? (
                            <p className="py-8 text-center text-sm text-muted-foreground">
                                Belum ada pengajuan cuti/izin.
                            </p>
                        ) : (
                            <div className="divide-y">
                                {myRequests.map((lr) => (
                                    <div
                                        key={lr.id}
                                        className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                                    >
                                        <div className="space-y-0.5 text-sm">
                                            <div className="flex flex-wrap items-center gap-2 font-medium">
                                                {lr.leave_type_name}
                                                <Badge variant="outline">
                                                    {lr.days_count} hari
                                                </Badge>
                                                <Badge
                                                    variant={approvalVariant(
                                                        lr.status,
                                                    )}
                                                >
                                                    {approvalStatusLabel[
                                                        lr.status
                                                    ] ?? lr.status}
                                                </Badge>
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {formatDateId(lr.start_date)} –{' '}
                                                {formatDateId(lr.end_date)}
                                                {lr.delegate_name
                                                    ? ` · Delegasi: ${lr.delegate_name}`
                                                    : ''}
                                            </div>
                                            <div className="text-xs">
                                                {lr.reason}
                                            </div>
                                            {lr.decision_note && (
                                                <div className="text-xs text-muted-foreground italic">
                                                    Catatan: {lr.decision_note}
                                                </div>
                                            )}
                                            {lr.attachment_public_id && (
                                                <a
                                                    href={`/lampiran/${lr.attachment_public_id}`}
                                                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                                                >
                                                    <Paperclip className="size-3" />
                                                    {lr.attachment_name ??
                                                        'Unduh Lampiran'}
                                                </a>
                                            )}
                                            <ApprovalStepper
                                                status={lr.status}
                                                managerName={
                                                    lr.manager_approver_name
                                                }
                                                expectedManagerName={
                                                    lr.expected_manager_name
                                                }
                                                hrName={lr.hr_approver_name}
                                            />
                                        </div>
                                        {[
                                            'pending_manager',
                                            'pending_hr',
                                        ].includes(lr.status) && (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                className="shrink-0 text-destructive hover:text-destructive"
                                                onClick={() =>
                                                    setCancelTargetId(lr.id)
                                                }
                                            >
                                                <X className="mr-1 size-3.5" />
                                                Batalkan
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <ConfirmDialog
                open={cancelTargetId !== null}
                onOpenChange={(open) => !open && setCancelTargetId(null)}
                title="Batalkan Pengajuan Cuti?"
                description="Pengajuan yang dibatalkan tidak akan diproses lagi oleh atasan maupun HR."
                confirmLabel="Ya, Batalkan"
                loading={cancelling}
                onConfirm={confirmCancel}
            />
        </div>
    );
}
