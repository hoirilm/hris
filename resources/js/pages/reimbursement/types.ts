export type Category = {
    id: number;
    code: string;
    name: string;
    monthly_limit: number | null;
    annual_limit: number | null;
    requires_receipt: boolean;
    is_taxable: boolean;
    is_active: boolean;
};

export type UsageRow = {
    category_id: number;
    code: string;
    name: string;
    requires_receipt: boolean;
    is_taxable: boolean;
    monthly_used: number;
    monthly_limit: number | null;
    annual_used: number;
    annual_limit: number | null;
};

export type ClaimRow = {
    public_id: string;
    category_name: string | null;
    category_code: string | null;
    is_taxable: boolean;
    transaction_date: string;
    merchant: string;
    amount: number;
    approved_amount: number | null;
    effective_amount: number;
    description: string;
    status: string;
    payout_method: 'separate' | 'payroll';
    linked_payroll_run: string | null;
    receipt_name: string | null;
    receipt_mime: string | null;
    receipt_url: string | null;
    receipt_inline_url: string | null;
    payment_reference: string | null;
    payment_note: string | null;
    paid_by_name: string | null;
    payment_proof_name: string | null;
    payment_proof_mime: string | null;
    payment_proof_url: string | null;
    payment_proof_inline_url: string | null;
    manager_approver_name: string | null;
    expected_manager_name: string | null;
    finance_approver_name: string | null;
    decision_note: string | null;
    paid_at: string | null;
    duplicate_hint: string | null;
    age_days: number;
    is_old_receipt: boolean;
    quota_usage: {
        monthly_used: number;
        monthly_limit: number | null;
        annual_used: number;
        annual_limit: number | null;
    } | null;
    employee?: {
        public_id: string;
        nip: string;
        full_name: string;
        branch_code: string | null;
        branch_name: string | null;
        bank_name?: string | null;
        bank_account_holder?: string | null;
        bank_account_masked?: string | null;
    };
};

export type Paginated<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
    per_page: number;
    from: number | null;
    to: number | null;
};

export type FinanceStats = {
    awaiting_payout: number;
    awaiting_amount: number;
    awaiting_separate_count: number;
    awaiting_payroll_count: number;
    pending_approval_count: number;
    pending_approval_amount: number;
    paid_month_count: number;
    paid_month_amount: number;
    paid_year_count: number;
    paid_year_amount: number;
};

export type MyFilters = {
    search: string;
    status: string;
};

export type FinanceFilters = {
    status: string;
    search: string;
    category_id: string;
    payout_method: string;
    month: string;
};

export type PreviewTarget = {
    title: string;
    url: string;
    downloadUrl: string | null;
    mime: string | null;
    name: string | null;
};

export type MonthOption = {
    value: string;
    label: string;
};

export type ReimbursementPageProps = {
    activeTab: string;
    today: string;
    hasEmployeeProfile: boolean;
    canApprove: boolean;
    isFinance: boolean;
    categories: Category[];
    myUsage: UsageRow[];
    myClaims: Paginated<ClaimRow>;
    myFilters: MyFilters;
    pendingQueue: ClaimRow[];
    pendingApprovalCount?: number;
    financeRecords: Paginated<ClaimRow>;
    financeStats: FinanceStats;
    financeFilters: FinanceFilters;
    availableMonths: MonthOption[];
};

export const statusLabel: Record<string, string> = {
    pending_manager: 'Menunggu Atasan',
    pending_finance: 'Menunggu Finance',
    approved: 'Siap Cair',
    paid: 'Sudah Dibayar',
    rejected: 'Ditolak',
    cancelled: 'Dibatalkan',
};

export const statusVariant = (
    status: string,
): 'success' | 'warning' | 'info' | 'destructive' | 'outline' => {
    switch (status) {
        case 'paid':
            return 'success';
        case 'approved':
            return 'info';
        case 'pending_manager':
        case 'pending_finance':
            return 'warning';
        case 'rejected':
            return 'destructive';
        default:
            return 'outline';
    }
};
