import { Link } from '@inertiajs/react';
import { Building2 } from 'lucide-react';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    return (
        <div className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-teal-50/70 via-background to-sky-50/70 p-6 md:p-10 dark:from-[#1d2838] dark:via-background dark:to-[#182936]">
            {/* Ambient soft glows */}
            <div className="pointer-events-none absolute -top-24 -left-24 size-80 rounded-full bg-teal-400/15 blur-3xl dark:bg-teal-400/12" />
            <div className="pointer-events-none absolute -right-24 -bottom-24 size-80 rounded-full bg-sky-400/15 blur-3xl dark:bg-sky-400/10" />

            <div className="relative w-full max-w-md rounded-2xl border border-border/80 bg-card/95 p-7 shadow-[0_12px_40px_-16px_rgba(15,23,42,0.14)] backdrop-blur-sm md:p-8 dark:shadow-[0_16px_48px_-16px_rgba(2,6,23,0.55)]">
                <div className="flex flex-col gap-7">
                    <div className="flex flex-col items-center gap-3.5">
                        <Link
                            href={home()}
                            className="flex flex-col items-center gap-2 font-medium"
                        >
                            <div className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-md ring-1 ring-white/20 dark:from-teal-400 dark:to-cyan-500 dark:text-slate-950">
                                <Building2 className="size-5" />
                            </div>
                            <span className="sr-only">{title}</span>
                        </Link>

                        <div className="space-y-1 text-center">
                            <h1 className="text-xl font-semibold tracking-tight">
                                {title}
                            </h1>
                            <p className="text-center text-sm text-muted-foreground">
                                {description}
                            </p>
                        </div>
                    </div>
                    {children}
                </div>
            </div>
        </div>
    );
}
