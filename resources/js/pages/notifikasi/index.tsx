import { Head, router } from '@inertiajs/react';
import {
    AlertTriangle,
    BarChart3,
    Bell,
    CheckCheck,
    CheckSquare,
    ListChecks,
    Megaphone,
} from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTimeId } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { SharedNotification } from '@/types/global';

const typeIcon: Record<SharedNotification['type'], typeof Bell> = {
    announcement: Megaphone,
    task: CheckSquare,
    reprimand: AlertTriangle,
    onboarding: ListChecks,
    poll: BarChart3,
    approval: Bell,
    system: Bell,
};

type Props = {
    notifications: {
        data: SharedNotification[];
        current_page: number;
        last_page: number;
        links: Array<{ url: string | null; label: string; active: boolean }>;
    };
    filter: string;
    unreadCount: number;
};

export default function NotifikasiIndex({
    notifications,
    filter,
    unreadCount,
}: Props) {
    return (
        <>
            <Head title="Notifikasi" />
            <div className="flex flex-1 flex-col gap-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="space-y-1">
                        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                            Pusat Notifikasi
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Riwayat pengumuman, penugasan, polling, dan
                            pemberitahuan penting lainnya.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            variant={filter === 'all' ? 'default' : 'outline'}
                            size="sm"
                            onClick={() =>
                                router.get('/notifikasi', { filter: 'all' })
                            }
                        >
                            Semua
                        </Button>
                        <Button
                            variant={
                                filter === 'unread' ? 'default' : 'outline'
                            }
                            size="sm"
                            onClick={() =>
                                router.get('/notifikasi', { filter: 'unread' })
                            }
                        >
                            Belum Dibaca ({unreadCount})
                        </Button>
                        {unreadCount > 0 && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    router.post('/notifikasi/baca-semua')
                                }
                            >
                                <CheckCheck className="size-4" />
                                Tandai Semua Dibaca
                            </Button>
                        )}
                    </div>
                </div>

                {notifications.data.length === 0 ? (
                    <Card>
                        <CardContent className="p-0">
                            <EmptyState
                                icon={Bell}
                                title="Tidak ada notifikasi"
                                description="Semua pemberitahuan terbaru untuk akun Anda akan tampil di sini."
                            />
                        </CardContent>
                    </Card>
                ) : (
                    <Card className="overflow-hidden py-0">
                        <div className="divide-y divide-border">
                            {notifications.data.map((n) => {
                                const Icon = typeIcon[n.type] ?? Bell;
                                const isUnread = !n.read_at;
                                return (
                                    <button
                                        key={n.public_id}
                                        type="button"
                                        onClick={() =>
                                            router.post(
                                                `/notifikasi/${n.public_id}/baca`,
                                            )
                                        }
                                        className={cn(
                                            'flex w-full items-start gap-3 p-4 text-left transition-colors hover:bg-muted/40',
                                            isUnread && 'bg-primary/5',
                                        )}
                                    >
                                        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-primary">
                                            <Icon className="size-4" />
                                        </span>
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-sm font-medium text-foreground">
                                                    {n.title}
                                                </span>
                                                {isUnread && (
                                                    <Badge variant="warning">
                                                        Baru
                                                    </Badge>
                                                )}
                                            </div>
                                            {n.body && (
                                                <p className="text-xs text-muted-foreground">
                                                    {n.body}
                                                </p>
                                            )}
                                            <p className="text-[11px] text-muted-foreground tabular-nums">
                                                {formatDateTimeId(n.created_at)}
                                            </p>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </Card>
                )}

                {notifications.last_page > 1 && (
                    <div className="flex justify-end gap-1.5">
                        {notifications.links.map((link, idx) => (
                            <Button
                                key={idx}
                                size="sm"
                                variant={link.active ? 'default' : 'outline'}
                                disabled={!link.url}
                                onClick={() =>
                                    link.url && router.visit(link.url)
                                }
                            >
                                <span
                                    dangerouslySetInnerHTML={{
                                        __html: link.label,
                                    }}
                                />
                            </Button>
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}

NotifikasiIndex.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Notifikasi', href: '/notifikasi' },
    ],
};
