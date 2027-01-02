import { Head, Link, router } from '@inertiajs/react';
import {
    Clock,
    Eye,
    EyeOff,
    FolderOpen,
    Lock,
    Pencil,
    Receipt,
    Trash2,
    UserRound,
    Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useInitials } from '@/hooks/use-initials';
import {
    employmentStatusLabel,
    getXsrfToken,
    workModeLabel,
} from '@/lib/format';
import {
    ContractActionDialog,
    type OffboardingChecklist,
} from './contract-action-dialog';
import { DocumentsAssetsPanel } from './profile-tabs/documents-assets-panel';
import { FinancePanel } from './profile-tabs/finance-panel';
import { GeneralInfoPanel } from './profile-tabs/general-info-panel';
import { PayrollDetailPanel } from './profile-tabs/payroll-panel';
import { TimeManagementPanel } from './profile-tabs/time-management-panel';
import type {
    AssetRow,
    CompensationRow,
    DocumentRow,
    EducationRow,
    EmployeeAbilities,
    EmployeeDetail,
    FamilyMemberRow,
    FinanceSummaryData,
    TimeManagementData,
} from './profile-tabs/types';

type Props = {
    employee: EmployeeDetail;
    familyMembers: FamilyMemberRow[];
    educations: EducationRow[];
    assets: AssetRow[];
    timeManagement: TimeManagementData | null;
    financeSummary: FinanceSummaryData | null;
    compensations: CompensationRow[];
    documents: DocumentRow[];
    abilities: EmployeeAbilities;
    offboardingChecklist: OffboardingChecklist | null;
};

type TabKey = 'umum' | 'payroll' | 'time' | 'finance' | 'dokumen';

