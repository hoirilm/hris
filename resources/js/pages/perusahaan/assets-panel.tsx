import { useForm } from '@inertiajs/react';
import { ArrowLeftRight, History, Laptop, Plus } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Textarea } from '@/components/ui/textarea';
import { formatDateId, formatDateTimeId } from '@/lib/format';
import type { CompanyAssetRow, CompanyOptions } from './types';

const assetCatLabel: Record<string, string> = {
    laptop: 'Laptop',
    phone: 'HP / Perangkat',
    monitor: 'Monitor',
    peripheral: 'Aksesori',
    vehicle: 'Kendaraan',
    access_card: 'Kartu Akses',
    uniform: 'Seragam',
    other: 'Lainnya',
};

const statusMeta: Record<
    string,
    { label: string; variant: 'success' | 'info' | 'warning' | 'destructive' | 'secondary' }
> = {
    available: { label: 'Tersedia', variant: 'success' },
    borrowed: { label: 'Dipinjam', variant: 'info' },
    returned: { label: 'Dikembalikan', variant: 'secondary' },
    damaged: { label: 'Rusak', variant: 'warning' },
    lost: { label: 'Hilang', variant: 'destructive' },
};

const condLabel: Record<string, string> = {
    good: 'Baik',
    fair: 'Cukup',
    damaged: 'Rusak',
    lost: 'Hilang',
};

const eventLabel: Record<string, string> = {
    created: 'Terdaftar di stok',
    assigned: 'Diserahkan',
    transferred: 'Dipindah tangan',
    returned: 'Dikembalikan',
    status_changed: 'Ubah kondisi',
};

type Props = {
    items: CompanyAssetRow[];
    options: CompanyOptions;
    canManage: boolean;
};

