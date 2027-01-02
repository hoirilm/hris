import { Head, useForm } from '@inertiajs/react';
import {
    Building2,
    Camera,
    Clock,
    ExternalLink,
    MapPin,
    Pencil,
    Plus,
    Radar,
    Users,
} from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { LocationPickerMap } from '@/components/location-picker-map';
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';

type Branch = {
    id: number;
    code: string;
    name: string;
    city: string | null;
    address: string | null;
    timezone: string;
    latitude: number | null;
    longitude: number | null;
    geofence_radius_m: number;
    require_selfie_wfo: boolean;
    require_selfie_wfa: boolean;
    is_head_office: boolean;
    is_active: boolean;
    active_employees_count: number;
};

const timezoneLabel: Record<string, string> = {
    'Asia/Jakarta': 'WIB',
    'Asia/Makassar': 'WITA',
    'Asia/Jayapura': 'WIT',
};

const radiusPresets = [50, 100, 150, 300, 500];

export default function PengaturanCabang({ branches }: { branches: Branch[] }) {
    const [open, setOpen] = useState(false);
    const [editing, setEditing] = useState<Branch | null>(null);

    const form = useForm({
        code: '',
        name: '',
        city: '',
        address: '',
        timezone: 'Asia/Jakarta',
        latitude: '',
        longitude: '',
        geofence_radius_m: '150',
        require_selfie_wfo: false,
        require_selfie_wfa: true,
        is_head_office: false,
        is_active: true,
    });

    const openCreate = () => {
        setEditing(null);
        form.reset();
        setOpen(true);
    };

    const openEdit = (b: Branch) => {
        setEditing(b);
        form.setData({
            code: b.code,
            name: b.name,
            city: b.city ?? '',
            address: b.address ?? '',
            timezone: b.timezone,
            latitude: b.latitude !== null ? String(b.latitude) : '',
            longitude: b.longitude !== null ? String(b.longitude) : '',
            geofence_radius_m: String(b.geofence_radius_m),
            require_selfie_wfo: b.require_selfie_wfo,
            require_selfie_wfa: b.require_selfie_wfa,
            is_head_office: b.is_head_office,
            is_active: b.is_active,
        });
        setOpen(true);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editing) {
            form.put(`/pengaturan/cabang/${editing.id}`, {
                onSuccess: () => setOpen(false),
            });
        } else {
            form.post('/pengaturan/cabang', {
                onSuccess: () => setOpen(false),
            });
        }
    };

    const totalEmployees = branches.reduce(
        (sum, b) => sum + b.active_employees_count,
        0,
    );
    const configuredGpsCount = branches.filter(
        (b) => b.latitude !== null && b.longitude !== null,
    ).length;
    const avgRadius =
        branches.length > 0
            ? Math.round(
                  branches.reduce((sum, b) => sum + b.geofence_radius_m, 0) /
                      branches.length,
              )
            : 0;
    const parsedRadius = Math.max(
        20,
        Math.min(5000, Number(form.data.geofence_radius_m) || 150),
    );

    return (
        <>
            <Head title="Cabang & GPS" />
            <div className="flex flex-1 flex-col gap-5">
                {/* Header */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                            <MapPin className="size-5 shrink-0 text-primary" />
                            Cabang &amp; Titik GPS
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Atur lokasi peta, radius geofence absensi WFO, zona
                            waktu, dan kebijakan selfie per cabang.
                        </p>
                    </div>
                    <Button size="sm" onClick={openCreate}>
                        <Plus className="size-4" />
                        Tambah Cabang
                    </Button>
                </div>

                {/* KPI Summary Strip */}
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between gap-3">
                            <div>
                                <div className="text-xs text-muted-foreground">
                                    Cabang Terdaftar
                                </div>
                                <div className="mt-0.5 text-2xl font-semibold tabular-nums">
                                    {branches.length}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                    {configuredGpsCount} dari {branches.length}{' '}
                                    memiliki titik GPS
                                </div>
                            </div>
                            <span className="flex size-10 items-center justify-center rounded-xl bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300">
                                <Building2 className="size-5" />
                            </span>
                        </CardContent>
                    </Card>
                    <Card className="py-4">
                        <CardContent className="flex items-center justify-between gap-3">
                            <div>
                                <div className="text-xs text-muted-foreground">
                                    Karyawan Aktif
                                </div>
                                <div className="mt-0.5 text-2xl font-semibold tabular-nums">
                                    {totalEmployees}
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                    Tercakup di seluruh lokasi
                                </div>
                            </div>
                            <span className="flex size-10 items-center justify-center rounded-xl bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300">
                                <Users className="size-5" />
                            </span>
                        </CardContent>
                    </Card>
                    <Card className="col-span-2 py-3 sm:col-span-1 sm:py-4">
                        <CardContent className="flex items-center justify-between gap-3">
                            <div>
                                <div className="text-xs text-muted-foreground">
                                    Rata-rata Geofence
                                </div>
                                <div className="mt-0.5 text-2xl font-semibold tabular-nums">
                                    {avgRadius}{' '}
                                    <span className="text-sm font-normal text-muted-foreground">
                                        meter
                                    </span>
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                    Radius toleransi absen WFO
                                </div>
                            </div>
                            <span className="flex size-10 items-center justify-center rounded-xl bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300">
                                <Radar className="size-5" />
                            </span>
                        </CardContent>
                    </Card>
                </div>

                {/* Branch Cards Grid */}
                <section className="space-y-4 border-t border-border/70 pt-5">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                            Daftar Cabang ({branches.length})
                        </h2>
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {branches.map((b) => {
                            const hasGps =
                                b.latitude !== null && b.longitude !== null;
                            return (
                                <Card
                                    key={b.id}
                                    className="flex flex-col justify-between transition-colors hover:border-primary/40"
                                >
                                    <CardHeader className="pb-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <CardTitle className="flex flex-wrap items-center gap-1.5 text-base">
                                                    <span className="truncate">
                                                        {b.name}
                                                    </span>
                                                    {b.is_head_office && (
                                                        <Badge variant="default">
                                                            Pusat
                                                        </Badge>
                                                    )}
                                                    {!b.is_active && (
                                                        <Badge variant="outline">
                                                            Nonaktif
                                                        </Badge>
                                                    )}
                                                </CardTitle>
                                                <CardDescription className="mt-0.5">
                                                    <span className="font-mono font-medium text-foreground/80">
                                                        {b.code}
                                                    </span>{' '}
                                                    · {b.city ?? '-'}
                                                </CardDescription>
                                            </div>
                                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                                                <Building2 className="size-4" />
                                            </span>
                                        </div>
                                    </CardHeader>
                                    <CardContent className="flex flex-1 flex-col justify-between gap-3.5 text-sm">
                                        <div className="space-y-2.5">
                                            <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                                                {b.address ??
                                                    'Alamat belum diisi'}
                                            </p>

                                            <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/25 px-2.5 py-2 text-xs">
                                                <div className="flex min-w-0 items-center gap-1.5">
                                                    <MapPin
                                                        className={`size-3.5 shrink-0 ${hasGps ? 'text-teal-600 dark:text-teal-400' : 'text-amber-500'}`}
                                                    />
                                                    <span className="truncate font-mono">
                                                        {hasGps
                                                            ? `${b.latitude?.toFixed(5)}, ${b.longitude?.toFixed(5)}`
                                                            : 'Titik GPS belum diatur'}
                                                    </span>
                                                </div>
                                                {hasGps && (
                                                    <a
                                                        href={`https://www.google.com/maps?q=${b.latitude},${b.longitude}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex shrink-0 items-center gap-0.5 font-medium text-primary hover:underline"
                                                        title="Buka di Google Maps"
                                                    >
                                                        Peta
                                                        <ExternalLink className="size-2.5" />
                                                    </a>
                                                )}
                                            </div>

                                            <div className="flex flex-wrap gap-1.5">
                                                <Badge
                                                    variant="info"
                                                    className="gap-1 font-normal"
                                                >
                                                    <Radar className="size-3" />
                                                    Radius {
                                                        b.geofence_radius_m
                                                    }{' '}
                                                    m
                                                </Badge>
                                                <Badge
                                                    variant="outline"
                                                    className="gap-1 font-normal"
                                                >
                                                    <Clock className="size-3" />
                                                    {timezoneLabel[
                                                        b.timezone
                                                    ] ?? b.timezone}
                                                </Badge>
                                                <Badge
                                                    variant="secondary"
                                                    className="gap-1 font-normal"
                                                >
                                                    <Users className="size-3" />
                                                    {
                                                        b.active_employees_count
                                                    }{' '}
                                                    karyawan
                                                </Badge>
                                                {(b.require_selfie_wfo ||
                                                    b.require_selfie_wfa) && (
                                                    <Badge
                                                        variant="outline"
                                                        className="gap-1 font-normal"
                                                    >
                                                        <Camera className="size-3" />
                                                        Selfie{' '}
                                                        {[
                                                            b.require_selfie_wfo
                                                                ? 'WFO'
                                                                : null,
                                                            b.require_selfie_wfa
                                                                ? 'WFA'
                                                                : null,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' & ')}
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>

                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="w-full"
                                            onClick={() => openEdit(b)}
                                        >
                                            <Pencil className="size-3.5" />
                                            Ubah &amp; Atur Lokasi
                                        </Button>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                </section>

                {/* Create / Edit Dialog with Interactive Location Picker */}
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent className="max-h-[92vh] w-[95vw] overflow-y-auto p-6 sm:max-w-4xl">
                        <DialogHeader>
                            <DialogTitle>
                                {editing
                                    ? `Ubah ${editing.name}`
                                    : 'Tambah Cabang Baru'}
                            </DialogTitle>
                            <DialogDescription>
                                Cari alamat, klik langsung pada peta, atau geser
                                pin <strong>K</strong> untuk menentukan titik
                                koordinat &amp; radius geofence kantor.
                            </DialogDescription>
                        </DialogHeader>

                        <form onSubmit={submit} className="space-y-5 pt-1">
                            <div className="grid gap-6 md:grid-cols-12">
                                {/* Left: Branch Metadata & Rules */}
                                <div className="space-y-3.5 md:col-span-5">
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="grid gap-1.5">
                                            <Label>Kode Cabang *</Label>
                                            <Input
                                                value={form.data.code}
                                                onChange={(e) =>
                                                    form.setData(
                                                        'code',
                                                        e.target.value.toUpperCase(),
                                                    )
                                                }
                                                placeholder="MDN"
                                                required
                                            />
                                            <InputError
                                                message={form.errors.code}
                                            />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>Kota</Label>
                                            <Input
                                                value={form.data.city}
                                                onChange={(e) =>
                                                    form.setData(
                                                        'city',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Surabaya"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid gap-1.5">
                                        <Label>Nama Cabang *</Label>
                                        <Input
                                            value={form.data.name}
                                            onChange={(e) =>
                                                form.setData(
                                                    'name',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Cabang Surabaya"
                                            required
                                        />
                                        <InputError
                                            message={form.errors.name}
                                        />
                                    </div>

                                    <div className="grid gap-1.5">
                                        <Label>Alamat</Label>
                                        <Input
                                            value={form.data.address}
                                            onChange={(e) =>
                                                form.setData(
                                                    'address',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Jl. Contoh No. 123"
                                        />
                                    </div>

                                    <div className="grid gap-1.5">
                                        <Label>Zona Waktu</Label>
                                        <Select
                                            value={form.data.timezone}
                                            onValueChange={(v) =>
                                                form.setData('timezone', v)
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="Asia/Jakarta">
                                                    WIB (Asia/Jakarta)
                                                </SelectItem>
                                                <SelectItem value="Asia/Makassar">
                                                    WITA (Asia/Makassar)
                                                </SelectItem>
                                                <SelectItem value="Asia/Jayapura">
                                                    WIT (Asia/Jayapura)
                                                </SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <Label
                                                htmlFor="radius-input"
                                                className="text-xs font-semibold"
                                            >
                                                Radius Geofence
                                            </Label>
                                            <div className="flex items-center gap-1">
                                                <Input
                                                    id="radius-input"
                                                    type="number"
                                                    min={20}
                                                    max={5000}
                                                    value={
                                                        form.data
                                                            .geofence_radius_m
                                                    }
                                                    onChange={(e) =>
                                                        form.setData(
                                                            'geofence_radius_m',
                                                            e.target.value,
                                                        )
                                                    }
                                                    className="h-7 w-20 text-right text-xs tabular-nums"
                                                    required
                                                />
                                                <span className="text-xs text-muted-foreground">
                                                    m
                                                </span>
                                            </div>
                                        </div>
                                        <input
                                            type="range"
                                            min={20}
                                            max={1000}
                                            step={10}
                                            value={Math.min(1000, parsedRadius)}
                                            onChange={(e) =>
                                                form.setData(
                                                    'geofence_radius_m',
                                                    e.target.value,
                                                )
                                            }
                                            className="w-full accent-teal-600"
                                            aria-label="Geser radius geofence"
                                        />
                                        <div className="flex flex-wrap gap-1.5">
                                            {radiusPresets.map((preset) => (
                                                <button
                                                    key={preset}
                                                    type="button"
                                                    onClick={() =>
                                                        form.setData(
                                                            'geofence_radius_m',
                                                            String(preset),
                                                        )
                                                    }
                                                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                                        parsedRadius === preset
                                                            ? 'border-primary bg-primary text-primary-foreground'
                                                            : 'bg-background hover:bg-muted'
                                                    }`}
                                                >
                                                    {preset} m
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-2.5 pt-1 text-xs">
                                        <label className="flex items-center gap-2">
                                            <Checkbox
                                                checked={
                                                    form.data.require_selfie_wfo
                                                }
                                                onCheckedChange={(v) =>
                                                    form.setData(
                                                        'require_selfie_wfo',
                                                        Boolean(v),
                                                    )
                                                }
                                            />
                                            Wajib selfie WFO
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <Checkbox
                                                checked={
                                                    form.data.require_selfie_wfa
                                                }
                                                onCheckedChange={(v) =>
                                                    form.setData(
                                                        'require_selfie_wfa',
                                                        Boolean(v),
                                                    )
                                                }
                                            />
                                            Wajib selfie WFA
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <Checkbox
                                                checked={
                                                    form.data.is_head_office
                                                }
                                                onCheckedChange={(v) =>
                                                    form.setData(
                                                        'is_head_office',
                                                        Boolean(v),
                                                    )
                                                }
                                            />
                                            Kantor Pusat
                                        </label>
                                        <label className="flex items-center gap-2">
                                            <Checkbox
                                                checked={form.data.is_active}
                                                onCheckedChange={(v) =>
                                                    form.setData(
                                                        'is_active',
                                                        Boolean(v),
                                                    )
                                                }
                                            />
                                            Cabang Aktif
                                        </label>
                                    </div>
                                </div>

                                {/* Right: Interactive Map Picker */}
                                <div className="space-y-2 md:col-span-7">
                                    <Label className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                        Titik Lokasi Kantor (Peta Interaktif)
                                    </Label>
                                    {open && (
                                        <LocationPickerMap
                                            lat={form.data.latitude}
                                            lng={form.data.longitude}
                                            radiusMeters={parsedRadius}
                                            onChange={(nextLat, nextLng) =>
                                                form.setData((prev) => ({
                                                    ...prev,
                                                    latitude: nextLat,
                                                    longitude: nextLng,
                                                }))
                                            }
                                            onSelectAddress={(addr) => {
                                                if (!form.data.address) {
                                                    form.setData(
                                                        'address',
                                                        addr,
                                                    );
                                                }
                                            }}
                                        />
                                    )}
                                    <InputError
                                        message={form.errors.latitude}
                                    />
                                    <InputError
                                        message={form.errors.longitude}
                                    />
                                </div>
                            </div>

                            <DialogFooter className="border-t pt-3">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setOpen(false)}
                                >
                                    Batal
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={form.processing}
                                >
                                    {form.processing && <Spinner />}
                                    {editing
                                        ? 'Simpan Perubahan'
                                        : 'Simpan Cabang'}
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>
        </>
    );
}

PengaturanCabang.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Cabang & GPS', href: '/pengaturan/cabang' },
    ],
};
