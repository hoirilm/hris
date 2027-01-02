import { Link, router, useForm } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowUpRight,
    Bell,
    CheckCircle2,
    Circle,
    Clock,
    FileUp,
    ListChecks,
    Lock,
    Paperclip,
    Pencil,
    Plus,
    RotateCcw,
    ShieldCheck,
    Trash2,
    UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import {
    AttachmentPreviewDialog,
    type AttachmentPreviewTarget,
} from '@/components/attachment-preview-dialog';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import InputError from '@/components/input-error';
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
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { formatDateId } from '@/lib/format';
import { cn } from '@/lib/utils';
import type {
    CompanyOptions,
    OnboardingGroup,
    OnboardingItemRow,
    OnboardingTemplateRow,
    OnboardingVerificationMode,
} from './types';

const catLabel: Record<string, string> = {
    admin: 'Administrasi',
    document: 'Dokumen',
    it: 'IT & Aset',
    culture: 'Pengenalan Tim',
    other: 'Lainnya',
};

const modeMeta: Record<
    OnboardingVerificationMode,
    { label: string; hint: string }
> = {
    manual_note: {
        label: 'Wajib Catatan',
        hint: 'Tidak bisa dicentang kosong; wajib isi catatan/tanggal pelaksanaan.',
    },
    require_proof: {
        label: 'Bukti + Review HR',
        hint: 'Karyawan unggah file/catatan, lalu diverifikasi HR sebelum selesai.',
    },
    hr_only: {
        label: 'Khusus HR',
        hint: 'Hanya HR/Admin yang dapat menandai langkah ini selesai.',
    },
    auto_profile: {
        label: 'Otomatis: Profil & Pajak',
        hint: 'Sistem cek No. HP, Alamat, NIK, NPWP, dan No. Rekening.',
    },
    auto_2fa: {
        label: 'Otomatis: 2FA Aktif',
        hint: 'Sistem cek apakah autentikasi dua faktor akun sudah aktif.',
    },
    auto_asset: {
        label: 'Otomatis: Aset Kerja',
        hint: 'Sistem cek apakah karyawan sudah memiliki aset berstatus dipinjam.',
    },
    auto_contract: {
        label: 'Otomatis: Dokumen Kontrak',
        hint: 'Sistem cek dokumen PKWT/PKWTT/SK pada profil karyawan.',
    },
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
    const [editingTpl, setEditingTpl] = useState<OnboardingTemplateRow | null>(
        null,
    );
    const [assignOpen, setAssignOpen] = useState(false);
    const [deleteTpl, setDeleteTpl] = useState<OnboardingTemplateRow | null>(
        null,
    );
    const [deleting, setDeleting] = useState(false);
    const [submitTarget, setSubmitTarget] = useState<OnboardingItemRow | null>(
        null,
    );
    const [reviewTarget, setReviewTarget] = useState<{
        item: OnboardingItemRow;
        decision: 'approve' | 'reject' | 'reopen';
    } | null>(null);
    const [preview, setPreview] = useState<AttachmentPreviewTarget | null>(
        null,
    );

    const tplForm = useForm({
        title: '',
        description: '',
        category: 'admin' as OnboardingTemplateRow['category'],
        verification_mode: 'manual_note' as OnboardingVerificationMode,
        action_url: '',
        sort_order: String(templates.length + 1),
    });

    const assignForm = useForm({
        employee_id: '',
        due_date: '',
    });

    const submitForm = useForm<{
        notes: string;
        proof: File | null;
    }>({
        notes: '',
        proof: null,
    });

    const reviewForm = useForm({
        decision: 'approve' as 'approve' | 'reject' | 'reopen',
        review_note: '',
    });

    const openCreateTpl = () => {
        setEditingTpl(null);
        tplForm.setData({
            title: '',
            description: '',
            category: 'admin',
            verification_mode: 'manual_note',
            action_url: '',
            sort_order: String(templates.length + 1),
        });
        tplForm.clearErrors();
        setTplOpen(true);
    };

    const openEditTpl = (tpl: OnboardingTemplateRow) => {
        setEditingTpl(tpl);
        tplForm.setData({
            title: tpl.title,
            description: tpl.description ?? '',
            category: tpl.category,
            verification_mode: tpl.verification_mode ?? 'manual_note',
            action_url: tpl.action_url ?? '',
            sort_order: String(tpl.sort_order),
        });
        tplForm.clearErrors();
        setTplOpen(true);
    };

    const submitTpl = (e: React.FormEvent) => {
        e.preventDefault();
        if (editingTpl) {
            tplForm.patch(`/perusahaan/onboarding/template/${editingTpl.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    tplForm.reset();
                    setEditingTpl(null);
                    setTplOpen(false);
                },
            });
            return;
        }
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

    const openSubmitDialog = (item: OnboardingItemRow) => {
        setSubmitTarget(item);
        submitForm.setData({
            notes: item.notes ?? '',
            proof: null,
        });
        submitForm.clearErrors();
    };

    const handleSubmitItem = (e: React.FormEvent) => {
        e.preventDefault();
        if (!submitTarget) return;
        submitForm.post(`/perusahaan/onboarding/item/${submitTarget.id}/kirim`, {
            preserveScroll: true,
            forceFormData: true,
            onSuccess: () => {
                setSubmitTarget(null);
                submitForm.reset();
            },
        });
    };

    const openReviewDialog = (
        item: OnboardingItemRow,
        decision: 'approve' | 'reject' | 'reopen',
    ) => {
        setReviewTarget({ item, decision });
        reviewForm.setData({ decision, review_note: '' });
        reviewForm.clearErrors();
    };

    const handleReviewItem = (e: React.FormEvent) => {
        e.preventDefault();
        if (!reviewTarget) return;
        reviewForm.post(
            `/perusahaan/onboarding/item/${reviewTarget.item.id}/verifikasi`,
            {
                preserveScroll: true,
                onSuccess: () => {
                    setReviewTarget(null);
                    reviewForm.reset();
                },
            },
        );
    };

    const renderStatusIcon = (it: OnboardingItemRow) => {
        if (it.is_completed) {
            return (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
            );
        }
        if (it.status === 'submitted') {
            return <Clock className="mt-0.5 size-4 shrink-0 text-amber-500" />;
        }
        if (it.status === 'rejected') {
            return (
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" />
            );
        }
        if (it.is_auto) {
            return (
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            );
        }
        return (
            <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        );
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <h2 className="text-base font-semibold text-foreground">
                        Onboarding Karyawan Baru
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Checklist orientasi terverifikasi: cek otomatis sistem,
                        wajib catatan pelaksanaan, atau unggah bukti dengan
                        tinjauan HR.
                    </p>
                </div>
                {canManage && (
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={openCreateTpl}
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
                                        <Badge variant="secondary">
                                            {modeMeta[t.verification_mode]
                                                ?.label ?? t.verification_mode}
                                        </Badge>
                                    </div>
                                    {t.description && (
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            {t.description}
                                        </p>
                                    )}
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label="Edit template"
                                        onClick={() => openEditTpl(t)}
                                    >
                                        <Pencil className="size-3.5 text-muted-foreground hover:text-foreground" />
                                    </Button>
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
                                    <div
                                        key={it.id}
                                        className="flex flex-col gap-2 py-3 text-xs"
                                    >
                                        <div className="flex items-start gap-2.5">
                                            {renderStatusIcon(it)}
                                            <div className="min-w-0 flex-1 space-y-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span
                                                        className={cn(
                                                            'font-medium',
                                                            it.is_completed
                                                                ? 'text-foreground'
                                                                : 'text-foreground',
                                                        )}
                                                    >
                                                        {it.title}
                                                    </span>
                                                    <Badge
                                                        variant="outline"
                                                        className="text-[10px]"
                                                    >
                                                        {catLabel[
                                                            it.category
                                                        ] ?? it.category}
                                                    </Badge>
                                                    {it.status ===
                                                        'submitted' && (
                                                        <Badge
                                                            variant="warning"
                                                            className="text-[10px]"
                                                        >
                                                            Menunggu Verifikasi
                                                        </Badge>
                                                    )}
                                                    {it.status ===
                                                        'rejected' && (
                                                        <Badge
                                                            variant="destructive"
                                                            className="text-[10px]"
                                                        >
                                                            Perlu Perbaikan
                                                        </Badge>
                                                    )}
                                                    {it.is_completed && (
                                                        <Badge
                                                            variant="success"
                                                            className="text-[10px]"
                                                        >
                                                            {it.is_auto
                                                                ? 'Terverifikasi Sistem'
                                                                : 'Selesai'}
                                                        </Badge>
                                                    )}
                                                    {!it.is_completed &&
                                                        it.verification_mode ===
                                                            'hr_only' && (
                                                            <Badge
                                                                variant="secondary"
                                                                className="text-[10px]"
                                                            >
                                                                <Lock className="size-2.5" />
                                                                Khusus HR
                                                            </Badge>
                                                        )}
                                                </div>

                                                {it.description && (
                                                    <p className="text-muted-foreground">
                                                        {it.description}
                                                    </p>
                                                )}

                                                {it.is_auto && it.summary && (
                                                    <p
                                                        className={cn(
                                                            'tabular-nums',
                                                            it.auto_passed
                                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                                : 'text-muted-foreground',
                                                        )}
                                                    >
                                                        {it.summary}
                                                        {!it.auto_passed &&
                                                        it.missing.length > 0
                                                            ? ` · Kurang: ${it.missing.join(', ')}`
                                                            : ''}
                                                    </p>
                                                )}

                                                {it.notes && (
                                                    <p className="rounded-md bg-muted/50 px-2 py-1 text-[11px] text-foreground">
                                                        Catatan: {it.notes}
                                                    </p>
                                                )}

                                                {it.review_note &&
                                                    it.status ===
                                                        'rejected' && (
                                                        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-2 py-1 text-[11px] text-destructive">
                                                            Catatan HR:{' '}
                                                            {it.review_note}
                                                        </p>
                                                    )}

                                                {it.is_completed &&
                                                    !it.is_auto &&
                                                    it.completed_by && (
                                                        <p className="text-[11px] text-muted-foreground tabular-nums">
                                                            Oleh{' '}
                                                            {it.completed_by}
                                                            {it.completed_at
                                                                ? ` · ${formatDateId(it.completed_at)}`
                                                                : ''}
                                                        </p>
                                                    )}

                                                {it.due_date &&
                                                    !it.is_completed && (
                                                        <p className="text-[11px] text-amber-600 tabular-nums dark:text-amber-400">
                                                            Target:{' '}
                                                            {formatDateId(
                                                                it.due_date,
                                                            )}
                                                        </p>
                                                    )}

                                                {/* Action Row */}
                                                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                    {it.action_url &&
                                                        !it.is_completed && (
                                                            <Button
                                                                asChild
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-7 px-2.5 text-[11px]"
                                                            >
                                                                <Link
                                                                    href={
                                                                        it.action_url
                                                                    }
                                                                >
                                                                    {it.action_label ??
                                                                        'Buka'}
                                                                    <ArrowUpRight className="size-3" />
                                                                </Link>
                                                            </Button>
                                                        )}

                                                    {it.proof && (
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-7 px-2.5 text-[11px]"
                                                            onClick={() =>
                                                                setPreview({
                                                                    title: `Bukti: ${it.title}`,
                                                                    url: it
                                                                        .proof!
                                                                        .preview_url,
                                                                    downloadUrl:
                                                                        it
                                                                            .proof!
                                                                            .download_url,
                                                                    name: it
                                                                        .proof!
                                                                        .name,
                                                                    mime: it
                                                                        .proof!
                                                                        .mime_type,
                                                                })
                                                            }
                                                        >
                                                            <Paperclip className="size-3" />
                                                            Lihat Bukti
                                                        </Button>
                                                    )}

                                                    {it.can_submit && (
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-7 px-2.5 text-[11px]"
                                                            onClick={() =>
                                                                openSubmitDialog(
                                                                    it,
                                                                )
                                                            }
                                                        >
                                                            {it.verification_mode ===
                                                            'require_proof' ? (
                                                                <>
                                                                    <FileUp className="size-3" />
                                                                    {it.status ===
                                                                    'rejected'
                                                                        ? 'Kirim Ulang Bukti'
                                                                        : 'Kirim Bukti'}
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <CheckCircle2 className="size-3" />
                                                                    Konfirmasi
                                                                    Selesai
                                                                </>
                                                            )}
                                                        </Button>
                                                    )}

                                                    {it.can_review && (
                                                        <>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                className="h-7 px-2.5 text-[11px]"
                                                                onClick={() =>
                                                                    openReviewDialog(
                                                                        it,
                                                                        'approve',
                                                                    )
                                                                }
                                                            >
                                                                Setujui
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                variant="outline"
                                                                size="sm"
                                                                className="h-7 px-2.5 text-[11px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                                onClick={() =>
                                                                    openReviewDialog(
                                                                        it,
                                                                        'reject',
                                                                    )
                                                                }
                                                            >
                                                                Minta Perbaikan
                                                            </Button>
                                                        </>
                                                    )}

                                                    {it.can_remind && (
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            className="h-7 px-2.5 text-[11px]"
                                                            onClick={() =>
                                                                router.post(
                                                                    `/perusahaan/onboarding/item/${it.id}/ingatkan`,
                                                                    {},
                                                                    {
                                                                        preserveScroll: true,
                                                                    },
                                                                )
                                                            }
                                                        >
                                                            <Bell className="size-3" />
                                                            Ingatkan
                                                        </Button>
                                                    )}

                                                    {it.can_reopen && (
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                                                            onClick={() =>
                                                                openReviewDialog(
                                                                    it,
                                                                    'reopen',
                                                                )
                                                            }
                                                        >
                                                            <RotateCcw className="size-3" />
                                                            Buka Kembali
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {/* Create / Edit Template Dialog */}
            <Dialog open={tplOpen} onOpenChange={setTplOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {editingTpl
                                ? 'Ubah Template Onboarding'
                                : 'Tambah Langkah Template'}
                        </DialogTitle>
                        <DialogDescription>
                            {editingTpl
                                ? 'Perubahan template berlaku untuk checklist karyawan yang diterapkan berikutnya.'
                                : 'Pilih cara verifikasi agar langkah onboarding memiliki bukti atau pengecekan nyata, bukan sekadar centang kosong.'}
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
                            <InputError message={tplForm.errors.title} />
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
                            <Label>Cara Verifikasi</Label>
                            <Select
                                value={tplForm.data.verification_mode}
                                onValueChange={(v) =>
                                    tplForm.setData(
                                        'verification_mode',
                                        v as OnboardingVerificationMode,
                                    )
                                }
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {(
                                        Object.entries(modeMeta) as Array<
                                            [
                                                OnboardingVerificationMode,
                                                { label: string; hint: string },
                                            ]
                                        >
                                    ).map(([k, meta]) => (
                                        <SelectItem key={k} value={k}>
                                            {meta.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <p className="text-[11px] text-muted-foreground">
                                {modeMeta[tplForm.data.verification_mode]?.hint}
                            </p>
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="ob-action-url">
                                Tautan Halaman Terkait (opsional)
                            </Label>
                            <Input
                                id="ob-action-url"
                                value={tplForm.data.action_url}
                                onChange={(e) =>
                                    tplForm.setData(
                                        'action_url',
                                        e.target.value,
                                    )
                                }
                                placeholder="Mis. /perusahaan?tab=dokumen"
                            />
                            <InputError message={tplForm.errors.action_url} />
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
                                {tplForm.processing && <Spinner />}
                                Simpan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Assign Onboarding Dialog */}
            <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Terapkan Checklist Onboarding</DialogTitle>
                        <DialogDescription>
                            Seluruh template aktif akan ditetapkan ke karyawan
                            terpilih beserta aturan verifikasinya.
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
                                {assignForm.processing && <Spinner />}
                                Terapkan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Submit Note / Proof Dialog */}
            <Dialog
                open={submitTarget !== null}
                onOpenChange={(o) => !o && setSubmitTarget(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {submitTarget?.verification_mode === 'require_proof'
                                ? 'Kirim Bukti Penyelesaian'
                                : 'Konfirmasi Langkah Selesai'}
                        </DialogTitle>
                        <DialogDescription>
                            {submitTarget?.title}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSubmitItem} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="ob-submit-notes">
                                Catatan / Tanggal Pelaksanaan{' '}
                                {submitTarget?.verification_mode ===
                                'require_proof'
                                    ? ''
                                    : '*'}
                            </Label>
                            <Textarea
                                id="ob-submit-notes"
                                rows={3}
                                value={submitForm.data.notes}
                                onChange={(e) =>
                                    submitForm.setData('notes', e.target.value)
                                }
                                placeholder={
                                    submitTarget?.verification_mode ===
                                    'require_proof'
                                        ? 'Mis. PKWT sudah ditandatangani & diunggah'
                                        : 'Mis. Meeting pengenalan dengan atasan selesai tgl 3 Jan 2027'
                                }
                                required={
                                    submitTarget?.verification_mode !==
                                    'require_proof'
                                }
                            />
                            <InputError message={submitForm.errors.notes} />
                        </div>

                        {submitTarget?.verification_mode ===
                            'require_proof' && (
                            <div className="space-y-1.5">
                                <Label htmlFor="ob-submit-proof">
                                    Lampiran Bukti (PDF/JPG/PNG/WEBP, maks. 5
                                    MB)
                                </Label>
                                <Input
                                    id="ob-submit-proof"
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                                    onChange={(e) =>
                                        submitForm.setData(
                                            'proof',
                                            e.target.files?.[0] ?? null,
                                        )
                                    }
                                />
                                <p className="text-[11px] text-muted-foreground">
                                    File disimpan di penyimpanan privat dan
                                    hanya dapat dibuka oleh Anda serta HR/Admin.
                                </p>
                                <InputError message={submitForm.errors.proof} />
                            </div>
                        )}

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setSubmitTarget(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={submitForm.processing}
                            >
                                {submitForm.processing && <Spinner />}
                                {submitTarget?.verification_mode ===
                                'require_proof'
                                    ? 'Kirim untuk Verifikasi'
                                    : 'Simpan & Tandai Selesai'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* HR Review / Reopen Dialog */}
            <Dialog
                open={reviewTarget !== null}
                onOpenChange={(o) => !o && setReviewTarget(null)}
            >
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {reviewTarget?.decision === 'approve'
                                ? 'Setujui Verifikasi Onboarding'
                                : reviewTarget?.decision === 'reject'
                                  ? 'Minta Perbaikan Onboarding'
                                  : 'Buka Kembali Langkah'}
                        </DialogTitle>
                        <DialogDescription>
                            {reviewTarget?.item.title}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleReviewItem} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="ob-review-note">
                                {reviewTarget?.decision === 'reject'
                                    ? 'Alasan / Instruksi Perbaikan *'
                                    : 'Catatan HR (opsional)'}
                            </Label>
                            <Textarea
                                id="ob-review-note"
                                rows={3}
                                value={reviewForm.data.review_note}
                                onChange={(e) =>
                                    reviewForm.setData(
                                        'review_note',
                                        e.target.value,
                                    )
                                }
                                required={reviewTarget?.decision === 'reject'}
                            />
                            <InputError
                                message={reviewForm.errors.review_note}
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setReviewTarget(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                variant={
                                    reviewTarget?.decision === 'reject'
                                        ? 'destructive'
                                        : 'default'
                                }
                                disabled={reviewForm.processing}
                            >
                                {reviewForm.processing && <Spinner />}
                                Konfirmasi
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

            <AttachmentPreviewDialog
                preview={preview}
                onClose={() => setPreview(null)}
            />
        </div>
    );
}
