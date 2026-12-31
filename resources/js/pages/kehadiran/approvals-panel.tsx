import { useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Camera,
    Check,
    CheckCircle2,
    Clock,
    Eye,
    Paperclip,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApprovalStepper } from '@/components/approval-stepper';
import {
    AttachmentPreviewDialog,
    type AttachmentPreviewTarget,
} from '@/components/attachment-preview-dialog';
import InputError from '@/components/input-error';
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
import { Spinner } from '@/components/ui/spinner';
import { approvalStatusLabel, formatDateId, formatMinutes } from '@/lib/format';
import type {
    LeaveRequestRow,
    OvertimeAttendanceCheck,
    OvertimeRequestRow,
} from './types';

type DecisionTarget = {
    kind: 'leave' | 'overtime' | 'bulk_leave' | 'bulk_overtime';
    id?: number;
    ids?: number[];
    decision: 'approve' | 'reject';
    label: string;
    requestedMinutes?: number;
    suggestedMinutes?: number | null;
};

const checkBadgeVariant = (
    status: OvertimeAttendanceCheck['status'],
): 'success' | 'warning' | 'destructive' | 'outline' => {
    switch (status) {
        case 'match':
            return 'success';
        case 'partial':
            return 'warning';
        case 'mismatch':
        case 'missing':
        case 'review':
            return 'destructive';
        default:
            return 'outline';
    }
};

const sourceLabel = (source: string | null) => {
    if (!source) return null;
    if (source === 'fingerprint') return 'Fingerprint';
    if (source === 'manual') return 'Manual HR';
    return 'GPS Mobile';
};

