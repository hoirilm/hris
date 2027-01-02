import { router, useForm } from '@inertiajs/react';
import {
    Download,
    FileText,
    FolderOpen,
    Plus,
    Trash2,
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
import {
    type CompanyFileRow,
    type CompanyOptions,
    formatBytes,
    scopeLabel,
    type ScopeTarget,
} from './types';

const fileCatLabel: Record<CompanyFileRow['category'], string> = {
    sop: 'SOP',
    policy: 'Kebijakan HR',
    template: 'Template Form',
    handbook: 'Buku Panduan',
    other: 'Lainnya',
};

type Props = {
    items: CompanyFileRow[];
    options: CompanyOptions;
    canManage: boolean;
};

export function FilesPanel({ items, options, canManage }: Props) {
    const [open, setOpen] = useState(false);
    const [catFilter, setCatFilter] = useState<string>('all');
    const [deleteTarget, setDeleteTarget] = useState<CompanyFileRow | null>(
        null,
    );
    const [deleting, setDeleting] = useState(false);

    const form = useForm<{
        title: string;
        description: string;
        category: CompanyFileRow['category'];
        version: string;
        target_scope: ScopeTarget;
        target_branch_id: string;
        target_department_id: string;
        file: File | null;
    }>({
        title: '',
        description: '',
        category: 'sop',
        version: '1.0',
        target_scope: 'all',
        target_branch_id: '',
        target_department_id: '',
        file: null,
    });

    const filtered = items.filter(
        (f) => catFilter === 'all' || f.category === catFilter,
    );

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/perusahaan/dokumen', {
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
                        Dokumen Perusahaan (Private Storage)
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        SOP, peraturan perusahaan, buku panduan, dan template
                        formulir terotorisasi.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Select value={catFilter} onValueChange={setCatFilter}>
                        <SelectTrigger className="h-9 w-[160px]">
                            <SelectValue placeholder="Semua Kategori" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Kategori</SelectItem>
                            {Object.entries(fileCatLabel).map(([k, lbl]) => (
                                <SelectItem key={k} value={k}>
                                    {lbl}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    {canManage && (
                        <Button size="sm" onClick={() => setOpen(true)}>
                            <Plus className="size-4" />
                            Unggah Dokumen
                        </Button>
                    )}
                </div>
            </div>

            {filtered.length === 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <EmptyState
                            icon={FolderOpen}
                            title="Belum ada dokumen perusahaan"
                            description="Dokumen SOP, kebijakan, dan template yang dibagikan HR akan muncul di sini."
                        />
                    </CardContent>
                </Card>
            ) : (
                <Card className="overflow-hidden py-0">
                    <div className="divide-y divide-border">
                        {filtered.map((f) => (
                            <div
                                key={f.public_id}
                                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                                <div className="flex min-w-0 items-start gap-3">
                                    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-primary">
                                        <FileText className="size-4" />
                                    </span>
                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="truncate text-sm font-medium text-foreground">
                                                {f.title}
                                            </span>
                                            <Badge variant="secondary">
                                                {fileCatLabel[f.category]}
                                            </Badge>
                                            <Badge
                                                variant="outline"
                                                className="tabular-nums"
                                            >
                                                v{f.version}
                                            </Badge>
                                            <Badge variant="outline">
                                                {scopeLabel(
                                                    f.target_scope,
                                                    f.target_branch,
                                                    f.target_department,
                                                )}
                                            </Badge>
                                        </div>
                                        {f.description && (
                                            <p className="text-xs text-muted-foreground">
                                                {f.description}
                                            </p>
                                        )}
                                        <p className="text-[11px] text-muted-foreground tabular-nums">
                                            {f.file_name} ·{' '}
                                            {formatBytes(f.size_bytes)} · Diunggah{' '}
                                            {formatDateId(f.created_at)} oleh{' '}
                                            {f.uploaded_by}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                    {f.download_url && (
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            asChild
                                        >
                                            <a
                                                href={f.download_url}
                                                target="_blank"
                                                rel="noreferrer"
                                            >
                                                <Download className="size-3.5" />
                                                Unduh
                                            </a>
                                        </Button>
                                    )}
                                    {canManage && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label="Hapus dokumen"
                                            onClick={() => setDeleteTarget(f)}
                                        >
                                            <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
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
                        <DialogTitle>Unggah Dokumen Perusahaan</DialogTitle>
                        <DialogDescription>
                            File disimpan di penyimpanan privat dengan validasi
                            hak akses & signed URL 15 menit.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="cf-title">Judul Dokumen</Label>
                            <Input
                                id="cf-title"
                                value={form.data.title}
                                onChange={(e) =>
                                    form.setData('title', e.target.value)
                                }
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
                                            v as CompanyFileRow['category'],
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(fileCatLabel).map(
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
                                <Label htmlFor="cf-ver">Versi</Label>
                                <Input
                                    id="cf-ver"
                                    value={form.data.version}
                                    onChange={(e) =>
                                        form.setData('version', e.target.value)
                                    }
                                />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label>Hak Akses Target</Label>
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
                        {form.data.target_scope === 'branch' && (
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
                        )}
                        {form.data.target_scope === 'department' && (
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
                        )}
                        <div className="space-y-1.5">
                            <Label htmlFor="cf-desc">Deskripsi (opsional)</Label>
                            <Textarea
                                id="cf-desc"
                                rows={2}
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="cf-file">
                                File (PDF/Office/Gambar, maks 10 MB)
                            </Label>
                            <Input
                                id="cf-file"
                                type="file"
                                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp"
                                required
                                onChange={(e) =>
                                    form.setData(
                                        'file',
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
                            <Button type="submit" disabled={form.processing}>
                                Unggah
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={deleteTarget !== null}
                onOpenChange={(o) => !o && setDeleteTarget(null)}
                title="Hapus Dokumen Perusahaan?"
                description={`Dokumen "${deleteTarget?.title ?? ''}" dan file fisiknya di private storage akan dihapus permanen.`}
                confirmLabel="Ya, Hapus"
                loading={deleting}
                onConfirm={() => {
                    if (!deleteTarget) return;
                    setDeleting(true);
                    router.delete(
                        `/perusahaan/dokumen/${deleteTarget.public_id}`,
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
