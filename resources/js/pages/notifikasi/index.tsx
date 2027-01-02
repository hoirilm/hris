import { Head, router } from '@inertiajs/react';
import {
    AlertTriangle,
    BarChart3,
    Bell,
    CheckCheck,
    CheckSquare,
    ChevronLeft,
    ChevronRight,
    ListChecks,
    Mail,
    MailOpen,
    Megaphone,
    Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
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

const typeFilters: Array<{ key: string; label: string }> = [
    { key: 'all', label: 'Semua Tipe' },
    { key: 'approval', label: 'Persetujuan' },
    { key: 'announcement', label: 'Pengumuman' },
    { key: 'task', label: 'Tugas' },
    { key: 'poll', label: 'Polling' },
    { key: 'onboarding', label: 'Onboarding' },
    { key: 'reprimand', label: 'SP & Teguran' },
    { key: 'system', label: 'Pengingat' },
];

type Props = {
    notifications: {
        data: SharedNotification[];
        current_page: number;
        last_page: number;
        links: Array<{ url: string | null; label: string; active: boolean }>;
    };
    filter: string;
    typeFilter: string;
    unreadCount: number;
    readCount: number;
};

let lastPopstateAt = 0;
let markedReadBeforeLeave = false;

if (typeof window !== 'undefined') {
    window.addEventListener('popstate', () => {
        lastPopstateAt = Date.now();
    });
}

export default function NotifikasiIndex({
    notifications,
    filter,
    typeFilter,
    unreadCount,
    readCount,
}: Props) {
    const [markingAll, setMarkingAll] = useState(false);
    const [clearOpen, setClearOpen] = useState(false);
    const [clearing, setClearing] = useState(false);

    useEffect(() => {
        const reloadFresh = () => {
            router.reload({
                only: [
                    'notifications',
                    'unreadCount',
                    'readCount',
                    'bellNotifications',
                ],
            });
        };

        if (markedReadBeforeLeave || Date.now() - lastPopstateAt < 1000) {
            markedReadBeforeLeave = false;
            lastPopstateAt = 0;
            reloadFresh();
        }

        const handlePageShow = (event: PageTransitionEvent) => {
            if (event.persisted) {
                reloadFresh();
            }
        };

        window.addEventListener('pageshow', handlePageShow);

        return () => {
            window.removeEventListener('pageshow', handlePageShow);
        };
    }, []);

    const navigate = (nextFilter: string, nextType: string) => {
        router.get(
            '/notifikasi',
            {
                ...(nextFilter !== 'all' ? { filter: nextFilter } : {}),
                ...(nextType !== 'all' ? { type: nextType } : {}),
            },
            { preserveState: true, replace: true },
        );
    };

    const handleOpen = (n: SharedNotification) => {
        if (!n.read_at) {
            markedReadBeforeLeave = true;
            router.post(`/notifikasi/${n.public_id}/baca`);
        } else {
            router.visit(n.link_url || '/perusahaan');
        }
    };

    const handleMarkAll = () => {
        setMarkingAll(true);
        router.post(
            '/notifikasi/baca-semua',
            {},
            {
                preserveScroll: true,
                onFinish: () => setMarkingAll(false),
            },
        );
    };

    const handleClearRead = () => {
        setClearing(true);
        router.delete('/notifikasi/bersihkan', {
            preserveScroll: true,
            onFinish: () => {
                setClearing(false);
                setClearOpen(false);
            },
        });
    };

    return (
        <>
            <Head title="Notifikasi" />
            <div className="flex flex-1 flex-col gap-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="space-y-1">
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
                            <Bell className="size-5 shrink-0 text-primary" />
                            Pusat Notifikasi
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Riwayat pengumuman, penugasan, polling, keputusan
                            pengajuan, dan pengingat otomatis.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant={filter === 'all' ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => navigate('all', typeFilter)}
                        >
                            Semua
                        </Button>
                        <Button
                            variant={
                                filter === 'unread' ? 'default' : 'outline'
                            }
                            size="sm"
                            onClick={() => navigate('unread', typeFilter)}
                        >
                            Belum Dibaca ({unreadCount})
                        </Button>
                        {unreadCount > 0 && (
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={markingAll}
                                onClick={handleMarkAll}
                            >
                                <CheckCheck className="size-4" />
                                Tandai Semua Dibaca
                            </Button>
                        )}
                        {readCount > 0 && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setClearOpen(true)}
                            >
                                <Trash2 className="size-4 text-muted-foreground" />
                                Bersihkan Terbaca
                            </Button>
                        )}
                    </div>
                </div>

                {/* Type Filter Strip (Underline tabs) */}
                <div className="flex gap-1 overflow-x-auto border-b border-border">
                    {typeFilters.map((tf) => {
                        const active = typeFilter === tf.key;
                        return (
                            <button
                                key={tf.key}
                                type="button"
                                onClick={() => navigate(filter, tf.key)}
                                className={cn(
                                    '-mb-px shrink-0 border-b-2 px-3 py-2 text-xs font-medium transition-colors',
                                    active
                                        ? 'border-primary text-foreground'
                                        : 'border-transparent text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {tf.label}
                            </button>
                        );
                    })}
                </div>

                {notifications.data.length === 0 ? (
                    <Card>
                        <CardContent className="p-0">
                            <EmptyState
                                icon={filter === 'unread' ? CheckCheck : Bell}
                                title={
                                    filter === 'unread'
                                        ? 'Semua notifikasi sudah dibaca'
                                        : 'Tidak ada notifikasi'
                                }
                                description={
                                    filter === 'unread'
                                        ? 'Kerja bagus — tidak ada pemberitahuan baru yang tertunda.'
                                        : 'Semua pemberitahuan untuk akun Anda akan tampil di sini.'
                                }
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
                                    <div
                                        key={n.public_id}
                                        className={cn(
                                            'flex items-start gap-3 p-4 transition-colors hover:bg-muted/40',
                                            isUnread && 'bg-primary/5',
                                        )}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => handleOpen(n)}
                                            className="flex min-w-0 flex-1 items-start gap-3 text-left"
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
                                                        <Badge variant="info">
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
                                                    {formatDateTimeId(
                                                        n.created_at,
                                                    )}
                                                </p>
                                            </div>
                                        </button>
                                        <div className="flex shrink-0 items-center gap-1">
                                            {isUnread ? (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    title="Tandai sudah dibaca"
                                                    aria-label="Tandai sudah dibaca"
                                                    onClick={() =>
                                                        router.post(
                                                            `/notifikasi/${n.public_id}/baca`,
                                                            { stay: true },
                                                            {
                                                                preserveScroll: true,
                                                            },
                                                        )
                                                    }
                                                >
                                                    <MailOpen className="size-4 text-muted-foreground hover:text-primary" />
                                                </Button>
                                            ) : (
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="icon"
                                                    title="Tandai belum dibaca"
                                                    aria-label="Tandai belum dibaca"
                                                    onClick={() =>
                                                        router.post(
                                                            `/notifikasi/${n.public_id}/belum-baca`,
                                                            {},
                                                            {
                                                                preserveScroll: true,
                                                            },
                                                        )
                                                    }
                                                >
                                                    <Mail className="size-4 text-muted-foreground hover:text-foreground" />
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </Card>
                )}

                {notifications.last_page > 1 && (
                    <div className="flex items-center justify-end gap-1">
                        {(() => {
                            const prevUrl = notifications.links[0]?.url ?? null;
                            const nextUrl =
                                notifications.links[
                                    notifications.links.length - 1
                                ]?.url ?? null;
                            const pageLinks = notifications.links.slice(1, -1);
                            return (
                                <>
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="outline"
                                        className="size-8"
                                        aria-label="Halaman sebelumnya"
                                        disabled={!prevUrl}
                                        onClick={() =>
                                            prevUrl && router.visit(prevUrl)
                                        }
                                    >
                                        <ChevronLeft className="size-4" />
                                    </Button>
                                    {pageLinks.map((link, idx) => (
                                        <Button
                                            key={`${link.label}-${idx}`}
                                            type="button"
                                            size="sm"
                                            variant={
                                                link.active
                                                    ? 'default'
                                                    : 'outline'
                                            }
                                            className="h-8 min-w-8 px-2 tabular-nums"
                                            disabled={!link.url}
                                            onClick={() =>
                                                link.url &&
                                                router.visit(link.url)
                                            }
                                        >
                                            {link.label}
                                        </Button>
                                    ))}
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="outline"
                                        className="size-8"
                                        aria-label="Halaman berikutnya"
                                        disabled={!nextUrl}
                                        onClick={() =>
                                            nextUrl && router.visit(nextUrl)
                                        }
                                    >
                                        <ChevronRight className="size-4" />
                                    </Button>
                                </>
                            );
                        })()}
                    </div>
                )}

                <ConfirmDialog
                    open={clearOpen}
                    onOpenChange={setClearOpen}
                    title="Bersihkan Notifikasi Terbaca?"
                    description={`Sebanyak ${readCount} notifikasi yang sudah dibaca akan dihapus permanen dari inbox Anda.`}
                    confirmLabel="Ya, Bersihkan"
                    loading={clearing}
                    onConfirm={handleClearRead}
                />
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
