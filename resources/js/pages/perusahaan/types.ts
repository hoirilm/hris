export type ScopeTarget = 'all' | 'branch' | 'department';

export type RefItem = { id: number; code?: string; name: string };
export type EmpOption = {
    id: number;
    public_id: string;
    nip: string;
    full_name: string;
    branch_id: number;
};

export type AnnouncementRow = {
    public_id: string;
    title: string;
    body: string;
    category: 'info' | 'policy' | 'holiday' | 'urgent';
    target_scope: ScopeTarget;
    target_branch: RefItem | null;
    target_department: RefItem | null;
    is_pinned: boolean;
    is_read: boolean;
    readers_count: number;
    published_at: string | null;
    expires_at: string | null;
    creator_name: string;
    attachment: {
        public_id: string;
        name: string;
        size_bytes: number;
        download_url: string;
    } | null;
};

export type CompanyFileRow = {
    public_id: string;
    title: string;
    description: string | null;
    category: 'sop' | 'policy' | 'template' | 'handbook' | 'other';
    version: string;
    target_scope: ScopeTarget;
    target_branch: RefItem | null;
    target_department: RefItem | null;
    is_active: boolean;
    uploaded_by: string;
    created_at: string | null;
    file_name: string | null;
    mime_type: string | null;
    size_bytes: number;
    download_url: string | null;
    preview_url: string | null;
};

export type PollRow = {
    public_id: string;
    question: string;
    description: string | null;
    target_scope: ScopeTarget;
    target_branch: RefItem | null;
    target_department: RefItem | null;
    is_anonymous: boolean;
    status: 'active' | 'closed';
    closes_at: string | null;
    total_votes: number;
    my_option_id: number | null;
    creator_name: string;
    created_at: string | null;
    options: Array<{
        id: number;
        label: string;
        votes_count: number;
        percentage: number;
    }>;
};

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';

export type TaskRow = {
    public_id: string;
    title: string;
    description: string | null;
    assignee: {
        id: number;
        public_id: string;
        full_name: string;
        nip: string;
    } | null;
    is_mine?: boolean;
    creator_name: string;
    due_date: string | null;
    is_overdue?: boolean;
    priority: 'low' | 'medium' | 'high';
    status: TaskStatus;
    completed_at: string | null;
    created_at?: string | null;
    can_edit: boolean;
    can_complete?: boolean;
    can_update_status: boolean;
};

export type OnboardingVerificationMode =
    | 'manual_note'
    | 'require_proof'
    | 'hr_only'
    | 'auto_profile'
    | 'auto_2fa'
    | 'auto_asset'
    | 'auto_contract';

export type OnboardingTemplateRow = {
    id: number;
    title: string;
    description: string | null;
    category: 'admin' | 'document' | 'it' | 'culture' | 'other';
    verification_mode: OnboardingVerificationMode;
    action_url: string | null;
    sort_order: number;
    is_active: boolean;
};

export type OnboardingItemRow = {
    id: number;
    title: string;
    description: string | null;
    category: string;
    verification_mode: OnboardingVerificationMode;
    status: 'pending' | 'submitted' | 'completed' | 'rejected';
    is_completed: boolean;
    is_auto: boolean;
    auto_passed: boolean;
    missing: string[];
    summary: string | null;
    action_url: string | null;
    action_label: string | null;
    notes: string | null;
    submitted_at: string | null;
    submitted_by: string | null;
    reviewed_at: string | null;
    reviewed_by: string | null;
    review_note: string | null;
    completed_at: string | null;
    completed_by: string | null;
    due_date: string | null;
    can_submit: boolean;
    can_replace_proof?: boolean;
    can_review: boolean;
    can_remind: boolean;
    can_reopen: boolean;
    can_toggle: boolean;
    proof: {
        public_id: string;
        name: string;
        mime_type: string;
        size_bytes: number;
        download_url: string;
        preview_url: string;
    } | null;
};

export type OnboardingGroup = {
    employee: {
        id: number;
        public_id: string;
        full_name: string;
        nip: string;
        department: string | null;
        join_date: string | null;
    } | null;
    total: number;
    completed: number;
    percent: number;
    items: OnboardingItemRow[];
};

export type CompanyAssetRow = {
    id: number;
    asset_name: string;
    category: string;
    asset_code: string | null;
    condition: 'good' | 'fair' | 'damaged' | 'lost';
    status: 'available' | 'borrowed' | 'returned' | 'damaged' | 'lost';
    assigned_date: string | null;
    returned_date: string | null;
    notes: string | null;
    branch: RefItem | null;
    employee: {
        id: number;
        public_id: string;
        full_name: string;
        nip: string;
    } | null;
    handovers: Array<{
        id: number;
        event_type: string;
        condition: string;
        notes: string | null;
        from_name: string | null;
        to_name: string | null;
        actor_name: string;
        created_at: string | null;
    }>;
};

export type ReprimandRow = {
    public_id: string;
    employee: {
        id: number;
        public_id: string;
        full_name: string;
        nip: string;
        department: string | null;
    } | null;
    type: 'verbal' | 'written' | 'sp1' | 'sp2' | 'sp3';
    category: string;
    description: string;
    issued_date: string | null;
    valid_until: string | null;
    status: 'active' | 'expired' | 'revoked';
    acknowledged_at: string | null;
    issuer_name: string;
    can_acknowledge: boolean;
    attachment: {
        public_id: string;
        name: string;
        download_url: string;
    } | null;
};

export type CompanyOptions = {
    branches: RefItem[];
    departments: RefItem[];
    employees: EmpOption[];
};

export const scopeLabel = (
    scope: ScopeTarget,
    branch: RefItem | null,
    department: RefItem | null,
): string => {
    if (scope === 'branch') return branch?.name ?? 'Cabang tertentu';
    if (scope === 'department') return department?.name ?? 'Departemen tertentu';
    return 'Semua Karyawan';
};

export const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
