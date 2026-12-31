import { router, useForm } from '@inertiajs/react';
import {
    Baby,
    CalendarDays,
    Eye,
    Flower2,
    Heart,
    type LucideIcon,
    MoonStar,
    Palmtree,
    Paperclip,
    Send,
    Stethoscope,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ApprovalStepper } from '@/components/approval-stepper';
import {
    AttachmentPreviewDialog,
    type AttachmentPreviewTarget,
} from '@/components/attachment-preview-dialog';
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

function getLeaveTypeVisual(
    code: string | undefined,
    name: string,
): { icon: LucideIcon; colorClass: string } {
    const key = `${code ?? ''} ${name}`.toLowerCase();
    if (key.includes('annual') || key.includes('tahunan')) {
        return {
            icon: Palmtree,
            colorClass: 'text-teal-600 dark:text-teal-400',
        };
    }
    if (
        key.includes('marriage') ||
        key.includes('wedding') ||
        key.includes('menikah') ||
        key.includes('nikah')
    ) {
        return { icon: Heart, colorClass: 'text-rose-500 dark:text-rose-400' };
    }
    if (
        key.includes('maternity') ||
        key.includes('paternity') ||
        key.includes('melahirkan') ||
        key.includes('persalinan')
    ) {
        return { icon: Baby, colorClass: 'text-sky-600 dark:text-sky-400' };
    }
    if (
        key.includes('bereavement') ||
        key.includes('duka') ||
        key.includes('meninggal')
    ) {
        return {
            icon: Flower2,
            colorClass: 'text-slate-500 dark:text-slate-400',
        };
    }
    if (key.includes('sick') || key.includes('sakit')) {
        return {
            icon: Stethoscope,
            colorClass: 'text-amber-600 dark:text-amber-400',
        };
    }
    if (
        key.includes('hajj') ||
        key.includes('umrah') ||
        key.includes('haji') ||
        key.includes('ibadah')
    ) {
        return {
            icon: MoonStar,
            colorClass: 'text-emerald-600 dark:text-emerald-400',
        };
    }
    return { icon: CalendarDays, colorClass: 'text-primary' };
}

