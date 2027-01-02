import { Head, router } from '@inertiajs/react';
import { Banknote, CheckSquare, Receipt, Tag } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { GroupedTabBar, type TabGroup } from '@/components/grouped-tab-bar';
import { ApprovalsPanel } from './approvals-panel';
import { CategoriesPanel } from './categories-panel';
import {
    BulkDecisionDialog,
    BulkPayDialog,
    CategoryDialog,
    ClaimDetailDialog,
    DecisionDialog,
    PayDialog,
    ReceiptPreviewDialog,
} from './dialogs';
import { DisbursementPanel } from './disbursement-panel';
import { MyClaimsPanel } from './my-claims-panel';
import {
    type Category,
    type ClaimRow,
    type PreviewTarget,
    type ReimbursementPageProps,
} from './types';

export default function ReimbursementIndex(props: ReimbursementPageProps) {
    const activeCategories = props.categories.filter((c) => c.is_active);
    const [receiptPreview, setReceiptPreview] = useState<PreviewTarget | null>(
        null,
    );
    const [detailClaim, setDetailClaim] = useState<ClaimRow | null>(null);
    const [cancelTarget, setCancelTarget] = useState<string | null>(null);
    const [cancelling, setCancelling] = useState(false);

    const [decisionTarget, setDecisionTarget] = useState<{
        claim: ClaimRow;
        decision: 'approve' | 'reject';
    } | null>(null);
    const [bulkDecisionTarget, setBulkDecisionTarget] = useState<{
        publicIds: string[];
        decision: 'approve' | 'reject';
    } | null>(null);

    const [payTarget, setPayTarget] = useState<ClaimRow | null>(null);
    const [bulkPayIds, setBulkPayIds] = useState<string[] | null>(null);

    const [catDialogOpen, setCatDialogOpen] = useState(false);
    const [editingCat, setEditingCat] = useState<Category | null>(null);

    const managementItems = [
        ...(props.canApprove
            ? [
                  {
                      id: 'persetujuan',
                      label: 'Persetujuan',
                      icon: CheckSquare,
                      badge:
                          props.pendingApprovalCount ??
                          props.pendingQueue.length,
                  },
              ]
            : []),
        ...(props.isFinance
            ? [
                  {
                      id: 'pencairan',
                      label: 'Pencairan & Laporan',
                      icon: Banknote,
                      badge: props.financeStats.awaiting_payout,
                  },
                  {
                      id: 'kategori',
                      label: 'Kategori & Plafon',
                      icon: Tag,
                  },
              ]
            : []),
    ];

    const tabGroups: TabGroup[] = [
        {
            id: 'personal',
            label: 'Saya',
            tone: 'personal',
            items: [{ id: 'klaim', label: 'Klaim Saya', icon: Receipt }],
        },
        ...(managementItems.length > 0
            ? [
                  {
                      id: 'management',
                      label: props.isFinance ? 'Tim & Finance' : 'Tim',
                      tone: 'management' as const,
                      items: managementItems,
                  },
              ]
            : []),
    ];

    const switchTab = (tabId: string) => {
        router.get(
            '/reimbursement',
            { tab: tabId },
            { preserveState: false, preserveScroll: true },
        );
    };

    const confirmCancel = () => {
        if (!cancelTarget) {
            return;
        }
        setCancelling(true);
        router.post(
            `/reimbursement/${cancelTarget}/batal`,
            {},
            {
                preserveScroll: true,
                onFinish: () => {
                    setCancelling(false);
                    setCancelTarget(null);
                },
            },
        );
    };

    return (
        <>
            <Head title="Reimbursement" />
            <div className="space-y-6">
                <div className="space-y-1">
                    <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
                        <Receipt className="size-5 shrink-0 text-primary" />
                        Reimbursement
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Klaim biaya medis, transportasi, dan operasional dengan
                        plafon otomatis & bukti struk terproteksi.
                    </p>
                </div>

                <GroupedTabBar
                    groups={tabGroups}
                    activeTab={props.activeTab}
                    onSelect={switchTab}
                    ariaLabel="Bagian reimbursement"
                />

                {props.activeTab === 'klaim' &&
                    (!props.hasEmployeeProfile ? (
                        <EmptyState
                            icon={Receipt}
                            title="Belum terhubung dengan profil karyawan"
                            description="Akun administrator ini tidak memiliki profil karyawan sehingga tidak dapat mengajukan klaim pribadi."
                        />
                    ) : (
                        <MyClaimsPanel
                            today={props.today}
                            activeCategories={activeCategories}
                            myUsage={props.myUsage}
                            myClaims={props.myClaims}
                            myFilters={props.myFilters}
                            onPreviewReceipt={setReceiptPreview}
                            onCancelClaim={setCancelTarget}
                        />
                    ))}

                {props.activeTab === 'persetujuan' && props.canApprove && (
                    <ApprovalsPanel
                        pendingQueue={props.pendingQueue}
                        onOpenDecision={(claim, decision) =>
                            setDecisionTarget({ claim, decision })
                        }
                        onOpenDetail={setDetailClaim}
                        onPreviewReceipt={setReceiptPreview}
                        onBulkDecision={(publicIds, decision) =>
                            setBulkDecisionTarget({ publicIds, decision })
                        }
                    />
                )}

                {props.activeTab === 'pencairan' && props.isFinance && (
                    <DisbursementPanel
                        categories={props.categories}
                        availableMonths={props.availableMonths}
                        financeRecords={props.financeRecords}
                        financeStats={props.financeStats}
                        financeFilters={props.financeFilters}
                        onOpenDetail={setDetailClaim}
                        onOpenPay={setPayTarget}
                        onOpenBulkPay={setBulkPayIds}
                    />
                )}

                {props.activeTab === 'kategori' && props.isFinance && (
                    <CategoriesPanel
                        categories={props.categories}
                        onAdd={() => {
                            setEditingCat(null);
                            setCatDialogOpen(true);
                        }}
                        onEdit={(cat) => {
                            setEditingCat(cat);
                            setCatDialogOpen(true);
                        }}
                    />
                )}

                <DecisionDialog
                    target={decisionTarget}
                    isFinance={props.isFinance}
                    onClose={() => setDecisionTarget(null)}
                />

                <BulkDecisionDialog
                    target={bulkDecisionTarget}
                    isFinance={props.isFinance}
                    onClose={() => setBulkDecisionTarget(null)}
                />

                <PayDialog
                    claim={payTarget}
                    today={props.today}
                    onClose={() => setPayTarget(null)}
                />

                <BulkPayDialog
                    publicIds={bulkPayIds}
                    today={props.today}
                    onClose={() => setBulkPayIds(null)}
                />

                <CategoryDialog
                    open={catDialogOpen}
                    editingCat={editingCat}
                    onClose={() => setCatDialogOpen(false)}
                />

                <ClaimDetailDialog
                    claim={detailClaim}
                    onClose={() => setDetailClaim(null)}
                    onPreviewReceipt={setReceiptPreview}
                />

                <ReceiptPreviewDialog
                    preview={receiptPreview}
                    onClose={() => setReceiptPreview(null)}
                />

                <ConfirmDialog
                    open={cancelTarget !== null}
                    onOpenChange={(o) => !o && setCancelTarget(null)}
                    title="Batalkan Klaim Reimbursement?"
                    description="Klaim yang dibatalkan tidak akan diproses lagi dan kuota plafon akan otomatis kembali."
                    confirmLabel="Ya, Batalkan"
                    loading={cancelling}
                    onConfirm={confirmCancel}
                />
            </div>
        </>
    );
}

ReimbursementIndex.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Reimbursement', href: '/reimbursement' },
    ],
};
