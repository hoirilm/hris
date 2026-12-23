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
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import type { NavItem } from '@/types';

const mainNavItems: NavItem[] = [
    { title: 'Beranda', href: '/beranda', icon: LayoutGrid },
    { title: 'Kehadiran', href: '/kehadiran', icon: Clock },
    { title: 'Karyawan', href: '/karyawan', icon: Users },
    { title: 'Payroll', href: '/payroll', icon: Wallet },
    { title: 'Reimbursement', href: '/reimbursement', icon: Receipt },
];

export function AppSidebar() {
    const { isCurrentUrl } = useCurrentUrl();
    const { auth } = usePage().props;
    const perms = auth?.user?.permissions;

    const settingsItems: NavItem[] = [];
    if (perms?.manage_settings) {
        settingsItems.push(
            { title: 'Cabang & GPS', href: '/pengaturan/cabang', icon: MapPin },
            { title: 'Organisasi', href: '/pengaturan/organisasi', icon: Network },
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
            typeof window !== 'undefined' &&
            window.location.pathname.startsWith(href)
        ) || isCurrentUrl(href);
    };

    return (
        <Sidebar collapsible="icon" variant="inset">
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
                        {mainNavItems.map((item) => (
                            <SidebarMenuItem key={item.title}>
                                <SidebarMenuButton
                                    asChild
                                    isActive={isActivePrefix(String(item.href))}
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

                {settingsItems.length > 0 && (
                    <SidebarGroup className="px-2 py-0 mt-2">
                        <SidebarGroupLabel>Pengaturan</SidebarGroupLabel>
                        <SidebarMenu>
                            {settingsItems.map((item) => (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={isActivePrefix(String(item.href))}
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
