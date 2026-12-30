import type { Auth, FlashMessages } from '@/types/auth';
import type { NavBadges } from '@/types/navigation';

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            companyName: string;
            auth: Auth;
            flash: FlashMessages;
            navBadges?: NavBadges;
            sidebarOpen: boolean;
            [key: string]: unknown;
        };
    }
}
