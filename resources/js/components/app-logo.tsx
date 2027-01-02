import { usePage } from '@inertiajs/react';
import { Building2 } from 'lucide-react';

export default function AppLogo({ compact = false }: { compact?: boolean }) {
    const { name, companyName } = usePage().props;

    return (
        <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Building2 className="size-4" />
            </div>
            <div className="grid min-w-0 flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold tracking-tight text-foreground">
                    {name}
                </span>
                {!compact && (
                    <span className="truncate text-[11px] text-muted-foreground">
                        {companyName}
                    </span>
                )}
            </div>
        </div>
    );
}
