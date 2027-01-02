import { router, useForm } from '@inertiajs/react';
import { BarChart3, Lock, Plus, Trash2 } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import {
    type CompanyOptions,
    type PollRow,
    scopeLabel,
    type ScopeTarget,
} from './types';

type Props = {
    items: PollRow[];
    options: CompanyOptions;
    canManage: boolean;
};

export function PollsPanel({ items, options, canManage }: Props) {
    const [open, setOpen] = useState(false);
    const [closeTarget, setCloseTarget] = useState<PollRow | null>(null);
    const [closing, setClosing] = useState(false);
    const form = useForm<{
        question: string;
        description: string;
        target_scope: ScopeTarget;
        target_branch_id: string;
        target_department_id: string;
        is_anonymous: boolean;
        closes_at: string;
        options: string[];
    }>({
        question: '',
        description: '',
        target_scope: 'all',
        target_branch_id: '',
        target_department_id: '',
        is_anonymous: true,
        closes_at: '',
        options: ['', ''],
    });

    const updateOption = (idx: number, val: string) => {
        const next = [...form.data.options];
        next[idx] = val;
        form.setData('options', next);
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post('/perusahaan/polling', {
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
                        Polling & Survei Cepat
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Kumpulkan suara dan masukan tim secara cepat & terukur.
                    </p>
                </div>
                {canManage && (
                    <Button size="sm" onClick={() => setOpen(true)}>
                        <Plus className="size-4" />
                        Buat Polling
                    </Button>
                )}
            </div>

            {items.length === 0 ? (
                <Card>
                    <CardContent className="p-0">
                        <EmptyState
                            icon={BarChart3}
                            title="Belum ada polling"
                            description="Polling aktif dari HR untuk mengumpulkan masukan karyawan akan muncul di sini."
                        />
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                    {items.map((p) => (
                        <Card key={p.public_id}>
                            <CardHeader className="pb-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <Badge
                                                variant={
                                                    p.status === 'active'
                                                        ? 'success'
                                                        : 'secondary'
                                                }
                                            >
                                                {p.status === 'active'
                                                    ? 'Aktif'
                                                    : 'Ditutup'}
                                            </Badge>
                                            <Badge variant="outline">
                                                {scopeLabel(
                                                    p.target_scope,
                                                    p.target_branch,
                                                    p.target_department,
                                                )}
                                            </Badge>
                                            {p.is_anonymous && (
                                                <Badge variant="info">
                                                    Anonim
                                                </Badge>
                                            )}
                                        </div>
                                        <CardTitle className="text-sm font-semibold">
                                            {p.question}
                                        </CardTitle>
                                        {p.description && (
                                            <p className="text-xs text-muted-foreground">
                                                {p.description}
                                            </p>
                                        )}
                                    </div>
                                    {canManage && p.status === 'active' && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setCloseTarget(p)}
                                        >
                                            <Lock className="size-3.5" />
                                            Tutup
                                        </Button>
                                    )}
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-2.5">
                                {p.options.map((o) => {
                                    const picked = p.my_option_id === o.id;
                                    return (
                                        <button
                                            key={o.id}
                                            type="button"
                                            disabled={p.status !== 'active'}
                                            onClick={() =>
                                                router.post(
                                                    `/perusahaan/polling/${p.public_id}/vote`,
                                                    { option_id: o.id },
                                                    { preserveScroll: true },
                                                )
                                            }
                                            className={cn(
                                                'relative w-full overflow-hidden rounded-lg border px-3 py-2 text-left text-xs transition-colors',
                                                picked
                                                    ? 'border-primary bg-primary/5'
                                                    : 'border-border hover:bg-muted/40',
                                                p.status !== 'active' &&
                                                    'cursor-default opacity-90',
                                            )}
                                        >
                                            <div
                                                aria-hidden="true"
                                                className={cn(
                                                    'absolute inset-y-0 left-0 transition-all',
                                                    picked
                                                        ? 'bg-primary/15'
                                                        : 'bg-muted/60',
                                                )}
                                                style={{
                                                    width: `${o.percentage}%`,
                                                }}
                                            />
                                            <div className="relative flex items-center justify-between gap-2">
                                                <span
                                                    className={cn(
                                                        'font-medium',
                                                        picked
                                                            ? 'text-primary'
                                                            : 'text-foreground',
                                                    )}
                                                >
                                                    {o.label}
                                                    {picked ? ' ✓' : ''}
                                                </span>
                                                <span className="shrink-0 text-muted-foreground tabular-nums">
                                                    {o.votes_count} (
                                                    {o.percentage}%)
                                                </span>
                                            </div>
                                        </button>
                                    );
                                })}
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-muted-foreground tabular-nums">
                                    <span>Total {p.total_votes} suara</span>
                                    <span>
                                        {p.closes_at
                                            ? `Ditutup ${formatDateTimeId(p.closes_at)}`
                                            : `Oleh ${p.creator_name}`}
                                    </span>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Buat Polling Baru</DialogTitle>
                        <DialogDescription>
                            Karyawan yang termasuk target dapat langsung
                            memberikan suara.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="poll-q">Pertanyaan</Label>
                            <Input
                                id="poll-q"
                                value={form.data.question}
                                onChange={(e) =>
                                    form.setData('question', e.target.value)
                                }
                                placeholder="Mis. Lokasi outing tim kuartal ini?"
                                required
                            />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="poll-d">
                                Keterangan (opsional)
                            </Label>
                            <Textarea
                                id="poll-d"
                                rows={2}
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                            />
                        </div>
                        <div className="space-y-2">
                            <Label>Pilihan Jawaban (2–8 opsi)</Label>
                            {form.data.options.map((opt, idx) => (
                                <div
                                    key={idx}
                                    className="flex items-center gap-2"
                                >
                                    <Input
                                        value={opt}
                                        onChange={(e) =>
                                            updateOption(idx, e.target.value)
                                        }
                                        placeholder={`Opsi ${idx + 1}`}
                                        required
                                    />
                                    {form.data.options.length > 2 && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            onClick={() =>
                                                form.setData(
                                                    'options',
                                                    form.data.options.filter(
                                                        (_, i) => i !== idx,
                                                    ),
                                                )
                                            }
                                        >
                                            <Trash2 className="size-4 text-muted-foreground" />
                                        </Button>
                                    )}
                                </div>
                            ))}
                            {form.data.options.length < 8 && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        form.setData('options', [
                                            ...form.data.options,
                                            '',
                                        ])
                                    }
                                >
                                    <Plus className="size-3.5" />
                                    Tambah Opsi
                                </Button>
                            )}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <Label>Target</Label>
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
                            <div className="space-y-1.5">
                                <Label htmlFor="poll-close">
                                    Tutup Otomatis (opsional)
                                </Label>
                                <Input
                                    id="poll-close"
                                    type="datetime-local"
                                    value={form.data.closes_at}
                                    onChange={(e) =>
                                        form.setData(
                                            'closes_at',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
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
                        <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={form.data.is_anonymous}
                                onCheckedChange={(v) =>
                                    form.setData('is_anonymous', Boolean(v))
                                }
                            />
                            <span>Polling anonim (identitas pemilih rahasia)</span>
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
                open={closeTarget !== null}
                onOpenChange={(o) => !o && setCloseTarget(null)}
                title="Tutup Polling?"
                description={`Polling "${closeTarget?.question ?? ''}" akan ditutup permanen dan tidak lagi menerima suara baru.`}
                confirmLabel="Ya, Tutup"
                destructive={false}
                loading={closing}
                onConfirm={() => {
                    if (!closeTarget) return;
                    setClosing(true);
                    router.post(
                        `/perusahaan/polling/${closeTarget.public_id}/tutup`,
                        {},
                        {
                            preserveScroll: true,
                            onFinish: () => {
                                setClosing(false);
                                setCloseTarget(null);
                            },
                        },
                    );
                }}
            />
        </div>
    );
}