export default function KaryawanShow({
    employee,
    familyMembers,
    educations,
    assets,
    timeManagement,
    financeSummary,
    compensations,
    documents,
    abilities,
    offboardingChecklist,
}: Props) {
    const getInitials = useInitials();
    const [activeTab, setActiveTab] = useState<TabKey>('umum');
    const [avatarOpen, setAvatarOpen] = useState(false);
    const [archiveOpen, setArchiveOpen] = useState(false);
    const [revealTarget, setRevealTarget] = useState<
        'nik' | 'npwp' | 'bank_account_number' | null
    >(null);
    const [revealPassword, setRevealPassword] = useState('');
    const [revealReason, setRevealReason] = useState('');
    const [revealError, setRevealError] = useState<string | null>(null);
    const [revealing, setRevealing] = useState(false);
    const [revealed, setRevealed] = useState<
        Partial<Record<'nik' | 'npwp' | 'bank_account_number', string>>
    >({});

    useEffect(() => {
        if (Object.keys(revealed).length === 0) return;
        const timer = window.setTimeout(() => setRevealed({}), 20000);
        return () => window.clearTimeout(timer);
    }, [revealed]);

    const submitReveal = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!revealTarget) return;
        setRevealing(true);
        setRevealError(null);
        try {
            const res = await fetch(
                `/karyawan/${employee.public_id}/ungkap-pii`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-XSRF-TOKEN': getXsrfToken(),
                    },
                    body: JSON.stringify({
                        field: revealTarget,
                        password: revealPassword,
                        reason: revealReason || undefined,
                    }),
                },
            );
            const json = await res.json();
            if (!res.ok) {
                setRevealError(
                    json.errors?.password?.[0] ??
                        json.message ??
                        'Verifikasi gagal.',
                );
                return;
            }
            setRevealed((prev) => ({
                ...prev,
                [revealTarget]: json.value ?? '(kosong)',
            }));
            setRevealTarget(null);
            setRevealPassword('');
            setRevealReason('');
        } catch {
            setRevealError('Terjadi kesalahan jaringan.');
        } finally {
            setRevealing(false);
        }
    };

    const renderPiiRow = (
        label: string,
        field: 'nik' | 'npwp' | 'bank_account_number',
        masked: string | null,
    ) => {
        const unmasked = revealed[field];
        const canReveal =
            masked !== null && (abilities.edit || abilities.view_compensation);
        return (
            <>
                <span className="text-muted-foreground">{label}</span>
                <span className="flex items-center justify-between gap-2 font-mono">
                    <span className="truncate">
                        {unmasked ?? masked ?? 'Terbatas'}
                    </span>
                    {canReveal &&
                        (unmasked ? (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8 shrink-0"
                                aria-label={`Sembunyikan ${label}`}
                                onClick={() =>
                                    setRevealed((prev) => {
                                        const next = { ...prev };
                                        delete next[field];
                                        return next;
                                    })
                                }
                            >
                                <EyeOff className="size-3.5" />
                            </Button>
                        ) : (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8 shrink-0"
                                aria-label={`Tampilkan ${label}`}
                                title="Tampilkan (wajib kata sandi & tercatat di audit log)"
                                onClick={() => {
                                    setRevealError(null);
                                    setRevealPassword('');
                                    setRevealReason('');
                                    setRevealTarget(field);
                                }}
                            >
                                <Eye className="size-3.5" />
                            </Button>
                        ))}
                </span>
            </>
        );
    };

    const tabs: Array<{
        key: TabKey;
        label: string;
        icon: typeof UserRound;
        count?: number;
    }> = [
        { key: 'umum', label: 'Umum', icon: UserRound },
        { key: 'payroll', label: 'Payroll & BPJS', icon: Wallet },
        { key: 'time', label: 'Time Management', icon: Clock },
        ...(abilities.view_compensation && financeSummary
            ? [
                  {
                      key: 'finance' as const,
                      label: 'Finance',
                      icon: Receipt,
                      count:
                          financeSummary.summary.active_loan_count +
                          financeSummary.summary.pending_reimb_count,
                  },
              ]
            : []),
        {
            key: 'dokumen',
            label: 'Dokumen & Aset',
            icon: FolderOpen,
            count: documents.length + assets.length,
        },
    ];

    return (
        <>
            <Head title={employee.full_name} />
            <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 p-4 md:p-6">
                {/* Profile Header */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-4">
                        <button
                            type="button"
                            onClick={() => setAvatarOpen(true)}
                            aria-label={`Lihat foto ${employee.full_name}`}
                            className="group relative shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                            title="Klik untuk melihat detail foto"
                        >
                            <Avatar className="size-14 overflow-hidden rounded-full ring-2 ring-border transition-all group-hover:ring-primary sm:size-16">
                                <AvatarImage
                                    src={employee.avatar_url ?? undefined}
                                    alt={employee.full_name}
                                    className="object-cover"
                                />
                                <AvatarFallback className="bg-primary/10 text-lg font-semibold text-primary">
                                    {getInitials(employee.full_name)}
                                </AvatarFallback>
                            </Avatar>
                            {employee.avatar_url && (
                                <span className="pointer-events-none absolute right-0 bottom-0 flex size-5 items-center justify-center rounded-full border border-background bg-primary text-primary-foreground opacity-90 shadow-sm transition-transform group-hover:scale-110">
                                    <Eye className="size-2.5" />
                                </span>
                            )}
                        </button>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-2xl font-semibold tracking-tight">
                                    {employee.full_name}
                                </h1>
                                {employee.employment_status && (
                                    <Badge>
                                        {employmentStatusLabel[
                                            employee.employment_status
                                        ] ?? employee.employment_status}
                                    </Badge>
                                )}
                                <Badge variant="outline">
                                    {workModeLabel[employee.work_mode] ??
                                        employee.work_mode}
                                </Badge>
                                {!employee.is_active && (
                                    <Badge variant="destructive">Nonaktif</Badge>
                                )}
                            </div>
                            <p className="mt-1 text-sm text-muted-foreground">
                                {employee.nip} ·{' '}
                                {employee.job_position?.name ?? 'Tanpa jabatan'}{' '}
                                · {employee.department?.name ?? '-'} ·{' '}
                                {employee.branch?.name ?? '-'}
                            </p>
                        </div>
                    </div>
                    {abilities.edit && (
                        <div className="flex flex-wrap items-center gap-2">
                            {employee.is_active && offboardingChecklist && (
                                <ContractActionDialog
                                    employee={employee}
                                    checklist={offboardingChecklist}
                                />
                            )}
                            <Button asChild variant="outline" size="sm">
                                <Link
                                    href={`/karyawan/${employee.public_id}/ubah`}
                                >
                                    <Pencil className="mr-1.5 size-4" />
                                    Ubah Data
                                </Link>
                            </Button>
                            <Dialog
                                open={archiveOpen}
                                onOpenChange={setArchiveOpen}
                            >
                                <DialogTrigger asChild>
                                    <Button variant="destructive" size="sm">
                                        <Trash2 className="mr-1.5 size-4" />
                                        Arsipkan
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            Arsipkan karyawan ini?
                                        </DialogTitle>
                                        <DialogDescription>
                                            Data {employee.full_name} akan
                                            dinonaktifkan dari daftar aktif
                                            (soft delete) dan tetap aman untuk
                                            riwayat payroll serta audit log.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <DialogFooter>
                                        <Button
                                            variant="outline"
                                            onClick={() =>
                                                setArchiveOpen(false)
                                            }
                                        >
                                            Batal
                                        </Button>
                                        <Button
                                            variant="destructive"
                                            onClick={() =>
                                                router.delete(
                                                    `/karyawan/${employee.public_id}`,
                                                )
                                            }
                                        >
                                            Ya, Arsipkan
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </div>
                    )}
                </div>

                {/* Colleague view (non-private) vs full tabbed profile */}
                {!abilities.view_private ? (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                Profil Direktori Tim
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-2 gap-y-3 text-sm sm:max-w-lg">
                            <span className="text-muted-foreground">
                                Email Kerja
                            </span>
                            <span className="truncate font-medium">
                                {employee.work_email}
                            </span>
                            <span className="text-muted-foreground">
                                Cabang
                            </span>
                            <span>{employee.branch?.name ?? '-'}</span>
                            <span className="text-muted-foreground">
                                Departemen
                            </span>
                            <span>{employee.department?.name ?? '-'}</span>
                            <span className="text-muted-foreground">
                                Jabatan
                            </span>
                            <span>{employee.job_position?.name ?? '-'}</span>
                            <span className="text-muted-foreground">
                                Atasan Langsung
                            </span>
                            <span>
                                {employee.manager ? (
                                    <Link
                                        href={`/karyawan/${employee.manager.public_id}`}
                                        className="text-primary hover:underline"
                                    >
                                        {employee.manager.full_name}
                                    </Link>
                                ) : (
                                    '-'
                                )}
                            </span>
                        </CardContent>
                    </Card>
                ) : (
                    <>
                        {/* Tab Navigation */}
                        <div
                            role="tablist"
                            aria-label="Bagian Profil Karyawan"
                            className="flex gap-1.5 overflow-x-auto rounded-2xl border border-border/80 bg-card/60 p-1.5"
                        >
                            {tabs.map((tab) => {
                                const Icon = tab.icon;
                                const active = activeTab === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => setActiveTab(tab.key)}
                                        className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                                            active
                                                ? 'bg-primary text-primary-foreground shadow-sm'
                                                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                                        }`}
                                    >
                                        <Icon className="size-4" />
                                        {tab.label}
                                        {typeof tab.count === 'number' &&
                                            tab.count > 0 && (
                                                <span
                                                    className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold tabular-nums ${
                                                        active
                                                            ? 'bg-primary-foreground/20 text-primary-foreground'
                                                            : 'bg-muted text-muted-foreground'
                                                    }`}
                                                >
                                                    {tab.count}
                                                </span>
                                            )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Active Panel */}
                        {activeTab === 'umum' && (
                            <GeneralInfoPanel
                                employee={employee}
                                familyMembers={familyMembers}
                                educations={educations}
                                abilities={abilities}
                                renderPiiRow={renderPiiRow}
                            />
                        )}

                        {activeTab === 'payroll' && (
                            <PayrollDetailPanel
                                employee={employee}
                                compensations={compensations}
                                abilities={abilities}
                                renderPiiRow={renderPiiRow}
                            />
                        )}

                        {activeTab === 'time' && timeManagement && (
                            <TimeManagementPanel data={timeManagement} />
                        )}

                        {activeTab === 'finance' &&
                            abilities.view_compensation &&
                            financeSummary && (
                                <FinancePanel data={financeSummary} />
                            )}

                        {activeTab === 'dokumen' && (
                            <DocumentsAssetsPanel
                                employee={employee}
                                documents={documents}
                                assets={assets}
                                abilities={abilities}
                            />
                        )}
                    </>
                )}

                {/* Avatar Detail Lightbox */}
                <Dialog open={avatarOpen} onOpenChange={setAvatarOpen}>
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle className="text-base">
                                {employee.full_name}
                            </DialogTitle>
                            <DialogDescription>
                                {employee.nip}
                                {employee.job_position?.name
                                    ? ` · ${employee.job_position.name}`
                                    : ''}
                                {employee.branch?.name
                                    ? ` · ${employee.branch.name}`
                                    : ''}
                            </DialogDescription>
                        </DialogHeader>
                        <div className="flex items-center justify-center rounded-xl border bg-muted/30 p-4">
                            {employee.avatar_url ? (
                                <img
                                    src={employee.avatar_url}
                                    alt={`Foto profil ${employee.full_name}`}
                                    className="max-h-[65vh] w-full rounded-lg object-contain"
                                />
                            ) : (
                                <div className="flex flex-col items-center gap-3 py-8 text-center">
                                    <Avatar className="size-28 rounded-full ring-2 ring-border">
                                        <AvatarFallback className="bg-primary/10 text-3xl font-semibold text-primary">
                                            {getInitials(employee.full_name)}
                                        </AvatarFallback>
                                    </Avatar>
                                    <p className="text-xs text-muted-foreground">
                                        Karyawan ini belum mengunggah foto
                                        profil.
                                    </p>
                                </div>
                            )}
                        </div>
                    </DialogContent>
                </Dialog>

                {/* PII Reveal Modal */}
                <Dialog
                    open={revealTarget !== null}
                    onOpenChange={(o) => !o && setRevealTarget(null)}
                >
                    <DialogContent className="max-w-md">
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2">
                                <Lock className="size-4 text-primary" />
                                Konfirmasi Pembukaan Data Sensitif
                            </DialogTitle>
                            <DialogDescription>
                                Akses ini akan tercatat permanen di audit log.
                                Nilai asli otomatis disembunyikan kembali dalam
                                20 detik.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={submitReveal} className="grid gap-3">
                            <div className="grid gap-1.5">
                                <Label htmlFor="reveal-password">
                                    Kata Sandi Anda *
                                </Label>
                                <Input
                                    id="reveal-password"
                                    type="password"
                                    value={revealPassword}
                                    onChange={(e) =>
                                        setRevealPassword(e.target.value)
                                    }
                                    placeholder="Masukkan kata sandi akun Anda"
                                    required
                                    autoFocus
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="reveal-reason">
                                    Alasan Akses (Opsional)
                                </Label>
                                <Input
                                    id="reveal-reason"
                                    value={revealReason}
                                    onChange={(e) =>
                                        setRevealReason(e.target.value)
                                    }
                                    placeholder="Contoh: Verifikasi pajak / BPJS"
                                />
                            </div>
                            {revealError && (
                                <p className="text-xs text-destructive">
                                    {revealError}
                                </p>
                            )}
                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setRevealTarget(null)}
                                >
                                    Batal
                                </Button>
                                <Button type="submit" disabled={revealing}>
                                    {revealing && <Spinner />}
                                    Tampilkan Data
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            </div>
        </>
    );
}

KaryawanShow.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Karyawan', href: '/karyawan' },
        { title: 'Detail', href: '#' },
    ],
};
