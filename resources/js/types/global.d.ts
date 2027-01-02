import type { Auth, FlashMessages } from '@/types/auth';
import type { NavBadges } from '@/types/navigation';

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

export type SharedNotification = {
    public_id: string;
    type:
        | 'announcement'
        | 'task'
        | 'reprimand'
        | 'onboarding'
        | 'poll'
        | 'approval'
        | 'system';
    title: string;
    body: string | null;
    link_url: string | null;
    read_at: string | null;
    created_at: string | null;
};

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            companyName: string;
            auth: Auth;
            flash: FlashMessages;
            navBadges?: NavBadges;
            bellNotifications?: {
                unread_count: number;
                items: SharedNotification[];
            };
            sidebarOpen: boolean;
            [key: string]: unknown;
        };
    }
}
