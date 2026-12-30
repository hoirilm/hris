import { Form, Head, Link, router, useForm, usePage } from '@inertiajs/react';
import { Camera, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import { ConfirmDialog } from '@/components/confirm-dialog';
import DeleteUser from '@/components/delete-user';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { useInitials } from '@/hooks/use-initials';
import { edit } from '@/routes/profile';
import { send } from '@/routes/verification';
import type { Auth } from '@/types';

type PageProps = {
    auth: Auth;
};

export default function Profile({
    mustVerifyEmail,
    status,
}: {
    mustVerifyEmail: boolean;
    status?: string;
}) {
    const { auth } = usePage<PageProps>().props;
    const getInitials = useInitials();
    const fileInputRef = useRef<HTMLInputElement>(null);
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
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
        }
        avatarForm.setData('avatar', file);
        avatarForm.clearErrors('avatar');
        setPreviewUrl(file ? URL.createObjectURL(file) : null);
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

    return (
        <>
            <Head title="Profile settings" />

            <h1 className="sr-only">Profile settings</h1>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Foto Profil"
                    description="Unggah foto untuk ditampilkan di sidebar, header, dan menu akun Anda"
                />

                <form
                    onSubmit={submitAvatar}
                    className="flex flex-col gap-4 rounded-xl border border-border/80 bg-card/60 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                    <div className="flex items-center gap-4">
                        <div className="relative">
                            <Avatar className="size-20 overflow-hidden rounded-full ring-2 ring-border">
                                <AvatarImage
                                    src={displayedAvatar}
                                    alt={auth.user.name}
                                    className="object-cover"
                                />
                                <AvatarFallback className="bg-primary/12 text-lg font-semibold text-primary">
                                    {getInitials(auth.user.name)}
                                </AvatarFallback>
                            </Avatar>
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                aria-label="Pilih foto profil"
                                className="absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105"
                            >
                                <Camera className="size-3.5" />
                            </button>
                        </div>

                        <div className="space-y-1">
                            <div className="text-sm font-medium">
                                {previewUrl
                                    ? 'Pratinjau foto baru'
                                    : auth.user.avatar
                                      ? 'Foto profil aktif'
                                      : 'Belum ada foto profil'}
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Format JPG, PNG, atau WEBP. Maksimal 2 MB.
                            </p>
                            <InputError message={avatarForm.errors.avatar} />
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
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
                                        className="text-destructive hover:text-destructive"
                                        onClick={() => setRemoveOpen(true)}
                                    >
                                        <Trash2 className="size-4" />
                                        Hapus
                                    </Button>
                                )}
                            </>
                        )}
                    </div>
                </form>
            </div>

            <div className="space-y-6">
                <Heading
                    variant="small"
                    title="Profile"
                    description="Update your name and email address"
                />

                <Form
                    {...ProfileController.update.form()}
                    options={{
                        preserveScroll: true,
                    }}
                    className="space-y-6"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="name">Name</Label>

                                <Input
                                    id="name"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.name}
                                    name="name"
                                    required
                                    autoComplete="name"
                                    placeholder="Full name"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.name}
                                />
                            </div>

                            <div className="grid gap-2">
                                <Label htmlFor="email">Email address</Label>

                                <Input
                                    id="email"
                                    type="email"
                                    className="mt-1 block w-full"
                                    defaultValue={auth.user.email}
                                    name="email"
                                    required
                                    autoComplete="username"
                                    placeholder="Email address"
                                />

                                <InputError
                                    className="mt-2"
                                    message={errors.email}
                                />
                            </div>

                            {mustVerifyEmail &&
                                auth.user.email_verified_at === null && (
                                    <div>
                                        <p className="-mt-4 text-sm text-muted-foreground">
                                            Your email address is unverified.{' '}
                                            <Link
                                                href={send()}
                                                as="button"
                                                className="text-foreground underline decoration-neutral-300 underline-offset-4 transition-colors duration-300 ease-out hover:decoration-current! dark:decoration-neutral-500"
                                            >
                                                Click here to re-send the
                                                verification email.
                                            </Link>
                                        </p>

                                        {status ===
                                            'verification-link-sent' && (
                                            <div className="mt-2 text-sm font-medium text-green-600">
                                                A new verification link has been
                                                sent to your email address.
                                            </div>
                                        )}
                                    </div>
                                )}

                            <div className="flex items-center gap-4">
                                <Button
                                    disabled={processing}
                                    data-test="update-profile-button"
                                >
                                    Save
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </div>

            <DeleteUser />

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
        {
            title: 'Profile settings',
            href: edit(),
        },
    ],
};
