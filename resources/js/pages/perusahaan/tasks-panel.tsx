import { router, useForm } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Calendar,
    CheckSquare,
    LayoutGrid,
    List,
    Pencil,
    Plus,
    Search,
    Trash2,
    User,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import InputError from '@/components/input-error';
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
import { cn } from '@/lib/utils';
import type { CompanyOptions, TaskRow, TaskStatus } from './types';

const STAGES: Array<{
    key: TaskStatus;
    label: string;
    shortLabel: string;
    dotClass: string;
    headerClass: string;
}> = [
    {
        key: 'todo',
        label: 'Belum Mulai',
        shortLabel: 'Belum',
        dotClass: 'bg-slate-400',
        headerClass: 'text-muted-foreground',
    },
    {
        key: 'in_progress',
        label: 'Dikerjakan',
        shortLabel: 'Dikerjakan',
        dotClass: 'bg-primary',
        headerClass: 'text-primary',
    },
    {
        key: 'in_review',
        label: 'Menunggu Review',
        shortLabel: 'Review',
        dotClass: 'bg-amber-500',
        headerClass: 'text-amber-700 dark:text-amber-400',
    },
    {
        key: 'done',
        label: 'Selesai',
        shortLabel: 'Selesai',
        dotClass: 'bg-emerald-500',
        headerClass: 'text-emerald-700 dark:text-emerald-400',
    },
];

const STAGE_ORDER: TaskStatus[] = ['todo', 'in_progress', 'in_review', 'done'];

const STAGE_LABEL: Record<TaskStatus, string> = {
    todo: 'Belum Mulai',
    in_progress: 'Dikerjakan',
    in_review: 'Menunggu Review',
    done: 'Selesai',
};

const priorityMeta: Record<
    TaskRow['priority'],
    { label: string; variant: 'secondary' | 'warning' | 'destructive' }
> = {
    low: { label: 'Rendah', variant: 'secondary' },
    medium: { label: 'Sedang', variant: 'warning' },
    high: { label: 'Tinggi', variant: 'destructive' },
};

