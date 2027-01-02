import { Link, usePage } from '@inertiajs/react';
import { Building2 } from 'lucide-react';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthSplitLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    const { name } = usePage().props;
    const year = new Date().getFullYear();

    return (
        <div className="grid min-h-svh w-full bg-background text-foreground lg:grid-cols-12">
            {/* Left Panel: Clean minimal white form workspace */}
            <div className="flex min-h-svh flex-col bg-card lg:col-span-6">
                <header className="flex h-16 shrink-0 items-center px-6 sm:px-10">
                    <Link
                        href={home()}
                        className="inline-flex items-center gap-2.5 focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                            <Building2 className="size-4" />
                        </span>
                        <span className="text-sm font-semibold tracking-tight text-foreground">
                            {name}
                        </span>
                    </Link>
                </header>

                <main className="flex flex-1 flex-col items-center justify-center px-6 py-10 sm:px-10">
                    <div className="w-full max-w-[380px] space-y-6">
                        <div className="space-y-1.5">
                            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                                {title}
                            </h1>
                            {description && (
                                <p className="text-sm text-muted-foreground">
                                    {description}
                                </p>
                            )}
                        </div>

                        {children}
                    </div>
                </main>

                <footer className="flex h-14 shrink-0 items-center px-6 text-xs text-muted-foreground sm:px-10">
                    <span>{`© ${year} ${name}`}</span>
                </footer>
            </div>

            {/* Right Panel: Light Slate canvas with minimalist editorial HR illustration */}
            <aside className="hidden items-center justify-center border-l border-border bg-slate-100 p-12 lg:col-span-6 lg:flex dark:bg-slate-900">
                <div className="flex w-full max-w-[460px] flex-col items-center gap-6 text-center">
                    <div className="w-full overflow-hidden rounded-2xl dark:border dark:border-slate-800 dark:bg-slate-100">
                        <img
                            src="/images/auth-hr-illustration.jpg"
                            alt="Ilustrasi kolaborasi tim HR, kehadiran, dan payroll"
                            className="aspect-square w-full object-contain mix-blend-multiply dark:mix-blend-normal"
                        />
                    </div>
                    <p className="max-w-sm text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                        Satu ruang kerja tenang untuk kehadiran, cuti, dan
                        penggajian tim Anda.
                    </p>
                </div>
            </aside>
        </div>
    );
}
