import {
    AlertTriangle,
    Check,
    CheckSquare,
    Clock,
    Info,
    Paperclip,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { formatDateId, formatRupiah } from '@/lib/format';
import { ReimbursementStepper } from './stepper';
import {
    type ClaimRow,
    type PreviewTarget,
    statusLabel,
    statusVariant,
} from './types';

type Props = {
    pendingQueue: ClaimRow[];
    onOpenDecision: (claim: ClaimRow, decision: 'approve' | 'reject') => void;
    onOpenDetail: (claim: ClaimRow) => void;
    onPreviewReceipt: (target: PreviewTarget) => void;
    onBulkDecision: (
        publicIds: string[],
        decision: 'approve' | 'reject',
    ) => void;
};

export function ApprovalsPanel({
    pendingQueue,
    onOpenDecision,
    onOpenDetail,
    onPreviewReceipt,
    onBulkDecision,
}: Props) {
    const [selectedIds, setSelectedIds] = useState<string[]>([]);

    useEffect(() => {
        const valid = new Set(pendingQueue.map((c) => c.public_id));
        setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
    }, [pendingQueue]);

    const allSelected =
        pendingQueue.length > 0 && selectedIds.length === pendingQueue.length;

    const toggleAll = () => {
        setSelectedIds(allSelected ? [] : pendingQueue.map((c) => c.public_id));
    };

    const toggleOne = (id: string) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
    };

    return (
        <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <CardTitle className="text-base">
                        Antrian Verifikasi & Persetujuan
                    </CardTitle>
                    <CardDescription>
                        Periksa keaslian nota, duplikat, sisa plafon, serta
                        kesesuaian nominal sebelum menyetujui.
                    </CardDescription>
                </div>
                {pendingQueue.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                        <label className="flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs">
                            <Checkbox
                                checked={allSelected}
                                onCheckedChange={toggleAll}
                            />
                            Pilih semua ({pendingQueue.length})
                        </label>
                        {selectedIds.length > 0 && (
                            <>
                                <Button
                                    size="sm"
                                    onClick={() =>
                                        onBulkDecision(selectedIds, 'approve')
                                    }
                                >
                                    <Check className="size-3.5" />
                                    Setujui ({selectedIds.length})
                                </Button>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-destructive hover:text-destructive"
                                    onClick={() =>
                                        onBulkDecision(selectedIds, 'reject')
                                    }
                                >
                                    <X className="size-3.5" />
                                    Tolak ({selectedIds.length})
                                </Button>
                            </>
                        )}
                    </div>
                )}
            </CardHeader>
            <CardContent>
                {pendingQueue.length === 0 ? (
                    <EmptyState
                        icon={CheckSquare}
                        title="Antrian bersih"
                        description="Tidak ada klaim reimbursement yang menunggu persetujuan Anda."
                    />
                ) : (
                    <div className="divide-y divide-border/70">
                        {pendingQueue.map((c) => {
                            const checked = selectedIds.includes(c.public_id);
                            return (
                                <div
                                    key={c.public_id}
                                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between"
                                >
                                    <div className="flex items-start gap-3">
                                        <Checkbox
                                            className="mt-1"
                                            checked={checked}
                                            onCheckedChange={() =>
                                                toggleOne(c.public_id)
                                            }
                                            aria-label={`Pilih klaim ${c.merchant}`}
                                        />
                                        <div className="space-y-1.5 text-sm">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-semibold">
                                                    {c.employee?.full_name}
                                                </span>
                                                <Badge variant="outline">
                                                    {c.employee?.nip}
                                                </Badge>
                                                <Badge
                                                    variant={statusVariant(
                                                        c.status,
                                                    )}
                                                >
                                                    {statusLabel[c.status] ??
                                                        c.status}
                                                </Badge>
                                                <Badge variant="outline">
                                                    {c.category_name}
                                                </Badge>
                                                {c.is_taxable && (
                                                    <Badge variant="warning">
                                                        Kena PPh 21
                                                    </Badge>
                                                )}
                                                {c.duplicate_hint && (
                                                    <Badge variant="destructive">
                                                        <AlertTriangle className="size-3" />
                                                        Duplikat?
                                                    </Badge>
                                                )}
                                                {c.is_old_receipt && (
                                                    <Badge variant="warning">
                                                        <Clock className="size-3" />
                                                        Nota {c.age_days} hari
                                                    </Badge>
                                                )}
                                            </div>

                                            <div className="text-xs text-muted-foreground">
                                                <strong className="font-semibold text-foreground tabular-nums">
                                                    {formatRupiah(
                                                        c.effective_amount,
                                                    )}
                                                </strong>
                                                {c.approved_amount !== null &&
                                                    c.approved_amount <
                                                        c.amount && (
                                                        <span className="ml-1.5 tabular-nums line-through">
                                                            {formatRupiah(
                                                                c.amount,
                                                            )}
                                                        </span>
                                                    )}{' '}
                                                · {c.merchant} ·{' '}
                                                {formatDateId(
                                                    c.transaction_date,
                                                )}
                                            </div>

                                            <div className="text-xs text-muted-foreground">
                                                {c.description}
                                            </div>

                                            {c.duplicate_hint && (
                                                <div className="text-[11px] text-destructive">
                                                    Peringatan:{' '}
                                                    {c.duplicate_hint}
                                                </div>
                                            )}

                                            {c.quota_usage &&
                                                c.quota_usage.monthly_limit !==
                                                    null && (
                                                    <div className="text-[11px] text-muted-foreground tabular-nums">
                                                        Pemakaian plafon bulan
                                                        ini:{' '}
                                                        <span className="font-medium text-foreground">
                                                            {formatRupiah(
                                                                c.quota_usage
                                                                    .monthly_used,
                                                            )}
                                                        </span>{' '}
                                                        /{' '}
                                                        {formatRupiah(
                                                            c.quota_usage
                                                                .monthly_limit,
                                                        )}
                                                    </div>
                                                )}

                                            <div className="flex flex-wrap items-center gap-3 pt-0.5">
                                                {c.receipt_url &&
                                                    (c.receipt_inline_url ? (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                onPreviewReceipt(
                                                                    {
                                                                        title: `Bukti Struk — ${c.merchant}`,
                                                                        url: c.receipt_inline_url!,
                                                                        downloadUrl:
                                                                            c.receipt_url,
                                                                        mime: c.receipt_mime,
                                                                        name: c.receipt_name,
                                                                    },
                                                                )
                                                            }
                                                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                                        >
                                                            <Paperclip className="size-3.5" />
                                                            Cek Bukti Struk
                                                        </button>
                                                    ) : (
                                                        <a
                                                            href={c.receipt_url}
                                                            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                                        >
                                                            <Paperclip className="size-3.5" />
                                                            Unduh Struk
                                                        </a>
                                                    ))}
                                            </div>

                                            <div className="pt-1">
                                                <ReimbursementStepper
                                                    status={c.status}
                                                    managerName={
                                                        c.manager_approver_name
                                                    }
                                                    expectedManagerName={
                                                        c.expected_manager_name
                                                    }
                                                    financeName={
                                                        c.finance_approver_name
                                                    }
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex shrink-0 flex-wrap items-center gap-2 pl-7 sm:pl-0">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => onOpenDetail(c)}
                                        >
                                            <Info className="size-3.5" />
                                            Detail
                                        </Button>
                                        <Button
                                            size="sm"
                                            onClick={() =>
                                                onOpenDecision(c, 'approve')
                                            }
                                        >
                                            <Check className="size-3.5" />
                                            Setujui
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-destructive hover:text-destructive"
                                            onClick={() =>
                                                onOpenDecision(c, 'reject')
                                            }
                                        >
                                            <X className="size-3.5" />
                                            Tolak
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
