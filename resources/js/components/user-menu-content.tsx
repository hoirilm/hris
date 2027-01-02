import { Link, router } from '@inertiajs/react';
import { LayoutDashboard, LogOut, Moon, Settings, Sun, User } from 'lucide-react';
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
    const canSwitchMode = Boolean(
        user.employee_public_id &&
            (perms?.manage_employees ||
                perms?.view_compensation ||
                perms?.approve_team ||
                perms?.view_audit_logs),
    );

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

            {canSwitchMode && (
                <>
                    <DropdownMenuSeparator />
                    <DropdownMenuGroup>
                        <DropdownMenuLabel className="px-2 py-1 text-[11px] font-medium text-muted-foreground">
                            Mode Tampilan
                        </DropdownMenuLabel>
                        <DropdownMenuItem asChild>
                            <Link
                                className="block w-full cursor-pointer"
                                href="/beranda?tab=pribadi"
                                onClick={cleanup}
                            >
                                <User className="mr-2 size-4 text-muted-foreground" />
                                Mode Karyawan (ESS)
                            </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild>
                            <Link
                                className="block w-full cursor-pointer"
                                href="/beranda?tab=manajemen"
                                onClick={cleanup}
                            >
                                <LayoutDashboard className="mr-2 size-4 text-muted-foreground" />
                                Mode Admin / Tim
                            </Link>
                        </DropdownMenuItem>
                    </DropdownMenuGroup>
                </>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuGroup>
                <DropdownMenuItem asChild>
                    <Link
                        className="block w-full cursor-pointer"
                        href={edit()}
                        prefetch
                        onClick={cleanup}
                    >
                        <Settings className="mr-2 size-4 text-muted-foreground" />
                        Pengaturan Akun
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