export function AssetsPanel({ items, options, canManage }: Props) {
    const [createOpen, setCreateOpen] = useState(false);
    const [handoverTarget, setHandoverTarget] =
        useState<CompanyAssetRow | null>(null);
    const [historyTarget, setHistoryTarget] =
        useState<CompanyAssetRow | null>(null);
    const [statusFilter, setStatusFilter] = useState('all');

    const createForm = useForm({
        asset_name: '',
        category: 'laptop',
        asset_code: '',
        branch_id: '',
        employee_id: '',
        condition: 'good',
        notes: '',
    });

    const handoverForm = useForm({
        action: 'assign' as 'assign' | 'transfer' | 'return' | 'condition',
        employee_id: '',
        condition: 'good',
        notes: '',
    });

    const filtered = items.filter(
        (a) => statusFilter === 'all' || a.status === statusFilter,
    );

    const stats = {
        total: items.length,
        available: items.filter((a) => a.status === 'available').length,
        borrowed: items.filter((a) => a.status === 'borrowed').length,
        issue: items.filter(
            (a) => a.status === 'damaged' || a.status === 'lost',
        ).length,
    };

    const openHandover = (a: CompanyAssetRow) => {
        setHandoverTarget(a);
        handoverForm.setData({
            action: a.employee ? 'transfer' : 'assign',
            employee_id: '',
            condition: a.condition,
            notes: '',
        });
    };

    const submitCreate = (e: React.FormEvent) => {
        e.preventDefault();
        createForm.post('/perusahaan/aset', {
            preserveScroll: true,
            onSuccess: () => {
                createForm.reset();
                setCreateOpen(false);
            },
        });
    };

    const submitHandover = (e: React.FormEvent) => {
        e.preventDefault();
        if (!handoverTarget) return;
        handoverForm.post(`/perusahaan/aset/${handoverTarget.id}/serah-terima`, {
            preserveScroll: true,
            onSuccess: () => setHandoverTarget(null),
        });
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-base font-semibold text-foreground">
                        {canManage ? 'Inventaris Aset Perusahaan' : 'Aset Saya'}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        {canManage
                            ? 'Kelola stok aset, peminjam aktif, kondisi, dan riwayat serah terima.'
                            : 'Daftar aset perusahaan yang saat ini tercatat atas nama Anda.'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Select
                        value={statusFilter}
                        onValueChange={setStatusFilter}
                    >
                        <SelectTrigger className="h-9 w-[150px]">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Status</SelectItem>
                            <SelectItem value="available">Tersedia</SelectItem>
                            <SelectItem value="borrowed">Dipinjam</SelectItem>
                            <SelectItem value="damaged">Rusak</SelectItem>
                            <SelectItem value="lost">Hilang</SelectItem>
                        </SelectContent>
                    </Select>
                    {canManage && (
                        <Button size="sm" onClick={() => setCreateOpen(true)}>
                            <Plus className="size-4" />
                            Tambah Aset
                        </Button>
                    )}
                </div>
            </div>

            {canManage && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Card className="py-3">
                        <CardContent className="px-4">
                            <p className="text-xs text-muted-foreground">
                                Total Aset
                            </p>
                            <p className="text-xl font-semibold tabular-nums">
                                {stats.total}
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="py-3">
                        <CardContent className="px-4">
                            <p className="text-xs text-muted-foreground">
                                Stok Tersedia
                            </p>
                            <p className="text-xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                                {stats.available}
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="py-3">
                        <CardContent className="px-4">
                            <p className="text-xs text-muted-foreground">
                                Dipinjam
                            </p>
                            <p className="text-xl font-semibold text-primary tabular-nums">
                                {stats.borrowed}
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="py-3">
                        <CardContent className="px-4">
                            <p className="text-xs text-muted-foreground">
                                Rusak / Hilang
                            </p>
                            <p className="text-xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                                {stats.issue}
                            </p>
                        </CardContent>
                    </Card>
                </div>
            )}

            {filtered.length === 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <EmptyState
                            icon={Laptop}
                            title="Belum ada data aset"
                            description="Aset perusahaan yang tersedia atau sedang dipinjam akan tampil di sini."
                        />
                    </CardContent>
                </Card>
            ) : (
                <Card className="overflow-hidden py-0">
                    <div className="divide-y divide-border">
                        {filtered.map((a) => {
                            const sm = statusMeta[a.status] ?? {
                                label: a.status,
                                variant: 'secondary' as const,
                            };
                            return (
                                <div
                                    key={a.id}
                                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                                >
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-sm font-medium text-foreground">
                                                {a.asset_name}
                                            </span>
                                            {a.asset_code && (
                                                <Badge
                                                    variant="outline"
                                                    className="font-mono text-[11px]"
                                                >
                                                    {a.asset_code}
                                                </Badge>
                                            )}
                                            <Badge variant={sm.variant}>
                                                {sm.label}
                                            </Badge>
                                            <Badge variant="secondary">
                                                {assetCatLabel[a.category] ??
                                                    a.category}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            Kondisi:{' '}
                                            {condLabel[a.condition] ??
                                                a.condition}
                                            {a.branch
                                                ? ` · ${a.branch.name}`
                                                : ''}
                                            {a.employee
                                                ? ` · Pemegang: ${a.employee.full_name} (${a.employee.nip})`
                                                : ' · Belum dipinjamkan'}
                                            {a.assigned_date
                                                ? ` · Sejak ${formatDateId(a.assigned_date)}`
                                                : ''}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setHistoryTarget(a)}
                                        >
                                            <History className="size-3.5" />
                                            Riwayat
                                        </Button>
                                        {canManage && (
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() => openHandover(a)}
                                            >
                                                <ArrowLeftRight className="size-3.5" />
                                                Serah Terima
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </Card>
            )}

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Tambah Aset Perusahaan</DialogTitle>
                        <DialogDescription>
                            Kosongkan pemegang jika aset masuk ke stok tersedia.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitCreate} className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="as-name">Nama Aset</Label>
                                <Input
                                    id="as-name"
                                    value={createForm.data.asset_name}
                                    onChange={(e) =>
                                        createForm.setData(
                                            'asset_name',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="as-code">Kode / Serial</Label>
                                <Input
                                    id="as-code"
                                    value={createForm.data.asset_code}
                                    onChange={(e) =>
                                        createForm.setData(
                                            'asset_code',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Kategori</Label>
                                <Select
                                    value={createForm.data.category}
                                    onValueChange={(v) =>
                                        createForm.setData('category', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(assetCatLabel).map(
                                            ([k, lbl]) => (
                                                <SelectItem key={k} value={k}>
                                                    {lbl}
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label>Kondisi</Label>
                                <Select
                                    value={createForm.data.condition}
                                    onValueChange={(v) =>
                                        createForm.setData('condition', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(condLabel).map(
                                            ([k, lbl]) => (
                                                <SelectItem key={k} value={k}>
                                                    {lbl}
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Cabang (opsional)</Label>
                                <Select
                                    value={createForm.data.branch_id || 'none'}
                                    onValueChange={(v) =>
                                        createForm.setData(
                                            'branch_id',
                                            v === 'none' ? '' : v,
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih cabang" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            — Tanpa cabang —
                                        </SelectItem>
                                        {options.branches.map((b) => (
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
                            <div className="space-y-1.5">
                                <Label>Pemegang Awal (opsional)</Label>
                                <Select
                                    value={
                                        createForm.data.employee_id || 'none'
                                    }
                                    onValueChange={(v) =>
                                        createForm.setData(
                                            'employee_id',
                                            v === 'none' ? '' : v,
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Stok tersedia" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            — Stok tersedia —
                                        </SelectItem>
                                        {options.employees.map((e) => (
                                            <SelectItem
                                                key={e.id}
                                                value={String(e.id)}
                                            >
                                                {e.full_name} ({e.nip})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="as-notes">Catatan</Label>
                            <Textarea
                                id="as-notes"
                                rows={2}
                                value={createForm.data.notes}
                                onChange={(e) =>
                                    createForm.setData('notes', e.target.value)
                                }
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCreateOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={createForm.processing}
                            >
                                Simpan Aset
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={handoverTarget !== null}
                onOpenChange={(o) => !o && setHandoverTarget(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Serah Terima Aset</DialogTitle>
                        <DialogDescription>
                            {handoverTarget?.asset_name}
                            {handoverTarget?.asset_code
                                ? ` (${handoverTarget.asset_code})`
                                : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitHandover} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label>Tindakan</Label>
                            <Select
                                value={handoverForm.data.action}
                                onValueChange={(v) =>
                                    handoverForm.setData(
                                        'action',
                                        v as typeof handoverForm.data.action,
                                    )
                                }
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="assign">
                                        Serahkan ke Karyawan
                                    </SelectItem>
                                    <SelectItem value="transfer">
                                        Pindah Tangan
                                    </SelectItem>
                                    <SelectItem value="return">
                                        Kembalikan ke Stok
                                    </SelectItem>
                                    <SelectItem value="condition">
                                        Perbarui Kondisi
                                    </SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        {(handoverForm.data.action === 'assign' ||
                            handoverForm.data.action === 'transfer') && (
                            <div className="space-y-1.5">
                                <Label>Penerima</Label>
                                <Select
                                    value={handoverForm.data.employee_id}
                                    onValueChange={(v) =>
                                        handoverForm.setData('employee_id', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih karyawan..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {options.employees.map((e) => (
                                            <SelectItem
                                                key={e.id}
                                                value={String(e.id)}
                                            >
                                                {e.full_name} ({e.nip})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <Label>Kondisi Aset</Label>
                            <Select
                                value={handoverForm.data.condition}
                                onValueChange={(v) =>
                                    handoverForm.setData('condition', v)
                                }
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.entries(condLabel).map(
                                        ([k, lbl]) => (
                                            <SelectItem key={k} value={k}>
                                                {lbl}
                                            </SelectItem>
                                        ),
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="ho-notes">Catatan BAST</Label>
                            <Textarea
                                id="ho-notes"
                                rows={2}
                                value={handoverForm.data.notes}
                                onChange={(e) =>
                                    handoverForm.setData(
                                        'notes',
                                        e.target.value,
                                    )
                                }
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setHandoverTarget(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={handoverForm.processing}
                            >
                                Simpan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={historyTarget !== null}
                onOpenChange={(o) => !o && setHistoryTarget(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Riwayat Serah Terima</DialogTitle>
                        <DialogDescription>
                            {historyTarget?.asset_name}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="max-h-[55vh] divide-y divide-border overflow-y-auto">
                        {historyTarget?.handovers.length ? (
                            historyTarget.handovers.map((h) => (
                                <div key={h.id} className="space-y-1 py-2.5 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="font-medium text-foreground">
                                            {eventLabel[h.event_type] ??
                                                h.event_type}
                                        </span>
                                        <Badge variant="outline">
                                            {condLabel[h.condition] ??
                                                h.condition}
                                        </Badge>
                                    </div>
                                    {(h.from_name || h.to_name) && (
                                        <p className="text-muted-foreground">
                                            {h.from_name ? `${h.from_name} → ` : ''}
                                            {h.to_name ?? 'Stok Perusahaan'}
                                        </p>
                                    )}
                                    {h.notes && (
                                        <p className="text-muted-foreground">
                                            {h.notes}
                                        </p>
                                    )}
                                    <p className="text-[11px] text-muted-foreground tabular-nums">
                                        {formatDateTimeId(h.created_at)} ·{' '}
                                        {h.actor_name}
                                    </p>
                                </div>
                            ))
                        ) : (
                            <p className="py-6 text-center text-xs text-muted-foreground">
                                Belum ada catatan serah terima.
                            </p>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
