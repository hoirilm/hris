import { Form, Head, router, useForm } from '@inertiajs/react';
import { Monitor, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import SecurityController from '@/actions/App/Http/Controllers/Settings/SecurityController';
import Heading from '@/components/heading';
import InputError from '@/components/input-error';
import PasswordInput from '@/components/password-input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { edit as editProfile } from '@/routes/profile';
import { edit } from '@/routes/security';
import type { Props as ManagePasskeysProps } from '@/components/manage-passkeys';
import ManagePasskeys from '@/components/manage-passkeys';
import type { Props as ManageTwoFactorProps } from '@/components/manage-two-factor';
import ManageTwoFactor from '@/components/manage-two-factor';

type SessionItem = {
    id: string;
    ip_address: string | null;
    device: string;
    is_current: boolean;
    last_active: string;
};

// oxfmt-ignore
type Props = {
    passwordRules: string;
    sessions: SessionItem[];
} & ManagePasskeysProps &
    ManageTwoFactorProps;

export default function Security(props: Props) {
    const passwordInput = useRef<HTMLInputElement>(null);
    const currentPasswordInput = useRef<HTMLInputElement>(null);
    const [revokeOpen, setRevokeOpen] = useState(false);
    const revokeForm = useForm({ password: '' });

    const submitRevokeOthers = (e: React.FormEvent) => {
        e.preventDefault();
        revokeForm.post('/settings/security/sessions/revoke-others', {
            preserveScroll: true,
            onSuccess: () => {
                setRevokeOpen(false);
                revokeForm.reset();
            },
        });
    };

    const hasExtraSecurityCards = Boolean(
        props.canManageTwoFactor || props.canManagePasskeys,
    );

    return (
        <>
            <Head title="Security settings" />

            <h1 className="sr-only">Security settings</h1>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
                <div
                    className={`space-y-6 rounded-xl border border-border bg-card p-6 ${hasExtraSecurityCards ? 'lg:col-span-6' : 'lg:col-span-12'}`}
                >
                    <Heading
                        variant="small"
                        title="Update password"
                        description="Ensure your account is using a long, random password to stay secure"
                    />

                    <Form
                        {...SecurityController.update.form()}
                        options={{
                            preserveScroll: true,
                        }}
                        resetOnError={[
                            'password',
                            'password_confirmation',
                            'current_password',
                        ]}
                        resetOnSuccess
                        onError={(errors) => {
                            if (errors.password) {
                                passwordInput.current?.focus();
                            }

                            if (errors.current_password) {
                                currentPasswordInput.current?.focus();
                            }
                        }}
                        className="space-y-5"
                    >
                        {({ errors, processing }) => (
                            <>
                                <div className="grid gap-2">
                                    <Label htmlFor="current_password">
                                        Current password
                                    </Label>

                                    <PasswordInput
                                        id="current_password"
                                        ref={currentPasswordInput}
                                        name="current_password"
                                        className="mt-1 block w-full"
                                        autoComplete="current-password"
                                        placeholder="Current password"
                                    />

                                    <InputError
                                        message={errors.current_password}
                                    />
                                </div>

                                <div className="grid gap-2">
                                    <Label htmlFor="password">
                                        New password
                                    </Label>

                                    <PasswordInput
                                        id="password"
                                        ref={passwordInput}
                                        name="password"
                                        className="mt-1 block w-full"
                                        autoComplete="new-password"
                                        placeholder="New password"
                                        passwordrules={props.passwordRules}
                                    />

                                    <InputError message={errors.password} />
                                </div>

                                <div className="grid gap-2">
                                    <Label htmlFor="password_confirmation">
                                        Confirm password
                                    </Label>

                                    <PasswordInput
                                        id="password_confirmation"
                                        name="password_confirmation"
                                        className="mt-1 block w-full"
                                        autoComplete="new-password"
                                        placeholder="Confirm password"
                                        passwordrules={props.passwordRules}
                                    />

                                    <InputError
                                        message={errors.password_confirmation}
                                    />
                                </div>

                                <div className="flex items-center gap-4">
                                    <Button
                                        disabled={processing}
                                        data-test="update-password-button"
                                    >
                                        Save
                                    </Button>
                                </div>
                            </>
                        )}
                    </Form>
                </div>

                {(props.canManageTwoFactor || props.canManagePasskeys) && (
                    <div className="flex flex-col gap-6 lg:col-span-6">
                        {props.canManageTwoFactor && (
                            <div className="rounded-xl border border-border bg-card p-6">
                                <ManageTwoFactor
                                    canManageTwoFactor={
                                        props.canManageTwoFactor
                                    }
                                    requiresConfirmation={
                                        props.requiresConfirmation
                                    }
                                    twoFactorEnabled={props.twoFactorEnabled}
                                />
                            </div>
                        )}

                        {props.canManagePasskeys && (
                            <div className="rounded-xl border border-border bg-card p-6">
                                <ManagePasskeys
                                    canManagePasskeys={props.canManagePasskeys}
                                    passkeys={props.passkeys}
                                />
                            </div>
                        )}
                    </div>
                )}

                {props.sessions?.length > 0 && (
                    <div className="space-y-4 rounded-xl border border-border bg-card p-6 lg:col-span-12">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <Heading
                            variant="small"
                            title="Sesi Perangkat Aktif"
                            description="Kelola perangkat yang sedang login dan lakukan logout jarak jauh jika mencurigakan."
                        />
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setRevokeOpen(true)}
                        >
                            Keluar dari Perangkat Lain
                        </Button>
                    </div>

                    <div className="divide-y rounded-xl border bg-card">
                        {props.sessions.map((s) => (
                            <div
                                key={s.id}
                                className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                            >
                                <div className="flex items-center gap-3">
                                    <Monitor className="size-4 text-muted-foreground" />
                                    <div>
                                        <div className="flex items-center gap-2 font-medium">
                                            {s.device}
                                            {s.is_current && (
                                                <Badge variant="success">
                                                    Perangkat ini
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            IP {s.ip_address ?? '-'} · Aktif{' '}
                                            {s.last_active}
                                        </div>
                                    </div>
                                </div>
                                {!s.is_current && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        aria-label={`Akhiri sesi ${s.device}`}
                                        onClick={() =>
                                            router.delete(
                                                `/settings/security/sessions/${s.id}`,
                                                { preserveScroll: true },
                                            )
                                        }
                                    >
                                        <Trash2 className="size-4 text-destructive" />
                                    </Button>
                                )}
                            </div>
                        ))}
                    </div>

                    <Dialog open={revokeOpen} onOpenChange={setRevokeOpen}>
                        <DialogContent className="max-w-md">
                            <DialogHeader>
                                <DialogTitle>
                                    Keluar dari Semua Perangkat Lain?
                                </DialogTitle>
                                <DialogDescription>
                                    Konfirmasi kata sandi Anda untuk mengakhiri
                                    seluruh sesi lain selain perangkat ini.
                                </DialogDescription>
                            </DialogHeader>
                            <form
                                onSubmit={submitRevokeOthers}
                                className="space-y-3"
                            >
                                <div className="grid gap-1.5">
                                    <Label htmlFor="revoke-password">
                                        Kata Sandi Saat Ini
                                    </Label>
                                    <PasswordInput
                                        id="revoke-password"
                                        value={revokeForm.data.password}
                                        onChange={(e) =>
                                            revokeForm.setData(
                                                'password',
                                                e.target.value,
                                            )
                                        }
                                        required
                                    />
                                    <InputError
                                        message={revokeForm.errors.password}
                                    />
                                </div>
                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setRevokeOpen(false)}
                                    >
                                        Batal
                                    </Button>
                                    <Button
                                        type="submit"
                                        variant="destructive"
                                        disabled={revokeForm.processing}
                                    >
                                        {revokeForm.processing && <Spinner />}
                                        Keluar dari Lainnya
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            )}
            </div>
        </>
    );
}

Security.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Pengaturan', href: editProfile() },
        { title: 'Keamanan', href: edit() },
    ],
};
