import { usePage } from '@inertiajs/react';
import { Building2 } from 'lucide-react';

export default function AppLogo() {
    const { name, companyName } = usePage().props;

    return (
        <>
            <div className="flex aspect-square size-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
                <Building2 className="size-4" />
            </div>
            <div className="ml-1 grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">{name}</span>
                <span className="truncate text-xs text-muted-foreground">
                    {companyName}
                </span>
            </div>
        </>
    );
}
