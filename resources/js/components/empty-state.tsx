import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({
    icon: Icon,
    title,
    description,
    action,
}: {
    icon: LucideIcon;
    title: string;
    description: string;
    action?: ReactNode;
}) {
    return (
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <Icon className="size-5" />
            </div>
            <div className="space-y-1">
                <div className="text-sm font-semibold">{title}</div>
                <p className="max-w-sm text-xs text-muted-foreground">
                    {description}
                </p>
            </div>
            {action && <div className="pt-1">{action}</div>}
        </div>
    );
}
