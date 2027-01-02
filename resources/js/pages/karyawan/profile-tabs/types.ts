export type EmployeeDetail = {
    public_id: string;
    nip: string;
    fingerprint_pin: string | null;
    full_name: string;
    work_email: string;
    avatar_url: string | null;
    phone: string | null;
    gender: string | null;
    birth_date: string | null;
    marital_status: string | null;
    address: string | null;
    nik_masked: string | null;
    npwp_masked: string | null;
    npwp_type: string | null;
    bank_name: string | null;
    bank_branch: string | null;
    bank_account_holder: string | null;
    bank_account_masked: string | null;
    employment_status: string | null;
    work_mode: string;
    join_date: string | null;
    contract_end_date: string | null;
    resign_date: string | null;
    ptkp_status: string | null;
    tax_method?: string | null;
    bpjs_kes_active: boolean | null;
    bpjs_kes_number: string | null;
    bpjs_kes_faskes: string | null;
    bpjs_kes_family_count: number | null;
    bpjs_tk_active: boolean | null;
    bpjs_tk_number: string | null;
    bpjs_tk_npp: string | null;
    bpjs_tk_jht_active: boolean | null;
    bpjs_tk_jp_active: boolean | null;
    bpjs_tk_jkk_active: boolean | null;
    bpjs_tk_jkm_active: boolean | null;
    is_active: boolean;
    branch: {
        code: string;
        name: string;
        city: string | null;
        timezone: string;
    } | null;
    department: { name: string } | null;
    job_position: { name: string; level_name: string } | null;
    manager: { public_id: string; full_name: string; nip: string } | null;
    today_status?: 'hadir' | 'wfa' | 'cuti' | null;
    tenure_label?: string | null;
};

export type SubordinateSummary = {
    public_id: string;
    full_name: string;
    nip: string;
    avatar_url: string | null;
    job_position: string | null;
    department: string | null;
    work_mode: string;
};

export type FamilyMemberRow = {
    id: number;
    full_name: string;
    relationship: string;
    birth_date: string | null;
    nik_masked: string | null;
    phone: string | null;
    is_emergency_contact: boolean;
    is_bpjs_dependent: boolean;
    notes: string | null;
};

export type EducationRow = {
    id: number;
    degree: string;
    institution: string;
    major: string | null;
    start_year: number | null;
    end_year: number | null;
    gpa: string | null;
    notes: string | null;
};

export type AssetRow = {
    id: number;
    asset_name: string;
    category: string;
    asset_code: string | null;
    assigned_date: string;
    returned_date: string | null;
    condition: string;
    status: string;
    notes: string | null;
};

export type CompensationRow = {
    id: number;
    effective_from: string | null;
    effective_to: string | null;
    base_salary: number;
    fixed_allowance: number;
    daily_meal_allowance: number;
    daily_transport_allow: number;
    notes: string | null;
};

export type DocumentRow = {
    id: number;
    doc_type: string;
    title: string;
    expires_at: string | null;
    file_name: string | null;
    size_bytes: number | null;
    download_url: string | null;
};

export type TimeManagementData = {
    month_label: string;
    year: number;
    summary: {
        present_days: number;
        late_days: number;
        late_minutes: number;
        absent_days: number;
        approved_overtime_minutes: number;
        total_leave_remaining: number;
    };
    attendance_records: Array<{
        id: number;
        work_date: string;
        work_mode: string;
        status: string;
        clock_in_at: string | null;
        clock_out_at: string | null;
        late_minutes: number;
        work_minutes: number;
        needs_review: boolean;
        notes: string | null;
    }>;
    overtime_requests: Array<{
        id: number;
        work_date: string;
        start_time: string;
        end_time: string;
        duration_minutes: number;
        approved_minutes: number | null;
        effective_minutes: number;
        reason: string;
        status: string;
        approver_name: string | null;
    }>;
    leave_balances: Array<{
        id: number;
        leave_type_name: string;
        quota_days: number;
        carry_over: number;
        used_days: number;
        remaining_days: number;
    }>;
    leave_requests: Array<{
        id: number;
        leave_type_name: string;
        start_date: string;
        end_date: string;
        days_count: number;
        reason: string;
        status: string;
        approver_name: string | null;
    }>;
};

export type FinanceSummaryData = {
    summary: {
        active_loan_count: number;
        active_loan_remaining: number;
        paid_off_loan_count: number;
        paid_off_loan_amount: number;
        pending_reimb_count: number;
        paid_reimb_amount: number;
    };
    loans: Array<{
        id: number;
        loan_type: string;
        principal_amount: number;
        remaining_amount: number;
        tenor_months: number;
        installment_amount: number;
        start_period: string;
        reason: string;
        status: string;
        approver_name: string | null;
        paid_installments_count: number;
        created_at: string | null;
    }>;
    reimbursements: Array<{
        public_id: string;
        category_name: string;
        transaction_date: string;
        merchant: string;
        amount: number;
        approved_amount: number | null;
        effective_amount: number;
        payout_method: string;
        status: string;
        approver_name: string | null;
        paid_at: string | null;
    }>;
};

export type EmployeeAbilities = {
    edit: boolean;
    edit_personal: boolean;
    view_private: boolean;
    view_compensation: boolean;
    edit_compensation: boolean;
    edit_payroll_info: boolean;
    upload_document: boolean;
    manage_assets: boolean;
};
