import { usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppContent } from '@/components/app-content';
import { AppShell } from '@/components/app-shell';
import { AppSidebar } from '@/components/app-sidebar';
import { AppSidebarHeader } from '@/components/app-sidebar-header';
import { CommandPalette } from '@/components/command-palette';
import { MobileBottomNav } from '@/components/mobile-bottom-nav';
import type { AppLayoutProps } from '@/types';

export default function AppSidebarLayout({
    children,
    breadcrumbs = [],
}: AppLayoutProps) {
    const { flash } = usePage().props;
    const [paletteOpen, setPaletteOpen] = useState(false);

    useEffect(() => {
        if (flash?.success) {
            toast.success(flash.success);
        }
        if (flash?.warning) {
            toast.warning(flash.warning);
        }
        if (flash?.error) {
            toast.error(flash.error);
        }
    }, [flash?.success, flash?.warning, flash?.error]);

    return (
        <AppShell variant="sidebar">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-lg print:hidden"
            >
                Lewati ke konten utama
            </a>
            <AppSidebar />
            <AppContent
                variant="sidebar"
                id="main-content"
                className="min-w-0 overflow-x-clip pb-20 md:pb-0 print:m-0 print:min-h-0 print:rounded-none print:border-0 print:bg-white print:p-0 print:pb-0 print:shadow-none"
            >
                <AppSidebarHeader
                    breadcrumbs={breadcrumbs}
                    onOpenSearch={() => setPaletteOpen(true)}
                />
                {children}
            </AppContent>
            <MobileBottomNav />
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
        </AppShell>
    );
}
