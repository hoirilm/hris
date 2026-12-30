import { router, useForm } from '@inertiajs/react';
import {
    Check,
    Download,
    FileText,
    FileUp,
    Laptop,
    Plus,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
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
    DialogTrigger,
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
    assetCategoryLabel,
    assetConditionLabel,
    assetStatusLabel,
    docTypeLabel,
    formatDateId,
} from '@/lib/format';
import type {
    AssetRow,
    DocumentRow,
    EmployeeAbilities,
    EmployeeDetail,
} from './types';

const assetStatusVariant = (
    status: string,
): 'success' | 'info' | 'warning' | 'destructive' | 'outline' => {
    switch (status) {
        case 'returned':
            return 'success';
        case 'borrowed':
            return 'info';
        case 'damaged':
            return 'warning';
        case 'lost':
            return 'destructive';
        default:
            return 'outline';
    }
};

export function DocumentsAssetsPanel({
    employee,
    documents,
    assets,
    abilities,
}: {
    employee: EmployeeDetail;
    documents: DocumentRow[];
    assets: AssetRow[];
    abilities: EmployeeAbilities;
}) {
    const [docOpen, setDocOpen] = useState(false);
    const [assetOpen, setAssetOpen] = useState(false);
    const [returnTarget, setReturnTarget] = useState<AssetRow | null>(null);
    const [deleteAssetTarget, setDeleteAssetTarget] = useState<AssetRow | null>(
        null,
    );
    const [deletingAsset, setDeletingAsset] = useState(false);

    const docForm = useForm<{
        doc_type: string;
        title: string;
        expires_at: string;
        file: File | null;
    }>({
        doc_type: 'ktp',
        title: '',
        expires_at: '',
        file: null,
    });

    const assetForm = useForm({
        asset_name: '',
        category: 'laptop',
        asset_code: '',
        assigned_date: new Date().toISOString().slice(0, 10),
        condition: 'good',
        notes: '',
    });

    const returnForm = useForm({
        status: 'returned',
        condition: 'good',
        returned_date: new Date().toISOString().slice(0, 10),
        notes: '',
    });

    const submitDoc = (e: React.FormEvent) => {
        e.preventDefault();
        docForm.post(`/karyawan/${employee.public_id}/dokumen`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setDocOpen(false);
                docForm.reset();
            },
        });
    };

    const submitAsset = (e: React.FormEvent) => {
        e.preventDefault();
        assetForm.post(`/karyawan/${employee.public_id}/aset`, {
            preserveScroll: true,
            onSuccess: () => {
                setAssetOpen(false);
                assetForm.reset('asset_name', 'asset_code', 'notes');
            },
        });
    };

    const openReturn = (asset: AssetRow) => {
        setReturnTarget(asset);
        returnForm.setData({
            status: 'returned',
            condition: asset.condition,
            returned_date: new Date().toISOString().slice(0, 10),
            notes: asset.notes ?? '',
        });
    };

    const submitReturn = (e: React.FormEvent) => {
        e.preventDefault();
        if (!returnTarget) return;
        returnForm.put(
            `/karyawan/${employee.public_id}/aset/${returnTarget.id}`,
            {
                preserveScroll: true,
                onSuccess: () => setReturnTarget(null),
            },
        );
    };

    const confirmDeleteAsset = () => {
        if (!deleteAssetTarget) return;
        setDeletingAsset(true);
        router.delete(
            `/karyawan/${employee.public_id}/aset/${deleteAssetTarget.id}`,
            {
                preserveScroll: true,
                onFinish: () => {
                    setDeletingAsset(false);
                    setDeleteAssetTarget(null);
                },
            },
        );
    };

    return (
        <div className="space-y-5">
            {/* Berkas Karyawan */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <FileText className="size-4 text-primary" />
                            Berkas Karyawan (Privat)
                        </CardTitle>
                        <CardDescription>
                            Dokumen penting seperti KTP, KK, NPWP, Ijazah,
                            Kontrak PKWT/PKWTT, dan BPJS.
                        </CardDescription>
                    </div>
                    {abilities.upload_document && (
                        <Dialog open={docOpen} onOpenChange={setDocOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm" variant="outline">
                                    <FileUp className="size-4" />
                                    Unggah Berkas
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-md">
                                <DialogHeader>
                                    <DialogTitle>
                                        Unggah Berkas Privat
                                    </DialogTitle>
                                    <DialogDescription>
                                        Format PDF, JPG, atau PNG maksimal 5 MB.
                                    </DialogDescription>
                                </DialogHeader>
                                <form
                                    onSubmit={submitDoc}
                                    className="grid gap-3"
                                >
                                    <div className="grid gap-1.5">
                                        <Label>Jenis Berkas</Label>
                                        <Select
                                            value={docForm.data.doc_type}
                                            onValueChange={(v) =>
                                                docForm.setData('doc_type', v)
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {Object.entries(
                                                    docTypeLabel,
                                                ).map(([k, v]) => (
                                                    <SelectItem
                                                        key={k}
                                                        value={k}
                                                    >
                                                        {v}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label>Judul Berkas *</Label>
                                        <Input
                                            value={docForm.data.title}
                                            onChange={(e) =>
                                                docForm.setData(
                                                    'title',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Contoh: Kartu Keluarga 2026"
                                            required
                                        />
                                        <InputError
                                            message={docForm.errors.title}
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label>
                                            Tanggal Kadaluarsa (Opsional)
                                        </Label>
                                        <Input
                                            type="date"
                                            value={docForm.data.expires_at}
                                            onChange={(e) =>
                                                docForm.setData(
                                                    'expires_at',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label>Pilih File *</Label>
                                        <Input
                                            type="file"
                                            accept=".pdf,.jpg,.jpeg,.png"
                                            onChange={(e) =>
                                                docForm.setData(
                                                    'file',
                                                    e.target.files?.[0] ?? null,
                                                )
                                            }
                                            required
                                        />
                                        <InputError
                                            message={docForm.errors.file}
                                        />
                                    </div>
                                    <DialogFooter className="mt-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setDocOpen(false)}
                                        >
                                            Batal
                                        </Button>
                                        <Button
                                            type="submit"
                                            disabled={docForm.processing}
                                        >
                                            {docForm.processing && <Spinner />}
                                            Unggah
                                        </Button>
                                    </DialogFooter>
                                </form>
                            </DialogContent>
                        </Dialog>
                    )}
                </CardHeader>
                <CardContent>
                    {documents.length === 0 ? (
                        <EmptyState
                            icon={FileText}
                            title="Belum ada berkas tersimpan"
                            description="Unggah KTP, KK, NPWP, ijazah, atau dokumen kepegawaian karyawan."
                        />
                    ) : (
                        <div className="divide-y divide-border/70">
                            {documents.map((d) => (
                                <div
                                    key={d.id}
                                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                                >
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2 font-medium">
                                            <span>{d.title}</span>
                                            <Badge variant="outline">
                                                {docTypeLabel[d.doc_type] ??
                                                    d.doc_type}
                                            </Badge>
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            {d.file_name}
                                            {d.expires_at
                                                ? ` · Berlaku s.d. ${formatDateId(d.expires_at)}`
                                                : ''}
                                        </div>
                                    </div>
                                    {d.download_url && (
                                        <Button
                                            asChild
                                            size="sm"
                                            variant="outline"
                                        >
                                            <a href={d.download_url}>
                                                <Download className="size-4" />
                                                Unduh
                                            </a>
                                        </Button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Aset Kantor */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Laptop className="size-4 text-primary" />
                            Aset Kantor Dipinjam
                        </CardTitle>
                        <CardDescription>
                            Inventaris perusahaan yang dipinjamkan ke karyawan
                            (laptop, monitor, HP, kartu akses, dll).
                        </CardDescription>
                    </div>
                    {abilities.manage_assets && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setAssetOpen(true)}
                        >
                            <Plus className="size-4" />
                            Tambah Aset
                        </Button>
                    )}
                </CardHeader>
                <CardContent>
                    {assets.length === 0 ? (
                        <EmptyState
                            icon={Laptop}
                            title="Belum ada aset tercatat"
                            description="Catat laptop, perangkat kerja, atau kartu akses yang dipinjam oleh karyawan."
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b text-left text-xs text-muted-foreground">
                                    <tr>
                                        <th className="py-2 pr-3 font-medium">
                                            Aset
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Kode / Serial
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Pinjam / Kembali
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Kondisi
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Status
                                        </th>
                                        {abilities.manage_assets && (
                                            <th className="py-2 text-right font-medium">
                                                Aksi
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border/70">
                                    {assets.map((a) => (
                                        <tr key={a.id}>
                                            <td className="py-3 pr-3">
                                                <div className="font-medium">
                                                    {a.asset_name}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {assetCategoryLabel[
                                                        a.category
                                                    ] ?? a.category}
                                                    {a.notes
                                                        ? ` · ${a.notes}`
                                                        : ''}
                                                </div>
                                            </td>
                                            <td className="py-3 pr-3 font-mono text-xs text-muted-foreground">
                                                {a.asset_code ?? '-'}
                                            </td>
                                            <td className="py-3 pr-3 text-xs whitespace-nowrap">
                                                <div>
                                                    {formatDateId(
                                                        a.assigned_date,
                                                    )}
                                                </div>
                                                {a.returned_date && (
                                                    <div className="text-muted-foreground">
                                                        Kembali:{' '}
                                                        {formatDateId(
                                                            a.returned_date,
                                                        )}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3 pr-3 text-xs">
                                                {assetConditionLabel[
                                                    a.condition
                                                ] ?? a.condition}
                                            </td>
                                            <td className="py-3 pr-3">
                                                <Badge
                                                    variant={assetStatusVariant(
                                                        a.status,
                                                    )}
                                                >
                                                    {assetStatusLabel[
                                                        a.status
                                                    ] ?? a.status}
                                                </Badge>
                                            </td>
                                            {abilities.manage_assets && (
                                                <td className="py-3 text-right">
                                                    <div className="inline-flex items-center justify-end gap-1">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() =>
                                                                openReturn(a)
                                                            }
                                                        >
                                                            <Check className="size-3.5" />
                                                            {a.status ===
                                                            'borrowed'
                                                                ? 'Perbarui / Kembali'
                                                                : 'Ubah'}
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="icon"
                                                            variant="ghost"
                                                            className="size-8 text-muted-foreground hover:text-destructive"
                                                            aria-label={`Hapus ${a.asset_name}`}
                                                            onClick={() =>
                                                                setDeleteAssetTarget(
                                                                    a,
                                                                )
                                                            }
                                                        >
                                                            <Trash2 className="size-4" />
                                                        </Button>
                                                    </div>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Dialog Tambah Aset */}
            <Dialog open={assetOpen} onOpenChange={setAssetOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Catat Peminjaman Aset Kantor</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submitAsset} className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label>Nama Aset *</Label>
                            <Input
                                value={assetForm.data.asset_name}
                                onChange={(e) =>
                                    assetForm.setData(
                                        'asset_name',
                                        e.target.value,
                                    )
                                }
                                placeholder="Contoh: MacBook Pro 14 M3"
                                required
                            />
                            <InputError message={assetForm.errors.asset_name} />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Kategori</Label>
                                <Select
                                    value={assetForm.data.category}
                                    onValueChange={(v) =>
                                        assetForm.setData('category', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(assetCategoryLabel).map(
                                            ([k, v]) => (
                                                <SelectItem key={k} value={k}>
                                                    {v}
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Kode / Serial Number</Label>
                                <Input
                                    value={assetForm.data.asset_code}
                                    onChange={(e) =>
                                        assetForm.setData(
                                            'asset_code',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="INV-LT-042"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Tanggal Pinjam *</Label>
                                <Input
                                    type="date"
                                    value={assetForm.data.assigned_date}
                                    onChange={(e) =>
                                        assetForm.setData(
                                            'assigned_date',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Kondisi Awal</Label>
                                <Select
                                    value={assetForm.data.condition}
                                    onValueChange={(v) =>
                                        assetForm.setData('condition', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(
                                            assetConditionLabel,
                                        ).map(([k, v]) => (
                                            <SelectItem key={k} value={k}>
                                                {v}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Catatan</Label>
                            <Input
                                value={assetForm.data.notes}
                                onChange={(e) =>
                                    assetForm.setData('notes', e.target.value)
                                }
                                placeholder="Charger & tas laptop termasuk"
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setAssetOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={assetForm.processing}
                            >
                                {assetForm.processing && <Spinner />}
                                Simpan Aset
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Dialog Update / Return Asset */}
            <Dialog
                open={returnTarget !== null}
                onOpenChange={(o) => !o && setReturnTarget(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Perbarui Status Aset</DialogTitle>
                        <DialogDescription>
                            {returnTarget?.asset_name}
                            {returnTarget?.asset_code
                                ? ` (${returnTarget.asset_code})`
                                : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitReturn} className="space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Status</Label>
                                <Select
                                    value={returnForm.data.status}
                                    onValueChange={(v) =>
                                        returnForm.setData('status', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(assetStatusLabel).map(
                                            ([k, v]) => (
                                                <SelectItem key={k} value={k}>
                                                    {v}
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Kondisi</Label>
                                <Select
                                    value={returnForm.data.condition}
                                    onValueChange={(v) =>
                                        returnForm.setData('condition', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(
                                            assetConditionLabel,
                                        ).map(([k, v]) => (
                                            <SelectItem key={k} value={k}>
                                                {v}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Tanggal Pengembalian</Label>
                            <Input
                                type="date"
                                value={returnForm.data.returned_date}
                                onChange={(e) =>
                                    returnForm.setData(
                                        'returned_date',
                                        e.target.value,
                                    )
                                }
                            />
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Catatan</Label>
                            <Input
                                value={returnForm.data.notes}
                                onChange={(e) =>
                                    returnForm.setData('notes', e.target.value)
                                }
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setReturnTarget(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={returnForm.processing}
                            >
                                {returnForm.processing && <Spinner />}
                                Simpan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={deleteAssetTarget !== null}
                onOpenChange={(o) => !o && setDeleteAssetTarget(null)}
                title="Hapus Data Aset?"
                description={`Catatan aset "${deleteAssetTarget?.asset_name}" akan dihapus permanen.`}
                confirmLabel="Ya, Hapus"
                loading={deletingAsset}
                onConfirm={confirmDeleteAsset}
            />
        </div>
    );
}
