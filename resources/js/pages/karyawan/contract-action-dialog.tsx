import { useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Award,
    CalendarPlus,
    CheckCircle2,
    FileSignature,
    UserX,
} from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { employmentStatusLabel, formatDateId, formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';

export type OffboardingChecklist = {
    unreturned_assets: number;
    active_loans: number;
    active_loans_remaining: number;
    pending_leaves: number;
    pending_overtimes: number;
    pending_reimbursements: number;
};

type ActionType = 'extend' | 'convert_pkwtt' | 'end_contract';

type Props = {
    employee: {
        public_id: string;
        full_name: string;
        employment_status: string | null;
        contract_end_date: string | null;
        is_active: boolean;
    };
    checklist: OffboardingChecklist;
};

function ChecklistRow({
    label,
    ok,
    detail,
}: {
    label: string;
    ok: boolean;
    detail: string;
}) {
    return (
        <div className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-1.5 text-foreground">
                {ok ? (
                    <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                    <AlertTriangle className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                )}
                {label}
            </span>
            <Badge
                variant={ok ? 'success' : 'warning'}
                className="shrink-0 tabular-nums"
            >
                {detail}
            </Badge>
        </div>
    );
}

export function ContractActionDialog({ employee, checklist }: Props) {
    const isFixedTerm =
        employee.employment_status !== null &&
        ['pkwt', 'probation', 'intern'].includes(employee.employment_status);

    const [open, setOpen] = useState(false);

    const defaultAction: ActionType = isFixedTerm ? 'extend' : 'end_contract';
    const form = useForm({
        action: defaultAction as ActionType,
        new_contract_end_date: '',
        resign_date: new Date().toISOString().slice(0, 10),
        note: '',
    });

    const handleOpenChange = (next: boolean) => {
        setOpen(next);
        if (next) {
            form.clearErrors();
            form.setData({
                action: defaultAction,
                new_contract_end_date: '',
                resign_date: new Date().toISOString().slice(0, 10),
                note: '',
            });
        }
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.post(`/karyawan/${employee.public_id}/aksi-kontrak`, {
            preserveScroll: true,
            onSuccess: () => {
                setOpen(false);
                form.reset();
            },
        });
    };

    const pendingRequestsCount =
        checklist.pending_leaves +
        checklist.pending_overtimes +
        checklist.pending_reimbursements;

    const actionOptions: Array<{
        id: ActionType;
        label: string;
        icon: typeof CalendarPlus;
    }> = [
        ...(isFixedTerm
            ? [
                  {
                      id: 'extend' as const,
                      label: 'Perpanjang',
                      icon: CalendarPlus,
                  },
                  {
                      id: 'convert_pkwtt' as const,
                      label: 'Angkat Tetap',
                      icon: Award,
                  },
              ]
            : []),
        {
            id: 'end_contract' as const,
            label: isFixedTerm ? 'Akhiri' : 'Offboard',
            icon: UserX,
        },
    ];

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                    <FileSignature className="mr-1.5 size-4" />
                    Aksi Kontrak
                </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Aksi Kontrak & Status Karyawan</DialogTitle>
                    <DialogDescription>
                        {employee.full_name} ·{' '}
                        {employmentStatusLabel[
                            employee.employment_status ?? ''
                        ] ??
                            employee.employment_status ??
                            '-'}
                        {employee.contract_end_date
                            ? ` (berakhir ${formatDateId(employee.contract_end_date)})`
                            : ''}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={submit} className="space-y-4">
                    {actionOptions.length > 1 && (
                        <div
                            className="grid gap-1.5 rounded-xl border border-border/80 bg-muted/40 p-1"
                            style={{
                                gridTemplateColumns: `repeat(${actionOptions.length}, minmax(0, 1fr))`,
                            }}
                            role="tablist"
                        >
                            {actionOptions.map((opt) => {
                                const Icon = opt.icon;
                                const active = form.data.action === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => {
                                            form.clearErrors();
                                            form.setData('action', opt.id);
                                        }}
                                        className={cn(
                                            'inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-all',
                                            active
                                                ? opt.id === 'end_contract'
                                                    ? 'bg-rose-600 text-white'
                                                    : 'border border-border bg-card text-foreground'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        <Icon className="size-3.5" />
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {form.data.action === 'extend' && (
                        <div className="space-y-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="new_contract_end_date">
                                    Tanggal Akhir Kontrak Baru *
                                </Label>
                                <Input
                                    id="new_contract_end_date"
                                    type="date"
                                    value={form.data.new_contract_end_date}
                                    onChange={(e) =>
                                        form.setData(
                                            'new_contract_end_date',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError
                                    message={form.errors.new_contract_end_date}
                                />
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Setelah diperpanjang, Anda dapat mengunggah
                                adendum/kontrak baru di tab{' '}
                                <strong>Dokumen & Aset</strong>.
                            </p>
                        </div>
                    )}

                    {form.data.action === 'convert_pkwtt' && (
                        <div className="rounded-xl border border-teal-200/70 bg-teal-50/50 p-3.5 text-sm dark:border-teal-500/25 dark:bg-teal-500/10">
                            <div className="font-medium text-teal-900 dark:text-teal-200">
                                Pengangkatan Karyawan Tetap (PKWTT)
                            </div>
                            <p className="mt-1 text-xs text-teal-800/85 dark:text-teal-200/80">
                                Status akan diubah menjadi{' '}
                                <strong>PKWTT</strong> dan tanggal akhir kontrak
                                akan dikosongkan. Jangan lupa unggah SK
                                pengangkatan di tab{' '}
                                <strong>Dokumen & Aset</strong>.
                            </p>
                        </div>
                    )}

                    {form.data.action === 'end_contract' && (
                        <div className="space-y-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="offboard_resign_date">
                                    Tanggal Efektif Berakhir / Resign *
                                </Label>
                                <Input
                                    id="offboard_resign_date"
                                    type="date"
                                    value={form.data.resign_date}
                                    onChange={(e) =>
                                        form.setData(
                                            'resign_date',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <InputError message={form.errors.resign_date} />
                            </div>

                            <div className="space-y-2 rounded-xl border border-border/80 bg-muted/25 p-3">
                                <div className="text-xs font-semibold text-muted-foreground uppercase">
                                    Checklist Offboarding
                                </div>
                                <ChecklistRow
                                    label="Aset kantor"
                                    ok={checklist.unreturned_assets === 0}
                                    detail={
                                        checklist.unreturned_assets === 0
                                            ? 'Bersih'
                                            : `${checklist.unreturned_assets} belum kembali`
                                    }
                                />
                                <ChecklistRow
                                    label="Kasbon / Pinjaman"
                                    ok={checklist.active_loans === 0}
                                    detail={
                                        checklist.active_loans === 0
                                            ? 'Lunas'
                                            : `${checklist.active_loans} aktif (${formatRupiah(checklist.active_loans_remaining)})`
                                    }
                                />
                                <ChecklistRow
                                    label="Pengajuan pending"
                                    ok={pendingRequestsCount === 0}
                                    detail={
                                        pendingRequestsCount === 0
                                            ? 'Bersih'
                                            : `${pendingRequestsCount} tertunda`
                                    }
                                />
                            </div>

                            <div className="flex items-start gap-2 rounded-xl border border-rose-200/80 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/12 dark:text-rose-200">
                                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                                <span>
                                    Karyawan akan dinonaktifkan,{' '}
                                    <strong>akun login dimatikan</strong>, dan
                                    seluruh <strong>token API mobile</strong>{' '}
                                    akan dicabut otomatis.
                                </span>
                            </div>
                        </div>
                    )}

                    <div className="grid gap-1.5">
                        <Label htmlFor="contract_action_note">
                            Catatan (opsional, masuk audit log)
                        </Label>
                        <Input
                            id="contract_action_note"
                            value={form.data.note}
                            onChange={(e) =>
                                form.setData('note', e.target.value)
                            }
                            placeholder={
                                form.data.action === 'extend'
                                    ? 'Contoh: Perpanjangan PKWT tahap 2'
                                    : form.data.action === 'convert_pkwtt'
                                      ? 'Contoh: Lulus masa percobaan (SK No. ...)'
                                      : 'Contoh: Kontrak tidak diperpanjang / resign'
                            }
                        />
                        <InputError message={form.errors.note} />
                        <InputError message={form.errors.action} />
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
                            variant={
                                form.data.action === 'end_contract'
                                    ? 'destructive'
                                    : 'default'
                            }
                            disabled={form.processing}
                        >
                            {form.data.action === 'extend'
                                ? 'Simpan Perpanjangan'
                                : form.data.action === 'convert_pkwtt'
                                  ? 'Angkat Jadi PKWTT'
                                  : 'Akhiri Kontrak & Nonaktifkan'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
