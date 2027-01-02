import { router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Calendar,
    Camera,
    CheckCircle2,
    Clock,
    List,
    LocateFixed,
    LogIn,
    LogOut,
    MapPin,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AttendanceHeatmap } from '@/components/attendance-heatmap';
import { AttendanceMiniMap } from '@/components/attendance-mini-map';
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
import {
    attendanceSourceLabel,
    attendanceStatusLabel,
    formatDateId,
    formatMinutes,
} from '@/lib/format';
import type {
    AttendanceRow,
    EmployeeProfile,
    MonthOption,
    PersonalAttendanceSummary,
} from './types';

function estimateDistanceMeters(
    lat1: number,
    lng1: number,
    lat2: number,
    lng2: number,
): number {
    const r = 6371000;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return Math.round(
        2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))),
    );
}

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

export function ClockPanel({
    employeeProfile,
    todayRecord,
    myHistory,
    mySummary,
    availableMonths,
    serverNow,
    month,
}: {
    employeeProfile: EmployeeProfile | null;
    todayRecord: AttendanceRow | null;
    myHistory: AttendanceRow[];
    mySummary: PersonalAttendanceSummary;
    availableMonths: MonthOption[];
    serverNow: string;
    month: string;
}) {
    const [clockOffsetMs] = useState(
        () => new Date(serverNow).getTime() - Date.now(),
    );
    const [nowTime, setNowTime] = useState(
        () => new Date(Date.now() + clockOffsetMs),
    );
    const [locating, setLocating] = useState(false);
    const [geoError, setGeoError] = useState<string | null>(null);
    const [coords, setCoords] = useState<{
        lat: number;
        lng: number;
        accuracy: number;
    } | null>(null);
    const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
    const [historyView, setHistoryView] = useState<'heatmap' | 'table'>(
        'heatmap',
    );
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const tz = employeeProfile?.branch?.timezone ?? 'Asia/Jakarta';
    const allowWfa = employeeProfile?.work_mode !== 'wfo';

    const defaultMode: 'wfo' | 'wfa' =
        todayRecord?.work_mode ??
        (employeeProfile?.work_mode === 'wfa' ? 'wfa' : 'wfo');

    const form = useForm<{
        work_mode: 'wfo' | 'wfa';
        lat: string;
        lng: string;
        notes: string;
        selfie: File | null;
    }>({
        work_mode: defaultMode,
        lat: '',
        lng: '',
        notes: '',
        selfie: null,
    });

    useEffect(() => {
        const timer = window.setInterval(() => {
            setNowTime(new Date(Date.now() + clockOffsetMs));
        }, 1000);
        return () => window.clearInterval(timer);
    }, [clockOffsetMs]);

    useEffect(() => {
        return () => {
            if (selfiePreview) {
                URL.revokeObjectURL(selfiePreview);
            }
        };
    }, [selfiePreview]);

    const branch = employeeProfile?.branch ?? null;
    const distanceM = useMemo(() => {
        if (
            !coords ||
            !branch ||
            branch.latitude === null ||
            branch.longitude === null
        ) {
            return null;
        }
        return estimateDistanceMeters(
            coords.lat,
            coords.lng,
            branch.latitude,
            branch.longitude,
        );
    }, [coords, branch]);

    const outOfRadius =
        form.data.work_mode === 'wfo' &&
        distanceM !== null &&
        branch !== null &&
        distanceM > branch.geofence_radius_m;

    const requireSelfie =
        form.data.work_mode === 'wfa'
            ? Boolean(branch?.require_selfie_wfa)
            : Boolean(branch?.require_selfie_wfo);

    const isClockedIn = Boolean(todayRecord?.clock_in_at);
    const isClockedOut = Boolean(todayRecord?.clock_out_at);

    const locate = () => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setGeoError('Browser Anda tidak mendukung fitur GPS.');
            return;
        }
        setLocating(true);
        setGeoError(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const next = {
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracy: Math.round(pos.coords.accuracy),
                };
                setCoords(next);
                form.setData((prev) => ({
                    ...prev,
                    lat: String(next.lat),
                    lng: String(next.lng),
                }));
                setLocating(false);
            },
            (err) => {
                setGeoError(
                    err.code === err.PERMISSION_DENIED
                        ? 'Izin lokasi ditolak. Aktifkan izin lokasi browser untuk absensi WFO.'
                        : 'Gagal mendapatkan lokasi GPS. Pastikan GPS aktif lalu coba lagi.',
                );
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
        );
    };

    const handleSelfieChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        if (selfiePreview) {
            URL.revokeObjectURL(selfiePreview);
        }
        form.setData('selfie', file);
        setSelfiePreview(file ? URL.createObjectURL(file) : null);
    };

    const submitClock = (action: 'in' | 'out') => {
        form.post(
            action === 'in' ? '/kehadiran/clock-in' : '/kehadiran/clock-out',
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => {
                    form.setData('notes', '');
                    form.setData('selfie', null);
                    if (selfiePreview) {
                        URL.revokeObjectURL(selfiePreview);
                        setSelfiePreview(null);
                    }
                    if (fileInputRef.current) {
                        fileInputRef.current.value = '';
                    }
                },
            },
        );
    };

    const handleMonthChange = (nextMonth: string) => {
        router.get(
            '/kehadiran',
            { tab: 'absen', month: nextMonth },
            { preserveState: true, preserveScroll: true },
        );
    };

    const formattedServerTime = new Intl.DateTimeFormat('id-ID', {
        timeZone: tz,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    }).format(nowTime);

    const formattedServerDate = new Intl.DateTimeFormat('id-ID', {
        timeZone: tz,
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    }).format(nowTime);

    const monthlyStats = useMemo(() => {
        return myHistory.reduce(
            (acc, row) => {
                if (row.status === 'present' || row.status === 'wfa')
                    acc.hadir += 1;
                if (row.status === 'late') {
                    acc.hadir += 1;
                    acc.telat += 1;
                    acc.telatMenit += row.late_minutes;
                }
                if (row.status === 'leave' || row.status === 'sick')
                    acc.cuti += 1;
                return acc;
            },
            { hadir: 0, telat: 0, telatMenit: 0, cuti: 0 },
        );
    }, [myHistory]);

    if (!employeeProfile) {
        return (
            <Alert>
                <AlertDescription>
                    Akun ini belum terhubung ke profil karyawan, sehingga fitur
                    Clock-In pribadi tidak aktif. Anda tetap dapat mengelola tab
                    Persetujuan, Rekap Cabang, atau Impor Fingerprint sesuai hak
                    akses Anda.
                </AlertDescription>
            </Alert>
        );
    }

    return (
        <div className="grid gap-5 lg:grid-cols-5">
            {/* Clock Action Card */}
            <Card className="lg:col-span-2">
                <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <CardTitle className="text-base">
                                Absensi Hari Ini
                            </CardTitle>
                            <CardDescription>
                                {formattedServerDate}
                            </CardDescription>
                        </div>
                        <Badge variant="outline" className="shrink-0 font-mono">
                            {branch?.code ?? '-'}
                        </Badge>
                    </div>
                    <div className="mt-2 rounded-lg bg-muted/60 px-4 py-3 text-center">
                        <div className="text-3xl font-semibold tracking-tight tabular-nums">
                            {formattedServerTime}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                            Jam server ({tz}) · Jadwal{' '}
                            {employeeProfile.schedule
                                ? `${employeeProfile.schedule.start_time}–${employeeProfile.schedule.end_time} (toleransi ${employeeProfile.schedule.late_grace_minutes} mnt)`
                                : '08:30–17:30'}
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="space-y-4">
                    {/* Current today status */}
                    <div className="grid grid-cols-2 gap-2.5 text-sm">
                        <div className="rounded-lg border p-2.5">
                            <div className="text-xs text-muted-foreground">
                                Clock-In
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 font-semibold tabular-nums">
                                <LogIn className="size-3.5 text-emerald-600" />
                                {todayRecord?.clock_in_at ?? '--:--'}
                            </div>
                            {todayRecord?.clock_in_source && (
                                <div className="text-[11px] text-muted-foreground">
                                    {attendanceSourceLabel[
                                        todayRecord.clock_in_source
                                    ] ?? todayRecord.clock_in_source}
                                    {todayRecord.clock_in_distance_m !== null
                                        ? ` · ${todayRecord.clock_in_distance_m} m`
                                        : ''}
                                </div>
                            )}
                        </div>
                        <div className="rounded-lg border p-2.5">
                            <div className="text-xs text-muted-foreground">
                                Clock-Out
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 font-semibold tabular-nums">
                                <LogOut className="size-3.5 text-sky-600" />
                                {todayRecord?.clock_out_at ?? '--:--'}
                            </div>
                            {todayRecord?.work_minutes ? (
                                <div className="text-[11px] text-muted-foreground">
                                    Durasi{' '}
                                    {formatMinutes(todayRecord.work_minutes)}
                                </div>
                            ) : null}
                        </div>
                    </div>

                    {isClockedIn && isClockedOut ? (
                        <Alert className="border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200">
                            <CheckCircle2 className="size-4" />
                            <AlertDescription>
                                Absensi hari ini lengkap (
                                {todayRecord?.work_mode.toUpperCase()}). Terima
                                kasih atas kerja keras Anda!
                            </AlertDescription>
                        </Alert>
                    ) : (
                        <div className="space-y-3.5">
                            {/* Mode selector (only before Clock-In) */}
                            {!isClockedIn && (
                                <div className="grid gap-1.5">
                                    <Label>Mode Kerja</Label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <Button
                                            type="button"
                                            variant={
                                                form.data.work_mode === 'wfo'
                                                    ? 'default'
                                                    : 'outline'
                                            }
                                            size="sm"
                                            onClick={() =>
                                                form.setData('work_mode', 'wfo')
                                            }
                                        >
                                            WFO (Kantor)
                                        </Button>
                                        <Button
                                            type="button"
                                            variant={
                                                form.data.work_mode === 'wfa'
                                                    ? 'default'
                                                    : 'outline'
                                            }
                                            size="sm"
                                            disabled={!allowWfa}
                                            onClick={() =>
                                                form.setData('work_mode', 'wfa')
                                            }
                                        >
                                            WFA (Remote)
                                        </Button>
                                    </div>
                                    <InputError
                                        message={form.errors.work_mode}
                                    />
                                </div>
                            )}

                            {/* GPS Capture */}
                            <div className="space-y-2 rounded-lg border p-3">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 text-sm font-medium">
                                        <MapPin className="size-4 text-muted-foreground" />
                                        Lokasi GPS
                                        {form.data.work_mode === 'wfo' &&
                                            branch?.latitude !== null && (
                                                <span className="text-xs font-normal text-destructive">
                                                    *
                                                </span>
                                            )}
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={locate}
                                        disabled={locating}
                                    >
                                        {locating ? (
                                            <Spinner />
                                        ) : (
                                            <LocateFixed className="mr-1.5 size-3.5" />
                                        )}
                                        {coords ? 'Perbarui' : 'Ambil Lokasi'}
                                    </Button>
                                </div>
                                {coords ? (
                                    <div className="text-xs text-muted-foreground">
                                        <span className="font-mono">
                                            {coords.lat.toFixed(5)},{' '}
                                            {coords.lng.toFixed(5)}
                                        </span>{' '}
                                        (±{coords.accuracy} m)
                                        {distanceM !== null && (
                                            <span
                                                className={`ml-1 font-medium ${outOfRadius ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}
                                            >
                                                ·{' '}
                                                {distanceM.toLocaleString(
                                                    'id-ID',
                                                )}{' '}
                                                m dari kantor
                                            </span>
                                        )}
                                    </div>
                                ) : (
                                    <p className="text-xs text-muted-foreground">
                                        {form.data.work_mode === 'wfo'
                                            ? `Radius validasi kantor: ${branch?.geofence_radius_m ?? 150} meter.`
                                            : 'Opsional untuk WFA — lokasi tetap dicatat jika diaktifkan.'}
                                    </p>
                                )}
                                <AttendanceMiniMap
                                    office={
                                        branch &&
                                        branch.latitude !== null &&
                                        branch.longitude !== null
                                            ? {
                                                  name: branch.name,
                                                  code: branch.code,
                                                  lat: branch.latitude,
                                                  lng: branch.longitude,
                                                  radiusMeters:
                                                      branch.geofence_radius_m,
                                              }
                                            : null
                                    }
                                    userCoords={coords}
                                    outOfRadius={outOfRadius}
                                    distanceMeters={distanceM}
                                    workMode={form.data.work_mode}
                                />
                                {outOfRadius && (
                                    <p className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                                        <AlertTriangle className="size-3.5 shrink-0" />
                                        Di luar radius kantor — tetap bisa masuk
                                        tetapi ditandai perlu tinjauan HR.
                                    </p>
                                )}
                                {geoError && (
                                    <p className="text-xs text-destructive">
                                        {geoError}
                                    </p>
                                )}
                                <InputError message={form.errors.lat} />
                            </div>

                            {/* Optional / Required Selfie */}
                            <div className="space-y-2 rounded-lg border p-3">
                                <Label className="flex items-center gap-1.5">
                                    <Camera className="size-4 text-muted-foreground" />
                                    Foto Selfie{' '}
                                    {requireSelfie ? (
                                        <span className="text-destructive">
                                            *
                                        </span>
                                    ) : (
                                        <span className="text-xs font-normal text-muted-foreground">
                                            (Opsional)
                                        </span>
                                    )}
                                </Label>
                                <Input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    capture="user"
                                    onChange={handleSelfieChange}
                                />
                                {selfiePreview && (
                                    <img
                                        src={selfiePreview}
                                        alt="Pratinjau selfie"
                                        className="h-28 w-28 rounded-md border object-cover"
                                    />
                                )}
                                <InputError message={form.errors.selfie} />
                            </div>

                            {/* Notes */}
                            <div className="grid gap-1.5">
                                <Label htmlFor="clock-notes">
                                    Catatan (Opsional)
                                </Label>
                                <Input
                                    id="clock-notes"
                                    value={form.data.notes}
                                    onChange={(e) =>
                                        form.setData('notes', e.target.value)
                                    }
                                    placeholder={
                                        form.data.work_mode === 'wfa'
                                            ? 'Mis. Kerja dari rumah, meeting klien'
                                            : 'Keterangan tambahan'
                                    }
                                />
                            </div>

                            <InputError
                                message={
                                    (form.errors as Record<string, string>)
                                        .clock_in ||
                                    (form.errors as Record<string, string>)
                                        .clock_out
                                }
                            />

                            <Button
                                type="button"
                                className="w-full"
                                size="lg"
                                disabled={form.processing}
                                onClick={() =>
                                    submitClock(isClockedIn ? 'out' : 'in')
                                }
                            >
                                {form.processing ? (
                                    <Spinner />
                                ) : isClockedIn ? (
                                    <LogOut className="mr-2 size-4" />
                                ) : (
                                    <LogIn className="mr-2 size-4" />
                                )}
                                {isClockedIn
                                    ? 'Clock-Out Sekarang'
                                    : `Clock-In (${form.data.work_mode.toUpperCase()})`}
                            </Button>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Personal Monthly History */}
            <Card className="lg:col-span-3">
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Clock className="size-4" />
                            Riwayat Kehadiran Saya
                        </CardTitle>
                        <CardDescription>
                            Hadir {monthlyStats.hadir} hari · Telat{' '}
                            {monthlyStats.telat}× (
                            {formatMinutes(monthlyStats.telatMenit)}) ·
                            Cuti/Sakit {monthlyStats.cuti} hari
                        </CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
                            <button
                                type="button"
                                onClick={() => setHistoryView('heatmap')}
                                aria-label="Tampilan kalender heatmap"
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                                    historyView === 'heatmap'
                                        ? 'border-border bg-card text-foreground'
                                        : 'border-transparent text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <Calendar className="size-3.5" />
                                <span className="hidden sm:inline">
                                    Kalender
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setHistoryView('table')}
                                aria-label="Tampilan daftar tabel"
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                                    historyView === 'table'
                                        ? 'border-border bg-card text-foreground'
                                        : 'border-transparent text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <List className="size-3.5" />
                                <span className="hidden sm:inline">Daftar</span>
                            </button>
                        </div>
                        <Select value={month} onValueChange={handleMonthChange}>
                            <SelectTrigger
                                className="h-9 w-44 text-xs"
                                aria-label="Pilih bulan riwayat kehadiran"
                            >
                                <Calendar className="size-3.5 shrink-0 text-muted-foreground" />
                                <SelectValue placeholder="Pilih Bulan" />
                            </SelectTrigger>
                            <SelectContent>
                                {availableMonths.map((m) => (
                                    <SelectItem key={m.value} value={m.value}>
                                        {m.label}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Compact Personal Monthly Summary Strip */}
                    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/25 px-3 py-2 text-xs">
                        <span className="font-medium text-muted-foreground">
                            Ringkasan:
                        </span>
                        <Badge variant="success">
                            Hadir {mySummary.present}
                        </Badge>
                        <Badge variant="warning">
                            Telat {mySummary.late}
                            {mySummary.late_minutes > 0
                                ? ` (${mySummary.late_minutes} mnt)`
                                : ''}
                        </Badge>
                        <Badge variant="info">WFA {mySummary.wfa}</Badge>
                        <Badge variant="secondary">
                            Cuti/Sakit {mySummary.leave_sick}
                        </Badge>
                        {mySummary.incomplete > 0 && (
                            <Badge variant="destructive">
                                Belum Pulang {mySummary.incomplete}
                            </Badge>
                        )}
                        <span className="ml-auto font-medium tabular-nums">
                            Total Kerja:{' '}
                            {formatMinutes(mySummary.total_work_minutes)}
                        </span>
                    </div>

                    {historyView === 'heatmap' ? (
                        <AttendanceHeatmap month={month} records={myHistory} />
                    ) : myHistory.length === 0 ? (
                        <p className="py-8 text-center text-sm text-muted-foreground">
                            Belum ada data kehadiran di bulan ini.
                        </p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b text-left text-xs text-muted-foreground">
                                        <th className="py-2 pr-3 font-medium">
                                            Tanggal
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Mode
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Masuk
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Pulang
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Durasi
                                        </th>
                                        <th className="py-2 font-medium">
                                            Status
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {myHistory.map((row) => (
                                        <tr key={row.id} className="align-top">
                                            <td className="py-2.5 pr-3 font-medium whitespace-nowrap">
                                                {formatDateId(row.work_date)}
                                                {row.needs_review && (
                                                    <Badge
                                                        variant="warning"
                                                        className="ml-1.5"
                                                    >
                                                        Review
                                                    </Badge>
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3 text-xs text-muted-foreground uppercase">
                                                {row.work_mode}
                                            </td>
                                            <td className="py-2.5 pr-3 tabular-nums">
                                                <div>
                                                    {row.clock_in_at ?? '-'}
                                                </div>
                                                {row.late_minutes > 0 && (
                                                    <div className="text-[11px] text-destructive">
                                                        +{row.late_minutes} mnt
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-2.5 pr-3 tabular-nums">
                                                {row.clock_out_at ?? '-'}
                                            </td>
                                            <td className="py-2.5 pr-3 text-muted-foreground tabular-nums">
                                                {formatMinutes(
                                                    row.work_minutes,
                                                )}
                                            </td>
                                            <td className="py-2.5">
                                                <Badge
                                                    variant={statusVariant(
                                                        row.status,
                                                    )}
                                                >
                                                    {attendanceStatusLabel[
                                                        row.status
                                                    ] ?? row.status}
                                                </Badge>
                                                {row.notes && (
                                                    <div
                                                        className="mt-1 max-w-[200px] truncate text-[11px] text-muted-foreground"
                                                        title={row.notes}
                                                    >
                                                        {row.notes}
                                                    </div>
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
        </div>
    );
}
