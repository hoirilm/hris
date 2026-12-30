import { CalendarDays, Clock, Timer } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    approvalStatusLabel,
    attendanceStatusLabel,
    formatDateId,
    formatMinutes,
    workModeLabel,
} from '@/lib/format';
import type { TimeManagementData } from './types';

const attendanceVariant = (
    status: string,
): 'success' | 'warning' | 'info' | 'destructive' | 'outline' => {
    switch (status) {
        case 'present':
            return 'success';
        case 'wfa':
        case 'leave':
            return 'info';
        case 'late':
        case 'sick':
        case 'incomplete':
            return 'warning';
        case 'absent':
            return 'destructive';
        default:
            return 'outline';
    }
};

const approvalVariant = (
    status: string,
): 'success' | 'warning' | 'destructive' | 'outline' => {
    switch (status) {
        case 'approved':
            return 'success';
        case 'pending_manager':
        case 'pending_hr':
            return 'warning';
        case 'rejected':
            return 'destructive';
        default:
            return 'outline';
    }
};

export function TimeManagementPanel({ data }: { data: TimeManagementData }) {
    return (
        <div className="space-y-5">
            {/* Summary Strip */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Hadir ({data.month_label})
                        </div>
                        <div className="text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                            {data.summary.present_days} hr
                        </div>
                        <div className="text-xs text-muted-foreground">
                            Alpa: {data.summary.absent_days} hr
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Keterlambatan
                        </div>
                        <div className="text-2xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                            {data.summary.late_days}×
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                            Total {data.summary.late_minutes} menit
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Lembur Disetujui
                        </div>
                        <div className="text-2xl font-semibold text-sky-600 tabular-nums dark:text-sky-400">
                            {formatMinutes(
                                data.summary.approved_overtime_minutes,
                            )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                            Periode {data.month_label}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="space-y-1">
                        <div className="text-xs text-muted-foreground">
                            Sisa Cuti ({data.year})
                        </div>
                        <div className="text-2xl font-semibold tabular-nums">
                            {data.summary.total_leave_remaining} hr
                        </div>
                        <div className="text-xs text-muted-foreground">
                            Total seluruh jenis cuti
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Kehadiran */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Clock className="size-4 text-primary" />
                        Riwayat Kehadiran Terbaru
                    </CardTitle>
                    <CardDescription>
                        Menampilkan maksimal 30 catatan absensi terakhir.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {data.attendance_records.length === 0 ? (
                        <EmptyState
                            icon={Clock}
                            title="Belum ada data kehadiran"
                            description="Catatan clock-in/clock-out atau import fingerprint akan muncul di sini."
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b text-left text-xs text-muted-foreground">
                                    <tr>
                                        <th className="py-2 pr-3 font-medium">
                                            Tanggal
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Status
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Mode
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Masuk / Pulang
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Telat
                                        </th>
                                        <th className="py-2 font-medium">
                                            Durasi Kerja
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/70">
                                    {data.attendance_records.map((rec) => (
                                        <tr key={rec.id}>
                                            <td className="py-2.5 pr-3 whitespace-nowrap">
                                                {formatDateId(rec.work_date)}
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                <Badge
                                                    variant={attendanceVariant(
                                                        rec.status,
                                                    )}
                                                >
                                                    {attendanceStatusLabel[
                                                        rec.status
                                                    ] ?? rec.status}
                                                </Badge>
                                            </td>
                                            <td className="py-2.5 pr-3 text-xs text-muted-foreground">
                                                {workModeLabel[rec.work_mode] ??
                                                    rec.work_mode}
                                            </td>
                                            <td className="py-2.5 pr-3 font-mono text-xs tabular-nums">
                                                {rec.clock_in_at ?? '--:--'} /{' '}
                                                {rec.clock_out_at ?? '--:--'}
                                            </td>
                                            <td className="py-2.5 pr-3 text-xs tabular-nums">
                                                {rec.late_minutes > 0 ? (
                                                    <span className="text-amber-600 dark:text-amber-400">
                                                        {rec.late_minutes} mnt
                                                    </span>
                                                ) : (
                                                    '-'
                                                )}
                                            </td>
                                            <td className="py-2.5 text-xs text-muted-foreground tabular-nums">
                                                {formatMinutes(
                                                    rec.work_minutes,
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Lembur & Cuti */}
            <div className="grid gap-4 lg:grid-cols-2">
                {/* Lembur */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Timer className="size-4 text-primary" />
                            Data Lembur
                        </CardTitle>
                        <CardDescription>
                            20 pengajuan lembur terakhir.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {data.overtime_requests.length === 0 ? (
                            <EmptyState
                                icon={Timer}
                                title="Belum ada riwayat lembur"
                                description="Pengajuan lembur karyawan akan tampil di sini."
                            />
                        ) : (
                            <div className="divide-y divide-border/70">
                                {data.overtime_requests.map((ot) => (
                                    <div
                                        key={ot.id}
                                        className="space-y-1 py-3 text-sm"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-medium">
                                                {formatDateId(ot.work_date)} ·{' '}
                                                <span className="font-mono text-xs">
                                                    {ot.start_time.slice(0, 5)}–
                                                    {ot.end_time.slice(0, 5)}
                                                </span>
                                            </span>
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
                                        <div className="text-xs text-muted-foreground">
                                            Durasi:{' '}
                                            <strong className="text-foreground">
                                                {formatMinutes(
                                                    ot.effective_minutes,
                                                )}
                                            </strong>
                                            {ot.approved_minutes !== null &&
                                                ot.approved_minutes !==
                                                    ot.duration_minutes &&
                                                ` (diajukan ${formatMinutes(ot.duration_minutes)})`}{' '}
                                            · {ot.reason}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Cuti & Saldo */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <CalendarDays className="size-4 text-primary" />
                            Data Cuti & Saldo ({data.year})
                        </CardTitle>
                        <CardDescription>
                            Saldo tahun berjalan dan 20 pengajuan cuti terakhir.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {data.leave_balances.length > 0 && (
                            <div className="grid gap-2 sm:grid-cols-2">
                                {data.leave_balances.map((lb) => (
                                    <div
                                        key={lb.id}
                                        className="rounded-xl border bg-muted/25 p-2.5 text-xs"
                                    >
                                        <div className="font-medium">
                                            {lb.leave_type_name}
                                        </div>
                                        <div className="mt-1 flex items-baseline justify-between tabular-nums">
                                            <span className="text-base font-semibold text-primary">
                                                {lb.remaining_days} hr
                                            </span>
                                            <span className="text-muted-foreground">
                                                Terpakai {lb.used_days} /{' '}
                                                {lb.quota_days + lb.carry_over}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {data.leave_requests.length === 0 ? (
                            <EmptyState
                                icon={CalendarDays}
                                title="Belum ada riwayat cuti"
                                description="Pengajuan cuti & izin karyawan akan tampil di sini."
                            />
                        ) : (
                            <div className="divide-y divide-border/70">
                                {data.leave_requests.map((lr) => (
                                    <div
                                        key={lr.id}
                                        className="space-y-1 py-3 text-sm"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="font-medium">
                                                {lr.leave_type_name}{' '}
                                                <span className="text-xs font-normal text-muted-foreground">
                                                    ({lr.days_count} hr)
                                                </span>
                                            </span>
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
                                            {formatDateId(lr.end_date)} ·{' '}
                                            {lr.reason}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
