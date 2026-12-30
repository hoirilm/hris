import { Link, usePage } from '@inertiajs/react';
import {
    Clock,
    LayoutGrid,
    MapPin,
    Receipt,
    ShieldCheck,
    Users,
    Wallet,
    Network,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuBadge,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import type { NavItem } from '@/types';

const mainNavItems: NavItem[] = [
    { title: 'Beranda', href: '/beranda', icon: LayoutGrid },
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
    { title: 'Karyawan', href: '/karyawan', icon: Users },
];

const formatBadgeCount = (count: number) =>
    count > 99 ? '99+' : String(count);

export function AppSidebar() {
    const { isCurrentUrl } = useCurrentUrl();
    const { auth, navBadges } = usePage().props;
    const perms = auth?.user?.permissions;

    const settingsItems: NavItem[] = [];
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

    return (
        <Sidebar collapsible="icon" variant="inset" className="print:hidden">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href="/beranda" prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                <SidebarGroup className="px-2 py-0">
                    <SidebarGroupLabel>Menu Utama</SidebarGroupLabel>
                    <SidebarMenu>
                        {mainNavItems.map((item) => {
                            const count = item.badgeKey
                                ? (navBadges?.[item.badgeKey] ?? 0)
                                : 0;
                            const active = isActivePrefix(String(item.href));
                            return (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={active}
                                        tooltip={{
                                            children:
                                                count > 0
                                                    ? `${item.title} (${count} perlu tindakan)`
                                                    : item.title,
                                        }}
                                        className={
                                            count > 0 ? 'pr-9' : undefined
                                        }
                                    >
                                        <Link
                                            href={item.href}
                                            prefetch
                                            aria-label={
                                                count > 0
                                                    ? `${item.title}, ${count} perlu tindakan`
                                                    : undefined
                                            }
                                        >
                                            {item.icon && <item.icon />}
                                            <span>{item.title}</span>
                                        </Link>
                                    </SidebarMenuButton>
                                    {count > 0 && (
                                        <>
                                            <SidebarMenuBadge
                                                aria-hidden="true"
                                                className="right-2 h-5 min-w-5 rounded-full border border-amber-500/35 bg-amber-500/18 px-1.5 text-[11px] font-semibold text-amber-800 peer-hover/menu-button:text-amber-900 peer-data-[active=true]/menu-button:border-amber-500/45 peer-data-[active=true]/menu-button:bg-amber-500/25 peer-data-[active=true]/menu-button:text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/20 dark:text-amber-200 dark:peer-hover/menu-button:text-amber-100 dark:peer-data-[active=true]/menu-button:bg-amber-400/25 dark:peer-data-[active=true]/menu-button:text-amber-100"
                                            >
                                                {formatBadgeCount(count)}
                                            </SidebarMenuBadge>
                                            <span
                                                aria-hidden="true"
                                                className="pointer-events-none absolute top-1.5 right-1.5 hidden size-2 rounded-full bg-amber-500 ring-2 ring-sidebar group-data-[collapsible=icon]:block dark:bg-amber-400"
                                            />
                                        </>
                                    )}
                                </SidebarMenuItem>
                            );
                        })}
                    </SidebarMenu>
                </SidebarGroup>

                {settingsItems.length > 0 && (
                    <SidebarGroup className="mt-2 px-2 py-0">
                        <SidebarGroupLabel>Pengaturan</SidebarGroupLabel>
                        <SidebarMenu>
                            {settingsItems.map((item) => (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={isActivePrefix(
                                            String(item.href),
                                        )}
                                        tooltip={{ children: item.title }}
                                    >
                                        <Link href={item.href} prefetch>
                                            {item.icon && <item.icon />}
                                            <span>{item.title}</span>
                                        </Link>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ))}
                        </SidebarMenu>
                    </SidebarGroup>
                )}
            </SidebarContent>

            <SidebarFooter>
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
