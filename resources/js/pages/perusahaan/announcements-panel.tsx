import { router, useForm } from '@inertiajs/react';
import {
    CheckCircle2,
    Download,
    Megaphone,
    Pin,
    Plus,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { Textarea } from '@/components/ui/textarea';
import { formatDateTimeId } from '@/lib/format';
import {
    type AnnouncementRow,
    type CompanyOptions,
    formatBytes,
    scopeLabel,
    type ScopeTarget,
} from './types';

const categoryMeta: Record<
    AnnouncementRow['category'],
    { label: string; variant: 'info' | 'warning' | 'success' | 'destructive' }
> = {
    info: { label: 'Informasi', variant: 'info' },
    policy: { label: 'Kebijakan', variant: 'warning' },
    holiday: { label: 'Libur / Jadwal', variant: 'success' },
    urgent: { label: 'Penting', variant: 'destructive' },
};

type Props = {
    items: AnnouncementRow[];
    options: CompanyOptions;
    canManage: boolean;
};

export function AnnouncementsPanel({ items, options, canManage }: Props) {
    const [open, setOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<AnnouncementRow | null>(
        null,
    );
    const [deleting, setDeleting] = useState(false);
    const form = useForm<{
        title: string;
        body: string;
        category: AnnouncementRow['category'];
        target_scope: ScopeTarget;
        target_branch_id: string;
        target_department_id: string;
        is_pinned: boolean;
        expires_at: string;
        attachment: File | null;
    }>({
        title: '',
        body: '',
        category: 'info',
        target_scope: 'all',
        target_branch_id: '',
        target_department_id: '',
        is_pinned: false,
        expires_at: '',
        attachment: null,
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/perusahaan/pengumuman', {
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
                        Pengumuman Perusahaan
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Berita resmi, kebijakan HR, dan informasi jadwal kerja.
                    </p>
                </div>
                {canManage && (
                    <Button size="sm" onClick={() => setOpen(true)}>
                        <Plus className="size-4" />
                        Buat Pengumuman
                    </Button>
                )}
            </div>

            {items.length === 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <EmptyState
                            icon={Megaphone}
                            title="Belum ada pengumuman"
                            description="Pengumuman resmi perusahaan yang aktif akan muncul di sini."
                        />
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-3">
                    {items.map((a) => {
                        const meta = categoryMeta[a.category];
                        return (
                            <Card
                                key={a.public_id}
                                className={
                                    a.is_pinned
                                        ? 'border-l-4 border-l-primary'
                                        : undefined
                                }
                            >
                                <CardHeader className="pb-2">
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                {a.is_pinned && (
                                                    <Pin className="size-3.5 text-primary" />
                                                )}
                                                <Badge variant={meta.variant}>
                                                    {meta.label}
                                                </Badge>
                                                <Badge variant="outline">
                                                    {scopeLabel(
                                                        a.target_scope,
                                                        a.target_branch,
                                                        a.target_department,
                                                    )}
                                                </Badge>
                                                {!a.is_read && (
                                                    <Badge variant="warning">
                                                        Baru
                                                    </Badge>
                                                )}
                                            </div>
                                            <CardTitle className="text-base font-semibold">
                                                {a.title}
                                            </CardTitle>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            {!a.is_read && (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() =>
                                                        router.post(
                                                            `/perusahaan/pengumuman/${a.public_id}/baca`,
                                                            {},
                                                            {
                                                                preserveScroll: true,
                                                            },
                                                        )
                                                    }
                                                >
                                                    <CheckCircle2 className="size-3.5" />
                                                    Tandai Dibaca
                                                </Button>
                                            )}
                                            {canManage && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label="Hapus pengumuman"
                                                    onClick={() =>
                                                        setDeleteTarget(a)
                                                    }
                                                >
                                                    <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    <p className="text-sm whitespace-pre-line text-foreground/90">
                                        {a.body}
                                    </p>
                                    {a.attachment && (
                                        <a
                                            href={a.attachment.download_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
                                        >
                                            <Download className="size-3.5 text-primary" />
                                            <span>{a.attachment.name}</span>
                                            <span className="text-muted-foreground tabular-nums">
                                                (
                                                {formatBytes(
                                                    a.attachment.size_bytes,
                                                )}
                                                )
                                            </span>
                                        </a>
                                    )}
                                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                        <span>Oleh {a.creator_name}</span>
                                        <span>·</span>
                                        <span className="tabular-nums">
                                            {formatDateTimeId(a.published_at)}
                                        </span>
                                        {canManage && (
                                            <>
                                                <span>·</span>
                                                <span className="tabular-nums">
                                                    {a.readers_count} dibaca
                                                </span>
                                            </>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-xl">
                    <DialogHeader>
                        <DialogTitle>Buat Pengumuman Baru</DialogTitle>
                        <DialogDescription>
                            Target penerima akan menerima notifikasi otomatis.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="ann-title">Judul</Label>
                            <Input
                                id="ann-title"
                                value={form.data.title}
                                onChange={(e) =>
                                    form.setData('title', e.target.value)
                                }
                                placeholder="Mis. Libur Nasional & Cuti Bersama"
                                required
                            />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Kategori</Label>
                                <Select
                                    value={form.data.category}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'category',
                                            v as AnnouncementRow['category'],
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="info">
                                            Informasi
                                        </SelectItem>
                                        <SelectItem value="policy">
                                            Kebijakan
                                        </SelectItem>
                                        <SelectItem value="holiday">
                                            Libur / Jadwal
                                        </SelectItem>
                                        <SelectItem value="urgent">
                                            Penting
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1.5">
                                <Label>Target Penerima</Label>
                                <Select
                                    value={form.data.target_scope}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'target_scope',
                                            v as ScopeTarget,
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">
                                            Semua Karyawan
                                        </SelectItem>
                                        <SelectItem value="branch">
                                            Cabang Tertentu
                                        </SelectItem>
                                        <SelectItem value="department">
                                            Departemen Tertentu
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        {form.data.target_scope === 'branch' && (
                            <div className="space-y-1.5">
                                <Label>Pilih Cabang</Label>
                                <Select
                                    value={form.data.target_branch_id}
                                    onValueChange={(v) =>
                                        form.setData('target_branch_id', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih cabang..." />
                                    </SelectTrigger>
                                    <SelectContent>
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
                        )}
                        {form.data.target_scope === 'department' && (
                            <div className="space-y-1.5">
                                <Label>Pilih Departemen</Label>
                                <Select
                                    value={form.data.target_department_id}
                                    onValueChange={(v) =>
                                        form.setData('target_department_id', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih departemen..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {options.departments.map((d) => (
                                            <SelectItem
                                                key={d.id}
                                                value={String(d.id)}
                                            >
                                                {d.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                        <div className="space-y-1.5">
                            <Label htmlFor="ann-body">Isi Pengumuman</Label>
                            <Textarea
                                id="ann-body"
                                rows={4}
                                value={form.data.body}
                                onChange={(e) =>
                                    form.setData('body', e.target.value)
                                }
                                required
                            />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label htmlFor="ann-exp">
                                    Berlaku Hingga (opsional)
                                </Label>
                                <Input
                                    id="ann-exp"
                                    type="date"
                                    value={form.data.expires_at}
                                    onChange={(e) =>
                                        form.setData(
                                            'expires_at',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="ann-file">
                                    Lampiran (PDF/JPG/PNG, maks 5 MB)
                                </Label>
                                <Input
                                    id="ann-file"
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
                        </div>
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={form.data.is_pinned}
                                onCheckedChange={(v) =>
                                    form.setData('is_pinned', Boolean(v))
                                }
                            />
                            <span>Sematkan di bagian paling atas</span>
                        </label>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={form.processing}>
                                Publikasikan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={deleteTarget !== null}
                onOpenChange={(o) => !o && setDeleteTarget(null)}
                title="Hapus Pengumuman?"
                description={`Pengumuman "${deleteTarget?.title ?? ''}" beserta riwayat tanda bacanya akan dihapus permanen.`}
                confirmLabel="Ya, Hapus"
                loading={deleting}
                onConfirm={() => {
                    if (!deleteTarget) return;
                    setDeleting(true);
                    router.delete(
                        `/perusahaan/pengumuman/${deleteTarget.public_id}`,
                        {
                            preserveScroll: true,
                            onFinish: () => {
                                setDeleting(false);
                                setDeleteTarget(null);
                            },
                        },
                    );
                }}
            />
        </div>
    );
}
