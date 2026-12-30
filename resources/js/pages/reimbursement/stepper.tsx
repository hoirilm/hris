import { Ban, Check, Clock, X } from 'lucide-react';

type StepState = 'done' | 'current' | 'rejected' | 'cancelled' | 'upcoming';

type Step = {
    label: string;
    detail?: string | null;
    state: StepState;
};

export function ReimbursementStepper({
    status,
    managerName,
    expectedManagerName,
    financeName,
}: {
    status: string;
    managerName?: string | null;
    expectedManagerName?: string | null;
    financeName?: string | null;
}) {
    const steps: Step[] = (() => {
        if (status === 'cancelled') {
            return [
                { label: 'Diajukan', state: 'done' },
                { label: 'Dibatalkan', state: 'cancelled' },
            ];
        }

        const s1: Step = { label: 'Diajukan', state: 'done' };
        let s2: Step = {
            label: 'Atasan',
            detail: managerName ?? null,
            state: 'upcoming',
        };
        let s3: Step = {
            label: 'Finance',
            detail: financeName ?? null,
            state: 'upcoming',
        };
        let s4: Step = { label: 'Dibayar', state: 'upcoming' };

        switch (status) {
            case 'pending_manager':
                s2 = { ...s2, state: 'current' };
                break;
            case 'pending_finance':
                s2 = { ...s2, state: 'done' };
                s3 = { ...s3, state: 'current' };
                break;
            case 'approved':
                s2 = { ...s2, state: 'done' };
                s3 = { ...s3, state: 'done' };
                s4 = { ...s4, label: 'Siap Cair', state: 'current' };
                break;
            case 'paid':
                s2 = { ...s2, state: 'done' };
                s3 = { ...s3, state: 'done' };
                s4 = { ...s4, state: 'done' };
                break;
            case 'rejected':
                if (financeName) {
                    s2 = { ...s2, state: 'done' };
                    s3 = {
                        ...s3,
                        label: 'Ditolak Finance',
                        state: 'rejected',
                    };
                } else {
                    s2 = { ...s2, label: 'Ditolak Atasan', state: 'rejected' };
                }
                s4 = { label: 'Selesai', state: 'rejected' };
                break;
        }

        return [s1, s2, s3, s4];
    })();

    const dotClasses: Record<StepState, string> = {
        done: 'bg-emerald-500 text-white dark:bg-emerald-400 dark:text-slate-950',
        current:
            'bg-amber-500 text-white ring-4 ring-amber-500/20 dark:bg-amber-400 dark:text-slate-950',
        rejected: 'bg-rose-500 text-white dark:bg-rose-400 dark:text-slate-950',
        cancelled: 'bg-muted-foreground/50 text-white',
        upcoming: 'bg-muted text-muted-foreground border border-border',
    };

    const summaryText = (() => {
        if (status === 'cancelled') return null;

        const waitingManager = expectedManagerName
            ? `Atasan (${expectedManagerName})`
            : 'Atasan Langsung';

        switch (status) {
            case 'pending_manager':
                return `Menunggu persetujuan ${waitingManager}`;
            case 'pending_finance':
                return managerName
                    ? `Disetujui Atasan: ${managerName} · Menunggu Tim Finance`
                    : 'Menunggu persetujuan Tim Finance';
            case 'approved': {
                const parts: string[] = [];
                if (managerName) parts.push(`${managerName} (Atasan)`);
                if (financeName) parts.push(`${financeName} (Finance)`);
                return parts.length > 0
                    ? `Disetujui oleh: ${parts.join(' → ')} · Menunggu pencairan`
                    : 'Menunggu pencairan oleh Tim Finance';
            }
            case 'paid': {
                const parts: string[] = [];
                if (managerName) parts.push(`${managerName} (Atasan)`);
                if (financeName) parts.push(`${financeName} (Finance)`);
                return parts.length > 0
                    ? `Disetujui oleh: ${parts.join(' → ')}`
                    : null;
            }
            case 'rejected': {
                const actor = financeName
                    ? `${financeName} (Finance)`
                    : managerName
                      ? `${managerName} (Atasan)`
                      : null;
                return actor ? `Ditolak oleh: ${actor}` : null;
            }
            default:
                return null;
        }
    })();

    return (
        <div className="space-y-1 pt-1.5">
            <ol
                className="flex flex-wrap items-center gap-y-2"
                aria-label="Status persetujuan reimbursement"
            >
                {steps.map((step, idx) => (
                    <li
                        key={`${step.label}-${idx}`}
                        className="flex items-center"
                    >
                        <div className="flex items-center gap-1.5">
                            <span
                                className={`flex size-5 shrink-0 items-center justify-center rounded-full ${dotClasses[step.state]}`}
                            >
                                {step.state === 'done' && (
                                    <Check
                                        className="size-3"
                                        strokeWidth={2.5}
                                    />
                                )}
                                {step.state === 'current' && (
                                    <Clock className="size-3" />
                                )}
                                {step.state === 'rejected' && (
                                    <X className="size-3" strokeWidth={2.5} />
                                )}
                                {step.state === 'cancelled' && (
                                    <Ban className="size-2.5" />
                                )}
                            </span>
                            <span
                                className={`text-[11px] leading-tight whitespace-nowrap ${
                                    step.state === 'current'
                                        ? 'font-semibold text-amber-700 dark:text-amber-300'
                                        : step.state === 'done'
                                          ? 'font-medium text-foreground'
                                          : step.state === 'rejected'
                                            ? 'font-medium text-rose-600 dark:text-rose-300'
                                            : 'text-muted-foreground'
                                }`}
                                title={step.detail ?? undefined}
                            >
                                {step.label}
                            </span>
                        </div>
                        {idx < steps.length - 1 && (
                            <span
                                className={`mx-2 h-0.5 w-4 rounded-full sm:w-6 ${
                                    step.state === 'done'
                                        ? 'bg-emerald-500/70 dark:bg-emerald-400/70'
                                        : step.state === 'rejected'
                                          ? 'bg-rose-400/60'
                                          : 'bg-border'
                                }`}
                                aria-hidden="true"
                            />
                        )}
                    </li>
                ))}
            </ol>
            {summaryText && (
                <p
                    className={`text-[11px] leading-snug ${
                        status === 'rejected'
                            ? 'text-rose-600 dark:text-rose-300'
                            : 'text-muted-foreground'
                    }`}
                >
                    {summaryText}
                </p>
            )}
        </div>
    );
}
