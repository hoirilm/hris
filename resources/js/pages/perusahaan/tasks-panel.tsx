import { router, useForm } from '@inertiajs/react';
import { Calendar, CheckSquare, Plus, Trash2 } from 'lucide-react';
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
import type { CompanyOptions, TaskRow } from './types';

const priorityMeta: Record<
    TaskRow['priority'],
    { label: string; variant: 'secondary' | 'warning' | 'destructive' }
> = {
    low: { label: 'Rendah', variant: 'secondary' },
    medium: { label: 'Sedang', variant: 'warning' },
    high: { label: 'Tinggi', variant: 'destructive' },
};

type Props = {
    items: TaskRow[];
    options: CompanyOptions;
    canCreate: boolean;
};

export function TasksPanel({ items, options, canCreate }: Props) {
    const [open, setOpen] = useState(false);
    const [statusFilter, setStatusFilter] = useState('all');
    const [deleteTarget, setDeleteTarget] = useState<TaskRow | null>(null);
    const [deleting, setDeleting] = useState(false);

    const form = useForm({
        title: '',
        description: '',
        assigned_to_employee_id: '',
        due_date: '',
        priority: 'medium' as TaskRow['priority'],
    });

    const filtered = items.filter(
        (t) => statusFilter === 'all' || t.status === statusFilter,
    );

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/perusahaan/tugas', {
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
                        Tugas & Penugasan Internal
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Pantau assignment tim beserta tenggat waktu dan
                        progresnya.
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
                            <SelectItem value="todo">Belum Mulai</SelectItem>
                            <SelectItem value="in_progress">
                                Dikerjakan
                            </SelectItem>
                            <SelectItem value="done">Selesai</SelectItem>
                        </SelectContent>
                    </Select>
                    {canCreate && (
                        <Button size="sm" onClick={() => setOpen(true)}>
                            <Plus className="size-4" />
                            Buat Tugas
                        </Button>
                    )}
                </div>
            </div>

            {filtered.length === 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <EmptyState
                            icon={CheckSquare}
                            title="Belum ada tugas"
                            description="Tugas yang diberikan kepada Anda atau anggota tim akan tampil di sini."
                        />
                    </CardContent>
                </Card>
            ) : (
                <Card className="overflow-hidden py-0">
                    <div className="divide-y divide-border">
                        {filtered.map((t) => (
                            <div
                                key={t.public_id}
                                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                                <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="text-sm font-medium text-foreground">
                                            {t.title}
                                        </span>
                                        <Badge
                                            variant={
                                                priorityMeta[t.priority].variant
                                            }
                                        >
                                            {priorityMeta[t.priority].label}
                                        </Badge>
                                    </div>
                                    {t.description && (
                                        <p className="text-xs text-muted-foreground">
                                            {t.description}
                                        </p>
                                    )}
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                        <span>
                                            Ditugaskan ke:{' '}
                                            <strong className="font-medium text-foreground">
                                                {t.assignee?.full_name ?? '-'}
                                            </strong>
                                        </span>
                                        {t.due_date && (
                                            <span className="inline-flex items-center gap-1 tabular-nums">
                                                ·{' '}
                                                <Calendar className="size-3" />{' '}
                                                {formatDateId(t.due_date)}
                                            </span>
                                        )}
                                        <span>· Dari {t.creator_name}</span>
                                    </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                    {t.can_update_status ? (
                                        <Select
                                            value={t.status}
                                            onValueChange={(v) =>
                                                router.patch(
                                                    `/perusahaan/tugas/${t.public_id}/status`,
                                                    { status: v },
                                                    { preserveScroll: true },
                                                )
                                            }
                                        >
                                            <SelectTrigger className="h-8 w-[135px] text-xs">
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="todo">
                                                    Belum Mulai
                                                </SelectItem>
                                                <SelectItem value="in_progress">
                                                    Dikerjakan
                                                </SelectItem>
                                                <SelectItem value="done">
                                                    Selesai
                                                </SelectItem>
                                            </SelectContent>
                                        </Select>
                                    ) : (
                                        <Badge variant="outline">
                                            {t.status}
                                        </Badge>
                                    )}
                                    {t.can_edit && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label="Hapus tugas"
                                            onClick={() => setDeleteTarget(t)}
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
                        <DialogTitle>Buat Tugas Baru</DialogTitle>
                        <DialogDescription>
                            Penerima tugas akan menerima notifikasi otomatis.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="task-title">Judul Tugas</Label>
                            <Input
                                id="task-title"
                                value={form.data.title}
                                onChange={(e) =>
                                    form.setData('title', e.target.value)
                                }
                                required
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label>Tugaskan Kepada</Label>
                            <Select
                                value={form.data.assigned_to_employee_id}
                                onValueChange={(v) =>
                                    form.setData('assigned_to_employee_id', v)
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
                                <Label htmlFor="task-due">
                                    Tenggat Waktu (opsional)
                                </Label>
                                <Input
                                    id="task-due"
                                    type="date"
                                    value={form.data.due_date}
                                    onChange={(e) =>
                                        form.setData('due_date', e.target.value)
                                    }
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Prioritas</Label>
                                <Select
                                    value={form.data.priority}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'priority',
                                            v as TaskRow['priority'],
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="low">
                                            Rendah
                                        </SelectItem>
                                        <SelectItem value="medium">
                                            Sedang
                                        </SelectItem>
                                        <SelectItem value="high">
                                            Tinggi
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="task-desc">
                                Deskripsi (opsional)
                            </Label>
                            <Textarea
                                id="task-desc"
                                rows={3}
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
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
                                Simpan Tugas
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={deleteTarget !== null}
                onOpenChange={(o) => !o && setDeleteTarget(null)}
                title="Hapus Tugas?"
                description={`Tugas "${deleteTarget?.title ?? ''}" akan dihapus permanen dari daftar penugasan.`}
                confirmLabel="Ya, Hapus"
                loading={deleting}
                onConfirm={() => {
                    if (!deleteTarget) return;
                    setDeleting(true);
                    router.delete(
                        `/perusahaan/tugas/${deleteTarget.public_id}`,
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
