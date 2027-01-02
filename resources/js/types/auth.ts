export type RoleSummary = {
    slug: string;
    name: string;
};

export type BranchScopeSummary = {
    id: number;
    code: string;
    name: string;
};

export type UserPermissions = {
    manage_employees: boolean;
    view_compensation: boolean;
    manage_settings: boolean;
    view_audit_logs: boolean;
    all_branches: boolean;
    manage_attendance: boolean;
    approve_team: boolean;
    manage_holidays: boolean;
    manage_reimbursements: boolean;
};

export type User = {
    id: number;
    name: string;
    email: string;
    avatar?: string | null;
    email_verified_at: string | null;
    two_factor_enabled?: boolean;
    needs_2fa_warning?: boolean;
    roles?: RoleSummary[];
    branch_scopes?: BranchScopeSummary[];
    employee_public_id?: string | null;
    permissions?: UserPermissions;
    [key: string]: unknown;
};

export type Auth = {
    user: User;
};

export type FlashMessages = {
    success?: string | null;
    warning?: string | null;
    error?: string | null;
};

export type Passkey = {
    id: number;
    name: string;
    authenticator: string | null;
    created_at_diff: string;
    last_used_at_diff: string | null;
};

export type TwoFactorSetupData = {
    svg: string;
    url: string;
};

export type TwoFactorSecretKey = {
    secretKey: string;
};
