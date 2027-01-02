import type { LoanRow, LoanStats } from './loan-management-panel';
import type { PayrollReportData } from './payroll-report-panel';

export type PayslipRow = {
    public_id: string;
    period_key: string;
    run_type: string;
    label: string;
    pay_date: string;
    total_earnings: number;
    total_deductions: number;
    take_home_pay: number;
    status: string;
};

export type RunSummary = {
    public_id: string;
    period_key: string;
    run_type: string;
    label: string;
    cutoff_start_date: string | null;
    cutoff_end_date: string | null;
    pay_date: string;
    status: string;
    is_tax_reconcile: boolean;
    items_count: number;
    total_thp: number;
    total_company_cost: number;
    total_pph21: number;
};

export type AutoLine = {
    id: number;
    line_type: 'earning' | 'deduction' | 'benefit';
    label: string;
    amount: number;
};

export type ManualLine = {
    id: number;
    line_type: 'earning' | 'deduction';
    label: string;
    amount: number;
    is_taxable: boolean;
};

export type RunItemRow = {
    public_id: string;
    nip: string;
    full_name: string;
    branch_code: string;
    ptkp_snapshot: string;
    tax_method_snapshot?: 'gross' | 'gross_up' | 'nett' | string;
    ter_category: string | null;
    ter_rate: number | null;
    present_days: number;
    late_minutes: number;
    total_earnings: number;
    bpjs_employee: number;
    pph21_amount: number;
    total_deductions: number;
    take_home_pay: number;
    total_company_cost: number;
    auto_lines: AutoLine[];
    manual_lines: ManualLine[];
};

export type SelectedRunDetail = {
    public_id: string;
    period_key: string;
    run_type: string;
    label: string;
    cutoff_start_date: string | null;
    cutoff_end_date: string | null;
    pay_date: string;
    status: string;
    is_tax_reconcile: boolean;
    creator_name: string | null;
    submitted_by_name: string | null;
    submitted_at: string | null;
    approved_by_name: string | null;
    approved_at: string | null;
    paid_at: string | null;
    payment_reference: string | null;
    payment_notes: string | null;
    rejection_reason: string | null;
};

export type PreflightCheck = {
    severity: 'error' | 'warning';
    code: string;
    message: string;
    employees: string[];
};

export type VarianceSwing = {
    name: string;
    nip: string;
    prev_thp: number;
    curr_thp: number;
    diff: number;
    pct: number;
};

export type VarianceComparison = {
    prev_label: string;
    prev_period_key: string;
    prev_thp: number;
    thp_diff: number;
    thp_diff_pct: number | null;
    prev_cost: number;
    cost_diff: number;
    cost_diff_pct: number | null;
    new_employees: string[];
    removed_employees: string[];
    swings: VarianceSwing[];
};

export type BranchOption = {
    id: number;
    code: string;
    name: string;
};

export type PayrollSettingData = {
    id?: number;
    branch_id?: number | null;
    has_branch_override?: boolean;
    payday_day: number;
    attendance_cutoff_day: number;
    prorate_divisor: number;
    late_penalty_mode: string;
    rate_per_minute: number;
    flat_per_day: number;
    absent_deduction_mode: string;
    absent_fixed_amount: number;
    jkk_rate: number;
    overtime_hourly_divisor: number;
    max_loan_ratio_pct: number;
    default_bank_format: string;
    payroll_approver_mode: string;
    prevent_self_approval: boolean;
};

export type StatutorySummaryRow = {
    id: number;
    rate_type: string;
    effective_from: string;
    effective_to: string | null;
    reference_doc: string | null;
    wage_cap: number | null;
    company_rate: number | null;
    employee_rate: number | null;
    brackets_count: number | null;
    brackets?: Array<Record<string, number | null>> | null;
    complete: boolean;
};

export type PayrollPageProps = {
    activeTab: string;
    hasEmployeeProfile: boolean;
    canFinance: boolean;
    canApprovePayroll: boolean;
    isSuperAdmin: boolean;
    defaultPeriod: string;
    currentYear: number;
    defaultCutoff: { start: string; end: string };
    attendanceCutoffDay: number;
    pendingRunsReviewCount?: number;
    pendingLoansCount?: number;
    myPayslips: PayslipRow[];
    myLoans: LoanRow[];
    runs: RunSummary[];
    selectedRun: SelectedRunDetail | null;
    selectedRunItems: RunItemRow[];
    preflightChecks: PreflightCheck[];
    varianceComparison: VarianceComparison | null;
    allLoans: LoanRow[];
    loanStats: LoanStats | null;
    report: PayrollReportData | null;
    defaultBankFormat: string;
    maxLoanRatioPct: number;
    branches: BranchOption[];
    branchSettingOverrides: Record<string, { id: number; branch_id: number }>;
    settingBranchId: number | null;
    setting: PayrollSettingData | null;
    statutorySummary: StatutorySummaryRow[];
};

export const runStatusLabel: Record<string, string> = {
    draft: 'Draft',
    review: 'Menunggu Approval',
    finalized: 'Terkunci (Final)',
    paid: 'Dibayar',
};

export const runStatusVariant = (
    status: string,
): 'success' | 'info' | 'warning' | 'outline' => {
    switch (status) {
        case 'paid':
            return 'success';
        case 'finalized':
            return 'info';
        case 'review':
            return 'warning';
        default:
            return 'outline';
    }
};

export const bankTemplates = [
    { key: 'generic', label: 'CSV Standar (Ringkasan)' },
    { key: 'bca', label: 'KlikBCA Bisnis (Payroll)' },
    { key: 'mandiri', label: 'Mandiri MCM / Kopra' },
    { key: 'bni', label: 'BNI Direct (Mass Payment)' },
    { key: 'bri', label: 'BRI CMS / Qlola' },
];

export const statutoryReports = [
    { key: 'coretax', label: 'PPh 21 (Coretax / e-Bupot 21)' },
    { key: 'bpjs_tk', label: 'BPJS Ketenagakerjaan (SIPP)' },
    { key: 'bpjs_kes', label: 'BPJS Kesehatan (Edabu)' },
];

export const rateTypeLabel: Record<string, string> = {
    bpjs_kes_cap: 'Plafon Upah BPJS Kesehatan',
    bpjs_jht: 'Tarif BPJS JHT',
    bpjs_jp_cap: 'Plafon Upah BPJS JP',
    bpjs_jkm: 'Tarif BPJS JKM',
    pph21_ter_a: 'PPh 21 TER — Kategori A',
    pph21_ter_b: 'PPh 21 TER — Kategori B',
    pph21_ter_c: 'PPh 21 TER — Kategori C',
    pph21_art17: 'PPh 21 Progresif Pasal 17',
};
