import { Form, Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    ArrowUpRight,
    Camera,
    Crop,
    Lock,
    ShieldCheck,
    Trash2,
    Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import { AvatarCropDialog } from '@/components/avatar-crop-dialog';
import { ConfirmDialog } from '@/components/confirm-dialog';
import InputError from '@/components/input-error';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useInitials } from '@/hooks/use-initials';
import { workModeLabel } from '@/lib/format';
import { edit } from '@/routes/profile';
import { send } from '@/routes/verification';
import type { Auth } from '@/types';

type EmployeeSummary = {
    public_id: string;
    nip: string;
    full_name: string;
    work_email: string;
    work_mode: string | null;
    branch: { code: string; name: string } | null;
    department: string | null;
    job_position: string | null;
    job_position_level: string | null;
};

type PageProps = {
    auth: Auth;
};

export default function Profile({
    mustVerifyEmail,
    status,
    canEditEmail,
    employeeSummary,
}: {
    mustVerifyEmail: boolean;
    status?: string;
    canEditEmail: boolean;
    employeeSummary: EmployeeSummary | null;
}) {
    const { auth } = usePage<PageProps>().props;
    const getInitials = useInitials();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [cropFile, setCropFile] = useState<File | null>(null);
    const [cropOpen, setCropOpen] = useState(false);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [removeOpen, setRemoveOpen] = useState(false);
    const [removing, setRemoving] = useState(false);

    const avatarForm = useForm<{ avatar: File | null }>({
        avatar: null,
    });

    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        if (!file) return;
        avatarForm.clearErrors('avatar');
        setCropFile(file);
        setCropOpen(true);
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const handleCropCancel = () => {
        setCropOpen(false);
        setCropFile(null);
    };

    const handleCropConfirm = (croppedFile: File, nextPreviewUrl: string) => {
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }
        setCropOpen(false);
        setCropFile(null);
        setPreviewUrl(nextPreviewUrl);
        avatarForm.setData('avatar', croppedFile);
        avatarForm.clearErrors('avatar');
    };

    const resetSelection = () => {
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }
        setPreviewUrl(null);
        avatarForm.reset('avatar');
        avatarForm.clearErrors('avatar');
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const submitAvatar = (e: React.FormEvent) => {
        e.preventDefault();
        if (!avatarForm.data.avatar) return;
        avatarForm.post('/settings/profile/avatar', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => resetSelection(),
        });
    };

    const confirmRemoveAvatar = () => {
        setRemoving(true);
        router.delete('/settings/profile/avatar', {
            preserveScroll: true,
            onFinish: () => {
                setRemoving(false);
                setRemoveOpen(false);
            },
        });
    };

    const displayedAvatar = previewUrl ?? auth.user.avatar ?? undefined;
    const roleNames = auth.user.roles?.map((r) => r.name) ?? [];
    const branchScopes = auth.user.branch_scopes ?? [];

    return (
        <>
            <Head title="Profil & Akun" />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                <div className="flex flex-col gap-6 lg:col-span-7">
                    {/* Foto Profil */}
                    <Card>
                        <CardHeader className="pb-4">
                            <CardTitle className="text-base">
                                Foto Profil
                            </CardTitle>
                            <CardDescription>
                                Foto otomatis dipotong persegi 1×1 agar rapi di
                                navbar, beranda, dan direktori karyawan.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form
                                onSubmit={submitAvatar}
                                className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
                            >
                                <div className="flex min-w-0 items-center gap-4">
                                    <div className="relative shrink-0">
                                        <Avatar className="size-20 overflow-hidden rounded-full border border-border">
                                            <AvatarImage
                                                src={displayedAvatar}
                                                alt={auth.user.name}
                                                className="object-cover"
                                            />
                                            <AvatarFallback className="bg-muted text-lg font-semibold text-foreground">
                                                {getInitials(auth.user.name)}
                                            </AvatarFallback>
                                        </Avatar>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                fileInputRef.current?.click()
                                            }
                                            aria-label="Pilih foto profil"
                                            className="absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground transition-opacity hover:opacity-90"
                                        >
                                            <Camera className="size-3.5" />
                                        </button>
                                    </div>

                                    <div className="min-w-0 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                                            <span>
                                                {previewUrl
                                                    ? 'Pratinjau foto 1×1 siap disimpan'
                                                    : auth.user.avatar
                                                      ? 'Foto profil aktif'
                                                      : 'Belum ada foto profil'}
                                            </span>
                                            {previewUrl && (
                                                <Badge variant="info">
                                                    <Crop className="size-3" />
                                                    1×1
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            Format JPG, PNG, atau WEBP. Anda
                                            bisa menggeser & zoom posisi foto
                                            sebelum disimpan (hasil 512×512 px,
                                            maks. 2 MB).
                                        </p>
                                        <InputError
                                            message={avatarForm.errors.avatar}
                                        />
                                    </div>
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={handleFileChange}
                                        className="hidden"
                                        aria-label="Upload foto profil"
                                    />

                                    {previewUrl ? (
                                        <>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="sm"
                                                onClick={resetSelection}
                                                disabled={avatarForm.processing}
                                            >
                                                Batal
                                            </Button>
                                            <Button
                                                type="submit"
                                                size="sm"
                                                disabled={avatarForm.processing}
                                            >
                                                {avatarForm.processing ? (
                                                    <Spinner />
                                                ) : (
                                                    <Upload className="size-4" />
                                                )}
                                                Simpan Foto
                                            </Button>
                                        </>
                                    ) : (
                                        <>
                                            <Button
                                                type="button"
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    fileInputRef.current?.click()
                                                }
                                            >
                                                <Camera className="size-4" />
                                                {auth.user.avatar
                                                    ? 'Ganti Foto'
                                                    : 'Pilih Foto'}
                                            </Button>
                                            {auth.user.avatar && (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                    onClick={() =>
                                                        setRemoveOpen(true)
                                                    }
                                                >
                                                    <Trash2 className="size-4" />
                                                    Hapus
                                                </Button>
                                            )}
                                        </>
                                    )}
                                </div>
                            </form>
                        </CardContent>
                    </Card>

                    {/* Informasi Akun */}
                    <Card>
                        <CardHeader className="pb-4">
                            <CardTitle className="text-base">
                                Informasi Akun
                            </CardTitle>
                            <CardDescription>
                                Perbarui nama tampilan akun Anda. Alamat email
                                kerja dikelola oleh HR/Admin demi menjaga akses
                                login tetap aman.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Form
                                {...ProfileController.update.form()}
                                options={{
                                    preserveScroll: true,
                                }}
                                className="space-y-5"
                            >
                                {({ processing, errors }) => (
                                    <>
                                        <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                                            <div className="grid gap-1.5">
                                                <div className="flex h-5 items-center">
                                                    <Label htmlFor="name">
                                                        Nama Tampilan
                                                    </Label>
                                                </div>
                                                <Input
                                                    id="name"
                                                    defaultValue={
                                                        auth.user.name
                                                    }
                                                    name="name"
                                                    required
                                                    autoComplete="name"
                                                    placeholder="Nama lengkap"
                                                />
                                                <InputError
                                                    message={errors.name}
                                                />
                                            </div>

                                            <div className="grid gap-1.5">
                                                <div className="flex h-5 items-center gap-2">
                                                    <Label htmlFor="email">
                                                        Email Login
                                                    </Label>
                                                    {!canEditEmail && (
                                                        <Badge
                                                            variant="secondary"
                                                            className="text-[10px]"
                                                        >
                                                            <Lock className="size-2.5" />
                                                            Read-only
                                                        </Badge>
                                                    )}
                                                </div>
                                                <Input
                                                    id="email"
                                                    type="email"
                                                    defaultValue={
                                                        auth.user.email
                                                    }
                                                    name="email"
                                                    required
                                                    readOnly={!canEditEmail}
                                                    autoComplete="username"
                                                    placeholder="nama@perusahaan.com"
                                                    className={
                                                        !canEditEmail
                                                            ? 'bg-muted/50 text-muted-foreground'
                                                            : undefined
                                                    }
                                                />
                                                {!canEditEmail && (
                                                    <p className="text-xs text-muted-foreground">
                                                        Hubungi HR/Admin jika
                                                        memerlukan perubahan
                                                        alamat email kerja.
                                                    </p>
                                                )}
                                                <InputError
                                                    message={errors.email}
                                                />
                                            </div>
                                        </div>

                                        {mustVerifyEmail &&
                                            auth.user.email_verified_at ===
                                                null && (
                                                <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                                                    Alamat email Anda belum
                                                    terverifikasi.{' '}
                                                    <Link
                                                        href={send()}
                                                        as="button"
                                                        className="font-medium underline underline-offset-4"
                                                    >
                                                        Kirim ulang tautan
                                                        verifikasi.
                                                    </Link>
                                                    {status ===
                                                        'verification-link-sent' && (
                                                        <div className="mt-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                                                            Tautan verifikasi
                                                            baru telah dikirim
                                                            ke email Anda.
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                        <div className="flex items-center gap-3">
                                            <Button
                                                disabled={processing}
                                                data-test="update-profile-button"
                                            >
                                                {processing && <Spinner />}
                                                Simpan Perubahan
                                            </Button>
                                        </div>
                                    </>
                                )}
                            </Form>
                        </CardContent>
                    </Card>
                </div>

                <div className="flex flex-col gap-6 lg:col-span-5">
                    {/* Ringkasan Identitas HRIS */}
                    <Card>
                        <CardHeader className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-start sm:justify-between">
                            <div className="space-y-1">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <ShieldCheck className="size-4 text-muted-foreground" />
                                    Identitas Akun & Karyawan
                                </CardTitle>
                                <CardDescription>
                                    Ringkasan peran akses dan data kepegawaian
                                    yang terhubung dengan akun ini.
                                </CardDescription>
                            </div>
                            {employeeSummary && (
                                <Button
                                    asChild
                                    variant="outline"
                                    size="sm"
                                    className="w-fit shrink-0"
                                >
                                    <Link
                                        href={`/karyawan/${employeeSummary.public_id}`}
                                    >
                                        Lihat Profil
                                        <ArrowUpRight className="size-3.5" />
                                    </Link>
                                </Button>
                            )}
                        </CardHeader>
                        <CardContent className="pt-4">
                            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                                <div className="space-y-1">
                                    <dt className="text-xs text-muted-foreground">
                                        Peran Akses
                                    </dt>
                                    <dd className="flex flex-wrap gap-1.5">
                                        {roleNames.length > 0 ? (
                                            roleNames.map((role) => (
                                                <Badge
                                                    key={role}
                                                    variant="secondary"
                                                >
                                                    {role}
                                                </Badge>
                                            ))
                                        ) : (
                                            <span className="text-muted-foreground">
                                                -
                                            </span>
                                        )}
                                    </dd>
                                </div>
                                <div className="space-y-1">
                                    <dt className="text-xs text-muted-foreground">
                                        Cakupan Cabang
                                    </dt>
                                    <dd className="flex flex-wrap gap-1.5">
                                        {auth.user.permissions?.all_branches ? (
                                            <Badge variant="outline">
                                                Semua Cabang
                                            </Badge>
                                        ) : branchScopes.length > 0 ? (
                                            branchScopes.map((b) => (
                                                <Badge
                                                    key={b.id}
                                                    variant="outline"
                                                >
                                                    {b.code} · {b.name}
                                                </Badge>
                                            ))
                                        ) : employeeSummary?.branch ? (
                                            <Badge variant="outline">
                                                {employeeSummary.branch.code} ·{' '}
                                                {employeeSummary.branch.name}
                                            </Badge>
                                        ) : (
                                            <span className="text-muted-foreground">
                                                -
                                            </span>
                                        )}
                                    </dd>
                                </div>
                                {employeeSummary && (
                                    <>
                                        <div className="space-y-0.5">
                                            <dt className="text-xs text-muted-foreground">
                                                NIP
                                            </dt>
                                            <dd className="font-medium tabular-nums">
                                                {employeeSummary.nip}
                                            </dd>
                                        </div>
                                        <div className="space-y-0.5">
                                            <dt className="text-xs text-muted-foreground">
                                                Mode Kerja
                                            </dt>
                                            <dd className="font-medium">
                                                {employeeSummary.work_mode
                                                    ? (workModeLabel[
                                                          employeeSummary
                                                              .work_mode
                                                      ] ??
                                                      employeeSummary.work_mode.toUpperCase())
                                                    : '-'}
                                            </dd>
                                        </div>
                                        <div className="space-y-0.5">
                                            <dt className="text-xs text-muted-foreground">
                                                Departemen
                                            </dt>
                                            <dd className="font-medium">
                                                {employeeSummary.department ??
                                                    '-'}
                                            </dd>
                                        </div>
                                        <div className="space-y-0.5">
                                            <dt className="text-xs text-muted-foreground">
                                                Jabatan
                                            </dt>
                                            <dd className="font-medium">
                                                {employeeSummary.job_position ??
                                                    '-'}
                                                {employeeSummary.job_position_level &&
                                                employeeSummary.job_position_level.toLowerCase() !==
                                                    (
                                                        employeeSummary.job_position ??
                                                        ''
                                                    ).toLowerCase()
                                                    ? ` · ${employeeSummary.job_position_level}`
                                                    : ''}
                                            </dd>
                                        </div>
                                    </>
                                )}
                            </dl>
                        </CardContent>
                    </Card>

                    {/* Penonaktifan Akun (HR-managed offboarding) */}
                    <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
                        <Lock className="mt-0.5 size-4 shrink-0" />
                        <div className="space-y-0.5">
                            <p className="font-medium text-foreground">
                                Penonaktifan & Penghapusan Akun
                            </p>
                            <p>
                                Demi menjaga integritas riwayat absensi,
                                payroll, dan audit log, akun karyawan tidak
                                dapat dihapus mandiri. Hubungi HR/Admin untuk
                                proses penonaktifan atau offboarding.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <AvatarCropDialog
                open={cropOpen}
                file={cropFile}
                onCancel={handleCropCancel}
                onConfirm={handleCropConfirm}
            />

            <ConfirmDialog
                open={removeOpen}
                onOpenChange={setRemoveOpen}
                title="Hapus Foto Profil?"
                description="Foto profil Anda akan dihapus dan avatar kembali menampilkan inisial nama."
                confirmLabel="Ya, Hapus"
                loading={removing}
                onConfirm={confirmRemoveAvatar}
            />
        </>
    );
}

Profile.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Pengaturan', href: edit() },
        { title: 'Profil', href: edit() },
    ],
};
