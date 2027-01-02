import { Link, usePage } from '@inertiajs/react';
import {
    Bell,
    ChevronDown,
    Clock,
    LayoutGrid,
    MapPin,
    Moon,
    Network,
    Receipt,
    Search,
    Settings,
    ShieldCheck,
    Sun,
    Users,
    Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import AppLogo from '@/components/app-logo';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { CommandPalette } from '@/components/command-palette';
import { MobileBottomNav } from '@/components/mobile-bottom-nav';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { UserMenuContent } from '@/components/user-menu-content';
import { useAppearance } from '@/hooks/use-appearance';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { useInitials } from '@/hooks/use-initials';
import { cn } from '@/lib/utils';
import type { AppLayoutProps, NavBadgeKey } from '@/types';

const primaryNavItems: Array<{
    title: string;
    href: string;
    icon: typeof LayoutGrid;
    badgeKey?: NavBadgeKey;
}> = [
    { title: 'Beranda', href: '/beranda', icon: LayoutGrid },
    { title: 'Karyawan', href: '/karyawan', icon: Users },
    {
        title: 'Kehadiran',
        href: '/kehadiran',
        icon: Clock,
        badgeKey: 'kehadiran',
    },
    { title: 'Payroll', href: '/payroll', icon: Wallet, badgeKey: 'payroll' },
    {
        title: 'Reimbursement',
        href: '/reimbursement',
        icon: Receipt,
        badgeKey: 'reimbursement',
    },
];

const formatCount = (n: number) => (n > 99 ? '99+' : String(n));

export default function AppTopNavLayout({
    children,
    breadcrumbs = [],
}: AppLayoutProps) {
    const { auth, flash, navBadges } = usePage().props;
    const { isCurrentUrl } = useCurrentUrl();
    const { resolvedAppearance, updateAppearance } = useAppearance();
    const getInitials = useInitials();
    const [paletteOpen, setPaletteOpen] = useState(false);

    const isDark = resolvedAppearance === 'dark';
    const perms = auth?.user?.permissions;

    useEffect(() => {
        if (flash?.success) {
            toast.success(flash.success);
        }
        if (flash?.warning) {
            toast.warning(flash.warning);
        }
        if (flash?.error) {
            toast.error(flash.error);
        }
    }, [flash?.success, flash?.warning, flash?.error]);

    const settingsItems: Array<{
        title: string;
        href: string;
        icon: typeof MapPin;
    }> = [];
    if (perms?.manage_settings) {
        settingsItems.push(
            { title: 'Cabang & GPS', href: '/pengaturan/cabang', icon: MapPin },
            {
                title: 'Organisasi',
                href: '/pengaturan/organisasi',
                icon: Network,
            },
        );
    }
    if (perms?.view_audit_logs) {
        settingsItems.push({
            title: 'Audit Log',
            href: '/pengaturan/audit-log',
            icon: ShieldCheck,
        });
    }

    const isActivePrefix = (href: string) => {
        if (href === '/beranda') {
            return isCurrentUrl('/beranda');
        }
        return (
            (typeof window !== 'undefined' &&
                window.location.pathname.startsWith(href)) ||
            isCurrentUrl(href)
        );
    };

    const settingsActive =
        typeof window !== 'undefined' &&
        window.location.pathname.startsWith('/pengaturan');

    const inboxItems = [
        {
            key: 'kehadiran',
            label: 'Persetujuan Kehadiran',
            count: navBadges?.kehadiran ?? 0,
            href: '/kehadiran?tab=persetujuan',
            icon: Clock,
        },
        {
            key: 'reimbursement',
            label: 'Reimbursement',
            count: navBadges?.reimbursement ?? 0,
            href: '/reimbursement?tab=persetujuan',
            icon: Receipt,
        },
        {
            key: 'payroll',
            label: 'Payroll & Kasbon',
            count: navBadges?.payroll ?? 0,
            href: '/payroll?tab=proses',
            icon: Wallet,
        },
    ];
    const totalInbox = inboxItems.reduce((sum, item) => sum + item.count, 0);

    const branchScopeLabel =
        auth?.user?.branch_scopes && auth.user.branch_scopes.length > 0
            ? auth.user.branch_scopes.map((b) => b.code).join(', ')
            : null;

    const toggleTheme = () => updateAppearance(isDark ? 'light' : 'dark');

    return (
        <div className="flex min-h-screen flex-col bg-background text-foreground">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground print:hidden"
            >
                Lewati ke konten utama
            </a>

            {/* Deel-style Sticky Top Navigation Bar (64px) */}
            <header className="sticky top-0 z-30 h-16 shrink-0 border-b border-border bg-card print:hidden">
                <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                    {/* Left: Brand & Horizontal Primary Links */}
                    <div className="flex h-full shrink-0 items-center gap-4 lg:gap-6">
                        <div className="flex shrink-0 items-center gap-2">
                            <Link
                                href="/beranda"
                                prefetch
                                className="flex items-center focus-visible:rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                                <AppLogo compact />
                            </Link>
                            {branchScopeLabel && (
                                <Badge
                                    variant="secondary"
                                    className="hidden text-[10px] xl:inline-flex"
                                    title="Cakupan cabang"
                                >
                                    {branchScopeLabel}
                                </Badge>
                            )}
                        </div>

                        <nav
                            aria-label="Navigasi utama"
                            className="hidden h-full items-center gap-0.5 md:flex lg:gap-1"
                        >
                            {primaryNavItems.map((item) => {
                                const Icon = item.icon;
                                const active = isActivePrefix(item.href);
                                const count = item.badgeKey
                                    ? (navBadges?.[item.badgeKey] ?? 0)
                                    : 0;

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        prefetch
                                        className={cn(
                                            'relative inline-flex h-full shrink-0 items-center gap-1.5 border-b-2 px-2 text-[13px] font-medium whitespace-nowrap transition-colors lg:gap-2 lg:px-3 lg:text-sm',
                                            active
                                                ? 'border-primary text-foreground'
                                                : 'border-transparent text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        <Icon className="hidden size-4 shrink-0 lg:block" />
                                        <span>{item.title}</span>
                                        {count > 0 && (
                                            <span
                                                aria-label={`${count} perlu tindakan`}
                                                className="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-amber-50 px-1.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200 tabular-nums dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"
                                            >
                                                {formatCount(count)}
                                            </span>
                                        )}
                                    </Link>
                                );
                            })}

                            {settingsItems.length > 0 && (
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button
                                            type="button"
                                            className={cn(
                                                'inline-flex h-full shrink-0 items-center gap-1.5 border-b-2 px-2 text-[13px] font-medium whitespace-nowrap transition-colors outline-none lg:px-3 lg:text-sm',
                                                settingsActive
                                                    ? 'border-primary text-foreground'
                                                    : 'border-transparent text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            <Settings className="hidden size-4 shrink-0 lg:block" />
                                            <span>Pengaturan</span>
                                            <ChevronDown className="size-3.5 opacity-60" />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent
                                        align="start"
                                        className="w-56"
                                    >
                                        <DropdownMenuLabel className="text-xs text-muted-foreground">
                                            Pengaturan Sistem
                                        </DropdownMenuLabel>
                                        <DropdownMenuSeparator />
                                        {settingsItems.map((sub) => {
                                            const SubIcon = sub.icon;
                                            return (
                                                <DropdownMenuItem
                                                    key={sub.href}
                                                    asChild
                                                >
                                                    <Link
                                                        href={sub.href}
                                                        prefetch
                                                        className={cn(
                                                            'cursor-pointer',
                                                            isActivePrefix(
                                                                sub.href,
                                                            ) &&
                                                                'bg-muted font-medium text-foreground',
                                                        )}
                                                    >
                                                        <SubIcon className="mr-2 size-4 text-muted-foreground" />
                                                        {sub.title}
                                                    </Link>
                                                </DropdownMenuItem>
                                            );
                                        })}
                                        <DropdownMenuSeparator />
                                        <DropdownMenuItem
                                            onSelect={(e) => {
                                                e.preventDefault();
                                                toggleTheme();
                                            }}
                                            className="cursor-pointer justify-between"
                                        >
                                            <span className="flex items-center">
                                                {isDark ? (
                                                    <Sun className="mr-2 size-4 text-muted-foreground" />
                                                ) : (
                                                    <Moon className="mr-2 size-4 text-muted-foreground" />
                                                )}
                                                Tema Tampilan
                                            </span>
                                            <Badge variant="secondary">
                                                {isDark ? 'Gelap' : 'Terang'}
                                            </Badge>
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            )}
                        </nav>
                    </div>

                    {/* Right: Global Search, Approval Inbox, Profile */}
                    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPaletteOpen(true)}
                            aria-label="Buka pencarian cepat"
                            className="h-9 gap-2 border-border bg-background px-2.5 text-xs font-normal text-muted-foreground hover:text-foreground"
                        >
                            <Search className="size-4" />
                            <span className="hidden xl:inline">Cari...</span>
                            <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground lg:inline-block">
                                ⌘K
                            </kbd>
                        </Button>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Kotak masuk persetujuan"
                                    className="relative size-9 text-muted-foreground hover:text-foreground"
                                >
                                    <Bell className="size-4" />
                                    {totalInbox > 0 && (
                                        <span
                                            aria-hidden="true"
                                            className="absolute top-1.5 right-1.5 flex size-2 rounded-full bg-amber-500 ring-2 ring-card"
                                        />
                                    )}
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64">
                                <DropdownMenuLabel className="flex items-center justify-between text-xs">
                                    <span>Antrean Persetujuan</span>
                                    <Badge
                                        variant={
                                            totalInbox > 0
                                                ? 'warning'
                                                : 'secondary'
                                        }
                                        className="tabular-nums"
                                    >
                                        {totalInbox}
                                    </Badge>
                                </DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {inboxItems.map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <DropdownMenuItem
                                            key={item.key}
                                            asChild
                                        >
                                            <Link
                                                href={item.href}
                                                className="flex cursor-pointer items-center justify-between gap-2"
                                            >
                                                <span className="flex items-center gap-2">
                                                    <Icon className="size-4 text-muted-foreground" />
                                                    <span>{item.label}</span>
                                                </span>
                                                <Badge
                                                    variant={
                                                        item.count > 0
                                                            ? 'warning'
                                                            : 'secondary'
                                                    }
                                                    className="tabular-nums"
                                                >
                                                    {item.count}
                                                </Badge>
                                            </Link>
                                        </DropdownMenuItem>
                                    );
                                })}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {auth?.user && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        aria-label="Menu akun"
                                        className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-transparent px-1.5 text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                                    >
                                        <Avatar className="size-7 overflow-hidden rounded-full border border-border">
                                            <AvatarImage
                                                src={
                                                    auth.user.avatar ??
                                                    undefined
                                                }
                                                alt={auth.user.name}
                                                className="object-cover"
                                            />
                                            <AvatarFallback className="bg-muted text-[11px] font-semibold text-foreground">
                                                {getInitials(auth.user.name)}
                                            </AvatarFallback>
                                        </Avatar>
                                        <span className="hidden max-w-[120px] truncate text-xs font-medium text-foreground 2xl:inline">
                                            {auth.user.name}
                                        </span>
                                        <ChevronDown className="hidden size-3.5 text-muted-foreground sm:inline" />
                                    </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    align="end"
                                    className="w-60"
                                >
                                    <UserMenuContent user={auth.user} />
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                </div>
            </header>

            {/* Thin Breadcrumb Strip (shown only on sub-pages with > 1 crumb) */}
            {breadcrumbs.length > 1 && (
                <div className="border-b border-border bg-card/60 print:hidden">
                    <div className="mx-auto flex w-full max-w-[1440px] items-center px-4 py-2 sm:px-6 lg:px-8">
                        <Breadcrumbs breadcrumbs={breadcrumbs} />
                    </div>
                </div>
            )}

            {/* Main Workspace */}
            <main
                id="main-content"
                className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-6 pb-24 sm:px-6 md:pb-8 lg:px-8 print:m-0 print:max-w-none print:p-0"
            >
                {children}
            </main>

            <MobileBottomNav />
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
        </div>
    );
}
