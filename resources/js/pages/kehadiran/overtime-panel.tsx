import { router, useForm } from '@inertiajs/react';
import { Clock4, Eye, Paperclip, Send, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ApprovalStepper } from '@/components/approval-stepper';
import {
    AttachmentPreviewDialog,
    type AttachmentPreviewTarget,
} from '@/components/attachment-preview-dialog';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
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
import { Spinner } from '@/components/ui/spinner';
import { approvalStatusLabel, formatDateId, formatMinutes } from '@/lib/format';
import type { EmployeeProfile, OvertimeRequestRow } from './types';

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

export function OvertimePanel({
    employeeProfile,
    today,
    myRequests,
}: {
    employeeProfile: EmployeeProfile | null;
    today: string;
    myRequests: OvertimeRequestRow[];
}) {
    const [cancelTargetId, setCancelTargetId] = useState<number | null>(null);
    const [cancelling, setCancelling] = useState(false);
    const [preview, setPreview] = useState<AttachmentPreviewTarget | null>(
        null,
    );
    const [statusFilter, setStatusFilter] = useState('all');
    const form = useForm<{
        work_date: string;
        start_time: string;
        end_time: string;
        reason: string;
        attachment: File | null;
    }>({
        work_date: today,
        start_time: '18:00',
        end_time: '20:00',
        reason: '',
        attachment: null,
    });

    const { previewMinutes, isOvernight } = useMemo(() => {
        const [sh, sm] = form.data.start_time.split(':').map(Number);
        const [eh, em] = form.data.end_time.split(':').map(Number);
        if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) {
            return { previewMinutes: 0, isOvernight: false };
        }
        const startMin = sh * 60 + sm;
        const endMin = eh * 60 + em;
        if (endMin === startMin) {
            return { previewMinutes: 0, isOvernight: false };
        }
        const overnight = endMin < startMin;
        return {
            previewMinutes: overnight
                ? endMin + 1440 - startMin
                : endMin - startMin,
            isOvernight: overnight,
        };
    }, [form.data.start_time, form.data.end_time]);

    const filteredRequests = useMemo(
        () =>
            statusFilter === 'all'
                ? myRequests
                : myRequests.filter((ot) => ot.status === statusFilter),
        [myRequests, statusFilter],
    );

    if (!employeeProfile) {
        return (
            <Alert>
                <AlertDescription>
                    Akun ini belum terhubung ke profil karyawan sehingga tidak
                    memiliki pengajuan lembur pribadi.
                </AlertDescription>
            </Alert>
        );
    }

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/kehadiran/lembur', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => form.reset('reason', 'attachment'),
        });
    };

    const confirmCancel = () => {
        if (cancelTargetId === null) return;
        setCancelling(true);
        router.post(
            `/kehadiran/lembur/${cancelTargetId}/batal`,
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
        <div className="grid gap-5 lg:grid-cols-5">
            <Card className="lg:col-span-2">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Clock4 className="size-4" />
                        Ajukan Lembur
                    </CardTitle>
                    <CardDescription>
                        Lembur yang disetujui otomatis masuk perhitungan payroll
                        periode berjalan.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={submit} className="space-y-3.5">
                        <div className="grid gap-1.5">
                            <Label htmlFor="ot-date">Tanggal *</Label>
                            <Input
                                id="ot-date"
                                type="date"
                                value={form.data.work_date}
                                onChange={(e) =>
                                    form.setData('work_date', e.target.value)
                                }
                                required
                            />
                            <InputError message={form.errors.work_date} />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="ot-start">Jam Mulai *</Label>
                                <Input
                                    id="ot-start"
                                    type="time"
                                    value={form.data.start_time}
                                    onChange={(e) =>
                                        form.setData(
                                            'start_time',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError message={form.errors.start_time} />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="ot-end">Jam Selesai *</Label>
                                <Input
                                    id="ot-end"
                                    type="time"
                                    value={form.data.end_time}
                                    onChange={(e) =>
                                        form.setData('end_time', e.target.value)
                                    }
                                    required
                                />
                                <InputError message={form.errors.end_time} />
                            </div>
                        </div>

                        <div className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                            Estimasi durasi:{' '}
                            <span className="font-semibold text-foreground">
                                {previewMinutes > 0 && previewMinutes <= 720
                                    ? formatMinutes(previewMinutes)
                                    : previewMinutes > 720
                                      ? `${formatMinutes(previewMinutes)} (melebihi maks. 12 jam)`
                                      : 'Jam tidak valid'}
                            </span>
                            {isOvernight && previewMinutes <= 720 && (
                                <span className="ml-1.5 text-primary">
                                    (lintas tengah malam)
                                </span>
                            )}
                        </div>

                        <div className="grid gap-1.5">
                            <Label htmlFor="ot-reason">
                                Pekerjaan / Alasan *
                            </Label>
                            <Input
                                id="ot-reason"
                                value={form.data.reason}
                                onChange={(e) =>
                                    form.setData('reason', e.target.value)
                                }
                                placeholder="Mis. Closing laporan bulanan / deployment rilis"
                                required
                            />
                            <InputError message={form.errors.reason} />
                        </div>

                        <div className="grid gap-1.5">
                            <Label htmlFor="ot-attachment">
                                Bukti Kerja / Pendukung{' '}
                                <span className="text-xs font-normal text-muted-foreground">
                                    (Opsional · PDF/JPG/PNG/WEBP, maks. 4 MB)
                                </span>
                            </Label>
                            <Input
                                id="ot-attachment"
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
                            disabled={
                                form.processing ||
                                previewMinutes <= 0 ||
                                previewMinutes > 720
                            }
                        >
                            {form.processing ? (
                                <Spinner />
                            ) : (
                                <Send className="mr-1.5 size-4" />
                            )}
                            Kirim Pengajuan Lembur
                        </Button>
                    </form>
                </CardContent>
            </Card>

            <Card className="lg:col-span-3">
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle className="text-base">
                            Riwayat Pengajuan Lembur
                        </CardTitle>
                        <CardDescription>
                            Status persetujuan atasan & HR
                        </CardDescription>
                    </div>
                    <Select
                        value={statusFilter}
                        onValueChange={setStatusFilter}
                    >
                        <SelectTrigger
                            aria-label="Filter status pengajuan lembur"
                            className="h-8 w-40 text-xs"
                        >
                            <SelectValue placeholder="Semua Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Status</SelectItem>
                            <SelectItem value="pending_manager">
                                Menunggu Atasan
                            </SelectItem>
                            <SelectItem value="pending_hr">
                                Menunggu HR
                            </SelectItem>
                            <SelectItem value="approved">Disetujui</SelectItem>
                            <SelectItem value="rejected">Ditolak</SelectItem>
                            <SelectItem value="cancelled">
                                Dibatalkan
                            </SelectItem>
                        </SelectContent>
                    </Select>
                </CardHeader>
                <CardContent>
                    {filteredRequests.length === 0 ? (
                        <EmptyState
                            icon={Clock4}
                            title={
                                myRequests.length === 0
                                    ? 'Belum ada pengajuan lembur'
                                    : 'Tidak ada pengajuan dengan status ini'
                            }
                            description={
                                myRequests.length === 0
                                    ? 'Ajukan lembur menggunakan formulir di samping.'
                                    : 'Ubah filter status untuk melihat riwayat lainnya.'
                            }
                        />
                    ) : (
                        <div className="divide-y">
                            {filteredRequests.map((ot) => (
                                <div
                                    key={ot.id}
                                    className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                                >
                                    <div className="space-y-0.5 text-sm">
                                        <div className="flex flex-wrap items-center gap-2 font-medium">
                                            {formatDateId(ot.work_date)}
                                            <span className="font-mono text-xs text-muted-foreground">
                                                {ot.start_time}–{ot.end_time}
                                            </span>
                                            <Badge variant="outline">
                                                {formatMinutes(
                                                    ot.duration_minutes,
                                                )}
                                            </Badge>
                                            {ot.approved_minutes !== null &&
                                                ot.approved_minutes !==
                                                    ot.duration_minutes && (
                                                    <Badge variant="info">
                                                        Disetujui:{' '}
                                                        {formatMinutes(
                                                            ot.approved_minutes,
                                                        )}
                                                    </Badge>
                                                )}
                                            <Badge
                                                variant={approvalVariant(
                                                    ot.status,
                                                )}
                                            >
                                                {approvalStatusLabel[
                                                    ot.status
                                                ] ?? ot.status}
                                            </Badge>
                                        </div>
                                        <div className="text-xs">
                                            {ot.reason}
                                        </div>
                                        {ot.attachment_url &&
                                            (ot.attachment_inline_url ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setPreview({
                                                            title: `Bukti Lembur — ${formatDateId(ot.work_date)}`,
                                                            url: ot.attachment_inline_url!,
                                                            downloadUrl:
                                                                ot.attachment_url,
                                                            mime: ot.attachment_mime,
                                                            name: ot.attachment_name,
                                                        })
                                                    }
                                                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                                >
                                                    <Eye className="size-3" />
                                                    Lihat Bukti Lembur
                                                </button>
                                            ) : (
                                                <a
                                                    href={ot.attachment_url}
                                                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                                                >
                                                    <Paperclip className="size-3" />
                                                    {ot.attachment_name ??
                                                        'Unduh Bukti Lembur'}
                                                </a>
                                            ))}
                                        {ot.decision_note && (
                                            <div className="text-xs text-muted-foreground italic">
                                                Catatan: {ot.decision_note}
                                            </div>
                                        )}
                                        <ApprovalStepper
                                            status={ot.status}
                                            managerName={
                                                ot.manager_approver_name
                                            }
                                            expectedManagerName={
                                                ot.expected_manager_name
                                            }
                                            hrName={ot.hr_approver_name}
                                        />
                                    </div>
                                    {['pending_manager', 'pending_hr'].includes(
                                        ot.status,
                                    ) && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            className="shrink-0 text-destructive hover:text-destructive"
                                            onClick={() =>
                                                setCancelTargetId(ot.id)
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

            <ConfirmDialog
                open={cancelTargetId !== null}
                onOpenChange={(open) => !open && setCancelTargetId(null)}
                title="Batalkan Pengajuan Lembur?"
                description="Pengajuan lembur yang dibatalkan tidak akan masuk ke perhitungan payroll."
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
