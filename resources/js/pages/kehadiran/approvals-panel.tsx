import { useForm } from '@inertiajs/react';
import { Check, Paperclip, X } from 'lucide-react';
import { useState } from 'react';
import { ApprovalStepper } from '@/components/approval-stepper';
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
import type { LeaveRequestRow, OvertimeRequestRow } from './types';

type DecisionTarget = {
    kind: 'leave' | 'overtime';
    id: number;
    decision: 'approve' | 'reject';
    label: string;
};

export function ApprovalsPanel({
    pendingLeaves,
    pendingOvertimes,
}: {
    pendingLeaves: LeaveRequestRow[];
    pendingOvertimes: OvertimeRequestRow[];
}) {
    const [target, setTarget] = useState<DecisionTarget | null>(null);
    const form = useForm({
        decision: 'approve' as 'approve' | 'reject',
        decision_note: '',
    });

    const openDecision = (next: DecisionTarget) => {
        setTarget(next);
        form.setData({ decision: next.decision, decision_note: '' });
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!target) return;
        const url =
            target.kind === 'leave'
                ? `/kehadiran/cuti/${target.id}/keputusan`
                : `/kehadiran/lembur/${target.id}/keputusan`;
        form.post(url, {
            preserveScroll: true,
            onSuccess: () => setTarget(null),
        });
    };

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
                                        <div>
                                            <div className="font-semibold">
                                                {lr.employee?.full_name}{' '}
                                                <span className="font-normal text-muted-foreground">
                                                    ({lr.employee?.branch_code})
                                                </span>
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {lr.leave_type_name} ·{' '}
                                                {formatDateId(lr.start_date)} –{' '}
                                                {formatDateId(lr.end_date)} (
                                                {lr.days_count} hari)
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
                                        hrName={lr.hr_approver_name}
                                    />
                                    {lr.attachment_public_id && (
                                        <a
                                            href={`/lampiran/${lr.attachment_public_id}`}
                                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                                        >
                                            <Paperclip className="size-3" />
                                            {lr.attachment_name ??
                                                'Lihat Lampiran'}
                                        </a>
                                    )}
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
                        Lembur yang menunggu persetujuan atasan / HR
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {pendingOvertimes.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            Tidak ada pengajuan lembur yang menunggu.
                        </p>
                    ) : (
                        <div className="divide-y">
                            {pendingOvertimes.map((ot) => (
                                <div
                                    key={ot.id}
                                    className="space-y-2 py-3 text-sm"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="font-semibold">
                                                {ot.employee?.full_name}{' '}
                                                <span className="font-normal text-muted-foreground">
                                                    ({ot.employee?.branch_code})
                                                </span>
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {formatDateId(ot.work_date)} ·{' '}
                                                {ot.start_time}–{ot.end_time} (
                                                {formatMinutes(
                                                    ot.duration_minutes,
                                                )}
                                                )
                                            </div>
                                        </div>
                                        <Badge variant="outline">
                                            {approvalStatusLabel[ot.status] ??
                                                ot.status}
                                        </Badge>
                                    </div>
                                    <p className="text-xs">{ot.reason}</p>
                                    <ApprovalStepper
                                        status={ot.status}
                                        managerName={ot.manager_approver_name}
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
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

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
                        <div className="grid gap-1.5">
                            <Label htmlFor="decision-note">
                                Catatan Keputusan (Opsional)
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
                                        ? 'Alasan penolakan'
                                        : 'Catatan tambahan untuk karyawan'
                                }
                            />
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
        </div>
    );
}
