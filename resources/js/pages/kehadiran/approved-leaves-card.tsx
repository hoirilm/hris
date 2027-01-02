import { useForm } from '@inertiajs/react';
import { CalendarX2, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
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
import { formatDateId } from '@/lib/format';
import type { LeaveRequestRow } from './types';

export function ApprovedLeavesCard({
    approvedLeaves,
}: {
    approvedLeaves: LeaveRequestRow[];
}) {
    const [expanded, setExpanded] = useState(false);
    const [revokeTarget, setRevokeTarget] = useState<LeaveRequestRow | null>(
        null,
    );

    const form = useForm({
        reason: '',
    });

    const openRevoke = (leave: LeaveRequestRow) => {
        setRevokeTarget(leave);
        form.reset();
        form.clearErrors();
    };

    const submitRevoke = (e: React.FormEvent) => {
        e.preventDefault();
        if (!revokeTarget) return;
        form.post(`/kehadiran/cuti/${revokeTarget.id}/revoke`, {
            preserveScroll: true,
            onSuccess: () => {
                setRevokeTarget(null);
                form.reset();
            },
        });
    };

    if (approvedLeaves.length === 0) {
        return null;
    }

    return (
        <>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-3">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <CalendarX2 className="size-4 text-muted-foreground" />
                            Cuti Disetujui (Pembatalan HR)
                        </CardTitle>
                        <CardDescription>
                            Batalkan cuti yang sudah disetujui bila ada
                            perubahan jadwal; saldo tahunan otomatis
                            dikembalikan.
                        </CardDescription>
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setExpanded((prev) => !prev)}
                        className="shrink-0"
                    >
                        <span className="tabular-nums">
                            {expanded
                                ? 'Sembunyikan'
                                : `Lihat (${approvedLeaves.length})`}
                        </span>
                        {expanded ? (
                            <ChevronUp className="size-4" />
                        ) : (
                            <ChevronDown className="size-4" />
                        )}
                    </Button>
                </CardHeader>
                {expanded && (
                    <CardContent className="border-t border-border p-0">
                        <div className="divide-y divide-border">
                            {approvedLeaves.map((leave) => (
                                <div
                                    key={leave.id}
                                    className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                                >
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-medium text-foreground">
                                                {leave.employee?.full_name ??
                                                    '-'}
                                            </span>
                                            {leave.employee?.branch_code && (
                                                <Badge
                                                    variant="outline"
                                                    className="text-[11px]"
                                                >
                                                    {leave.employee.branch_code}
                                                </Badge>
                                            )}
                                            <Badge variant="success">
                                                {leave.leave_type_name ??
                                                    'Cuti'}
                                            </Badge>
                                            <span className="text-xs text-muted-foreground tabular-nums">
                                                {leave.days_count} hari
                                            </span>
                                        </div>
                                        <p className="text-xs text-muted-foreground tabular-nums">
                                            {formatDateId(leave.start_date)}
                                            {leave.end_date !== leave.start_date
                                                ? ` – ${formatDateId(leave.end_date)}`
                                                : ''}
                                            {leave.reason
                                                ? ` · ${leave.reason}`
                                                : ''}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => openRevoke(leave)}
                                        className="w-fit shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    >
                                        <CalendarX2 className="size-3.5" />
                                        Batalkan Cuti
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                )}
            </Card>

            <Dialog
                open={revokeTarget !== null}
                onOpenChange={(open) => {
                    if (!open) setRevokeTarget(null);
                }}
            >
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Batalkan Cuti Disetujui?</DialogTitle>
                        <DialogDescription>
                            Cuti{' '}
                            <span className="font-medium text-foreground">
                                {revokeTarget?.employee?.full_name}
                            </span>{' '}
                            (
                            {revokeTarget
                                ? `${formatDateId(revokeTarget.start_date)}${revokeTarget.end_date !== revokeTarget.start_date ? ` – ${formatDateId(revokeTarget.end_date)}` : ''}`
                                : ''}
                            ) akan dibatalkan. Saldo cuti tahunan (jika
                            terpotong) otomatis dikembalikan dan karyawan
                            menerima notifikasi.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitRevoke} className="space-y-4">
                        <div className="grid gap-1.5">
                            <Label htmlFor="revoke-reason">
                                Alasan Pembatalan *
                            </Label>
                            <Input
                                id="revoke-reason"
                                value={form.data.reason}
                                onChange={(e) =>
                                    form.setData('reason', e.target.value)
                                }
                                placeholder="Contoh: Karyawan masuk kembali sesuai kesepakatan"
                                required
                                autoFocus
                            />
                            <InputError message={form.errors.reason} />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setRevokeTarget(null)}
                            >
                                Tutup
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                disabled={form.processing}
                            >
                                {form.processing && <Spinner />}
                                Ya, Batalkan Cuti
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
