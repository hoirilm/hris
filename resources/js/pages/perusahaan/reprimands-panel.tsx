import { router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    Download,
    Plus,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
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
import { formatDateId } from '@/lib/format';
import type { CompanyOptions, ReprimandRow } from './types';

const typeMeta: Record<
    ReprimandRow['type'],
    { label: string; variant: 'secondary' | 'warning' | 'destructive' }
> = {
    verbal: { label: 'Teguran Lisan', variant: 'secondary' },
    written: { label: 'Teguran Tertulis', variant: 'warning' },
    sp1: { label: 'SP 1', variant: 'warning' },
    sp2: { label: 'SP 2', variant: 'destructive' },
    sp3: { label: 'SP 3', variant: 'destructive' },
};

const statusMeta: Record<
    ReprimandRow['status'],
    { label: string; variant: 'warning' | 'secondary' | 'outline' }
> = {
    active: { label: 'Aktif', variant: 'warning' },
    expired: { label: 'Berakhir', variant: 'secondary' },
    revoked: { label: 'Dicabut', variant: 'outline' },
};

type Props = {
    items: ReprimandRow[];
    options: CompanyOptions;
    canManage: boolean;
};

export function ReprimandsPanel({ items, options, canManage }: Props) {
    const [open, setOpen] = useState(false);
    const [revokeTarget, setRevokeTarget] = useState<ReprimandRow | null>(null);
    const [ackTarget, setAckTarget] = useState<ReprimandRow | null>(null);
    const [busy, setBusy] = useState(false);
    const form = useForm<{
        employee_id: string;
        type: ReprimandRow['type'];
        category: string;
        description: string;
        issued_date: string;
        valid_until: string;
        attachment: File | null;
    }>({
        employee_id: '',
        type: 'sp1',
        category: '',
        description: '',
        issued_date: new Date().toISOString().slice(0, 10),
        valid_until: '',
        attachment: null,
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/perusahaan/sp', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setOpen(false);
            },
        });
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-base font-semibold text-foreground">
                        Surat Peringatan & Kedisiplinan
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Pencatatan teguran & SP (bersifat privat: hanya HR,
                        atasan langsung, dan karyawan terkait).
                    </p>
                </div>
                {canManage && (
                    <Button size="sm" onClick={() => setOpen(true)}>
                        <Plus className="size-4" />
                        Catat SP / Teguran
                    </Button>
                )}
            </div>

            {items.length === 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <EmptyState
                            icon={AlertTriangle}
                            title="Tidak ada catatan kedisiplinan"
                            description="Riwayat teguran atau surat peringatan yang relevan akan tampil di sini."
                        />
                    </CardContent>
                </Card>
            ) : (
                <Card className="overflow-hidden py-0">
                    <div className="divide-y divide-border">
                        {items.map((r) => (
                            <div
                                key={r.public_id}
                                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                            >
                                <div className="min-w-0 space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <Badge
                                            variant={typeMeta[r.type].variant}
                                        >
                                            {typeMeta[r.type].label}
                                        </Badge>
                                        <Badge
                                            variant={
                                                statusMeta[r.status].variant
                                            }
                                        >
                                            {statusMeta[r.status].label}
                                        </Badge>
                                        <span className="text-sm font-medium text-foreground">
                                            {r.employee?.full_name ?? '-'}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            ({r.employee?.nip})
                                        </span>
                                    </div>
                                    <p className="text-xs font-medium text-foreground">
                                        Kategori: {r.category}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        {r.description}
                                    </p>
                                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                                        <span>
                                            Terbit:{' '}
                                            {formatDateId(r.issued_date)}
                                        </span>
                                        {r.valid_until && (
                                            <span>
                                                · Berlaku s/d{' '}
                                                {formatDateId(r.valid_until)}
                                            </span>
                                        )}
                                        <span>· Oleh {r.issuer_name}</span>
                                        {r.acknowledged_at && (
                                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                                                ·{' '}
                                                <CheckCircle2 className="size-3" />{' '}
                                                Dikonfirmasi
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                                    {r.attachment && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            asChild
                                        >
                                            <a
                                                href={r.attachment.download_url}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                <Download className="size-3.5" />
                                                Surat
                                            </a>
                                        </Button>
                                    )}
                                    {r.can_acknowledge && (
                                        <Button
                                            size="sm"
                                            onClick={() => setAckTarget(r)}
                                        >
                                            Konfirmasi Terima
                                        </Button>
                                    )}
                                    {canManage && r.status === 'active' && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setRevokeTarget(r)}
                                        >
                                            Cabut
                                        </Button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Catat SP / Teguran</DialogTitle>
                        <DialogDescription>
                            Karyawan terkait akan menerima notifikasi dan dapat
                            mengonfirmasi penerimaan surat.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label>Karyawan</Label>
                            <Select
                                value={form.data.employee_id}
                                onValueChange={(v) =>
                                    form.setData('employee_id', v)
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
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Jenis Sanksi</Label>
                                <Select
                                    value={form.data.type}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'type',
                                            v as ReprimandRow['type'],
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(typeMeta).map(
                                            ([k, m]) => (
                                                <SelectItem key={k} value={k}>
                                                    {m.label}
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="sp-cat">
                                    Kategori Pelanggaran
                                </Label>
                                <Input
                                    id="sp-cat"
                                    value={form.data.category}
                                    onChange={(e) =>
                                        form.setData('category', e.target.value)
                                    }
                                    placeholder="Mis. Keterlambatan berulang"
                                    required
                                />
                            </div>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="sp-date">Tanggal Terbit</Label>
                                <Input
                                    id="sp-date"
                                    type="date"
                                    value={form.data.issued_date}
                                    onChange={(e) =>
                                        form.setData(
                                            'issued_date',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="sp-valid">
                                    Berlaku Sampai (opsional)
                                </Label>
                                <Input
                                    id="sp-valid"
                                    type="date"
                                    value={form.data.valid_until}
                                    onChange={(e) =>
                                        form.setData(
                                            'valid_until',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="sp-desc">Uraian</Label>
                            <Textarea
                                id="sp-desc"
                                rows={3}
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                                required
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="sp-file">
                                Lampiran Surat PDF/Gambar (opsional, maks 5 MB)
                            </Label>
                            <Input
                                id="sp-file"
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.webp"
                                onChange={(e) =>
                                    form.setData(
                                        'attachment',
                                        e.target.files?.[0] ?? null,
                                    )
                                }
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={
                                    form.processing || !form.data.employee_id
                                }
                            >
                                Simpan Catatan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={revokeTarget !== null}
                onOpenChange={(o) => !o && setRevokeTarget(null)}
                title="Cabut Surat Peringatan?"
                description={`Status ${revokeTarget ? typeMeta[revokeTarget.type].label : 'SP'} untuk ${revokeTarget?.employee?.full_name ?? ''} akan diubah menjadi dicabut dan tercatat di audit log.`}
                confirmLabel="Ya, Cabut"
                loading={busy}
                onConfirm={() => {
                    if (!revokeTarget) return;
                    setBusy(true);
                    router.post(
                        `/perusahaan/sp/${revokeTarget.public_id}/cabut`,
                        {},
                        {
                            preserveScroll: true,
                            onFinish: () => {
                                setBusy(false);
                                setRevokeTarget(null);
                            },
                        },
                    );
                }}
            />

            <ConfirmDialog
                open={ackTarget !== null}
                onOpenChange={(o) => !o && setAckTarget(null)}
                title="Konfirmasi Terima Surat?"
                description={`Dengan mengonfirmasi, sistem mencatat waktu bahwa Anda telah membaca dan menerima ${ackTarget ? typeMeta[ackTarget.type].label : 'surat'} ini di audit log.`}
                confirmLabel="Ya, Konfirmasi"
                destructive={false}
                loading={busy}
                onConfirm={() => {
                    if (!ackTarget) return;
                    setBusy(true);
                    router.post(
                        `/perusahaan/sp/${ackTarget.public_id}/konfirmasi`,
                        {},
                        {
                            preserveScroll: true,
                            onFinish: () => {
                                setBusy(false);
                                setAckTarget(null);
                            },
                        },
                    );
                }}
            />
        </div>
    );
}
