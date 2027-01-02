import { Link, usePage } from '@inertiajs/react';
import {
    Building2,
    Clock,
    ShieldCheck,
    Wallet,
} from 'lucide-react';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

const highlights = [
    {
        icon: Clock,
        title: 'Kehadiran & Cuti',
        description:
            'Absensi hybrid WFO/WFA berbasis GPS, impor fingerprint CSV, dan persetujuan berjenjang.',
    },
    {
        icon: Wallet,
        title: 'Payroll & Kepatuhan',
        description:
            'Kalkulasi PPh 21 TER, tarif BPJS dinamis, ekspor bank, dan Bukti Potong 1721-A1.',
    },
    {
        icon: ShieldCheck,
        title: 'Keamanan & Audit',
        description:
            'Kontrol akses berbasis peran, dokumen privat terotorisasi, dan audit log append-only.',
    },
];

export default function AuthSplitLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    const { name, companyName } = usePage().props;
    const year = new Date().getFullYear();

    return (
        <div className="grid min-h-svh w-full bg-background text-foreground lg:grid-cols-12">
            {/* Left Panel: Clean minimal authentication workspace (Deel-style) */}
            <div className="flex min-h-svh flex-col bg-card lg:col-span-7">
                <header className="flex h-16 shrink-0 items-center justify-between px-6 sm:px-10">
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
                    {companyName && (
                        <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                            {companyName}
                        </span>
                    )}
                </header>

                <main className="flex flex-1 flex-col items-center justify-center px-6 py-10 sm:px-10">
                    <div className="w-full max-w-[400px] space-y-6">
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

                <footer className="flex h-14 shrink-0 items-center justify-between px-6 text-xs text-muted-foreground sm:px-10">
                    <span>{`© ${year} ${name}`}</span>
                    <span>Sistem HRIS Internal</span>
                </footer>
            </div>

            {/* Right Panel: Restrained flat Slate brand & capability panel (zero neon/gradient/blur) */}
            <aside className="hidden border-l border-slate-800 bg-slate-900 p-10 text-slate-100 lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:p-14 dark:bg-slate-950">
                <div className="space-y-2">
                    <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/80 px-3 py-1 text-xs font-medium text-slate-300">
                        <ShieldCheck className="size-3.5 text-indigo-400" />
                        Platform HR & Payroll Terpadu
                    </div>
                    <h2 className="pt-3 text-2xl font-semibold tracking-tight text-white xl:text-[28px] xl:leading-snug">
                        Kelola tim, kehadiran, dan penggajian dalam satu ruang
                        kerja.
                    </h2>
                    <p className="text-sm leading-relaxed text-slate-400">
                        Dirancang untuk ketepatan operasional HR, transparansi
                        karyawan, dan kepatuhan regulasi ketenagakerjaan
                        Indonesia.
                    </p>
                </div>

                <div className="my-8 divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900/60">
                    {highlights.map((item) => {
                        const Icon = item.icon;
                        return (
                            <div
                                key={item.title}
                                className="flex items-start gap-3.5 p-5"
                            >
                                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-800 text-slate-200">
                                    <Icon className="size-4" />
                                </span>
                                <div className="space-y-1">
                                    <div className="text-sm font-semibold text-white">
                                        {item.title}
                                    </div>
                                    <p className="text-xs leading-relaxed text-slate-400">
                                        {item.description}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-5 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck className="size-4 text-slate-400" />
                        Proteksi data & audit trail aktif
                    </span>
                    <span className="tabular-nums text-slate-500">v1.0.0</span>
                </div>
            </aside>
        </div>
    );
}
