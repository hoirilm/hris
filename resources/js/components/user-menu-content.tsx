import { Link, router } from '@inertiajs/react';
import {
    LogOut,
    MapPin,
    Moon,
    Network,
    ShieldCheck,
    Sun,
    UserCog,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { UserInfo } from '@/components/user-info';
import { useAppearance } from '@/hooks/use-appearance';
import { useMobileNavigation } from '@/hooks/use-mobile-navigation';
import { logout } from '@/routes';
import { edit } from '@/routes/profile';
import type { User as UserType } from '@/types';

type Props = {
    user: UserType;
};

export function UserMenuContent({ user }: Props) {
    const cleanup = useMobileNavigation();
    const { resolvedAppearance, updateAppearance } = useAppearance();
    const isDark = resolvedAppearance === 'dark';
    const perms = user.permissions;

    const companyItems: Array<{
        title: string;
        href: string;
        icon: typeof MapPin;
    }> = [];
    if (perms?.manage_settings) {
        companyItems.push(
            { title: 'Cabang & GPS', href: '/pengaturan/cabang', icon: MapPin },
            {
                title: 'Organisasi',
                href: '/pengaturan/organisasi',
                icon: Network,
            },
        );
    }
    if (perms?.view_audit_logs) {
        companyItems.push({
            title: 'Audit Log',
            href: '/pengaturan/audit-log',
            icon: ShieldCheck,
        });
    }

    const handleLogout = () => {
        cleanup();
        router.flushAll();
    };

    return (
        <>
            <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1.5 py-1.5 text-left text-sm">
                    <UserInfo user={user} showEmail={true} />
                </div>
            </DropdownMenuLabel>

            {companyItems.length > 0 && (
                <>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                        <DropdownMenuLabel className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                            Pengaturan & Sistem
                        </DropdownMenuLabel>
                        {companyItems.map((item) => {
                            const Icon = item.icon;
                            return (
                                <DropdownMenuItem key={item.href} asChild>
                                    <Link
                                        className="block w-full cursor-pointer"
                                        href={item.href}
                                        prefetch
                                        onClick={cleanup}
                                    >
                                        <Icon className="mr-2 size-4 text-muted-foreground" />
                                        {item.title}
                                    </Link>
                                </DropdownMenuItem>
                            );
                        })}
                    </DropdownMenuGroup>
                </>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuGroup>
                <DropdownMenuLabel className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                    Akun Saya
                </DropdownMenuLabel>
                <DropdownMenuItem asChild>
                    <Link
                        className="block w-full cursor-pointer"
                        href={edit()}
                        prefetch
                        onClick={cleanup}
                    >
                        <UserCog className="mr-2 size-4 text-muted-foreground" />
                        Profil & Keamanan
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                    onSelect={(e) => {
                        e.preventDefault();
                        updateAppearance(isDark ? 'light' : 'dark');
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
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
                <Link
                    className="block w-full cursor-pointer text-destructive focus:text-destructive"
                    href={logout()}
                    as="button"
                    onClick={handleLogout}
                    data-test="logout-button"
                >
                    <LogOut className="mr-2 size-4" />
                    Keluar
                </Link>
            </DropdownMenuItem>
        </>
    );
}
