import { Link, usePage } from '@inertiajs/react';
import {
    Building2,
    Calculator,
    CheckCircle2,
    Clock,
    ShieldCheck,
    Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

const capabilities = [
    {
        icon: Clock,
        label: 'Absensi & Cuti',
        sub: 'GPS WFO/WFA & fingerprint',
    },
    {
        icon: Calculator,
        label: 'Payroll & Pajak',
        sub: 'PPh 21 TER, BPJS & 1721-A1',
    },
    {
        icon: ShieldCheck,
        label: 'Aman & Teraudit',
        sub: 'RBAC & audit log lengkap',
    },
];

export default function AuthSplitLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    const { name } = usePage().props;
    const year = new Date().getFullYear();

    return (
        <div className="grid min-h-svh w-full bg-background text-foreground lg:grid-cols-12">
            {/* Left Panel: Light Slate editorial showcase with transparent vector illustration */}
            <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-slate-100 p-10 lg:col-span-6 lg:flex xl:p-12 dark:bg-[#171e2b]">
                {/* Subtle architectural dot grid texture */}
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:22px_22px] opacity-70 dark:bg-[radial-gradient(#334155_1px,transparent_1px)] dark:opacity-55"
                />

                {/* Top Brand + Editorial Heading */}
                <div className="relative z-1 space-y-6">
                    <Link
                        href={home()}
                        className="inline-flex items-center gap-2.5 focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                            <Building2 className="size-4" />
                        </span>
                        <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                            {name}
                        </span>
                    </Link>

                    <div className="space-y-2">
                        <h2 className="max-w-md text-2xl leading-snug font-semibold tracking-tight text-slate-900 xl:text-[26px] dark:text-slate-100">
                            Kelola tim, absensi, dan penggajian dalam satu
                            tempat.
                        </h2>
                        <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
                            Operasional HR rapi, self-service karyawan cepat,
                            dan perhitungan pajak & BPJS sesuai regulasi
                            Indonesia.
                        </p>
                    </div>
                </div>

                {/* Borderless Transparent Vector Illustration + 2 Flat Status Chips */}
                <div className="relative z-1 mx-auto my-6 w-full max-w-[540px]">
                    <img
                        src="/images/auth-hr-illustration.png"
                        alt="Ilustrasi kolaborasi tim HR, kehadiran, dan payroll"
                        className="w-full object-contain dark:hidden"
                    />
                    <img
                        src="/images/auth-hr-illustration-dark.png"
                        alt="Ilustrasi kolaborasi tim HR, kehadiran, dan payroll"
                        className="hidden w-full object-contain dark:block"
                    />

                    {/* Top-left crisp status chip */}
                    <div className="absolute -top-3 left-0 hidden items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2 xl:flex">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                            <CheckCircle2 className="size-4" />
                        </span>
                        <div className="leading-tight">
                            <div className="text-[11px] font-semibold text-foreground">
                                Absensi WFO
                            </div>
                            <div className="text-[10px] text-muted-foreground tabular-nums">
                                08:52 · Tepat waktu
                            </div>
                        </div>
                    </div>

                    {/* Bottom-right crisp payroll chip */}
                    <div className="absolute right-0 -bottom-3 hidden items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2 xl:flex">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                            <Wallet className="size-4" />
                        </span>
                        <div className="leading-tight">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                                <span>Payroll Bulanan</span>
                                <Badge
                                    variant="info"
                                    className="px-1.5 py-0 text-[9px]"
                                >
                                    Final
                                </Badge>
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                                Slip & rekap pajak siap
                            </div>
                        </div>
                    </div>
                </div>

                {/* Bottom Capability Strip */}
                <div className="relative z-1 grid grid-cols-3 gap-4 border-t border-border pt-5">
                    {capabilities.map((cap) => {
                        const Icon = cap.icon;
                        return (
                            <div key={cap.label} className="space-y-1">
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                                    <Icon className="size-3.5 shrink-0 text-primary" />
                                    <span className="truncate">
                                        {cap.label}
                                    </span>
                                </div>
                                <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                                    {cap.sub}
                                </p>
                            </div>
                        );
                    })}
                </div>
            </aside>

            {/* Right Panel: Clean minimal white form workspace */}
            <div className="flex min-h-svh flex-col bg-card lg:col-span-6">
                <header className="flex h-16 shrink-0 items-center px-6 sm:px-10 lg:hidden">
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

                <footer className="flex h-14 shrink-0 items-center justify-end px-6 text-xs text-muted-foreground sm:px-10">
                    <span>{`© ${year} ${name}`}</span>
                </footer>
            </div>
        </div>
    );
}
