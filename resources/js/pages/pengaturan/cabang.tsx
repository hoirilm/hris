import { Head, useForm } from '@inertiajs/react';
import { MapPin, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
            form.put(`/pengaturan/cabang/${editing.id}`, { onSuccess: () => setOpen(false) });
        } else {
            form.post('/pengaturan/cabang', { onSuccess: () => setOpen(false) });
        }
    };

    return (
        <>
            <Head title="Cabang & GPS" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">Cabang & Titik GPS</h1>
                        <p className="text-sm text-muted-foreground">Dasar validasi geofence absensi WFO, zona waktu, dan aturan selfie per cabang.</p>
                    </div>
                    <Button size="sm" onClick={openCreate}><Plus className="mr-1.5 size-4" />Tambah Cabang</Button>
                </div>

                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {branches.map((b) => (
                        <Card key={b.id}>
                            <CardHeader className="flex flex-row items-start justify-between gap-2 pb-3">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        {b.name}
                                        {b.is_head_office && <Badge variant="default">Pusat</Badge>}
                                    </CardTitle>
                                    <CardDescription>{b.code} · {b.city ?? '-'}</CardDescription>
                                </div>
                                <Button variant="ghost" size="icon" onClick={() => openEdit(b)}>
                                    <Pencil className="size-4" />
                                </Button>
                            </CardHeader>
                            <CardContent className="space-y-2 text-sm">
                                <p className="line-clamp-2 text-xs text-muted-foreground">{b.address ?? '-'}</p>
                                <div className="flex items-center gap-1.5 text-xs">
                                    <MapPin className="size-3.5 text-muted-foreground" />
                                    <span className="font-mono">
                                        {b.latitude !== null && b.longitude !== null
                                            ? `${b.latitude.toFixed(5)}, ${b.longitude.toFixed(5)}`
                                            : 'Koordinat belum diisi'}
                                    </span>
                                </div>
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                    <Badge variant="outline">Radius {b.geofence_radius_m} m</Badge>
                                    <Badge variant="outline">{b.timezone}</Badge>
                                    <Badge variant="secondary">{b.active_employees_count} karyawan</Badge>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>

                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent className="max-w-lg">
                        <DialogHeader>
                            <DialogTitle>{editing ? `Ubah ${editing.name}` : 'Tambah Cabang Baru'}</DialogTitle>
                        </DialogHeader>
                        <form onSubmit={submit} className="grid gap-3">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>Kode Cabang *</Label>
                                    <Input value={form.data.code} onChange={(e) => form.setData('code', e.target.value.toUpperCase())} placeholder="MDN" required />
                                    <InputError message={form.errors.code} />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Kota</Label>
                                    <Input value={form.data.city} onChange={(e) => form.setData('city', e.target.value)} />
                                </div>
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Nama Cabang *</Label>
                                <Input value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} required />
                                <InputError message={form.errors.name} />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Alamat</Label>
                                <Input value={form.data.address} onChange={(e) => form.setData('address', e.target.value)} />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>Zona Waktu</Label>
                                    <Select value={form.data.timezone} onValueChange={(v) => form.setData('timezone', v)}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Asia/Jakarta">WIB (Asia/Jakarta)</SelectItem>
                                            <SelectItem value="Asia/Makassar">WITA (Asia/Makassar)</SelectItem>
                                            <SelectItem value="Asia/Jayapura">WIT (Asia/Jayapura)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Radius Geofence (meter)</Label>
                                    <Input type="number" min={20} max={5000} value={form.data.geofence_radius_m} onChange={(e) => form.setData('geofence_radius_m', e.target.value)} required />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="grid gap-1.5">
                                    <Label>Latitude</Label>
                                    <Input type="number" step="any" value={form.data.latitude} onChange={(e) => form.setData('latitude', e.target.value)} placeholder="-6.224912" />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label>Longitude</Label>
                                    <Input type="number" step="any" value={form.data.longitude} onChange={(e) => form.setData('longitude', e.target.value)} placeholder="106.808721" />
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-4 pt-1">
                                <label className="flex items-center gap-2 text-sm">
                                    <Checkbox checked={form.data.require_selfie_wfo} onCheckedChange={(v) => form.setData('require_selfie_wfo', Boolean(v))} />
                                    Wajib selfie WFO
                                </label>
                                <label className="flex items-center gap-2 text-sm">
                                    <Checkbox checked={form.data.require_selfie_wfa} onCheckedChange={(v) => form.setData('require_selfie_wfa', Boolean(v))} />
                                    Wajib selfie WFA
                                </label>
                            </div>
                            <DialogFooter className="mt-2">
                                <Button type="submit" disabled={form.processing}>{form.processing && <Spinner />}Simpan</Button>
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
