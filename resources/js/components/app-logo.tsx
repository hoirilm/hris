import { usePage } from '@inertiajs/react';
import { Building2 } from 'lucide-react';

export default function AppLogo() {
    const { name, companyName } = usePage().props;

    return (
        <>
            <div className="flex aspect-square size-8 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-sm ring-1 ring-white/20 dark:from-teal-400 dark:to-cyan-500 dark:text-slate-950">
                <Building2 className="size-4" />
            </div>
            <div className="ml-1.5 grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold tracking-tight">
                    {name}
                </span>
                <span className="truncate text-[11px] text-muted-foreground">
                    {companyName}
                </span>
            </div>
        </>
    );
}
