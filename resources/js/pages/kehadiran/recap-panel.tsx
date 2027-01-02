import { router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarDays,
    CalendarPlus,
    Camera,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ClipboardEdit,
    Clock,
    Download,
    Home,
    Plus,
    Search,
    Trash2,
    Users,
    UserX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AttendanceMiniMap } from '@/components/attendance-mini-map';
import { ConfirmDialog } from '@/components/confirm-dialog';
import InputError from '@/components/input-error';
import { StatCard } from '@/components/stat-card';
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
    MonthOption,
    NotClockedInEmployee,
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

function shiftDate(dateStr: string, days: number): string {
    const dt = new Date(`${dateStr}T00:00:00`);
    dt.setDate(dt.getDate() + days);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function RecapPanel({
    today,
    availableMonths,
    filters,
    summary,
    records,
    notClockedInEmployees,
    branches,
    branchEmployees,
    holidays,
    canManageHolidays,
}: {
    today: string;
    availableMonths: MonthOption[];
    filters: {
        date: string;
        branch_id: string;
        needs_review: boolean;
        search: string;
        status: string;
    };
    summary: {
        total_active: number;
        present: number;
        late: number;
        wfa: number;
        leave_sick: number;
        absent: number;
        not_clocked_in: number;
        needs_review: number;
    };
    records: AttendanceRow[];
    notClockedInEmployees: NotClockedInEmployee[];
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
    const [showAbsentList, setShowAbsentList] = useState(false);
    const [searchInput, setSearchInput] = useState(filters.search);
    const [selfieUrl, setSelfieUrl] = useState<string | null>(null);
    const [deleteHolidayId, setDeleteHolidayId] = useState<number | null>(null);
    const [deletingHoliday, setDeletingHoliday] = useState(false);

    useEffect(() => {
        setSearchInput(filters.search);
    }, [filters.search]);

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
                search: merged.search || undefined,
                status: merged.status || undefined,
            },
            { preserveState: true, preserveScroll: true },
        );
    };

    const buildExportUrl = (format: 'daily' | 'monthly') => {
        const params = new URLSearchParams({ format });
        if (filters.branch_id) params.set('branch_id', filters.branch_id);
        if (format === 'monthly') {
            params.set(
                'month',
                filters.date.slice(0, 7) || availableMonths[0]?.value || '',
            );
        } else {
            params.set('date', filters.date);
            if (filters.status) params.set('status', filters.status);
            if (filters.needs_review) params.set('needs_review', '1');
        }
        return `/kehadiran/rekap/export?${params.toString()}`;
    };

    const openManualForEmployee = (emp: NotClockedInEmployee) => {
        manualForm.setData({
            employee_id: String(emp.id),
            work_date: filters.date,
            work_mode: emp.work_mode === 'wfa' ? 'wfa' : 'wfo',
            status: 'auto',
            clock_in_time: '08:30',
            clock_out_time: '17:30',
            notes: '',
        });
        manualForm.clearErrors();
        setManualOpen(true);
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
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
                <StatCard
                    compact
                    label="Karyawan Aktif"
                    value={summary.total_active}
                    description="Total cakupan cabang"
                    icon={Users}
                    tone="neutral"
                />
                <StatCard
                    compact
                    label="Hadir Tepat"
                    value={summary.present}
                    description="Tepat waktu WFO"
                    icon={CheckCircle2}
                    tone="emerald"
                />
                <StatCard
                    compact
                    label="Terlambat"
                    value={summary.late}
                    description="Lewat batas toleransi"
                    icon={Clock}
                    tone="rose"
                />
                <StatCard
                    compact
                    label="WFA"
                    value={summary.wfa}
                    description="Kerja dari luar kantor"
                    icon={Home}
                    tone="sky"
                />
                <StatCard
                    compact
                    label="Cuti / Sakit"
                    value={summary.leave_sick}
                    description="Izin resmi disetujui"
                    icon={CalendarDays}
                    tone="teal"
                />
                <StatCard
                    compact
                    label="Belum Absen"
                    value={summary.not_clocked_in}
                    description="Klik untuk lihat daftar"
                    icon={UserX}
                    tone="neutral"
                    onClick={() => setShowAbsentList((prev) => !prev)}
                    title="Klik untuk lihat daftar karyawan belum absen"
                />
                <StatCard
                    compact
                    label="Perlu Tinjauan"
                    value={summary.needs_review}
                    description="Luar radius / konflik"
                    icon={AlertTriangle}
                    tone="amber"
                />
            </div>

            {/* Expandable Not-Clocked-In Employees */}
            {showAbsentList && (
                <Card>
                    <CardHeader className="pb-2">
                        <div className="flex items-center justify-between gap-2">
                            <CardTitle className="flex items-center gap-2 text-sm">
                                <UserX className="size-4 text-muted-foreground" />
                                Karyawan Belum Absen —{' '}
                                {formatDateId(filters.date)} (
                                {summary.not_clocked_in})
                            </CardTitle>
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setShowAbsentList(false)}
                            >
                                Tutup
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {notClockedInEmployees.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                                Semua karyawan aktif sudah tercatat kehadirannya
                                hari ini.
                            </p>
                        ) : (
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {notClockedInEmployees.map((emp) => (
                                    <div
                                        key={emp.id}
                                        className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                                    >
                                        <div className="min-w-0">
                                            <div className="truncate font-medium">
                                                {emp.full_name}
                                            </div>
                                            <div className="truncate text-muted-foreground">
                                                {emp.nip} · {emp.branch_code}
                                                {emp.department
                                                    ? ` · ${emp.department}`
                                                    : ''}
                                            </div>
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-7 shrink-0 px-2 text-[11px]"
                                            onClick={() =>
                                                openManualForEmployee(emp)
                                            }
                                        >
                                            Catat
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Filters + Actions */}
            <Card>
                <CardHeader className="space-y-3">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <CardTitle className="text-base">
                                Rekap Kehadiran Cabang
                            </CardTitle>
                            <CardDescription>
                                Data harian hasil absensi web, mobile, dan impor
                                fingerprint
                            </CardDescription>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button size="sm" variant="outline">
                                        <Download className="size-3.5" />
                                        Export CSV
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem asChild>
                                        <a href={buildExportUrl('daily')}>
                                            Rekap Harian ({filters.date})
                                        </a>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <a href={buildExportUrl('monthly')}>
                                            Rekap Bulanan (
                                            {filters.date.slice(0, 7)})
                                        </a>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setHolidayOpen(true)}
                            >
                                <CalendarPlus className="size-3.5" />
                                Hari Libur
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => {
                                    manualForm.setData(
                                        'work_date',
                                        filters.date,
                                    );
                                    manualForm.clearErrors();
                                    setManualOpen(true);
                                }}
                            >
                                <Plus className="size-3.5" />
                                Input Manual
                            </Button>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center rounded-md border">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-9 rounded-r-none px-2"
                                onClick={() =>
                                    applyFilter({
                                        date: shiftDate(filters.date, -1),
                                    })
                                }
                                aria-label="Hari sebelumnya"
                            >
                                <ChevronLeft className="size-4" />
                            </Button>
                            <Input
                                type="date"
                                aria-label="Pilih tanggal rekap kehadiran"
                                className="h-9 w-36 rounded-none border-x border-y-0 border-border text-xs"
                                value={filters.date}
                                onChange={(e) =>
                                    applyFilter({ date: e.target.value })
                                }
                            />
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-9 rounded-l-none px-2"
                                onClick={() =>
                                    applyFilter({
                                        date: shiftDate(filters.date, 1),
                                    })
                                }
                                aria-label="Hari berikutnya"
                            >
                                <ChevronRight className="size-4" />
                            </Button>
                        </div>
                        {filters.date !== today && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-9 text-xs"
                                onClick={() => applyFilter({ date: today })}
                            >
                                Hari Ini
                            </Button>
                        )}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                applyFilter({ search: searchInput });
                            }}
                            className="relative flex-1 sm:max-w-xs"
                        >
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Cari nama, NIP, departemen..."
                                className="h-9 pl-8 text-xs"
                            />
                        </form>
                        <Select
                            value={filters.branch_id || 'all'}
                            onValueChange={(v) =>
                                applyFilter({ branch_id: v === 'all' ? '' : v })
                            }
                        >
                            <SelectTrigger className="h-9 w-44 text-xs">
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
                        <Select
                            value={filters.status || 'all'}
                            onValueChange={(v) =>
                                applyFilter({ status: v === 'all' ? '' : v })
                            }
                        >
                            <SelectTrigger className="h-9 w-36 text-xs">
                                <SelectValue placeholder="Semua status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">
                                    Semua Status
                                </SelectItem>
                                <SelectItem value="present">Hadir</SelectItem>
                                <SelectItem value="late">Terlambat</SelectItem>
                                <SelectItem value="wfa">WFA</SelectItem>
                                <SelectItem value="incomplete">
                                    Belum Pulang
                                </SelectItem>
                                <SelectItem value="leave">Cuti</SelectItem>
                                <SelectItem value="sick">Sakit</SelectItem>
                                <SelectItem value="absent">Alpa</SelectItem>
                            </SelectContent>
                        </Select>
                        <Button
                            type="button"
                            size="sm"
                            className="h-9 text-xs"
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
                <DialogContent className="w-[95vw] sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle>
                            Tinjau Kehadiran —{' '}
                            {reviewTarget?.employee?.full_name}
                        </DialogTitle>
                    </DialogHeader>
                    {reviewTarget?.clock_in_lat != null &&
                        reviewTarget?.clock_in_lng != null && (
                            <div className="space-y-1">
                                <div className="text-xs font-medium text-muted-foreground">
                                    Lokasi Clock-In vs Titik Kantor
                                    {reviewTarget.clock_in_distance_m != null
                                        ? ` (${reviewTarget.clock_in_distance_m} m)`
                                        : ''}
                                </div>
                                <AttendanceMiniMap
                                    office={
                                        reviewTarget.branch_lat != null &&
                                        reviewTarget.branch_lng != null
                                            ? {
                                                  name:
                                                      reviewTarget.branch_name ??
                                                      'Kantor',
                                                  lat: reviewTarget.branch_lat,
                                                  lng: reviewTarget.branch_lng,
                                                  radiusMeters:
                                                      reviewTarget.geofence_radius_m ??
                                                      150,
                                              }
                                            : null
                                    }
                                    userCoords={{
                                        lat: reviewTarget.clock_in_lat,
                                        lng: reviewTarget.clock_in_lng,
                                    }}
                                    outOfRadius={
                                        reviewTarget.clock_in_distance_m !=
                                            null &&
                                        reviewTarget.geofence_radius_m !=
                                            null &&
                                        reviewTarget.clock_in_distance_m >
                                            reviewTarget.geofence_radius_m
                                    }
                                    distanceMeters={
                                        reviewTarget.clock_in_distance_m
                                    }
                                    workMode={reviewTarget.work_mode}
                                />
                            </div>
                        )}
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
                                <InputError
                                    message={reviewForm.errors.clock_out_time}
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
                                <InputError
                                    message={manualForm.errors.clock_out_time}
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
                                                variant="info"
                                                className="ml-1.5"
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
