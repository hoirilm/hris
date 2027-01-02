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
    const showGroupDividers = visibleGroups.length > 1;

    return (
        <div
            className="flex w-full items-center gap-1 overflow-x-auto border-b border-border"
            role="tablist"
            aria-label={ariaLabel}
        >
            {visibleGroups.map((group, groupIndex) => (
                <div
                    key={group.id}
                    className={cn(
                        'flex shrink-0 items-center gap-1',
                        showGroupDividers &&
                            groupIndex > 0 &&
                            'ml-2 border-l border-border pl-3',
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
                                    '-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset',
                                    active
                                        ? 'border-primary text-foreground'
                                        : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
                                )}
                            >
                                <Icon className="size-4" />
                                <span>{tab.label}</span>
                                {badgeCount > 0 && (
                                    <Badge
                                        variant={
                                            active ? 'default' : 'warning'
                                        }
                                        className="h-5 min-w-5 px-1.5 text-[11px] tabular-nums"
                                    >
                                        {badgeCount > 99 ? '99+' : badgeCount}
                                    </Badge>
                                )}
                            </button>
                        );
                    })}
                </div>
            ))}
        </div>
    );
}
