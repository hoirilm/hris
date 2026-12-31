import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export type StatTone =
    | 'neutral'
    | 'teal'
    | 'sky'
    | 'amber'
    | 'emerald'
    | 'rose';

const valueToneClass: Record<StatTone, string> = {
    neutral: 'text-foreground',
    teal: 'text-teal-700 dark:text-teal-300',
    sky: 'text-sky-600 dark:text-sky-400',
    amber: 'text-amber-600 dark:text-amber-400',
    emerald: 'text-emerald-600 dark:text-emerald-400',
    rose: 'text-destructive',
};

const iconToneClass: Record<StatTone, string> = {
    neutral: 'bg-muted text-muted-foreground',
    teal: 'bg-teal-500/12 text-teal-700 dark:bg-teal-400/18 dark:text-teal-300',
    sky: 'bg-sky-500/12 text-sky-700 dark:bg-sky-400/18 dark:text-sky-300',
    amber: 'bg-amber-500/14 text-amber-700 dark:bg-amber-400/18 dark:text-amber-300',
    emerald:
        'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/18 dark:text-emerald-300',
    rose: 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/18 dark:text-rose-300',
};

type StatCardProps = {
    label: string;
    value: string | number;
    description?: string;
    hint?: string;
    icon: LucideIcon;
    tone?: StatTone;
    compact?: boolean;
    onClick?: () => void;
    title?: string;
};

export function StatCard({
    label,
    value,
    description,
    hint,
    icon: Icon,
    tone = 'neutral',
    compact = false,
    onClick,
    title,
}: StatCardProps) {
    return (
        <Card
            className={cn(
                compact ? 'py-3' : 'py-4',
                onClick &&
                    'cursor-pointer transition-colors hover:border-primary/50',
            )}
            onClick={onClick}
            title={title}
        >
            <CardContent
                className={cn(
                    'flex items-center justify-between gap-3',
                    compact && 'px-3.5',
                )}
            >
                <div className="min-w-0">
                    <div className="truncate text-xs text-muted-foreground">
                        {label}
                    </div>
                    <div
                        className={cn(
                            'mt-0.5 truncate font-semibold tabular-nums',
                            compact ? 'text-xl' : 'text-2xl',
                            valueToneClass[tone],
                        )}
                    >
                        {value}
                    </div>
                    {description && (
                        <div className="truncate text-[11px] text-muted-foreground tabular-nums">
                            {description}
                        </div>
                    )}
                    {hint && (
                        <div className="truncate text-[10px] text-muted-foreground/80 tabular-nums">
                            {hint}
                        </div>
                    )}
                </div>
                <span
                    className={cn(
                        'flex shrink-0 items-center justify-center rounded-xl',
                        compact ? 'size-9' : 'size-10',
                        iconToneClass[tone],
                    )}
                >
                    <Icon className={compact ? 'size-4' : 'size-5'} />
                </span>
            </CardContent>
        </Card>
    );
}
