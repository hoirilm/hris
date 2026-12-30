import { Moon, Search, Sun } from 'lucide-react';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { Button } from '@/components/ui/button';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useAppearance } from '@/hooks/use-appearance';
import type { BreadcrumbItem as BreadcrumbItemType } from '@/types';

export function AppSidebarHeader({
    breadcrumbs = [],
    onOpenSearch,
}: {
    breadcrumbs?: BreadcrumbItemType[];
    onOpenSearch?: () => void;
}) {
    const { resolvedAppearance, updateAppearance } = useAppearance();
    const isDark = resolvedAppearance === 'dark';

    const toggleTheme = () => {
        updateAppearance(isDark ? 'light' : 'dark');
    };

    return (
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border/70 bg-background/85 px-4 backdrop-blur-md transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 md:px-6 print:hidden">
            <div className="flex min-w-0 items-center gap-2">
                <SidebarTrigger
                    className="-ml-1 hidden md:inline-flex"
                    aria-label="Buka atau tutup sidebar"
                />
                <Breadcrumbs breadcrumbs={breadcrumbs} />
            </div>

            <div className="flex shrink-0 items-center gap-2">
                {onOpenSearch && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={onOpenSearch}
                        aria-label="Buka pencarian cepat"
                        className="h-9 gap-2 rounded-full border-border/80 bg-card px-3 text-xs font-normal text-muted-foreground hover:text-foreground sm:h-8"
                    >
                        <Search className="size-3.5" />
                        <span className="hidden md:inline">Cari cepat...</span>
                        <kbd className="hidden rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                            ⌘K
                        </kbd>
                    </Button>
                )}

                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={toggleTheme}
                    aria-label={
                        isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'
                    }
                    className="h-9 gap-1.5 rounded-full border-border/80 bg-card px-3 text-xs font-medium text-muted-foreground hover:text-foreground sm:h-8"
                    title={
                        isDark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'
                    }
                >
                    {isDark ? (
                        <>
                            <Sun className="size-3.5 text-amber-400" />
                            <span className="hidden sm:inline">Terang</span>
                        </>
                    ) : (
                        <>
                            <Moon className="size-3.5 text-slate-600" />
                            <span className="hidden sm:inline">Gelap</span>
                        </>
                    )}
                </Button>
            </div>
        </header>
    );
}
