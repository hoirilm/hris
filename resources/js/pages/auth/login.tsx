import { Form, Head } from '@inertiajs/react';
import InputError from '@/components/input-error';
import PasskeyVerify from '@/components/passkey-verify';
import PasswordInput from '@/components/password-input';
import TextLink from '@/components/text-link';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { store } from '@/routes/login';
import { request } from '@/routes/password';

type Props = {
    status?: string;
    canResetPassword: boolean;
};

export default function Login({ status, canResetPassword }: Props) {
    return (
        <>
            <Head title="Masuk" />

            {status && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {status}
                </div>
            )}

            <PasskeyVerify
                label="Masuk dengan Passkey"
                loadingLabel="Memverifikasi..."
                separator="Atau masuk dengan email"
            />

            <Form
                {...store.form()}
                resetOnSuccess={['password']}
                className="flex flex-col gap-5"
            >
                {({ processing, errors }) => (
                    <div className="grid gap-4">
                        <div className="grid gap-1.5">
                            <Label
                                htmlFor="email"
                                className="text-xs font-medium text-foreground"
                            >
                                Email Perusahaan
                            </Label>
                            <Input
                                id="email"
                                type="email"
                                name="email"
                                required
                                autoFocus
                                tabIndex={1}
                                autoComplete="email"
                                placeholder="nama@perusahaan.co.id"
                                className="h-10 rounded-lg border-border bg-background"
                            />
                            <InputError message={errors.email} />
                        </div>

                        <div className="grid gap-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <Label
                                    htmlFor="password"
                                    className="text-xs font-medium text-foreground"
                                >
                                    Kata Sandi
                                </Label>
                                {canResetPassword && (
                                    <TextLink
                                        href={request()}
                                        className="text-xs font-medium text-primary hover:underline"
                                        tabIndex={5}
                                    >
                                        Lupa kata sandi?
                                    </TextLink>
                                )}
                            </div>
                            <PasswordInput
                                id="password"
                                name="password"
                                required
                                tabIndex={2}
                                autoComplete="current-password"
                                placeholder="Masukkan kata sandi"
                                className="h-10 rounded-lg border-border bg-background"
                            />
                            <InputError message={errors.password} />
                        </div>

                        <div className="flex items-center gap-2.5 pt-0.5">
                            <Checkbox
                                id="remember"
                                name="remember"
                                tabIndex={3}
                            />
                            <Label
                                htmlFor="remember"
                                className="cursor-pointer text-xs font-normal text-muted-foreground"
                            >
                                Ingat saya di perangkat ini
                            </Label>
                        </div>

                        <Button
                            type="submit"
                            className="mt-1 h-10 w-full rounded-lg text-sm font-medium"
                            tabIndex={4}
                            disabled={processing}
                            data-test="login-button"
                        >
                            {processing && <Spinner />}
                            Masuk
                        </Button>

                        <p className="pt-2 text-center text-xs text-muted-foreground">
                            Akses akun dikelola oleh tim HR / Admin internal
                            perusahaan.
                        </p>
                    </div>
                )}
            </Form>
        </>
    );
}

Login.layout = {
    title: 'Masuk ke KaryaHR',
    description: 'Masukkan email perusahaan dan kata sandi Anda untuk melanjutkan.',
};
