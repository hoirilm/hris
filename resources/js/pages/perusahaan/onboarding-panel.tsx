import { router, useForm } from '@inertiajs/react';
import {
    CheckCircle2,
    Circle,
    ListChecks,
    Plus,
    Trash2,
    UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { formatDateId } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
    CompanyOptions,
    OnboardingGroup,
    OnboardingTemplateRow,
} from './types';

const catLabel: Record<string, string> = {
    admin: 'Administrasi',
    document: 'Dokumen',
    it: 'IT & Aset',
    culture: 'Pengenalan Tim',
    other: 'Lainnya',
};

type Props = {
    templates: OnboardingTemplateRow[];
    groups: OnboardingGroup[];
    options: CompanyOptions;
    canManage: boolean;
};

export function OnboardingPanel({
    templates,
    groups,
    options,
    canManage,
}: Props) {
    const [tplOpen, setTplOpen] = useState(false);
    const [assignOpen, setAssignOpen] = useState(false);
    const [deleteTpl, setDeleteTpl] = useState<OnboardingTemplateRow | null>(
        null,
    );
    const [deleting, setDeleting] = useState(false);

    const tplForm = useForm({
        title: '',
        description: '',
        category: 'admin' as OnboardingTemplateRow['category'],
        sort_order: String(templates.length + 1),
    });

    const assignForm = useForm({
        employee_id: '',
        due_date: '',
    });

    const submitTpl = (e: React.FormEvent) => {
        e.preventDefault();
        tplForm.post('/perusahaan/onboarding/template', {
            preserveScroll: true,
            onSuccess: () => {
                tplForm.reset();
                setTplOpen(false);
            },
        });
    };

    const submitAssign = (e: React.FormEvent) => {
        e.preventDefault();
        assignForm.post('/perusahaan/onboarding/terapkan', {
            preserveScroll: true,
            onSuccess: () => {
                assignForm.reset();
                setAssignOpen(false);
            },
        });
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-base font-semibold text-foreground">
                        Onboarding Karyawan Baru
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Checklist orientasi terstruktur mulai dari dokumen,
                        akun/aset IT, hingga pengenalan tim.
                    </p>
                </div>
                {canManage && (
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setTplOpen(true)}
                        >
                            <Plus className="size-4" />
                            Template Checklist
                        </Button>
                        <Button size="sm" onClick={() => setAssignOpen(true)}>
                            <UserPlus className="size-4" />
                            Terapkan ke Karyawan
                        </Button>
                    </div>
                )}
            </div>

            {canManage && templates.length > 0 && (
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-semibold">
                            Template Standar ({templates.length} langkah)
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="divide-y divide-border pt-0">
                        {templates.map((t) => (
                            <div
                                key={t.id}
                                className="flex items-center justify-between gap-3 py-2.5 text-sm"
                            >
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-medium text-foreground">
                                            {t.title}
                                        </span>
                                        <Badge variant="outline">
                                            {catLabel[t.category] ?? t.category}
                                        </Badge>
                                    </div>
                                    {t.description && (
                                        <p className="text-xs text-muted-foreground">
                                            {t.description}
                                        </p>
                                    )}
                                </div>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Hapus template"
                                    onClick={() => setDeleteTpl(t)}
                                >
                                    <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                                </Button>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            )}

            {groups.length === 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <EmptyState
                            icon={ListChecks}
                            title="Belum ada checklist onboarding aktif"
                            description={
                                canManage
                                    ? 'Buat template langkah orientasi lalu terapkan ke karyawan baru.'
                                    : 'Checklist orientasi Anda akan muncul di sini saat HR menetapkannya.'
                            }
                        />
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                    {groups.map((g, idx) => (
                        <Card key={g.employee?.public_id ?? idx}>
                            <CardHeader className="pb-3">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <CardTitle className="truncate text-sm font-semibold">
                                            {g.employee?.full_name ?? '-'}
                                        </CardTitle>
                                        <p className="text-xs text-muted-foreground">
                                            {g.employee?.nip}
                                            {g.employee?.department
                                                ? ` · ${g.employee.department}`
                                                : ''}
                                        </p>
                                    </div>
                                    <Badge
                                        variant={
                                            g.percent === 100
                                                ? 'success'
                                                : 'info'
                                        }
                                        className="tabular-nums"
                                    >
                                        {g.completed}/{g.total} ({g.percent}%)
                                    </Badge>
                                </div>
                                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                        className={cn(
                                            'h-full rounded-full transition-all',
                                            g.percent === 100
                                                ? 'bg-emerald-500'
                                                : 'bg-primary',
                                        )}
                                        style={{ width: `${g.percent}%` }}
                                    />
                                </div>
                            </CardHeader>
                            <CardContent className="divide-y divide-border pt-0">
                                {g.items.map((it) => (
                                    <button
                                        key={it.id}
                                        type="button"
                                        disabled={!it.can_toggle}
                                        onClick={() =>
                                            router.patch(
                                                `/perusahaan/onboarding/item/${it.id}/toggle`,
                                                {},
                                                { preserveScroll: true },
                                            )
                                        }
                                        className="flex w-full items-start gap-2.5 py-2.5 text-left text-xs transition-colors hover:bg-muted/30 disabled:cursor-default"
                                    >
                                        {it.is_completed ? (
                                            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                                        ) : (
                                            <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                                        )}
                                        <div className="min-w-0 flex-1">
                                            <div
                                                className={cn(
                                                    'font-medium',
                                                    it.is_completed
                                                        ? 'text-muted-foreground line-through'
                                                        : 'text-foreground',
                                                )}
                                            >
                                                {it.title}
                                            </div>
                                            {it.description && (
                                                <div className="text-muted-foreground">
                                                    {it.description}
                                                </div>
                                            )}
                                            {it.due_date && !it.is_completed && (
                                                <div className="text-[11px] text-amber-600 tabular-nums dark:text-amber-400">
                                                    Target:{' '}
                                                    {formatDateId(it.due_date)}
                                                </div>
                                            )}
                                        </div>
                                        <Badge
                                            variant="outline"
                                            className="shrink-0 text-[10px]"
                                        >
                                            {catLabel[it.category] ??
                                                it.category}
                                        </Badge>
                                    </button>
                                ))}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            <Dialog open={tplOpen} onOpenChange={setTplOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Tambah Langkah Template</DialogTitle>
                        <DialogDescription>
                            Langkah ini akan ikut disalin saat onboarding
                            diterapkan ke karyawan baru.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitTpl} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="ob-title">Judul Langkah</Label>
                            <Input
                                id="ob-title"
                                value={tplForm.data.title}
                                onChange={(e) =>
                                    tplForm.setData('title', e.target.value)
                                }
                                placeholder="Mis. Tanda tangan kontrak kerja"
                                required
                            />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Kategori</Label>
                                <Select
                                    value={tplForm.data.category}
                                    onValueChange={(v) =>
                                        tplForm.setData(
                                            'category',
                                            v as OnboardingTemplateRow['category'],
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(catLabel).map(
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
                                <Label htmlFor="ob-sort">Urutan</Label>
                                <Input
                                    id="ob-sort"
                                    type="number"
                                    min={0}
                                    value={tplForm.data.sort_order}
                                    onChange={(e) =>
                                        tplForm.setData(
                                            'sort_order',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="ob-desc">
                                Keterangan (opsional)
                            </Label>
                            <Input
                                id="ob-desc"
                                value={tplForm.data.description}
                                onChange={(e) =>
                                    tplForm.setData(
                                        'description',
                                        e.target.value,
                                    )
                                }
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setTplOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={tplForm.processing}>
                                Simpan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Terapkan Checklist Onboarding</DialogTitle>
                        <DialogDescription>
                            Seluruh template aktif akan ditetapkan ke karyawan
                            terpilih.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitAssign} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label>Pilih Karyawan</Label>
                            <Select
                                value={assignForm.data.employee_id}
                                onValueChange={(v) =>
                                    assignForm.setData('employee_id', v)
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
                        <div className="space-y-1.5">
                            <Label htmlFor="ob-due">
                                Target Selesai (opsional)
                            </Label>
                            <Input
                                id="ob-due"
                                type="date"
                                value={assignForm.data.due_date}
                                onChange={(e) =>
                                    assignForm.setData(
                                        'due_date',
                                        e.target.value,
                                    )
                                }
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setAssignOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={
                                    assignForm.processing ||
                                    !assignForm.data.employee_id
                                }
                            >
                                Terapkan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={deleteTpl !== null}
                onOpenChange={(o) => !o && setDeleteTpl(null)}
                title="Hapus Template Onboarding?"
                description={`Langkah "${deleteTpl?.title ?? ''}" akan dihapus dari template standar. Checklist karyawan yang sudah dibuat tidak ikut terhapus.`}
                confirmLabel="Ya, Hapus"
                loading={deleting}
                onConfirm={() => {
                    if (!deleteTpl) return;
                    setDeleting(true);
                    router.delete(
                        `/perusahaan/onboarding/template/${deleteTpl.id}`,
                        {
                            preserveScroll: true,
                            onFinish: () => {
                                setDeleting(false);
                                setDeleteTpl(null);
                            },
                        },
                    );
                }}
            />
        </div>
    );
}
