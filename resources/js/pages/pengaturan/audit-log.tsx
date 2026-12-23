import { Head, router } from '@inertiajs/react';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatDateTimeId } from '@/lib/format';

type LogRow = {
    id: number;
    action: string;
    entity_type: string | null;
    entity_id: number | null;
    actor_name: string;
    actor_email: string | null;
    old_values: Record<string, unknown> | null;
    new_values: Record<string, unknown> | null;
    reason: string | null;
    ip_address: string | null;
    created_at: string | null;
};

type Props = {
    logs: {
        data: LogRow[];
        last_page: number;
        links: Array<{ url: string | null; label: string; active: boolean }>;
    };
    filters: { action: string };
};

export default function AuditLogPage({ logs, filters }: Props) {
    const [action, setAction] = useState(filters.action);

    return (
        <>
            <Head title="Audit Log" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                            <ShieldCheck className="size-5" />
                            Audit Log (Append-Only)
                        </h1>
                        <p className="text-sm text-muted-foreground">Jejak keamanan sistem yang tidak dapat diubah atau dihapus. Nilai sensitif otomatis disamarkan.</p>
                    </div>
                    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); router.get('/pengaturan/audit-log', action ? { action } : {}, { preserveState: true }); }}>
                        <Input value={action} onChange={(e) => setAction(e.target.value)} placeholder="Filter aksi (mis. employee.)" className="w-56" />
                        <Button type="submit" variant="outline" size="sm">Filter</Button>
                    </form>
                </div>

                <Card className="overflow-hidden">
                    <CardContent className="p-0">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-3">Waktu</th>
                                        <th className="px-4 py-3">Aksi</th>
                                        <th className="px-4 py-3">Pelaku</th>
                                        <th className="px-4 py-3">Entitas</th>
                                        <th className="px-4 py-3">Perubahan (Redacted)</th>
                                        <th className="px-4 py-3">IP</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {logs.data.length === 0 ? (
                                        <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">Belum ada catatan audit.</td></tr>
                                    ) : logs.data.map((log) => (
                                        <tr key={log.id} className="align-top">
                                            <td className="px-4 py-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">{formatDateTimeId(log.created_at)}</td>
                                            <td className="px-4 py-3"><Badge variant="outline" className="font-mono text-xs">{log.action}</Badge></td>
                                            <td className="px-4 py-3">
                                                <div className="font-medium">{log.actor_name}</div>
                                                {log.actor_email && <div className="text-xs text-muted-foreground">{log.actor_email}</div>}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-muted-foreground">{log.entity_type ?? '-'}{log.entity_id ? ` #${log.entity_id}` : ''}</td>
                                            <td className="max-w-xs px-4 py-3">
                                                <pre className="overflow-x-auto rounded bg-muted/50 p-1.5 font-mono text-[11px]">{JSON.stringify(log.new_values ?? {}, null, 0)}</pre>
                                            </td>
                                            <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{log.ip_address ?? '-'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>

                {logs.last_page > 1 && (
                    <div className="flex justify-end gap-1.5">
                        {logs.links.map((l, i) => (
                            <Button key={i} size="sm" variant={l.active ? 'default' : 'outline'} disabled={!l.url} onClick={() => l.url && router.visit(l.url)}>
                                <span dangerouslySetInnerHTML={{ __html: l.label }} />
                            </Button>
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}

AuditLogPage.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Audit Log', href: '/pengaturan/audit-log' },
    ],
};