export function ApprovalsPanel({
    pendingLeaves,
    pendingOvertimes,
}: {
    pendingLeaves: LeaveRequestRow[];
    pendingOvertimes: OvertimeRequestRow[];
}) {
    const [target, setTarget] = useState<DecisionTarget | null>(null);
    const [preview, setPreview] = useState<AttachmentPreviewTarget | null>(
        null,
    );
    const [selectedLeaveIds, setSelectedLeaveIds] = useState<number[]>([]);
    const [selectedOtIds, setSelectedOtIds] = useState<number[]>([]);

    useEffect(() => {
        const validLeaves = new Set(pendingLeaves.map((l) => l.id));
        setSelectedLeaveIds((prev) => prev.filter((id) => validLeaves.has(id)));
    }, [pendingLeaves]);

    useEffect(() => {
        const validOts = new Set(pendingOvertimes.map((o) => o.id));
        setSelectedOtIds((prev) => prev.filter((id) => validOts.has(id)));
    }, [pendingOvertimes]);

    const form = useForm({
        decision: 'approve' as 'approve' | 'reject',
        decision_note: '',
        approved_minutes: '',
    });

    const openDecision = (next: DecisionTarget) => {
        setTarget(next);
        const defaultMinutes =
            next.kind === 'overtime' && next.decision === 'approve'
                ? String(next.requestedMinutes ?? '')
                : '';
        form.setData({
            decision: next.decision,
            decision_note: '',
            approved_minutes: defaultMinutes,
        });
        form.clearErrors();
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!target) return;

        if (target.kind === 'bulk_leave' || target.kind === 'bulk_overtime') {
            const url =
                target.kind === 'bulk_leave'
                    ? '/kehadiran/bulk-cuti'
                    : '/kehadiran/bulk-lembur';
            form.transform((d) => ({
                ids: target.ids ?? [],
                decision: d.decision,
                decision_note: d.decision_note,
            }));
            form.post(url, {
                preserveScroll: true,
                onSuccess: () => {
                    if (target.kind === 'bulk_leave') {
                        setSelectedLeaveIds([]);
                    } else {
                        setSelectedOtIds([]);
                    }
                    setTarget(null);
                },
            });
            return;
        }

        const url =
            target.kind === 'leave'
                ? `/kehadiran/cuti/${target.id}/keputusan`
                : `/kehadiran/lembur/${target.id}/keputusan`;

        form.transform((d) => ({
            decision: d.decision,
            decision_note: d.decision_note,
            ...(target.kind === 'overtime' &&
            target.decision === 'approve' &&
            d.approved_minutes !== ''
                ? { approved_minutes: Number(d.approved_minutes) }
                : {}),
        }));

        form.post(url, {
            preserveScroll: true,
            onSuccess: () => setTarget(null),
        });
    };

    const parsedApprovedMinutes =
        form.data.approved_minutes !== ''
            ? Number(form.data.approved_minutes)
            : 0;

    return (
        <div className="grid gap-5 lg:grid-cols-2">
            {/* Pending Leaves */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center justify-between text-base">
                        Antrean Cuti & Izin
                        <Badge variant="secondary">
                            {pendingLeaves.length}
                        </Badge>
                    </CardTitle>
                    <CardDescription>
                        Pengajuan bawahan / cabang yang perlu keputusan
                    </CardDescription>
                    {pendingLeaves.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <label className="flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1 text-xs">
                                <Checkbox
                                    checked={
                                        selectedLeaveIds.length ===
                                        pendingLeaves.length
                                    }
                                    onCheckedChange={(v) =>
                                        setSelectedLeaveIds(
                                            v
                                                ? pendingLeaves.map((l) => l.id)
                                                : [],
                                        )
                                    }
                                />
                                Pilih semua
                            </label>
                            {selectedLeaveIds.length > 0 && (
                                <>
                                    <Button
                                        size="sm"
                                        onClick={() =>
                                            openDecision({
                                                kind: 'bulk_leave',
                                                ids: selectedLeaveIds,
                                                decision: 'approve',
                                                label: `Setujui ${selectedLeaveIds.length} Pengajuan Cuti?`,
                                            })
                                        }
                                    >
                                        <Check className="mr-1 size-3.5" />
                                        Setujui ({selectedLeaveIds.length})
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="text-destructive hover:text-destructive"
                                        onClick={() =>
                                            openDecision({
                                                kind: 'bulk_leave',
                                                ids: selectedLeaveIds,
                                                decision: 'reject',
                                                label: `Tolak ${selectedLeaveIds.length} Pengajuan Cuti?`,
                                            })
                                        }
                                    >
                                        <X className="mr-1 size-3.5" />
                                        Tolak ({selectedLeaveIds.length})
                                    </Button>
                                </>
                            )}
                        </div>
                    )}
                </CardHeader>
                <CardContent>
                    {pendingLeaves.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            Tidak ada pengajuan cuti yang menunggu.
                        </p>
                    ) : (
                        <div className="divide-y">
                            {pendingLeaves.map((lr) => (
                                <div
                                    key={lr.id}
                                    className="space-y-2 py-3 text-sm"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-start gap-2.5">
                                            <Checkbox
                                                className="mt-0.5"
                                                checked={selectedLeaveIds.includes(
                                                    lr.id,
                                                )}
                                                onCheckedChange={() =>
                                                    setSelectedLeaveIds(
                                                        (prev) =>
                                                            prev.includes(lr.id)
                                                                ? prev.filter(
                                                                      (x) =>
                                                                          x !==
                                                                          lr.id,
                                                                  )
                                                                : [
                                                                      ...prev,
                                                                      lr.id,
                                                                  ],
                                                    )
                                                }
                                            />
                                            <div>
                                                <div className="font-semibold">
                                                    {lr.employee?.full_name}{' '}
                                                    <span className="font-normal text-muted-foreground">
                                                        (
                                                        {
                                                            lr.employee
                                                                ?.branch_code
                                                        }
                                                        )
                                                    </span>
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {lr.leave_type_name} ·{' '}
                                                    {formatDateId(
                                                        lr.start_date,
                                                    )}{' '}
                                                    –{' '}
                                                    {formatDateId(lr.end_date)}{' '}
                                                    ({lr.days_count} hari)
                                                </div>
                                            </div>
                                        </div>
                                        <Badge variant="outline">
                                            {approvalStatusLabel[lr.status] ??
                                                lr.status}
                                        </Badge>
                                    </div>
                                    <p className="text-xs">{lr.reason}</p>
                                    <ApprovalStepper
                                        status={lr.status}
                                        managerName={lr.manager_approver_name}
                                        expectedManagerName={
                                            lr.expected_manager_name
                                        }
                                        hrName={lr.hr_approver_name}
                                    />
                                    {lr.attachment_url &&
                                        (lr.attachment_inline_url ? (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setPreview({
                                                        title: `Lampiran Cuti — ${lr.employee?.full_name}`,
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
                                    <div className="flex gap-2 pt-1">
                                        <Button
                                            size="sm"
                                            onClick={() =>
                                                openDecision({
                                                    kind: 'leave',
                                                    id: lr.id,
                                                    decision: 'approve',
                                                    label: `Setujui ${lr.leave_type_name} — ${lr.employee?.full_name}`,
                                                })
                                            }
                                        >
                                            <Check className="mr-1 size-3.5" />
                                            Setujui
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-destructive hover:text-destructive"
                                            onClick={() =>
                                                openDecision({
                                                    kind: 'leave',
                                                    id: lr.id,
                                                    decision: 'reject',
                                                    label: `Tolak ${lr.leave_type_name} — ${lr.employee?.full_name}`,
                                                })
                                            }
                                        >
                                            <X className="mr-1 size-3.5" />
                                            Tolak
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Pending Overtimes */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center justify-between text-base">
                        Antrean Lembur
                        <Badge variant="secondary">
                            {pendingOvertimes.length}
                        </Badge>
                    </CardTitle>
                    <CardDescription>
                        Lembur dengan verifikasi absensi aktual & bukti kerja
                    </CardDescription>
                    {pendingOvertimes.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <label className="flex cursor-pointer items-center gap-2 rounded-md border px-2 py-1 text-xs">
                                <Checkbox
                                    checked={
                                        selectedOtIds.length ===
                                        pendingOvertimes.length
                                    }
                                    onCheckedChange={(v) =>
                                        setSelectedOtIds(
                                            v
                                                ? pendingOvertimes.map(
                                                      (o) => o.id,
                                                  )
                                                : [],
                                        )
                                    }
                                />
                                Pilih semua
                            </label>
                            {selectedOtIds.length > 0 && (
                                <>
                                    <Button
                                        size="sm"
                                        onClick={() =>
                                            openDecision({
                                                kind: 'bulk_overtime',
                                                ids: selectedOtIds,
                                                decision: 'approve',
                                                label: `Setujui ${selectedOtIds.length} Pengajuan Lembur?`,
                                            })
                                        }
                                    >
                                        <Check className="mr-1 size-3.5" />
                                        Setujui ({selectedOtIds.length})
                                    </Button>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        className="text-destructive hover:text-destructive"
                                        onClick={() =>
                                            openDecision({
                                                kind: 'bulk_overtime',
                                                ids: selectedOtIds,
                                                decision: 'reject',
                                                label: `Tolak ${selectedOtIds.length} Pengajuan Lembur?`,
                                            })
                                        }
                                    >
                                        <X className="mr-1 size-3.5" />
                                        Tolak ({selectedOtIds.length})
                                    </Button>
                                </>
                            )}
                        </div>
                    )}
                </CardHeader>
                <CardContent>
                    {pendingOvertimes.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            Tidak ada pengajuan lembur yang menunggu.
                        </p>
                    ) : (
                        <div className="divide-y">
                            {pendingOvertimes.map((ot) => {
                                const check = ot.attendance_check;
                                const src = sourceLabel(check?.source ?? null);
                                return (
                                    <div
                                        key={ot.id}
                                        className="space-y-2.5 py-3 text-sm"
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-start gap-2.5">
                                                <Checkbox
                                                    className="mt-0.5"
                                                    checked={selectedOtIds.includes(
                                                        ot.id,
                                                    )}
                                                    onCheckedChange={() =>
                                                        setSelectedOtIds(
                                                            (prev) =>
                                                                prev.includes(
                                                                    ot.id,
                                                                )
                                                                    ? prev.filter(
                                                                          (x) =>
                                                                              x !==
                                                                              ot.id,
                                                                      )
                                                                    : [
                                                                          ...prev,
                                                                          ot.id,
                                                                      ],
                                                        )
                                                    }
                                                />
                                                <div>
                                                    <div className="font-semibold">
                                                        {ot.employee?.full_name}{' '}
                                                        <span className="font-normal text-muted-foreground">
                                                            (
                                                            {
                                                                ot.employee
                                                                    ?.branch_code
                                                            }
                                                            )
                                                        </span>
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {formatDateId(
                                                            ot.work_date,
                                                        )}{' '}
                                                        · {ot.start_time}–
                                                        {ot.end_time} (
                                                        {formatMinutes(
                                                            ot.duration_minutes,
                                                        )}
                                                        )
                                                        {ot.approved_minutes !==
                                                            null &&
                                                            ot.approved_minutes !==
                                                                ot.duration_minutes && (
                                                                <span className="ml-1.5 font-medium text-primary">
                                                                    · Tahap 1:{' '}
                                                                    {formatMinutes(
                                                                        ot.approved_minutes,
                                                                    )}
                                                                </span>
                                                            )}
                                                    </div>
                                                </div>
                                            </div>
                                            <Badge variant="outline">
                                                {approvalStatusLabel[
                                                    ot.status
                                                ] ?? ot.status}
                                            </Badge>
                                        </div>

                                        <p className="text-xs">{ot.reason}</p>

                                        {/* Level 1: Automatic Attendance Cross-Check Strip */}
                                        {check && (
                                            <div className="space-y-1.5 rounded-xl border border-border/75 bg-muted/35 p-2.5 text-xs">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <span className="font-medium text-muted-foreground">
                                                        Verifikasi Absensi
                                                    </span>
                                                    <Badge
                                                        variant={checkBadgeVariant(
                                                            check.status,
                                                        )}
                                                        className="gap-1 px-2 py-0 text-[11px]"
                                                    >
                                                        {check.status ===
                                                            'match' && (
                                                            <CheckCircle2 className="size-3" />
                                                        )}
                                                        {(check.status ===
                                                            'partial' ||
                                                            check.status ===
                                                                'review' ||
                                                            check.status ===
                                                                'mismatch' ||
                                                            check.status ===
                                                                'missing') && (
                                                            <AlertTriangle className="size-3" />
                                                        )}
                                                        {check.status ===
                                                            'upcoming' && (
                                                            <Clock className="size-3" />
                                                        )}
                                                        {check.label}
                                                    </Badge>
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                                                    <span>
                                                        Masuk:{' '}
                                                        <strong className="text-foreground">
                                                            {check.clock_in_at ??
                                                                '--:--'}
                                                        </strong>
                                                    </span>
                                                    <span>
                                                        Pulang:{' '}
                                                        <strong className="text-foreground">
                                                            {check.clock_out_at ??
                                                                '--:--'}
                                                        </strong>
                                                    </span>
                                                    {check.work_mode && (
                                                        <span>
                                                            {check.work_mode.toUpperCase()}
                                                        </span>
                                                    )}
                                                    {src && <span>{src}</span>}
                                                </div>
                                                {(check.clock_in_selfie_url ||
                                                    check.clock_out_selfie_url) && (
                                                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px]">
                                                        {check.clock_in_selfie_url && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setPreview({
                                                                        title: `Selfie Masuk — ${ot.employee?.full_name}`,
                                                                        url: check.clock_in_selfie_url!,
                                                                        mime: 'image/jpeg',
                                                                    })
                                                                }
                                                                className="inline-flex items-center gap-1 text-primary hover:underline"
                                                            >
                                                                <Camera className="size-3" />
                                                                Selfie Masuk
                                                            </button>
                                                        )}
                                                        {check.clock_out_selfie_url && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setPreview({
                                                                        title: `Selfie Pulang — ${ot.employee?.full_name}`,
                                                                        url: check.clock_out_selfie_url!,
                                                                        mime: 'image/jpeg',
                                                                    })
                                                                }
                                                                className="inline-flex items-center gap-1 text-primary hover:underline"
                                                            >
                                                                <Camera className="size-3" />
                                                                Selfie Pulang
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Level 2: Overtime Evidence Attachment */}
                                        {ot.attachment_url &&
                                            (ot.attachment_inline_url ? (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setPreview({
                                                            title: `Bukti Lembur — ${ot.employee?.full_name}`,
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

                                        <div className="flex gap-2 pt-1">
                                            <Button
                                                size="sm"
                                                onClick={() =>
                                                    openDecision({
                                                        kind: 'overtime',
                                                        id: ot.id,
                                                        decision: 'approve',
                                                        label: `Setujui Lembur — ${ot.employee?.full_name}`,
                                                        requestedMinutes:
                                                            ot.approved_minutes ??
                                                            ot.duration_minutes,
                                                        suggestedMinutes:
                                                            check?.suggested_minutes,
                                                    })
                                                }
                                            >
                                                <Check className="mr-1 size-3.5" />
                                                Setujui
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() =>
                                                    openDecision({
                                                        kind: 'overtime',
                                                        id: ot.id,
                                                        decision: 'reject',
                                                        label: `Tolak Lembur — ${ot.employee?.full_name}`,
                                                    })
                                                }
                                            >
                                                <X className="mr-1 size-3.5" />
                                                Tolak
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Decision Dialog */}
            <Dialog
                open={target !== null}
                onOpenChange={(open) => !open && setTarget(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{target?.label}</DialogTitle>
                        <DialogDescription>
                            Keputusan akan dicatat dalam audit log sistem.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-3">
                        {target?.kind === 'overtime' &&
                            target.decision === 'approve' && (
                                <div className="grid gap-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <Label htmlFor="approved-minutes">
                                            Durasi Disetujui (menit)
                                        </Label>
                                        <span className="text-xs font-medium text-muted-foreground tabular-nums">
                                            {parsedApprovedMinutes > 0
                                                ? formatMinutes(
                                                      parsedApprovedMinutes,
                                                  )
                                                : '-'}
                                        </span>
                                    </div>
                                    <Input
                                        id="approved-minutes"
                                        type="number"
                                        min={1}
                                        max={target.requestedMinutes ?? 720}
                                        value={form.data.approved_minutes}
                                        onChange={(e) =>
                                            form.setData(
                                                'approved_minutes',
                                                e.target.value,
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={form.errors.approved_minutes}
                                    />
                                    {target.suggestedMinutes &&
                                        target.suggestedMinutes > 0 &&
                                        Number(form.data.approved_minutes) !==
                                            target.suggestedMinutes && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    form.setData(
                                                        'approved_minutes',
                                                        String(
                                                            target.suggestedMinutes,
                                                        ),
                                                    )
                                                }
                                                className="w-fit rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-500/20 dark:text-amber-200"
                                            >
                                                Gunakan{' '}
                                                {target.suggestedMinutes} mnt
                                                (sesuai absen pulang)
                                            </button>
                                        )}
                                    <p className="text-[11px] text-muted-foreground">
                                        Durasi yang disetujui otomatis digunakan
                                        untuk perhitungan lembur di payroll.
                                    </p>
                                </div>
                            )}
                        <div className="grid gap-1.5">
                            <Label htmlFor="decision-note">
                                {target?.decision === 'reject'
                                    ? 'Alasan Penolakan *'
                                    : 'Catatan Keputusan (Opsional)'}
                            </Label>
                            <Input
                                id="decision-note"
                                value={form.data.decision_note}
                                onChange={(e) =>
                                    form.setData(
                                        'decision_note',
                                        e.target.value,
                                    )
                                }
                                placeholder={
                                    target?.decision === 'reject'
                                        ? 'Jelaskan alasan penolakan'
                                        : 'Catatan tambahan untuk karyawan'
                                }
                                required={target?.decision === 'reject'}
                            />
                            <InputError message={form.errors.decision_note} />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setTarget(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant={
                                    target?.decision === 'reject'
                                        ? 'destructive'
                                        : 'default'
                                }
                                disabled={form.processing}
                            >
                                {form.processing && <Spinner />}
                                {target?.decision === 'reject'
                                    ? 'Konfirmasi Tolak'
                                    : 'Konfirmasi Setujui'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Selfie / Evidence Preview Dialog (Image & PDF) */}
            <AttachmentPreviewDialog
                preview={preview}
                onClose={() => setPreview(null)}
            />
        </div>
    );
}
