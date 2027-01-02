import { Link, router, usePage } from '@inertiajs/react';
import {
    Bell,
    Building2,
    Clock,
    HelpCircle,
    LayoutGrid,
    Receipt,
    Search,
    Users,
    Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import AppLogo from '@/components/app-logo';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { CommandPalette } from '@/components/command-palette';
import { HelpFaqDialog } from '@/components/help-faq-dialog';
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
import { useCurrentUrl } from '@/hooks/use-current-url';
import { useInitials } from '@/hooks/use-initials';
import { cn } from '@/lib/utils';
import type { AppLayoutProps, NavBadgeKey } from '@/types';

const primaryNavItems: Array<{
    title: string;
    shortTitle?: string;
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
        shortTitle: 'Reimburse',
        href: '/reimbursement',
        icon: Receipt,
        badgeKey: 'reimbursement',
    },
    { title: 'Perusahaan', href: '/perusahaan', icon: Building2 },
];

const formatCount = (n: number) => (n > 99 ? '99+' : String(n));

export default function AppTopNavLayout({
    children,
    breadcrumbs = [],
}: AppLayoutProps) {
    const { props, url } = usePage();
    const { auth, flash, navBadges, bellNotifications, name } = props;
    const { isCurrentUrl } = useCurrentUrl();
    const getInitials = useInitials();
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [helpOpen, setHelpOpen] = useState(false);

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

    useEffect(() => {
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                router.reload({
                    only: ['bellNotifications', 'navBadges'],
                });
            }
        }, 60_000);

        return () => window.clearInterval(timer);
    }, []);

    const currentPathname = url.split('?')[0].split('#')[0] || '/';
    const isActivePrefix = (href: string) => {
        if (href === '/beranda') {
            return currentPathname === '/beranda' || isCurrentUrl('/beranda');
        }
        return (
            currentPathname === href ||
            currentPathname.startsWith(`${href}/`) ||
            isCurrentUrl(href)
        );
    };

    const unreadNotifs = bellNotifications?.unread_count ?? 0;

    const branchScopeLabel =
        auth?.user?.branch_scopes && auth.user.branch_scopes.length > 0
            ? auth.user.branch_scopes.map((b) => b.code).join(', ')
            : null;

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
                <div className="mx-auto flex h-full w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                    {/* Left: Brand & Horizontal Primary Links */}
                    <div className="flex h-full shrink-0 items-center gap-3 lg:gap-4">
                        <div className="flex shrink-0 items-center gap-2">
                            <Link
                                href="/beranda"
                                prefetch
                                aria-label={`${name ?? 'KaryaHR'} — Ke Beranda`}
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
                            className="hidden h-full items-center gap-0 md:flex lg:gap-0.5"
                        >
                            {primaryNavItems.map((item) => {
                                const Icon = item.icon;
                                const active = isActivePrefix(item.href);
                                const badgeCount = item.badgeKey
                                    ? (navBadges?.[item.badgeKey] ?? 0)
                                    : 0;

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        prefetch
                                        aria-current={
                                            active ? 'page' : undefined
                                        }
                                        className={cn(
                                            'relative inline-flex h-full shrink-0 items-center gap-1 border-b-2 px-1.5 text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset lg:gap-1.5 lg:px-2.5 lg:text-[13px]',
                                            active
                                                ? 'border-primary text-foreground'
                                                : 'border-transparent text-slate-600 hover:text-foreground dark:text-muted-foreground dark:hover:text-foreground',
                                        )}
                                    >
                                        <Icon
                                            className={cn(
                                                'hidden size-3.5 shrink-0 lg:block',
                                                active && 'text-primary',
                                            )}
                                        />
                                        {item.shortTitle ? (
                                            <>
                                                <span className="xl:hidden">
                                                    {item.shortTitle}
                                                </span>
                                                <span className="hidden xl:inline">
                                                    {item.title}
                                                </span>
                                            </>
                                        ) : (
                                            <span>{item.title}</span>
                                        )}
                                        {badgeCount > 0 && (
                                            <Badge
                                                variant="warning"
                                                className="h-4 min-w-4 justify-center px-1 py-0 text-[10px] leading-none tabular-nums"
                                                aria-label={`${badgeCount} perlu persetujuan`}
                                            >
                                                {formatCount(badgeCount)}
                                            </Badge>
                                        )}
                                    </Link>
                                );
                            })}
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

                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setHelpOpen(true)}
                            aria-label="Pusat Bantuan dan FAQ"
                            title="Bantuan & FAQ"
                            className="size-9 text-muted-foreground hover:text-foreground"
                        >
                            <HelpCircle className="size-4" />
                        </Button>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Notifikasi"
                                    title="Notifikasi"
                                    className="relative size-9 text-muted-foreground hover:text-foreground"
                                >
                                    <Bell className="size-4" />
                                    {unreadNotifs > 0 && (
                                        <span
                                            aria-label={`${unreadNotifs} notifikasi belum dibaca`}
                                            className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-none font-semibold text-primary-foreground ring-2 ring-card tabular-nums"
                                        >
                                            {formatCount(unreadNotifs)}
                                        </span>
                                    )}
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-80">
                                <DropdownMenuLabel className="flex items-center justify-between gap-2 text-xs">
                                    <span>Notifikasi</span>
                                    <Badge
                                        variant={
                                            unreadNotifs > 0
                                                ? 'info'
                                                : 'secondary'
                                        }
                                        className="tabular-nums"
                                    >
                                        {unreadNotifs} baru
                                    </Badge>
                                </DropdownMenuLabel>
                                <DropdownMenuSeparator />
                                {(bellNotifications?.items ?? []).length === 0 ? (
                                    <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                                        Belum ada notifikasi.
                                    </div>
                                ) : (
                                    (bellNotifications?.items ?? [])
                                        .slice(0, 5)
                                        .map((n) => (
                                            <DropdownMenuItem
                                                key={n.public_id}
                                                onSelect={() => {
                                                    if (!n.read_at) {
                                                        router.post(
                                                            `/notifikasi/${n.public_id}/baca`,
                                                        );
                                                    } else {
                                                        router.visit(
                                                            n.link_url ||
                                                                '/notifikasi',
                                                        );
                                                    }
                                                }}
                                                className="flex cursor-pointer flex-col items-start gap-0.5 py-2"
                                            >
                                                <span className="flex w-full items-center gap-1.5 text-xs font-medium text-foreground">
                                                    {!n.read_at && (
                                                        <span className="size-1.5 shrink-0 rounded-full bg-primary" />
                                                    )}
                                                    <span className="truncate">
                                                        {n.title}
                                                    </span>
                                                </span>
                                                {n.body && (
                                                    <span className="line-clamp-1 text-[11px] text-muted-foreground">
                                                        {n.body}
                                                    </span>
                                                )}
                                            </DropdownMenuItem>
                                        ))
                                )}
                                <DropdownMenuSeparator />
                                <div className="flex items-center justify-between px-2 py-1">
                                    {unreadNotifs > 0 ? (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                router.post(
                                                    '/notifikasi/baca-semua',
                                                    {},
                                                    {
                                                        preserveState: true,
                                                        preserveScroll: true,
                                                    },
                                                );
                                            }}
                                            className="rounded px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                        >
                                            Tandai semua dibaca
                                        </button>
                                    ) : (
                                        <span />
                                    )}
                                    <Link
                                        href="/notifikasi"
                                        className="rounded px-1.5 py-1 text-xs font-medium text-primary hover:bg-muted"
                                    >
                                        Lihat semua
                                    </Link>
                                </div>
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {auth?.user && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <button
                                        type="button"
                                        aria-label="Menu akun"
                                        title={auth.user.name}
                                        className="hidden size-8 shrink-0 items-center justify-center rounded-full border border-border transition-all hover:ring-2 hover:ring-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none md:inline-flex"
                                    >
                                        <Avatar className="size-8 overflow-hidden rounded-full">
                                            <AvatarImage
                                                src={
                                                    auth.user.avatar ??
                                                    undefined
                                                }
                                                alt={auth.user.name}
                                                className="object-cover"
                                            />
                                            <AvatarFallback className="bg-muted text-xs font-semibold text-foreground">
                                                {getInitials(auth.user.name)}
                                            </AvatarFallback>
                                        </Avatar>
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

            {/* Thin Breadcrumb Strip (shown only on deep sub-pages with > 2 crumbs) */}
            {breadcrumbs.length > 2 && (
                <div className="border-b border-border bg-card/60 print:hidden">
                    <div className="mx-auto flex w-full max-w-7xl items-center px-4 py-2 sm:px-6 lg:px-8">
                        <Breadcrumbs breadcrumbs={breadcrumbs} />
                    </div>
                </div>
            )}

            {/* Main Workspace */}
            <main
                id="main-content"
                className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 pb-24 sm:px-6 md:pb-8 lg:px-8 print:m-0 print:max-w-none print:p-0"
            >
                {children}
            </main>

            <MobileBottomNav />
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
            <HelpFaqDialog
                open={helpOpen}
                onOpenChange={setHelpOpen}
                isAdmin={Boolean(
                    auth?.user?.permissions?.manage_employees ||
                        auth?.user?.permissions?.manage_settings ||
                        auth?.user?.permissions?.view_audit_logs,
                )}
            />
        </div>
    );
}
