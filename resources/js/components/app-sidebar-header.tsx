import { Moon, Sun } from 'lucide-react';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useAppearance } from '@/hooks/use-appearance';
import type { BreadcrumbItem as BreadcrumbItemType } from '@/types';

export function AppSidebarHeader({
    breadcrumbs = [],
}: {
    breadcrumbs?: BreadcrumbItemType[];
}) {
    const { resolvedAppearance, updateAppearance } = useAppearance();
    const isDark = resolvedAppearance === 'dark';

    const toggleTheme = () => {
        updateAppearance(isDark ? 'light' : 'dark');
    };

    return (
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background/85 px-4 backdrop-blur-md transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 md:px-6">
            <div className="flex items-center gap-2">
                <SidebarTrigger className="-ml-1" />
                <Breadcrumbs breadcrumbs={breadcrumbs} />
            </div>

            <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleTheme}
                className="h-8 gap-1.5 rounded-full border-border/80 bg-card px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
                title={isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
            >
                {isDark ? (
                    <>
                        <Sun className="size-3.5 text-amber-400" />
                        <span className="hidden sm:inline">Mode Terang</span>
                    </>
                ) : (
                    <>
                        <Moon className="size-3.5 text-slate-600" />
                        <span className="hidden sm:inline">Mode Gelap</span>
                    </>
                )}
            </Button>
        </header>
    );
}
