import { Link, router, usePage } from '@inertiajs/react';
import {
    Bell,
    Building2,
    ChevronRight,
    Clock,
    LayoutGrid,
    LogOut,
    MapPin,
    Menu,
    Moon,
    Network,
    Receipt,
    ShieldCheck,
    Sun,
    UserCog,
    Users,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { UserInfo } from '@/components/user-info';
import { useAppearance } from '@/hooks/use-appearance';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { useMobileNavigation } from '@/hooks/use-mobile-navigation';
import { logout } from '@/routes';
import { edit as editProfile } from '@/routes/profile';
import type { NavBadgeKey } from '@/types';

const items: Array<{
    label: string;
    href: string;
    icon: typeof LayoutGrid;
    badgeKey?: NavBadgeKey;
}> = [
    { label: 'Beranda', href: '/beranda', icon: LayoutGrid },
    {
        label: 'Kehadiran',
        href: '/kehadiran',
        icon: Clock,
        badgeKey: 'kehadiran',
    },
    { label: 'Payroll', href: '/payroll', icon: Wallet, badgeKey: 'payroll' },
    {
        label: 'Reimburse',
        href: '/reimbursement',
        icon: Receipt,
        badgeKey: 'reimbursement',
    },
    { label: 'Karyawan', href: '/karyawan', icon: Users },
];

export function MobileBottomNav() {
    const { isCurrentUrl } = useCurrentUrl();
    const { props, url } = usePage();
    const { auth, navBadges, bellNotifications } = props;
    const unreadNotifs = bellNotifications?.unread_count ?? 0;
    const currentPathname = url.split('?')[0].split('#')[0] || '/';
    const [sheetOpen, setSheetOpen] = useState(false);
    const cleanup = useMobileNavigation();
    const { resolvedAppearance, updateAppearance } = useAppearance();
    const isDark = resolvedAppearance === 'dark';

    const perms = auth?.user?.permissions;

    const companyLinks: Array<{
        title: string;
        href: string;
        icon: typeof MapPin;
    }> = [
        { title: 'Hub Perusahaan', href: '/perusahaan', icon: Building2 },
        { title: 'Pusat Notifikasi', href: '/notifikasi', icon: Bell },
    ];
    const systemLinks: Array<{
        title: string;
        href: string;
        icon: typeof MapPin;
    }> = [];
    if (perms?.manage_settings) {
        systemLinks.push(
            { title: 'Cabang & GPS', href: '/pengaturan/cabang', icon: MapPin },
            {
                title: 'Organisasi',
                href: '/pengaturan/organisasi',
                icon: Network,
            },
        );
    }
    if (perms?.view_audit_logs) {
        systemLinks.push({
            title: 'Audit Log',
            href: '/pengaturan/audit-log',
            icon: ShieldCheck,
        });
    }

    const isActive = (href: string) => {
        if (href === '/beranda') {
            return currentPathname === '/beranda' || isCurrentUrl('/beranda');
        }
        return (
            currentPathname === href ||
            currentPathname.startsWith(`${href}/`) ||
            isCurrentUrl(href)
        );
    };

    const settingsActive =
        currentPathname.startsWith('/pengaturan') ||
        currentPathname.startsWith('/settings') ||
        currentPathname.startsWith('/perusahaan') ||
        currentPathname.startsWith('/notifikasi');

    const handleLogout = () => {
        setSheetOpen(false);
        cleanup();
        router.flushAll();
    };

    return (
        <>
            <nav
                aria-label="Navigasi utama mobile"
                className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
            >
                <ul className="grid grid-cols-6">
                    {items.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.href);
                        const count = item.badgeKey
                            ? (navBadges?.[item.badgeKey] ?? 0)
                            : 0;
                        return (
                            <li key={item.href}>
                                <Link
                                    href={item.href}
                                    aria-current={active ? 'page' : undefined}
                                    aria-label={
                                        count > 0
                                            ? `${item.label}, ${count} perlu tindakan`
                                            : undefined
                                    }
                                    className={`flex min-h-[58px] flex-col items-center justify-center gap-1 px-0.5 py-2 text-[10px] font-medium transition-colors ${
                                        active
                                            ? 'text-primary'
                                            : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                >
                                    <span
                                        className={`relative flex h-7 w-10 items-center justify-center rounded-full transition-colors ${
                                            active ? 'bg-primary/14' : ''
                                        }`}
                                    >
                                        <Icon className="size-4.5" />
                                        {count > 0 && (
                                            <span
                                                aria-hidden="true"
                                                className="absolute -top-0.5 right-0 flex h-4 min-w-4 items-center justify-center rounded-full border border-card bg-amber-500 px-1 text-[9px] leading-none font-bold text-slate-950 tabular-nums dark:bg-amber-400"
                                            >
                                                {count > 99 ? '99+' : count}
                                            </span>
                                        )}
                                    </span>
                                    <span className="max-w-full truncate">
                                        {item.label}
                                    </span>
                                </Link>
                            </li>
                        );
                    })}

                    <li>
                        <button
                            type="button"
                            onClick={() => setSheetOpen(true)}
                            aria-expanded={sheetOpen}
                            aria-label="Buka menu perusahaan dan akun"
                            className={`flex min-h-[58px] w-full flex-col items-center justify-center gap-1 px-0.5 py-2 text-[10px] font-medium transition-colors ${
                                settingsActive || sheetOpen
                                    ? 'text-primary'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            <span
                                className={`flex h-7 w-10 items-center justify-center rounded-full transition-colors ${
                                    settingsActive || sheetOpen
                                        ? 'bg-primary/14'
                                        : ''
                                }`}
                            >
                                <Menu className="size-4.5" />
                            </span>
                            <span className="max-w-full truncate">
                                Menu
                            </span>
                        </button>
                    </li>
                </ul>
            </nav>

            <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
                <SheetContent
                    side="bottom"
                    className="rounded-t-2xl px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] md:hidden"
                >
                    <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-muted-foreground/25" />
                    <SheetHeader className="px-1 text-left">
                        <SheetTitle className="text-base">
                            Menu & Akun
                        </SheetTitle>
                        <SheetDescription className="sr-only">
                            Menu pengaturan sistem, profil akun, dan keluar
                            aplikasi.
                        </SheetDescription>
                    </SheetHeader>

                    {auth?.user && (
                        <div className="mt-3 flex items-center gap-3 rounded-xl border border-border/80 bg-muted/40 p-3">
                            <UserInfo user={auth.user} showEmail={true} />
                        </div>
                    )}

                    <div className="mt-4">
                        <div className="mb-1.5 px-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                            Perusahaan
                        </div>
                        <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-card">
                            {companyLinks.map((item) => {
                                const Icon = item.icon;
                                const active = isActive(item.href);
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        prefetch
                                        aria-current={
                                            active ? 'page' : undefined
                                        }
                                        onClick={() => setSheetOpen(false)}
                                        className={`flex min-h-12 items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                                            active
                                                ? 'bg-primary/10 text-primary'
                                                : 'text-foreground hover:bg-muted/70'
                                        }`}
                                    >
                                        <span className="flex items-center gap-3">
                                            <Icon className="size-4.5 text-muted-foreground" />
                                            {item.title}
                                        </span>
                                        <span className="flex items-center gap-2">
                                            {item.href === '/notifikasi' &&
                                                unreadNotifs > 0 && (
                                                    <Badge
                                                        variant="default"
                                                        className="h-5 min-w-5 justify-center px-1.5 py-0 text-[10px] leading-none tabular-nums"
                                                    >
                                                        {unreadNotifs > 99
                                                            ? '99+'
                                                            : unreadNotifs}
                                                    </Badge>
                                                )}
                                            <ChevronRight className="size-4 text-muted-foreground" />
                                        </span>
                                    </Link>
                                );
                            })}
                        </div>
                    </div>

                    {systemLinks.length > 0 && (
                        <div className="mt-4">
                            <div className="mb-1.5 px-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                Pengaturan & Sistem
                            </div>
                            <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-card">
                                {systemLinks.map((item) => {
                                    const Icon = item.icon;
                                    const active = isActive(item.href);
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            prefetch
                                            aria-current={
                                                active ? 'page' : undefined
                                            }
                                            onClick={() => setSheetOpen(false)}
                                            className={`flex min-h-12 items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                                                active
                                                    ? 'bg-primary/10 text-primary'
                                                    : 'text-foreground hover:bg-muted/70'
                                            }`}
                                        >
                                            <span className="flex items-center gap-3">
                                                <Icon className="size-4.5 text-muted-foreground" />
                                                {item.title}
                                            </span>
                                            <ChevronRight className="size-4 text-muted-foreground" />
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className="mt-4">
                        <div className="mb-1.5 px-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                            Akun
                        </div>
                        <div className="divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-card">
                            <Link
                                href={editProfile()}
                                prefetch
                                onClick={() => setSheetOpen(false)}
                                className={`flex min-h-12 items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium transition-colors ${
                                    typeof window !== 'undefined' &&
                                    window.location.pathname.startsWith(
                                        '/settings',
                                    )
                                        ? 'bg-primary/10 text-primary'
                                        : 'text-foreground hover:bg-muted/70'
                                }`}
                            >
                                <span className="flex items-center gap-3">
                                    <UserCog className="size-4.5 text-muted-foreground" />
                                    Profil & Keamanan
                                </span>
                                <ChevronRight className="size-4 text-muted-foreground" />
                            </Link>
                            <button
                                type="button"
                                onClick={() =>
                                    updateAppearance(isDark ? 'light' : 'dark')
                                }
                                className="flex min-h-12 w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted/70"
                            >
                                <span className="flex items-center gap-3">
                                    {isDark ? (
                                        <Sun className="size-4.5 text-muted-foreground" />
                                    ) : (
                                        <Moon className="size-4.5 text-muted-foreground" />
                                    )}
                                    Tema Tampilan
                                </span>
                                <span className="text-xs font-medium text-muted-foreground">
                                    {isDark ? 'Gelap' : 'Terang'}
                                </span>
                            </button>
                            <Link
                                href={logout()}
                                as="button"
                                onClick={handleLogout}
                                className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2.5 text-left text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
                            >
                                <LogOut className="size-4.5" />
                                Keluar
                            </Link>
                        </div>
                    </div>
                </SheetContent>
            </Sheet>
        </>
    );
}
