export type EmployeeProfile = {
    public_id: string;
    nip: string;
    full_name: string;
    work_mode: 'wfo' | 'hybrid' | 'wfa';
    branch: {
        id: number;
        code: string;
        name: string;
        timezone: string;
        latitude: number | null;
        longitude: number | null;
        geofence_radius_m: number;
        require_selfie_wfo: boolean;
        require_selfie_wfa: boolean;
    } | null;
    schedule: {
        name: string;
        start_time: string;
        end_time: string;
        break_minutes: number;
        late_grace_minutes: number;
        work_days: number[];
    } | null;
};

export type AttendanceRow = {
    id: number;
    work_date: string;
    work_mode: 'wfo' | 'wfa';
    status: string;
    clock_in_at: string | null;
    clock_in_iso: string | null;
    clock_in_source: string | null;
    clock_in_distance_m: number | null;
    clock_in_lat?: number | null;
    clock_in_lng?: number | null;
    clock_in_selfie_public_id: string | null;
    clock_out_at: string | null;
    clock_out_iso: string | null;
    clock_out_source: string | null;
    clock_out_distance_m: number | null;
    clock_out_lat?: number | null;
    clock_out_lng?: number | null;
    clock_out_selfie_public_id: string | null;
    branch_lat?: number | null;
    branch_lng?: number | null;
    branch_name?: string | null;
    geofence_radius_m?: number | null;
    late_minutes: number;
    early_leave_minutes: number;
    work_minutes: number;
    needs_review: boolean;
    notes: string | null;
    timezone: string;
    reviewed_by_name: string | null;
    employee?: {
        id: number;
        public_id: string;
        nip: string;
        full_name: string;
        department: string | null;
        branch_code: string | null;
        branch_name: string | null;
    };
};

export type LeaveBalanceRow = {
    leave_type: string;
    year: number;
    quota_days: number;
    carry_over: number;
    used_days: number;
    remaining_days: number;
};

export type LeaveTypeOption = {
    id: number;
    code: string;
    name: string;
    default_quota_days: number;
    deducts_annual: boolean;
    is_paid: boolean;
    requires_attachment: boolean;
};

export type LeaveRequestRow = {
    id: number;
    leave_type_name: string | null;
    leave_type_code: string | null;
    is_paid: boolean;
    start_date: string;
    end_date: string;
    days_count: number;
    reason: string;
    delegate_name: string | null;
    attachment_public_id: string | null;
    attachment_name: string | null;
    attachment_mime: string | null;
    attachment_url: string | null;
    attachment_inline_url: string | null;
    status: string;
    manager_approver_name: string | null;
    expected_manager_name: string | null;
    hr_approver_name: string | null;
    decision_note: string | null;
    created_at: string | null;
    employee?: {
        id: number;
        nip: string;
        full_name: string;
        branch_code: string | null;
        branch_name: string | null;
    };
};

export type OvertimeAttendanceCheck = {
    status:
        | 'match'
        | 'partial'
        | 'mismatch'
        | 'missing'
        | 'upcoming'
        | 'review';
    label: string;
    clock_in_at: string | null;
    clock_out_at: string | null;
    work_mode: 'wfo' | 'wfa' | null;
    source: string | null;
    needs_review: boolean;
    suggested_minutes: number | null;
    clock_in_selfie_url: string | null;
    clock_out_selfie_url: string | null;
};

export type OvertimeRequestRow = {
    id: number;
    work_date: string;
    start_time: string;
    end_time: string;
    duration_minutes: number;
    approved_minutes: number | null;
    reason: string;
    attachment_public_id: string | null;
    attachment_name: string | null;
    attachment_mime: string | null;
    attachment_url: string | null;
    attachment_inline_url: string | null;
    status: string;
    manager_approver_name: string | null;
    expected_manager_name: string | null;
    hr_approver_name: string | null;
    decision_note: string | null;
    created_at: string | null;
    attendance_check?: OvertimeAttendanceCheck;
    employee?: {
        id: number;
        nip: string;
        full_name: string;
        branch_code: string | null;
        branch_name: string | null;
    };
};

export type BranchOption = {
    id: number;
    code: string;
    name: string;
    timezone: string;
    geofence_radius_m: number;
};

export type BranchEmployeeOption = {
    id: number;
    nip: string;
    full_name: string;
    branch_id: number;
    work_mode: string;
};

export type HolidayRow = {
    id: number;
    holiday_date: string;
    name: string;
    is_joint_leave: boolean;
    branch_id: number | null;
    branch_name: string;
};

export type ImportBatchRow = {
    id: number;
    branch_name: string | null;
    branch_code: string | null;
    source_device: string;
    file_name: string | null;
    attachment_public_id: string | null;
    uploader_name: string;
    total_rows: number;
    matched_rows: number;
    duplicate_rows: number;
    unmatched_rows: number;
    status: string;
    error_summary: {
        errors?: string[];
        unmatched_pins?: string[];
        conflicts?: number;
    } | null;
    created_at: string | null;
};

export type DelegateOption = {
    id: number;
    nip: string;
    full_name: string;
};

export type MonthOption = {
    value: string;
    label: string;
};

export type PersonalAttendanceSummary = {
    present: number;
    late: number;
    late_minutes: number;
    wfa: number;
    leave_sick: number;
    incomplete: number;
    absent: number;
    total_work_minutes: number;
};

export type NotClockedInEmployee = {
    id: number;
    nip: string;
    full_name: string;
    branch_id: number;
    branch_code: string | null;
    department: string | null;
    work_mode: string;
};
