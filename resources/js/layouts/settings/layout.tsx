import { Link } from '@inertiajs/react';
import { Shield, UserCog } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { cn, toUrl } from '@/lib/utils';
import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import type { NavItem } from '@/types';

const settingsTabs: NavItem[] = [
    {
        title: 'Profil',
        href: edit(),
        icon: UserCog,
    },
    {
        title: 'Keamanan',
        href: editSecurity(),
        icon: Shield,
    },
];

export default function SettingsLayout({ children }: PropsWithChildren) {
    const { isCurrentOrParentUrl } = useCurrentUrl();

    return (
        <div className="flex w-full flex-col gap-5">
            <div className="space-y-1">
                <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
                    <UserCog className="size-5 shrink-0 text-primary" />
                    Pengaturan Akun
                </h1>
                <p className="text-sm text-muted-foreground">
                    Kelola foto profil, informasi akun, kata sandi, dan keamanan
                    login Anda.
                </p>
            </div>

            <nav
                aria-label="Navigasi Pengaturan"
                className="flex gap-1 overflow-x-auto border-b border-border"
            >
                {settingsTabs.map((item) => {
                    const Icon = item.icon;
                    const active = isCurrentOrParentUrl(item.href);
                    return (
                        <Link
                            key={toUrl(item.href)}
                            href={item.href}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                                '-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset',
                                active
                                    ? 'border-primary text-foreground'
                                    : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
                            )}
                        >
                            {Icon && (
                                <Icon
                                    className={cn(
                                        'size-4',
                                        active && 'text-primary',
                                    )}
                                />
                            )}
                            <span>{item.title}</span>
                        </Link>
                    );
                })}
            </nav>

            <div className="flex flex-col gap-6">{children}</div>
        </div>
    );
}