function isDueSoon(dateStr: string | null, status: TaskStatus): boolean {
    if (!dateStr || status === 'done') return false;
    const due = new Date(`${dateStr}T23:59:59`);
    const now = new Date();
    const diffDays = (due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays <= 3;
}

type Props = {
    items: TaskRow[];
    options: CompanyOptions;
    canCreate: boolean;
};

export function TasksPanel({ items, options, canCreate }: Props) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingTask, setEditingTask] = useState<TaskRow | null>(null);
    const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
    const [stageFilter, setStageFilter] = useState<'all' | TaskStatus>('all');
    const [priorityFilter, setPriorityFilter] = useState<
        'all' | TaskRow['priority']
    >('all');
    const [onlyMine, setOnlyMine] = useState(false);
    const [search, setSearch] = useState('');
    const [deleteTarget, setDeleteTarget] = useState<TaskRow | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [dragOverStage, setDragOverStage] = useState<TaskStatus | null>(null);

    const form = useForm({
        title: '',
        description: '',
        assigned_to_employee_id: '',
        due_date: '',
        priority: 'medium' as TaskRow['priority'],
        status: 'todo' as TaskStatus,
    });

    const stageCounts = useMemo(() => {
        const counts: Record<TaskStatus, number> = {
            todo: 0,
            in_progress: 0,
            in_review: 0,
            done: 0,
        };
        let overdue = 0;
        for (const t of items) {
            counts[t.status] = (counts[t.status] ?? 0) + 1;
            if (t.is_overdue) overdue += 1;
        }
        return { ...counts, total: items.length, overdue };
    }, [items]);

    const completionPercent =
        stageCounts.total > 0
            ? Math.round((stageCounts.done / stageCounts.total) * 100)
            : 0;

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return items.filter((t) => {
            if (onlyMine && !t.is_mine) return false;
            if (priorityFilter !== 'all' && t.priority !== priorityFilter)
                return false;
            if (
                viewMode === 'list' &&
                stageFilter !== 'all' &&
                t.status !== stageFilter
            ) {
                return false;
            }
            if (q) {
                const hay = [
                    t.title,
                    t.description ?? '',
                    t.assignee?.full_name ?? '',
                    t.creator_name,
                ]
                    .join(' ')
                    .toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [items, onlyMine, priorityFilter, search, stageFilter, viewMode]);

    const visibleStages =
        viewMode === 'board' && stageFilter !== 'all'
            ? STAGES.filter((s) => s.key === stageFilter)
            : STAGES;

    const hasMine = items.some((t) => t.is_mine);
    const hasActiveFilter =
        onlyMine ||
        priorityFilter !== 'all' ||
        stageFilter !== 'all' ||
        search.trim() !== '';

    const openCreate = (initialStatus: TaskStatus = 'todo') => {
        setEditingTask(null);
        form.setData({
            title: '',
            description: '',
            assigned_to_employee_id: '',
            due_date: '',
            priority: 'medium',
            status: initialStatus,
        });
        form.clearErrors();
        setDialogOpen(true);
    };

    const openEdit = (t: TaskRow) => {
        setEditingTask(t);
        form.setData({
            title: t.title,
            description: t.description ?? '',
            assigned_to_employee_id: t.assignee ? String(t.assignee.id) : '',
            due_date: t.due_date ?? '',
            priority: t.priority,
            status: t.status,
        });
        form.clearErrors();
        setDialogOpen(true);
    };

    const moveStage = (task: TaskRow, nextStatus: TaskStatus) => {
        if (task.status === nextStatus || !task.can_update_status) return;
        if ((nextStatus === 'done' || task.status === 'done') && !task.can_complete) {
            return;
        }
        router.patch(
            `/perusahaan/tugas/${task.public_id}/status`,
            { status: nextStatus },
            { preserveScroll: true },
        );
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingTask) {
            form.patch(`/perusahaan/tugas/${editingTask.public_id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    form.reset();
                    setEditingTask(null);
                    setDialogOpen(false);
                },
            });
            return;
        }
        form.post('/perusahaan/tugas', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                setDialogOpen(false);
            },
        });
    };

    const handleDragStart = (e: React.DragEvent, task: TaskRow) => {
        if (!task.can_update_status) {
            e.preventDefault();
            return;
        }
        setDraggingId(task.public_id);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', task.public_id);
    };

    const handleDrop = (e: React.DragEvent, targetStage: TaskStatus) => {
        e.preventDefault();
        const taskId = e.dataTransfer.getData('text/plain') || draggingId;
        setDraggingId(null);
        setDragOverStage(null);
        if (!taskId) return;
        const found = items.find((item) => item.public_id === taskId);
        if (found) {
            moveStage(found, targetStage);
        }
    };

    const resetFilters = () => {
        setSearch('');
        setPriorityFilter('all');
        setStageFilter('all');
        setOnlyMine(false);
    };

    const renderDueDate = (t: TaskRow) => {
        if (!t.due_date) return null;
        const soon = isDueSoon(t.due_date, t.status);
        return (
            <span
                className={cn(
                    'inline-flex items-center gap-1 tabular-nums',
                    t.is_overdue
                        ? 'font-medium text-destructive'
                        : soon
                          ? 'font-medium text-amber-600 dark:text-amber-400'
                          : 'text-muted-foreground',
                )}
            >
                <Calendar className="size-3 shrink-0" />
                {formatDateId(t.due_date)}
            </span>
        );
    };

    return (
        <div className="space-y-4">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-base font-semibold text-foreground">
                        Tugas & Penugasan Internal
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Kelola progres tugas tim per tahap (stage) dari mulai
                        hingga selesai.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <div
                        className="inline-flex rounded-lg border border-border bg-card p-0.5"
                        role="group"
                        aria-label="Tampilan tugas"
                    >
                        <button
                            type="button"
                            onClick={() => setViewMode('board')}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                                viewMode === 'board'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <LayoutGrid className="size-3.5" />
                            Papan
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('list')}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                                viewMode === 'list'
                                    ? 'bg-primary text-primary-foreground'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <List className="size-3.5" />
                            Daftar
                        </button>
                    </div>
                    {canCreate && (
                        <Button size="sm" onClick={() => openCreate('todo')}>
                            <Plus className="size-4" />
                            Buat Tugas
                        </Button>
                    )}
                </div>
            </div>

            {/* Stage Summary Strip + Progress */}
            <Card className="py-0">
                <CardContent className="flex flex-col gap-3 p-3.5 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setStageFilter('all')}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums',
                                stageFilter === 'all'
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border bg-card text-muted-foreground hover:text-foreground',
                            )}
                        >
                            Semua ({stageCounts.total})
                        </button>
                        {STAGES.map((stage) => {
                            const active = stageFilter === stage.key;
                            return (
                                <button
                                    key={stage.key}
                                    type="button"
                                    onClick={() =>
                                        setStageFilter(
                                            active ? 'all' : stage.key,
                                        )
                                    }
                                    className={cn(
                                        'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors tabular-nums',
                                        active
                                            ? 'border-primary bg-primary/10 text-primary'
                                            : 'border-border bg-card text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    <span
                                        className={cn(
                                            'size-2 rounded-full',
                                            stage.dotClass,
                                        )}
                                    />
                                    <span>{stage.label}</span>
                                    <span className="text-foreground">
                                        {stageCounts[stage.key]}
                                    </span>
                                </button>
                            );
                        })}
                        {stageCounts.overdue > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1 text-xs font-medium text-destructive tabular-nums">
                                <AlertCircle className="size-3.5" />
                                {stageCounts.overdue} terlambat
                            </span>
                        )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                        <div className="h-2 w-28 overflow-hidden rounded-full bg-muted">
                            <div
                                className="h-full rounded-full bg-emerald-500 transition-all"
                                style={{ width: `${completionPercent}%` }}
                            />
                        </div>
                        <span className="text-xs font-medium text-muted-foreground tabular-nums">
                            {stageCounts.done}/{stageCounts.total} selesai (
                            {completionPercent}%)
                        </span>
                    </div>
                </CardContent>
            </Card>

            {/* Search & Filters */}
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Cari tugas atau penerima..."
                        className="h-8 pl-8 text-xs"
                    />
                </div>
                <Select
                    value={priorityFilter}
                    onValueChange={(v) =>
                        setPriorityFilter(v as 'all' | TaskRow['priority'])
                    }
                >
                    <SelectTrigger className="h-8 w-[145px] text-xs">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">Semua Prioritas</SelectItem>
                        <SelectItem value="high">Tinggi</SelectItem>
                        <SelectItem value="medium">Sedang</SelectItem>
                        <SelectItem value="low">Rendah</SelectItem>
                    </SelectContent>
                </Select>
                {hasMine && (
                    <Button
                        type="button"
                        variant={onlyMine ? 'default' : 'outline'}
                        size="sm"
                        className="h-8 text-xs"
                        onClick={() => setOnlyMine((prev) => !prev)}
                    >
                        <User className="size-3.5" />
                        Tugas Saya
                    </Button>
                )}
                {hasActiveFilter && (
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs text-muted-foreground"
                        onClick={resetFilters}
                    >
                        <X className="size-3.5" />
                        Reset
                    </Button>
                )}
            </div>

            {/* Content: Empty / Board / List */}
            {items.length === 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <EmptyState
                            icon={CheckSquare}
                            title="Belum ada tugas"
                            description="Tugas yang diberikan kepada Anda atau anggota tim akan tampil per tahap di sini."
                        />
                    </CardContent>
                </Card>
            ) : viewMode === 'board' ? (
                <div
                    className={cn(
                        'grid gap-3',
                        visibleStages.length === 1
                            ? 'grid-cols-1'
                            : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4',
                    )}
                >
                    {visibleStages.map((stage) => {
                        const stageTasks = filtered.filter(
                            (t) => t.status === stage.key,
                        );
                        const isOver = dragOverStage === stage.key;
                        return (
                            <div
                                key={stage.key}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    if (dragOverStage !== stage.key) {
                                        setDragOverStage(stage.key);
                                    }
                                }}
                                onDragLeave={(e) => {
                                    if (
                                        !e.currentTarget.contains(
                                            e.relatedTarget as Node | null,
                                        )
                                    ) {
                                        setDragOverStage(null);
                                    }
                                }}
                                onDrop={(e) => handleDrop(e, stage.key)}
                                className={cn(
                                    'flex min-h-[260px] flex-col rounded-xl border bg-muted/25 p-2.5 transition-colors',
                                    isOver
                                        ? 'border-primary bg-primary/5'
                                        : 'border-border',
                                )}
                            >
                                {/* Column header */}
                                <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
                                    <div className="flex items-center gap-2">
                                        <span
                                            className={cn(
                                                'size-2 shrink-0 rounded-full',
                                                stage.dotClass,
                                            )}
                                        />
                                        <span
                                            className={cn(
                                                'text-xs font-semibold',
                                                stage.headerClass,
                                            )}
                                        >
                                            {stage.label}
                                        </span>
                                        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                                            {stageTasks.length}
                                        </span>
                                    </div>
                                    {canCreate && (
                                        <button
                                            type="button"
                                            title={`Tambah tugas di ${stage.label}`}
                                            aria-label={`Tambah tugas di ${stage.label}`}
                                            onClick={() =>
                                                openCreate(stage.key)
                                            }
                                            className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            <Plus className="size-3.5" />
                                        </button>
                                    )}
                                </div>

                                {/* Cards */}
                                <div className="flex flex-1 flex-col gap-2">
                                    {stageTasks.length === 0 ? (
                                        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border/80 px-3 py-6 text-center text-[11px] text-muted-foreground">
                                            Tidak ada tugas di tahap ini
                                        </div>
                                    ) : (
                                        stageTasks.map((t) => {
                                            const idx = STAGE_ORDER.indexOf(
                                                t.status,
                                            );
                                            const prevStage =
                                                idx > 0
                                                    ? STAGE_ORDER[idx - 1]
                                                    : null;
                                            const nextStage =
                                                idx < STAGE_ORDER.length - 1
                                                    ? STAGE_ORDER[idx + 1]
                                                    : null;
                                            return (
                                                <div
                                                    key={t.public_id}
                                                    draggable={
                                                        t.can_update_status
                                                    }
                                                    onDragStart={(e) =>
                                                        handleDragStart(e, t)
                                                    }
                                                    onDragEnd={() => {
                                                        setDraggingId(null);
                                                        setDragOverStage(null);
                                                    }}
                                                    className={cn(
                                                        'space-y-2.5 rounded-lg border border-border bg-card p-3 transition-colors',
                                                        t.can_update_status &&
                                                            'cursor-grab active:cursor-grabbing',
                                                        draggingId ===
                                                            t.public_id &&
                                                            'opacity-50',
                                                    )}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0 space-y-1">
                                                            <p className="text-sm leading-snug font-medium text-foreground">
                                                                {t.title}
                                                            </p>
                                                            <div className="flex flex-wrap items-center gap-1">
                                                                <Badge
                                                                    variant={
                                                                        priorityMeta[
                                                                            t
                                                                                .priority
                                                                        ]
                                                                            .variant
                                                                    }
                                                                >
                                                                    {
                                                                        priorityMeta[
                                                                            t
                                                                                .priority
                                                                        ].label
                                                                    }
                                                                </Badge>
                                                                {t.is_overdue && (
                                                                    <Badge variant="destructive">
                                                                        Terlambat
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                        </div>
                                                        {t.can_edit && (
                                                            <div className="flex shrink-0 items-center gap-0.5">
                                                                <button
                                                                    type="button"
                                                                    aria-label="Edit tugas"
                                                                    title="Edit tugas"
                                                                    onClick={() =>
                                                                        openEdit(
                                                                            t,
                                                                        )
                                                                    }
                                                                    className="rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                                                >
                                                                    <Pencil className="size-3.5" />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    aria-label="Hapus tugas"
                                                                    title="Hapus tugas"
                                                                    onClick={() =>
                                                                        setDeleteTarget(
                                                                            t,
                                                                        )
                                                                    }
                                                                    className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                                                                >
                                                                    <Trash2 className="size-3.5" />
                                                                </button>
                                                            </div>
                                                        )}
                                                    </div>

                                                    {t.description && (
                                                        <p className="line-clamp-2 text-xs text-muted-foreground">
                                                            {t.description}
                                                        </p>
                                                    )}

                                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                                        <span className="truncate font-medium text-foreground">
                                                            {t.assignee
                                                                ?.full_name ??
                                                                '-'}
                                                        </span>
                                                        {renderDueDate(t)}
                                                    </div>

                                                    {t.can_update_status && (
                                                        <div className="flex items-center justify-between gap-1.5 border-t border-border pt-2">
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="sm"
                                                                disabled={
                                                                    !prevStage ||
                                                                    (t.status ===
                                                                        'done' &&
                                                                        !t.can_complete)
                                                                }
                                                                title={
                                                                    prevStage
                                                                        ? `Kembalikan ke ${STAGE_LABEL[prevStage]}`
                                                                        : undefined
                                                                }
                                                                onClick={() =>
                                                                    prevStage &&
                                                                    moveStage(
                                                                        t,
                                                                        prevStage,
                                                                    )
                                                                }
                                                                className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                                                            >
                                                                <ArrowLeft className="size-3" />
                                                                {prevStage
                                                                    ? STAGES[
                                                                          idx -
                                                                              1
                                                                      ]
                                                                          .shortLabel
                                                                    : ''}
                                                            </Button>
                                                            {nextStage &&
                                                                (nextStage !==
                                                                    'done' ||
                                                                    t.can_complete) && (
                                                                    <Button
                                                                        type="button"
                                                                        variant="outline"
                                                                        size="sm"
                                                                        onClick={() =>
                                                                            moveStage(
                                                                                t,
                                                                                nextStage,
                                                                            )
                                                                        }
                                                                        className="h-6 px-2 text-[11px]"
                                                                    >
                                                                        {
                                                                            STAGES[
                                                                                idx +
                                                                                    1
                                                                            ]
                                                                                .shortLabel
                                                                        }
                                                                        <ArrowRight className="size-3" />
                                                                    </Button>
                                                                )}
                                                            {nextStage ===
                                                                'done' &&
                                                                !t.can_complete && (
                                                                    <span className="text-[10px] font-medium text-muted-foreground">
                                                                        Menunggu
                                                                        review
                                                                        HR/pembuat
                                                                    </span>
                                                                )}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : filtered.length === 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <EmptyState
                            icon={CheckSquare}
                            title="Tidak ada tugas yang cocok"
                            description="Coba ubah kata kunci pencarian atau reset filter stage dan prioritas."
                        />
                    </CardContent>
                </Card>
            ) : (
                <Card className="overflow-hidden py-0">
                    <div className="divide-y divide-border">
                        {filtered.map((t) => {
                            const stageIdx = STAGE_ORDER.indexOf(t.status);
                            return (
                                <div
                                    key={t.public_id}
                                    className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
                                >
                                    <div className="min-w-0 space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-sm font-medium text-foreground">
                                                {t.title}
                                            </span>
                                            <Badge
                                                variant={
                                                    priorityMeta[t.priority]
                                                        .variant
                                                }
                                            >
                                                {priorityMeta[t.priority].label}
                                            </Badge>
                                            {t.is_overdue && (
                                                <Badge variant="destructive">
                                                    Terlambat
                                                </Badge>
                                            )}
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
                                                    {t.assignee?.full_name ??
                                                        '-'}
                                                </strong>
                                            </span>
                                            {t.due_date && (
                                                <>
                                                    <span>·</span>
                                                    {renderDueDate(t)}
                                                </>
                                            )}
                                            <span>· Dari {t.creator_name}</span>
                                        </div>
                                        {/* Compact 4-stage progress bar */}
                                        <div className="flex items-center gap-1 pt-0.5">
                                            {STAGES.map((s, idx) => (
                                                <div
                                                    key={s.key}
                                                    title={s.label}
                                                    className={cn(
                                                        'h-1.5 w-10 rounded-full transition-colors',
                                                        idx <= stageIdx
                                                            ? s.dotClass
                                                            : 'bg-muted',
                                                    )}
                                                />
                                            ))}
                                            <span className="ml-1.5 text-[11px] text-muted-foreground">
                                                {STAGE_LABEL[t.status]}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                        {t.can_update_status &&
                                        (t.status !== 'done' ||
                                            t.can_complete) ? (
                                            <Select
                                                value={t.status}
                                                onValueChange={(v) =>
                                                    moveStage(
                                                        t,
                                                        v as TaskStatus,
                                                    )
                                                }
                                            >
                                                <SelectTrigger className="h-8 w-[155px] text-xs">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {STAGES.filter(
                                                        (s) =>
                                                            s.key !== 'done' ||
                                                            t.can_complete,
                                                    ).map((s) => (
                                                        <SelectItem
                                                            key={s.key}
                                                            value={s.key}
                                                        >
                                                            {s.label}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        ) : (
                                            <Badge variant="outline">
                                                {STAGE_LABEL[t.status]}
                                            </Badge>
                                        )}
                                        {t.can_edit && (
                                            <>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label="Edit tugas"
                                                    title="Edit tugas"
                                                    onClick={() => openEdit(t)}
                                                >
                                                    <Pencil className="size-4 text-muted-foreground hover:text-foreground" />
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label="Hapus tugas"
                                                    title="Hapus tugas"
                                                    onClick={() =>
                                                        setDeleteTarget(t)
                                                    }
                                                >
                                                    <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </Card>
            )}

            {/* Create / Edit Task Dialog */}
            <Dialog
                open={dialogOpen}
                onOpenChange={(o) => {
                    setDialogOpen(o);
                    if (!o) setEditingTask(null);
                }}
            >
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            {editingTask ? 'Edit Tugas' : 'Buat Tugas Baru'}
                        </DialogTitle>
                        <DialogDescription>
                            {editingTask
                                ? 'Perbarui detail tugas, penerima, tenggat waktu, atau tahapannya.'
                                : 'Penerima tugas akan menerima notifikasi otomatis.'}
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
                            <InputError message={form.errors.title} />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Tugaskan Kepada</Label>
                                <Select
                                    value={form.data.assigned_to_employee_id}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'assigned_to_employee_id',
                                            v,
                                        )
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
                                <InputError
                                    message={
                                        form.errors.assigned_to_employee_id
                                    }
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label>Stage / Tahap</Label>
                                <Select
                                    value={form.data.status}
                                    onValueChange={(v) =>
                                        form.setData('status', v as TaskStatus)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {STAGES.map((s) => (
                                            <SelectItem
                                                key={s.key}
                                                value={s.key}
                                            >
                                                {s.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={form.errors.status} />
                            </div>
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
                                <InputError message={form.errors.due_date} />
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
                                <InputError message={form.errors.priority} />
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
                            <InputError message={form.errors.description} />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setDialogOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={form.processing}>
                                {editingTask
                                    ? 'Simpan Perubahan'
                                    : 'Simpan Tugas'}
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
