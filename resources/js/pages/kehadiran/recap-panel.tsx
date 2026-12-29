import { router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarPlus,
    Camera,
    ClipboardEdit,
    Plus,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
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
import {
    attendanceSourceLabel,
    attendanceStatusLabel,
    formatDateId,
    formatMinutes,
} from '@/lib/format';
import type {
    AttendanceRow,
    BranchEmployeeOption,
    BranchOption,
    HolidayRow,
} from './types';

function statusVariant(
    status: string,
): 'success' | 'warning' | 'info' | 'destructive' | 'secondary' | 'outline' {
    switch (status) {
        case 'present':
            return 'success';
        case 'late':
            return 'warning';
        case 'incomplete':
        case 'absent':
            return 'destructive';
        case 'wfa':
            return 'info';
        case 'leave':
        case 'sick':
            return 'secondary';
        default:
            return 'outline';
    }
}

export function RecapPanel({
    filters,
    summary,
    records,
    branches,
    branchEmployees,
    holidays,
    canManageHolidays,
}: {
    filters: { date: string; branch_id: string; needs_review: boolean };
    summary: {
        total_active: number;
        present: number;
        late: number;
        wfa: number;
        leave_sick: number;
        needs_review: number;
    };
    records: AttendanceRow[];
    branches: BranchOption[];
    branchEmployees: BranchEmployeeOption[];
    holidays: HolidayRow[];
    canManageHolidays: boolean;
}) {
    const [reviewTarget, setReviewTarget] = useState<AttendanceRow | null>(
        null,
    );
    const [manualOpen, setManualOpen] = useState(false);
    const [holidayOpen, setHolidayOpen] = useState(false);
    const [selfieUrl, setSelfieUrl] = useState<string | null>(null);
    const [deleteHolidayId, setDeleteHolidayId] = useState<number | null>(null);
    const [deletingHoliday, setDeletingHoliday] = useState(false);

    const reviewForm = useForm({
        work_mode: 'wfo' as 'wfo' | 'wfa',
        status: 'auto',
        clock_in_time: '',
        clock_out_time: '',
        notes: '',
    });

    const manualForm = useForm({
        employee_id: branchEmployees[0] ? String(branchEmployees[0].id) : '',
        work_date: filters.date,
        work_mode: 'wfo' as 'wfo' | 'wfa',
        status: 'auto',
        clock_in_time: '08:30',
        clock_out_time: '17:30',
        notes: '',
    });

    const holidayForm = useForm({
        holiday_date: '',
        name: '',
        branch_id: 'all',
        is_joint_leave: false,
    });

    const applyFilter = (next: Partial<typeof filters>) => {
        const merged = { ...filters, ...next };
        router.get(
            '/kehadiran',
            {
                tab: 'rekap',
                date: merged.date,
                branch_id: merged.branch_id || undefined,
                needs_review: merged.needs_review ? '1' : undefined,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const openReview = (row: AttendanceRow) => {
        setReviewTarget(row);
        reviewForm.setData({
            work_mode: row.work_mode,
            status: 'auto',
            clock_in_time: row.clock_in_at ?? '',
            clock_out_time: row.clock_out_at ?? '',
            notes: row.notes ?? '',
        });
    };

    const submitReview = (e: React.FormEvent) => {
        e.preventDefault();
        if (!reviewTarget) return;
        reviewForm.post(`/kehadiran/rekap/${reviewTarget.id}/tinjau`, {
            preserveScroll: true,
            onSuccess: () => setReviewTarget(null),
        });
    };

    const submitManual = (e: React.FormEvent) => {
        e.preventDefault();
        manualForm.post('/kehadiran/manual', {
            preserveScroll: true,
            onSuccess: () => setManualOpen(false),
        });
    };

    const submitHoliday = (e: React.FormEvent) => {
        e.preventDefault();
        holidayForm.transform((d) => ({
            ...d,
            branch_id: d.branch_id === 'all' ? null : Number(d.branch_id),
        }));
        holidayForm.post('/kehadiran/hari-libur', {
            preserveScroll: true,
            onSuccess: () => holidayForm.reset('holiday_date', 'name'),
        });
    };

    const deleteHoliday = (id: number) => {
        setDeleteHolidayId(id);
    };

    const confirmDeleteHoliday = () => {
        if (deleteHolidayId === null) return;
        setDeletingHoliday(true);
        router.delete(`/kehadiran/hari-libur/${deleteHolidayId}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeletingHoliday(false);
                setDeleteHolidayId(null);
            },
        });
    };

    return (
        <div className="space-y-5">
            {/* Summary strip */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                <Card>
                    <CardContent className="p-3">
                        <div className="text-xs text-muted-foreground">
                            Karyawan Aktif
                        </div>
                        <div className="text-2xl font-semibold tabular-nums">
                            {summary.total_active}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-3">
                        <div className="text-xs text-muted-foreground">
                            Hadir Tepat
                        </div>
                        <div className="text-2xl font-semibold text-emerald-600 tabular-nums">
                            {summary.present}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-3">
                        <div className="text-xs text-muted-foreground">
                            Terlambat
                        </div>
                        <div className="text-2xl font-semibold text-destructive tabular-nums">
                            {summary.late}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-3">
                        <div className="text-xs text-muted-foreground">WFA</div>
                        <div className="text-2xl font-semibold text-sky-600 tabular-nums">
                            {summary.wfa}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-3">
                        <div className="text-xs text-muted-foreground">
                            Cuti / Sakit
                        </div>
                        <div className="text-2xl font-semibold tabular-nums">
                            {summary.leave_sick}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-3">
                        <div className="text-xs text-muted-foreground">
                            Perlu Tinjauan
                        </div>
                        <div className="text-2xl font-semibold text-amber-600 tabular-nums">
                            {summary.needs_review}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Filters + Actions */}
            <Card>
                <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <CardTitle className="text-base">
                            Rekap Kehadiran Cabang
                        </CardTitle>
                        <CardDescription>
                            Data harian hasil absensi web, PWA, dan impor
                            fingerprint
                        </CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Input
                            type="date"
                            className="w-40"
                            value={filters.date}
                            onChange={(e) =>
                                applyFilter({ date: e.target.value })
                            }
                        />
                        <Select
                            value={filters.branch_id || 'all'}
                            onValueChange={(v) =>
                                applyFilter({ branch_id: v === 'all' ? '' : v })
                            }
                        >
                            <SelectTrigger className="w-44">
                                <SelectValue placeholder="Semua cabang" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Cabang
                                </SelectItem>
                                {branches.map((b) => (
                                    <SelectItem key={b.id} value={String(b.id)}>
                                        {b.code} — {b.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Button
                            type="button"
                            size="sm"
                            variant={
                                filters.needs_review ? 'default' : 'outline'
                            }
                            onClick={() =>
                                applyFilter({
                                    needs_review: !filters.needs_review,
                                })
                            }
                        >
                            <AlertTriangle className="mr-1.5 size-3.5" />
                            Perlu Review ({summary.needs_review})
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setHolidayOpen(true)}
                        >
                            <CalendarPlus className="mr-1.5 size-3.5" />
                            Hari Libur
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                                manualForm.setData('work_date', filters.date);
                                setManualOpen(true);
                            }}
                        >
                            <Plus className="mr-1.5 size-3.5" />
                            Input Manual
                        </Button>
                    </div>
                </CardHeader>

                <CardContent>
                    {records.length === 0 ? (
                        <p className="py-10 text-center text-sm text-muted-foreground">
                            Belum ada data kehadiran pada filter tanggal ini.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b text-left text-xs text-muted-foreground">
                                        <th className="py-2 pr-3 font-medium">
                                            Karyawan
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Cabang
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Mode
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Clock-In
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Clock-Out
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Durasi
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Status
                                        </th>
                                        <th className="py-2 text-right font-medium">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {records.map((row) => (
                                        <tr key={row.id} className="align-top">
                                            <td className="py-2.5 pr-3">
                                                <div className="font-medium">
                                                    {row.employee?.full_name}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {row.employee?.nip}
                                                    {row.employee?.department
                                                        ? ` · ${row.employee.department}`
                                                        : ''}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                <Badge variant="outline">
                                                    {row.employee?.branch_code}
                                                </Badge>
                                            </td>
                                            <td className="py-2.5 pr-3 text-xs uppercase">
                                                {row.work_mode}
                                            </td>
                                            <td className="py-2.5 pr-3 tabular-nums">
                                                <div className="flex items-center gap-1.5">
                                                    <span>
                                                        {row.clock_in_at ?? '-'}
                                                    </span>
                                                    {row.clock_in_selfie_public_id && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setSelfieUrl(
                                                                    `/lampiran/${row.clock_in_selfie_public_id}?inline=1`,
                                                                )
                                                            }
                                                            className="text-primary hover:opacity-80"
                                                            title="Lihat selfie masuk"
                                                        >
                                                            <Camera className="size-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {row.clock_in_source
                                                        ? attendanceSourceLabel[
                                                              row
                                                                  .clock_in_source
                                                          ]
                                                        : ''}
                                                    {row.late_minutes > 0
                                                        ? ` · Telat ${row.late_minutes} mnt`
                                                        : ''}
                                                    {row.clock_in_distance_m !==
                                                    null
                                                        ? ` · ${row.clock_in_distance_m} m`
                                                        : ''}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-3 tabular-nums">
                                                <div className="flex items-center gap-1.5">
                                                    <span>
                                                        {row.clock_out_at ??
                                                            '-'}
                                                    </span>
                                                    {row.clock_out_selfie_public_id && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setSelfieUrl(
                                                                    `/lampiran/${row.clock_out_selfie_public_id}?inline=1`,
                                                                )
                                                            }
                                                            className="text-primary hover:opacity-80"
                                                            title="Lihat selfie pulang"
                                                        >
                                                            <Camera className="size-3.5" />
                                                        </button>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {row.clock_out_source
                                                        ? attendanceSourceLabel[
                                                              row
                                                                  .clock_out_source
                                                          ]
                                                        : ''}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-3 text-muted-foreground tabular-nums">
                                                {formatMinutes(
                                                    row.work_minutes,
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                <div className="flex flex-wrap items-center gap-1">
                                                    <Badge
                                                        variant={statusVariant(
                                                            row.status,
                                                        )}
                                                    >
                                                        {attendanceStatusLabel[
                                                            row.status
                                                        ] ?? row.status}
                                                    </Badge>
                                                    {row.needs_review && (
                                                        <Badge variant="warning">
                                                            Review
                                                        </Badge>
                                                    )}
                                                </div>
                                                {row.notes && (
                                                    <div className="mt-1 max-w-[240px] text-[11px] text-muted-foreground">
                                                        {row.notes}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-2.5 text-right">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() =>
                                                        openReview(row)
                                                    }
                                                >
                                                    <ClipboardEdit className="mr-1 size-3.5" />
                                                    Tinjau
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Review / Resolve Dialog */}
            <Dialog
                open={reviewTarget !== null}
                onOpenChange={(o) => !o && setReviewTarget(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            Tinjau Kehadiran —{' '}
                            {reviewTarget?.employee?.full_name}
                        </DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submitReview} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Mode</Label>
                                <Select
                                    value={reviewForm.data.work_mode}
                                    onValueChange={(v) =>
                                        reviewForm.setData(
                                            'work_mode',
                                            v as 'wfo' | 'wfa',
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="wfo">WFO</SelectItem>
                                        <SelectItem value="wfa">WFA</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Status</Label>
                                <Select
                                    value={reviewForm.data.status}
                                    onValueChange={(v) =>
                                        reviewForm.setData('status', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="auto">
                                            Hitung Otomatis
                                        </SelectItem>
                                        <SelectItem value="present">
                                            Hadir
                                        </SelectItem>
                                        <SelectItem value="late">
                                            Terlambat
                                        </SelectItem>
                                        <SelectItem value="wfa">WFA</SelectItem>
                                        <SelectItem value="leave">
                                            Cuti / Izin
                                        </SelectItem>
                                        <SelectItem value="sick">
                                            Sakit
                                        </SelectItem>
                                        <SelectItem value="absent">
                                            Alpa
                                        </SelectItem>
                                        <SelectItem value="holiday">
                                            Libur
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Jam Masuk (opsional koreksi)</Label>
                                <Input
                                    type="time"
                                    value={reviewForm.data.clock_in_time}
                                    onChange={(e) =>
                                        reviewForm.setData(
                                            'clock_in_time',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Jam Pulang (opsional koreksi)</Label>
                                <Input
                                    type="time"
                                    value={reviewForm.data.clock_out_time}
                                    onChange={(e) =>
                                        reviewForm.setData(
                                            'clock_out_time',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Catatan Tinjauan</Label>
                            <Input
                                value={reviewForm.data.notes}
                                onChange={(e) =>
                                    reviewForm.setData('notes', e.target.value)
                                }
                                placeholder="Alasan persetujuan / koreksi"
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setReviewTarget(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={reviewForm.processing}
                            >
                                {reviewForm.processing && <Spinner />}
                                Simpan Tinjauan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Manual Entry Dialog */}
            <Dialog open={manualOpen} onOpenChange={setManualOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Input Kehadiran Manual</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submitManual} className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label>Karyawan *</Label>
                            <Select
                                value={manualForm.data.employee_id}
                                onValueChange={(v) =>
                                    manualForm.setData('employee_id', v)
                                }
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Pilih karyawan" />
                                </SelectTrigger>
                                <SelectContent>
                                    {branchEmployees.map((emp) => (
                                        <SelectItem
                                            key={emp.id}
                                            value={String(emp.id)}
                                        >
                                            {emp.full_name} ({emp.nip})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <InputError
                                message={manualForm.errors.employee_id}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Tanggal *</Label>
                                <Input
                                    type="date"
                                    value={manualForm.data.work_date}
                                    onChange={(e) =>
                                        manualForm.setData(
                                            'work_date',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Mode</Label>
                                <Select
                                    value={manualForm.data.work_mode}
                                    onValueChange={(v) =>
                                        manualForm.setData(
                                            'work_mode',
                                            v as 'wfo' | 'wfa',
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="wfo">WFO</SelectItem>
                                        <SelectItem value="wfa">WFA</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Jam Masuk</Label>
                                <Input
                                    type="time"
                                    value={manualForm.data.clock_in_time}
                                    onChange={(e) =>
                                        manualForm.setData(
                                            'clock_in_time',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Jam Pulang</Label>
                                <Input
                                    type="time"
                                    value={manualForm.data.clock_out_time}
                                    onChange={(e) =>
                                        manualForm.setData(
                                            'clock_out_time',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Status</Label>
                            <Select
                                value={manualForm.data.status}
                                onValueChange={(v) =>
                                    manualForm.setData('status', v)
                                }
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="auto">
                                        Hitung Otomatis
                                    </SelectItem>
                                    <SelectItem value="present">
                                        Hadir
                                    </SelectItem>
                                    <SelectItem value="late">
                                        Terlambat
                                    </SelectItem>
                                    <SelectItem value="wfa">WFA</SelectItem>
                                    <SelectItem value="leave">
                                        Cuti / Izin
                                    </SelectItem>
                                    <SelectItem value="sick">Sakit</SelectItem>
                                    <SelectItem value="absent">Alpa</SelectItem>
                                    <SelectItem value="holiday">
                                        Libur
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Catatan</Label>
                            <Input
                                value={manualForm.data.notes}
                                onChange={(e) =>
                                    manualForm.setData('notes', e.target.value)
                                }
                                placeholder="Mis. Lupa absen / dinas luar"
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setManualOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={manualForm.processing}
                            >
                                {manualForm.processing && <Spinner />}
                                Simpan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Holidays Dialog */}
            <Dialog open={holidayOpen} onOpenChange={setHolidayOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            Kalender Hari Libur ({filters.date.slice(0, 4)})
                        </DialogTitle>
                    </DialogHeader>
                    <div className="max-h-60 divide-y overflow-y-auto pr-1 text-sm">
                        {holidays.map((h) => (
                            <div
                                key={h.id}
                                className="flex items-center justify-between gap-2 py-2"
                            >
                                <div>
                                    <div className="font-medium">
                                        {h.name}{' '}
                                        {h.is_joint_leave && (
                                            <Badge
                                                variant="outline"
                                                className="ml-1 text-[10px]"
                                            >
                                                Cuti Bersama
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                        {formatDateId(h.holiday_date)} ·{' '}
                                        {h.branch_name}
                                    </div>
                                </div>
                                {canManageHolidays && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => deleteHoliday(h.id)}
                                    >
                                        <Trash2 className="size-4 text-destructive" />
                                    </Button>
                                )}
                            </div>
                        ))}
                    </div>
                    {canManageHolidays && (
                        <form
                            onSubmit={submitHoliday}
                            className="space-y-3 border-t pt-3"
                        >
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>Tanggal *</Label>
                                    <Input
                                        type="date"
                                        value={holidayForm.data.holiday_date}
                                        onChange={(e) =>
                                            holidayForm.setData(
                                                'holiday_date',
                                                e.target.value,
                                            )
                                        }
                                        required
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Cakupan Cabang</Label>
                                    <Select
                                        value={holidayForm.data.branch_id}
                                        onValueChange={(v) =>
                                            holidayForm.setData('branch_id', v)
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">
                                                Nasional (Semua)
                                            </SelectItem>
                                            {branches.map((b) => (
                                                <SelectItem
                                                    key={b.id}
                                                    value={String(b.id)}
                                                >
                                                    {b.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Nama Hari Libur *</Label>
                                <Input
                                    value={holidayForm.data.name}
                                    onChange={(e) =>
                                        holidayForm.setData(
                                            'name',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Mis. Hari Libur Khusus Cabang"
                                    required
                                />
                            </div>
                            <label className="flex items-center gap-2 text-sm">
                                <Checkbox
                                    checked={holidayForm.data.is_joint_leave}
                                    onCheckedChange={(v) =>
                                        holidayForm.setData(
                                            'is_joint_leave',
                                            Boolean(v),
                                        )
                                    }
                                />
                                Cuti bersama
                            </label>
                            <DialogFooter>
                                <Button
                                    type="submit"
                                    size="sm"
                                    disabled={holidayForm.processing}
                                >
                                    {holidayForm.processing && <Spinner />}
                                    Tambah Hari Libur
                                </Button>
                            </DialogFooter>
                        </form>
                    )}
                </DialogContent>
            </Dialog>

            {/* Selfie Preview Dialog */}
            <Dialog
                open={selfieUrl !== null}
                onOpenChange={(o) => !o && setSelfieUrl(null)}
            >
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Foto Selfie Kehadiran</DialogTitle>
                    </DialogHeader>
                    {selfieUrl && (
                        <img
                            src={selfieUrl}
                            alt="Selfie absensi"
                            className="w-full rounded-lg border object-contain"
                        />
                    )}
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={deleteHolidayId !== null}
                onOpenChange={(open) => !open && setDeleteHolidayId(null)}
                title="Hapus Hari Libur?"
                description="Tanggal ini akan kembali dihitung sebagai hari kerja efektif dalam pengajuan cuti."
                confirmLabel="Hapus"
                loading={deletingHoliday}
                onConfirm={confirmDeleteHoliday}
            />
        </div>
    );
}