export function LeavePanel({
    employeeProfile,
    leaveBalances,
    leaveTypes,
    delegateOptions,
    holidayDates,
    myRequests,
}: {
    employeeProfile: EmployeeProfile | null;
    leaveBalances: LeaveBalanceRow[];
    leaveTypes: LeaveTypeOption[];
    delegateOptions: DelegateOption[];
    holidayDates: string[];
    myRequests: LeaveRequestRow[];
}) {
    const defaultTypeId = leaveTypes[0] ? String(leaveTypes[0].id) : '';
    const [cancelTargetId, setCancelTargetId] = useState<number | null>(null);
    const [cancelling, setCancelling] = useState(false);
    const [preview, setPreview] = useState<AttachmentPreviewTarget | null>(
        null,
    );
    const [statusFilter, setStatusFilter] = useState('all');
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

    const estimatedWorkDays = useMemo(() => {
        if (!form.data.start_date || !form.data.end_date) {
            return null;
        }
        if (form.data.end_date < form.data.start_date) {
            return 0;
        }
        const workDays = new Set(
            employeeProfile?.schedule?.work_days ?? [1, 2, 3, 4, 5],
        );
        const holidays = new Set(holidayDates);
        const cursor = new Date(`${form.data.start_date}T00:00:00`);
        const end = new Date(`${form.data.end_date}T00:00:00`);
        let count = 0;
        let guard = 0;
        while (cursor <= end && guard < 180) {
            const isoDay = cursor.getDay() === 0 ? 7 : cursor.getDay();
            const y = cursor.getFullYear();
            const m = String(cursor.getMonth() + 1).padStart(2, '0');
            const d = String(cursor.getDate()).padStart(2, '0');
            const key = `${y}-${m}-${d}`;
            if (workDays.has(isoDay) && !holidays.has(key)) {
                count++;
            }
            cursor.setDate(cursor.getDate() + 1);
            guard++;
        }
        return count;
    }, [
        form.data.start_date,
        form.data.end_date,
        employeeProfile?.schedule?.work_days,
        holidayDates,
    ]);

    const filteredRequests = useMemo(
        () =>
            statusFilter === 'all'
                ? myRequests
                : myRequests.filter((lr) => lr.status === statusFilter),
        [myRequests, statusFilter],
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

    const balanceGridClass =
        leaveBalances.length <= 1
            ? 'grid-cols-1'
            : leaveBalances.length === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : leaveBalances.length === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-2 lg:grid-cols-4';

    return (
        <div className="space-y-5">
            {/* Compact Leave Balance Cards */}
            {leaveBalances.length > 0 && (
                <div className={`grid gap-2.5 ${balanceGridClass}`}>
                    {leaveBalances.map((bal) => {
                        const totalQuota = bal.quota_days + bal.carry_over;
                        const pct =
                            totalQuota > 0
                                ? Math.min(
                                      100,
                                      Math.round(
                                          (bal.used_days / totalQuota) * 100,
                                      ),
                                  )
                                : 0;
                        const matchedType = leaveTypes.find(
                            (lt) => lt.name === bal.leave_type,
                        );
                        const isSelected =
                            matchedType !== undefined &&
                            form.data.leave_type_id === String(matchedType.id);
                        const { icon: LeaveIcon, colorClass } =
                            getLeaveTypeVisual(
                                matchedType?.code,
                                bal.leave_type,
                            );
                        return (
                            <button
                                key={`${bal.leave_type}-${bal.year}`}
                                type="button"
                                onClick={() => {
                                    if (matchedType) {
                                        form.setData(
                                            'leave_type_id',
                                            String(matchedType.id),
                                        );
                                    }
                                }}
                                className={`flex flex-col gap-1.5 rounded-xl border bg-card px-3.5 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-accent/40 ${
                                    isSelected
                                        ? 'border-primary/60 bg-primary/5 ring-1 ring-primary/40'
                                        : ''
                                }`}
                            >
                                <div className="flex w-full items-center justify-between gap-2">
                                    <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
                                        <LeaveIcon
                                            className={`size-3.5 shrink-0 ${colorClass}`}
                                        />
                                        <span className="truncate">
                                            {bal.leave_type}
                                        </span>
                                    </span>
                                    <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                                        {bal.year}
                                    </span>
                                </div>
                                <div className="flex w-full items-baseline justify-between gap-2">
                                    <span className="text-lg font-semibold tabular-nums">
                                        {bal.remaining_days} hari
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">
                                        sisa
                                    </span>
                                </div>
                                <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                        className={`h-full rounded-full transition-all ${
                                            pct >= 100
                                                ? 'bg-destructive'
                                                : pct >= 80
                                                  ? 'bg-amber-500'
                                                  : 'bg-primary'
                                        }`}
                                        style={{ width: `${pct}%` }}
                                    />
                                </div>
                                <div className="truncate text-[10px] text-muted-foreground tabular-nums">
                                    Kuota {bal.quota_days}
                                    {bal.carry_over > 0
                                        ? ` (+${bal.carry_over})`
                                        : ''}{' '}
                                    · Terpakai {bal.used_days}
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}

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

                            {estimatedWorkDays !== null && (
                                <div className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                                    Estimasi:{' '}
                                    <span className="font-semibold text-foreground">
                                        {estimatedWorkDays} hari kerja
                                    </span>{' '}
                                    (tidak termasuk akhir pekan/hari libur)
                                    {selectedType?.deducts_annual
                                        ? ' · Memotong cuti tahunan'
                                        : ''}
                                </div>
                            )}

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
                    <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <CardTitle className="text-base">
                                Riwayat Pengajuan Cuti & Izin
                            </CardTitle>
                            <CardDescription>
                                Alur persetujuan 2 tahap (Atasan → HR)
                            </CardDescription>
                        </div>
                        <Select
                            value={statusFilter}
                            onValueChange={setStatusFilter}
                        >
                            <SelectTrigger className="h-8 w-40 text-xs">
                                <SelectValue placeholder="Semua Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Status
                                </SelectItem>
                                <SelectItem value="pending_manager">
                                    Menunggu Atasan
                                </SelectItem>
                                <SelectItem value="pending_hr">
                                    Menunggu HR
                                </SelectItem>
                                <SelectItem value="approved">
                                    Disetujui
                                </SelectItem>
                                <SelectItem value="rejected">
                                    Ditolak
                                </SelectItem>
                                <SelectItem value="cancelled">
                                    Dibatalkan
                                </SelectItem>
                            </SelectContent>
                        </Select>
                    </CardHeader>
                    <CardContent>
                        {filteredRequests.length === 0 ? (
                            <p className="py-8 text-center text-sm text-muted-foreground">
                                {myRequests.length === 0
                                    ? 'Belum ada pengajuan cuti/izin.'
                                    : 'Tidak ada pengajuan dengan status ini.'}
                            </p>
                        ) : (
                            <div className="divide-y">
                                {filteredRequests.map((lr) => (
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
                                            {lr.attachment_url &&
                                                (lr.attachment_inline_url ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setPreview({
                                                                title: `Lampiran Cuti — ${lr.leave_type_name}`,
                                                                url: lr.attachment_inline_url!,
                                                                downloadUrl:
                                                                    lr.attachment_url,
                                                                mime: lr.attachment_mime,
                                                                name: lr.attachment_name,
                                                            })
                                                        }
                                                        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                                    >
                                                        <Eye className="size-3" />
                                                        Lihat Lampiran
                                                    </button>
                                                ) : (
                                                    <a
                                                        href={lr.attachment_url}
                                                        className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                                                    >
                                                        <Paperclip className="size-3" />
                                                        {lr.attachment_name ??
                                                            'Unduh Lampiran'}
                                                    </a>
                                                ))}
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

            <AttachmentPreviewDialog
                preview={preview}
                onClose={() => setPreview(null)}
            />
        </div>
    );
}
