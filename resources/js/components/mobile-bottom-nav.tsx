import { Link } from '@inertiajs/react';
import { Clock, LayoutGrid, Receipt, Users, Wallet } from 'lucide-react';
import { useCurrentUrl } from '@/hooks/use-current-url';

const items = [
    { label: 'Beranda', href: '/beranda', icon: LayoutGrid },
    { label: 'Kehadiran', href: '/kehadiran', icon: Clock },
    { label: 'Karyawan', href: '/karyawan', icon: Users },
    { label: 'Reimburse', href: '/reimbursement', icon: Receipt },
    { label: 'Payroll', href: '/payroll', icon: Wallet },
];

export function MobileBottomNav() {
    const { isCurrentUrl } = useCurrentUrl();

    const isActive = (href: string) => {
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
        <nav
            aria-label="Navigasi utama mobile"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-border/80 bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden print:hidden"
        >
            <ul className="grid grid-cols-5">
                {items.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);
                    return (
                        <li key={item.href}>
                            <Link
                                href={item.href}
                                className={`flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors ${
                                    active
                                        ? 'text-primary'
                                        : 'text-muted-foreground hover:text-foreground'
                                }`}
                            >
                                <span
                                    className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                                        active ? 'bg-primary/14' : ''
                                    }`}
                                >
                                    <Icon className="size-4.5" />
                                </span>
                                <span className="truncate">{item.label}</span>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
