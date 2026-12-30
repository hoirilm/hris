import type { LucideIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type GroupedTabItem = {
    id: string;
    label: string;
    icon: LucideIcon;
    badge?: number;
};

export type TabGroup = {
    id: string;
    label: string;
    tone?: 'personal' | 'management';
    items: GroupedTabItem[];
};

type Props = {
    groups: TabGroup[];
    activeTab: string;
    onSelect: (tabId: string) => void;
    ariaLabel: string;
};

export function GroupedTabBar({
    groups,
    activeTab,
    onSelect,
    ariaLabel,
}: Props) {
    const visibleGroups = groups.filter((group) => group.items.length > 0);
    const showGroupLabels = visibleGroups.length > 1;

    return (
        <div
            className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
            role="tablist"
            aria-label={ariaLabel}
        >
            {visibleGroups.map((group) => {
                const isManagement = group.tone === 'management';
                const hasAction = group.items.some(
                    (item) => (item.badge ?? 0) > 0,
                );

                return (
                    <div
                        key={group.id}
                        className="flex min-w-0 flex-col gap-1.5"
                    >
                        {showGroupLabels && (
                            <span
                                className={cn(
                                    'inline-flex items-center gap-1.5 px-1 text-[11px] font-semibold tracking-wider uppercase',
                                    isManagement
                                        ? 'text-amber-700 dark:text-amber-300/90'
                                        : 'text-muted-foreground',
                                )}
                            >
                                {group.label}
                                {isManagement && hasAction && (
                                    <span
                                        aria-hidden="true"
                                        className="size-1.5 rounded-full bg-amber-500 dark:bg-amber-400"
                                    />
                                )}
                            </span>
                        )}
                        <div
                            className={cn(
                                'inline-flex w-full gap-1 overflow-x-auto rounded-2xl border p-1.5 shadow-xs sm:w-fit',
                                isManagement && showGroupLabels
                                    ? 'border-amber-500/25 bg-amber-500/[0.04] dark:border-amber-400/20 dark:bg-amber-400/[0.05]'
                                    : 'border-border/80 bg-card',
                            )}
                        >
                            {group.items.map((tab) => {
                                const Icon = tab.icon;
                                const active = activeTab === tab.id;
                                const badgeCount = tab.badge ?? 0;

                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => onSelect(tab.id)}
                                        className={cn(
                                            'inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-all',
                                            active
                                                ? 'bg-primary text-primary-foreground shadow-sm'
                                                : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground',
                                        )}
                                    >
                                        <Icon className="size-4" />
                                        {tab.label}
                                        {badgeCount > 0 && (
                                            <Badge
                                                variant={
                                                    active
                                                        ? 'secondary'
                                                        : 'warning'
                                                }
                                                className="h-5 min-w-5 px-1.5 text-[11px] tabular-nums"
                                            >
                                                {badgeCount > 99
                                                    ? '99+'
                                                    : badgeCount}
                                            </Badge>
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
