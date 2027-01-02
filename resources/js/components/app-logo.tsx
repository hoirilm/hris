import { usePage } from '@inertiajs/react';

export default function AppLogo({ compact = false }: { compact?: boolean }) {
    const { name, companyName } = usePage().props;

    return (
        <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    className="size-4.5"
                >
                    <path
                        d="M7 5.5v13M16.5 5.5L9.5 12l7 6.5"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                </svg>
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
