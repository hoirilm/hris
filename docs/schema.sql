-- =============================================================================
-- HRIS Internal Schema (PostgreSQL 16+) — Ready for Laravel 13 Migrations
-- Single company, multi-branch, hybrid WFO/WFA + fingerprint CSV backup,
-- standard Indonesian office payroll (late deduction, alpa, kasbon, THR,
-- BPJS Kesehatan/TK, PPh 21 TER + December Pasal 17 reconciliation).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. ORGANISASI & PENGATURAN
-- -----------------------------------------------------------------------------

CREATE TABLE companies (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name            VARCHAR(180) NOT NULL,
    legal_name      VARCHAR(200),
    npwp            VARCHAR(32),
    bpjs_tk_code    VARCHAR(40),
    bpjs_kes_code   VARCHAR(40),
    address         TEXT,
    phone           VARCHAR(40),
    email           VARCHAR(150),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE branches (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id          BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    code                VARCHAR(24) NOT NULL,
    name                VARCHAR(120) NOT NULL,
    address             TEXT,
    city                VARCHAR(80),
    timezone            VARCHAR(40) NOT NULL DEFAULT 'Asia/Jakarta',
    latitude            DOUBLE PRECISION,
    longitude           DOUBLE PRECISION,
    geofence_radius_m   INTEGER NOT NULL DEFAULT 150 CHECK (geofence_radius_m > 0),
    require_selfie_wfo  BOOLEAN NOT NULL DEFAULT FALSE,
    require_selfie_wfa  BOOLEAN NOT NULL DEFAULT FALSE,
    is_head_office      BOOLEAN NOT NULL DEFAULT FALSE,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, code)
);

CREATE TABLE departments (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id        BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    code              VARCHAR(24) NOT NULL,
    name              VARCHAR(120) NOT NULL,
    head_employee_id  BIGINT, -- FK ditambahkan setelah tabel employees dibuat
    is_active         BOOLEAN NOT NULL DEFAULT TRUE,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, code)
);

CREATE TABLE job_positions (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id  BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    code        VARCHAR(32) NOT NULL,
    name        VARCHAR(120) NOT NULL,
    level_rank  SMALLINT NOT NULL DEFAULT 1, -- 1=Staff .. 6=C-Level
    level_name  VARCHAR(40) NOT NULL DEFAULT 'Staff',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, code)
);

CREATE TABLE work_schedules (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id          BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    branch_id           BIGINT REFERENCES branches(id) ON DELETE CASCADE, -- NULL = default global
    name                VARCHAR(100) NOT NULL,
    work_days           SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5}', -- 1=Sen .. 7=Min (ISO)
    start_time          TIME NOT NULL DEFAULT '08:30:00',
    end_time            TIME NOT NULL DEFAULT '17:30:00',
    break_minutes       SMALLINT NOT NULL DEFAULT 60,
    late_grace_minutes  SMALLINT NOT NULL DEFAULT 0,
    is_default          BOOLEAN NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE holidays (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id    BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    branch_id     BIGINT REFERENCES branches(id) ON DELETE CASCADE, -- NULL = libur nasional
    holiday_date  DATE NOT NULL,
    name          VARCHAR(150) NOT NULL,
    is_joint_leave BOOLEAN NOT NULL DEFAULT FALSE, -- cuti bersama
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_holidays_scope
    ON holidays (company_id, COALESCE(branch_id, 0), holiday_date);

-- -----------------------------------------------------------------------------
-- 2. AUTENTIKASI, HAK AKSES, LAMPIRAN & AUDIT LOG
-- -----------------------------------------------------------------------------

CREATE TABLE users (
    id                          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name                        VARCHAR(150) NOT NULL,
    email                       VARCHAR(150) NOT NULL UNIQUE,
    email_verified_at           TIMESTAMPTZ,
    password                    VARCHAR(255) NOT NULL,
    two_factor_secret           TEXT,
    two_factor_recovery_codes   TEXT,
    two_factor_confirmed_at     TIMESTAMPTZ,
    remember_token              VARCHAR(100),
    is_active                   BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at               TIMESTAMPTZ,
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE roles (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    slug         VARCHAR(40) NOT NULL UNIQUE, -- super_admin, hr_admin, payroll_finance, branch_admin, manager, employee
    name         VARCHAR(80) NOT NULL,
    description  TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_roles (
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id     BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE user_branch_scopes (
    user_id     BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    branch_id   BIGINT NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, branch_id)
);

CREATE TABLE attachments (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id      UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    disk           VARCHAR(40) NOT NULL DEFAULT 'private',
    storage_path   TEXT NOT NULL,
    original_name  VARCHAR(255) NOT NULL,
    mime_type      VARCHAR(100) NOT NULL,
    size_bytes     BIGINT NOT NULL CHECK (size_bytes >= 0),
    sha256         CHAR(64),
    uploaded_by    BIGINT REFERENCES users(id) ON DELETE SET NULL,
    category       VARCHAR(40) NOT NULL, -- selfie, receipt, medical_note, contract, identity, other
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
    action       VARCHAR(80) NOT NULL, -- e.g. payroll.finalized, employee.salary_updated, auth.login_failed
    entity_type  VARCHAR(80),
    entity_id    BIGINT,
    old_values   JSONB, -- redacted: tidak pernah simpan password/token/plaintext NIK
    new_values   JSONB,
    reason       TEXT,
    ip_address   INET,
    user_agent   TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX idx_audit_logs_actor_time ON audit_logs (actor_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. KARYAWAN, RIWAYAT KOMPENSASI & DOKUMEN
-- -----------------------------------------------------------------------------

CREATE TABLE employees (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id               UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    company_id              BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    branch_id               BIGINT NOT NULL REFERENCES branches(id),
    department_id           BIGINT REFERENCES departments(id) ON DELETE SET NULL,
    job_position_id         BIGINT REFERENCES job_positions(id) ON DELETE SET NULL,
    work_schedule_id        BIGINT REFERENCES work_schedules(id) ON DELETE SET NULL,
    manager_id              BIGINT REFERENCES employees(id) ON DELETE SET NULL,
    user_id                 BIGINT UNIQUE REFERENCES users(id) ON DELETE SET NULL,

    nip                     VARCHAR(40) NOT NULL,
    fingerprint_pin         VARCHAR(40), -- ID/PIN di mesin fingerprint cabang
    full_name               VARCHAR(160) NOT NULL,
    work_email              VARCHAR(150) NOT NULL,
    phone                   VARCHAR(40),
    gender                  VARCHAR(16) CHECK (gender IN ('male', 'female')),
    birth_date              DATE,
    marital_status          VARCHAR(24) CHECK (marital_status IN ('single', 'married', 'divorced', 'widowed')),
    address                 TEXT,

    -- Kolom sensitif: dienkripsi oleh Laravel `encrypted` cast (disimpan ciphertext)
    nik_encrypted           TEXT,
    nik_hash                CHAR(64), -- HMAC-SHA256 untuk cek duplikasi tanpa dekripsi
    npwp_encrypted          TEXT,
    bank_account_encrypted  TEXT,
    bank_name               VARCHAR(60),
    bank_account_holder     VARCHAR(160),

    employment_status       VARCHAR(20) NOT NULL CHECK (employment_status IN ('pkwtt', 'pkwt', 'probation', 'intern')),
    work_mode               VARCHAR(16) NOT NULL DEFAULT 'hybrid' CHECK (work_mode IN ('wfo', 'hybrid', 'wfa')),
    join_date               DATE NOT NULL,
    contract_end_date       DATE,
    resign_date             DATE,

    ptkp_status             VARCHAR(8) NOT NULL DEFAULT 'TK/0'
                            CHECK (ptkp_status IN ('TK/0','TK/1','TK/2','TK/3','K/0','K/1','K/2','K/3')),
    bpjs_kes_active         BOOLEAN NOT NULL DEFAULT TRUE,
    bpjs_kes_number         VARCHAR(40),
    bpjs_tk_active          BOOLEAN NOT NULL DEFAULT TRUE,
    bpjs_tk_number          VARCHAR(40),

    is_active               BOOLEAN NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at              TIMESTAMPTZ,

    UNIQUE (company_id, nip),
    UNIQUE (company_id, work_email)
);

CREATE UNIQUE INDEX uq_employees_nik_hash
    ON employees (company_id, nik_hash) WHERE nik_hash IS NOT NULL AND deleted_at IS NULL;
CREATE UNIQUE INDEX uq_employees_branch_pin
    ON employees (branch_id, fingerprint_pin) WHERE fingerprint_pin IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX idx_employees_branch_dept ON employees (branch_id, department_id) WHERE is_active = TRUE;
CREATE INDEX idx_employees_manager ON employees (manager_id);

ALTER TABLE departments
    ADD CONSTRAINT fk_departments_head_employee
    FOREIGN KEY (head_employee_id) REFERENCES employees(id) ON DELETE SET NULL;

CREATE TABLE employee_compensations (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_id             BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    effective_from          DATE NOT NULL,
    effective_to            DATE,
    base_salary             BIGINT NOT NULL CHECK (base_salary >= 0),
    fixed_allowance         BIGINT NOT NULL DEFAULT 0 CHECK (fixed_allowance >= 0),
    daily_meal_allowance    BIGINT NOT NULL DEFAULT 0 CHECK (daily_meal_allowance >= 0),
    daily_transport_allow   BIGINT NOT NULL DEFAULT 0 CHECK (daily_transport_allow >= 0),
    notes                   TEXT,
    created_by              BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE INDEX idx_comp_employee_effective
    ON employee_compensations (employee_id, effective_from DESC);

CREATE TABLE employee_documents (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_id    BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    attachment_id  BIGINT NOT NULL REFERENCES attachments(id) ON DELETE RESTRICT,
    doc_type       VARCHAR(40) NOT NULL, -- ktp, npwp, pkwt, pkwtt, bpjs, certificate, other
    title          VARCHAR(150) NOT NULL,
    expires_at     DATE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- 4. KEHADIRAN, BACKUP FINGERPRINT, LEMBUR & CUTI
-- -----------------------------------------------------------------------------

CREATE TABLE attendance_imports (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    branch_id       BIGINT NOT NULL REFERENCES branches(id),
    attachment_id   BIGINT REFERENCES attachments(id) ON DELETE SET NULL,
    uploaded_by     BIGINT REFERENCES users(id) ON DELETE SET NULL,
    source_device   VARCHAR(80) NOT NULL DEFAULT 'generic_csv', -- zkteco, fingerspot, solution, generic_csv
    total_rows      INTEGER NOT NULL DEFAULT 0,
    matched_rows    INTEGER NOT NULL DEFAULT 0,
    duplicate_rows  INTEGER NOT NULL DEFAULT 0,
    unmatched_rows  INTEGER NOT NULL DEFAULT 0,
    status          VARCHAR(20) NOT NULL DEFAULT 'processing'
                    CHECK (status IN ('processing', 'completed', 'failed')),
    error_summary   JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE fingerprint_logs (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    import_id        BIGINT NOT NULL REFERENCES attendance_imports(id) ON DELETE CASCADE,
    branch_id        BIGINT NOT NULL REFERENCES branches(id),
    employee_id      BIGINT REFERENCES employees(id) ON DELETE SET NULL,
    fingerprint_pin  VARCHAR(40) NOT NULL,
    punched_at       TIMESTAMPTZ NOT NULL,
    punch_type       VARCHAR(16) NOT NULL DEFAULT 'unknown' CHECK (punch_type IN ('in', 'out', 'unknown')),
    dedupe_key       CHAR(64) NOT NULL UNIQUE, -- SHA256(branch_id|pin|punched_at)
    match_status     VARCHAR(20) NOT NULL DEFAULT 'matched'
                     CHECK (match_status IN ('matched', 'unmatched_pin', 'conflict')),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_fp_logs_emp_time ON fingerprint_logs (employee_id, punched_at);

CREATE TABLE attendance_records (
    id                     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_id            BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    branch_id              BIGINT NOT NULL REFERENCES branches(id),
    work_date              DATE NOT NULL,
    work_mode              VARCHAR(12) NOT NULL DEFAULT 'wfo' CHECK (work_mode IN ('wfo', 'wfa')),
    status                 VARCHAR(20) NOT NULL
                           CHECK (status IN ('present', 'late', 'wfa', 'leave', 'sick', 'holiday', 'absent', 'incomplete')),

    clock_in_at            TIMESTAMPTZ,
    clock_in_source        VARCHAR(16) CHECK (clock_in_source IN ('web', 'mobile_pwa', 'fingerprint', 'manual')),
    clock_in_lat           DOUBLE PRECISION,
    clock_in_lng           DOUBLE PRECISION,
    clock_in_distance_m    INTEGER,
    clock_in_selfie_id     BIGINT REFERENCES attachments(id) ON DELETE SET NULL,

    clock_out_at           TIMESTAMPTZ,
    clock_out_source       VARCHAR(16) CHECK (clock_out_source IN ('web', 'mobile_pwa', 'fingerprint', 'manual')),
    clock_out_lat          DOUBLE PRECISION,
    clock_out_lng          DOUBLE PRECISION,
    clock_out_distance_m   INTEGER,
    clock_out_selfie_id    BIGINT REFERENCES attachments(id) ON DELETE SET NULL,

    late_minutes           INTEGER NOT NULL DEFAULT 0 CHECK (late_minutes >= 0),
    early_leave_minutes    INTEGER NOT NULL DEFAULT 0 CHECK (early_leave_minutes >= 0),
    work_minutes           INTEGER NOT NULL DEFAULT 0 CHECK (work_minutes >= 0),
    needs_review           BOOLEAN NOT NULL DEFAULT FALSE,
    notes                  TEXT,
    reviewed_by            BIGINT REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at            TIMESTAMPTZ,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (employee_id, work_date)
);
CREATE INDEX idx_attendance_branch_date ON attendance_records (branch_id, work_date);
CREATE INDEX idx_attendance_status_date ON attendance_records (status, work_date);

CREATE TABLE overtime_requests (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_id           BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    work_date             DATE NOT NULL,
    start_time            TIME NOT NULL,
    end_time              TIME NOT NULL,
    duration_minutes      INTEGER NOT NULL CHECK (duration_minutes > 0),
    reason                TEXT NOT NULL,
    status                VARCHAR(24) NOT NULL DEFAULT 'pending_manager'
                          CHECK (status IN ('pending_manager', 'pending_hr', 'approved', 'rejected', 'cancelled')),
    manager_approver_id   BIGINT REFERENCES users(id) ON DELETE SET NULL,
    manager_decided_at    TIMESTAMPTZ,
    hr_approver_id        BIGINT REFERENCES users(id) ON DELETE SET NULL,
    hr_decided_at         TIMESTAMPTZ,
    decision_note         TEXT,
    calculated_amount     BIGINT, -- diisi saat payroll dijalankan
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_overtime_status_date ON overtime_requests (status, work_date);

CREATE TABLE leave_types (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id          BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    code                VARCHAR(32) NOT NULL, -- annual, sick, marriage, maternity, bereavement, unpaid
    name                VARCHAR(80) NOT NULL,
    default_quota_days  SMALLINT NOT NULL DEFAULT 0,
    deducts_annual      BOOLEAN NOT NULL DEFAULT FALSE,
    is_paid             BOOLEAN NOT NULL DEFAULT TRUE,
    requires_attachment BOOLEAN NOT NULL DEFAULT FALSE,
    max_carry_over_days SMALLINT NOT NULL DEFAULT 0,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (company_id, code)
);

CREATE TABLE leave_balances (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_id    BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    leave_type_id  BIGINT NOT NULL REFERENCES leave_types(id) ON DELETE CASCADE,
    year           SMALLINT NOT NULL,
    quota_days     NUMERIC(5,2) NOT NULL DEFAULT 0,
    carry_over     NUMERIC(5,2) NOT NULL DEFAULT 0,
    used_days      NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (used_days >= 0),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (employee_id, leave_type_id, year)
);

CREATE TABLE leave_requests (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_id           BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    leave_type_id         BIGINT NOT NULL REFERENCES leave_types(id),
    start_date            DATE NOT NULL,
    end_date              DATE NOT NULL,
    days_count            NUMERIC(5,2) NOT NULL CHECK (days_count > 0),
    reason                TEXT NOT NULL,
    delegate_employee_id  BIGINT REFERENCES employees(id) ON DELETE SET NULL,
    attachment_id         BIGINT REFERENCES attachments(id) ON DELETE SET NULL,
    status                VARCHAR(24) NOT NULL DEFAULT 'pending_manager'
                          CHECK (status IN ('pending_manager', 'pending_hr', 'approved', 'rejected', 'cancelled')),
    manager_approver_id   BIGINT REFERENCES users(id) ON DELETE SET NULL,
    manager_decided_at    TIMESTAMPTZ,
    hr_approver_id        BIGINT REFERENCES users(id) ON DELETE SET NULL,
    hr_decided_at         TIMESTAMPTZ,
    decision_note         TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_date >= start_date)
);
CREATE INDEX idx_leave_req_status_dates ON leave_requests (status, start_date, end_date);

-- -----------------------------------------------------------------------------
-- 5. REIMBURSEMENT
-- -----------------------------------------------------------------------------

CREATE TABLE reimbursement_categories (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id          BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    code                VARCHAR(32) NOT NULL,
    name                VARCHAR(100) NOT NULL,
    monthly_limit       BIGINT, -- NULL = tanpa plafon bulanan
    annual_limit        BIGINT, -- NULL = tanpa plafon tahunan
    requires_receipt    BOOLEAN NOT NULL DEFAULT TRUE,
    is_taxable          BOOLEAN NOT NULL DEFAULT FALSE,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (company_id, code)
);

CREATE TABLE reimbursements (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id            UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    employee_id          BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    category_id          BIGINT NOT NULL REFERENCES reimbursement_categories(id),
    transaction_date     DATE NOT NULL,
    merchant             VARCHAR(150) NOT NULL,
    amount               BIGINT NOT NULL CHECK (amount > 0),
    description          TEXT NOT NULL,
    receipt_id           BIGINT REFERENCES attachments(id) ON DELETE SET NULL,
    status               VARCHAR(24) NOT NULL DEFAULT 'pending_manager'
                         CHECK (status IN ('pending_manager', 'pending_finance', 'approved', 'paid', 'rejected', 'cancelled')),
    payout_method        VARCHAR(20) NOT NULL DEFAULT 'separate'
                         CHECK (payout_method IN ('separate', 'payroll')),
    manager_approver_id  BIGINT REFERENCES users(id) ON DELETE SET NULL,
    finance_approver_id  BIGINT REFERENCES users(id) ON DELETE SET NULL,
    decision_note        TEXT,
    paid_at              TIMESTAMPTZ,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_reimburse_status_date ON reimbursements (status, transaction_date);

-- -----------------------------------------------------------------------------
-- 6. PAYROLL, ATURAN PAJAK/BPJS & KASBON
-- -----------------------------------------------------------------------------

CREATE TABLE payroll_settings (
    id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id              BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    branch_id               BIGINT REFERENCES branches(id) ON DELETE CASCADE, -- NULL = default global
    payday_day              SMALLINT NOT NULL DEFAULT 25 CHECK (payday_day BETWEEN 1 AND 31),
    attendance_cutoff_day   SMALLINT NOT NULL DEFAULT 20 CHECK (attendance_cutoff_day BETWEEN 1 AND 31),
    prorate_divisor         SMALLINT NOT NULL DEFAULT 21 CHECK (prorate_divisor BETWEEN 1 AND 31),
    late_penalty_mode       VARCHAR(24) NOT NULL DEFAULT 'per_minute'
                            CHECK (late_penalty_mode IN ('none', 'per_minute', 'tiered', 'flat_per_day')),
    late_penalty_config     JSONB NOT NULL DEFAULT '{}'::jsonb,
    absent_deduction_mode   VARCHAR(24) NOT NULL DEFAULT 'prorate_daily'
                            CHECK (absent_deduction_mode IN ('none', 'prorate_daily', 'fixed')),
    jkk_rate                NUMERIC(6,5) NOT NULL DEFAULT 0.00240, -- 0.24% (risiko sangat rendah/kantoran)
    overtime_hourly_divisor NUMERIC(6,2) NOT NULL DEFAULT 173.00,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_payroll_settings_scope
    ON payroll_settings (company_id, COALESCE(branch_id, 0));

CREATE TABLE statutory_rates (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rate_type       VARCHAR(32) NOT NULL, -- bpjs_kes_cap, bpjs_jp_cap, pph21_ter_a, pph21_ter_b, pph21_ter_c, ptkp, pph21_art17
    effective_from  DATE NOT NULL,
    effective_to    DATE,
    payload         JSONB NOT NULL, -- menyimpan angka cap atau array bracket tarif
    reference_doc   VARCHAR(120), -- mis. 'PP 58/2023', 'BPJS TK 1 Mar 2026'
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_statutory_rates_lookup ON statutory_rates (rate_type, effective_from DESC);

CREATE TABLE employee_loans (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_id           BIGINT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    loan_type             VARCHAR(24) NOT NULL DEFAULT 'kasbon'
                          CHECK (loan_type IN ('kasbon', 'loan')),
    principal_amount      BIGINT NOT NULL CHECK (principal_amount > 0),
    tenor_months          SMALLINT NOT NULL CHECK (tenor_months > 0),
    installment_amount    BIGINT NOT NULL CHECK (installment_amount > 0),
    remaining_amount      BIGINT NOT NULL CHECK (remaining_amount >= 0),
    start_period          CHAR(7) NOT NULL, -- format YYYY-MM
    reason                TEXT NOT NULL,
    status                VARCHAR(20) NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending', 'active', 'paid_off', 'rejected', 'cancelled')),
    approved_by           BIGINT REFERENCES users(id) ON DELETE SET NULL,
    approved_at           TIMESTAMPTZ,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_loans_emp_status ON employee_loans (employee_id, status);

CREATE TABLE loan_installments (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    loan_id         BIGINT NOT NULL REFERENCES employee_loans(id) ON DELETE CASCADE,
    sequence_no     SMALLINT NOT NULL,
    period_key      CHAR(7) NOT NULL, -- YYYY-MM
    amount          BIGINT NOT NULL CHECK (amount > 0),
    status          VARCHAR(20) NOT NULL DEFAULT 'scheduled'
                    CHECK (status IN ('scheduled', 'deducted', 'paid', 'skipped')),
    paid_at         TIMESTAMPTZ,
    UNIQUE (loan_id, sequence_no)
);
CREATE INDEX idx_installments_period ON loan_installments (period_key, status);

CREATE TABLE payroll_runs (
    id                 BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id          UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    company_id         BIGINT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    period_key         CHAR(7) NOT NULL, -- YYYY-MM
    run_type           VARCHAR(16) NOT NULL DEFAULT 'regular' CHECK (run_type IN ('regular', 'thr', 'bonus')),
    label              VARCHAR(80) NOT NULL,
    cutoff_start_date  DATE,
    cutoff_end_date    DATE,
    pay_date           DATE NOT NULL,
    status             VARCHAR(20) NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft', 'review', 'finalized', 'paid')),
    is_tax_reconcile   BOOLEAN NOT NULL DEFAULT FALSE, -- TRUE untuk Desember (Pasal 17)
    finalized_by       BIGINT REFERENCES users(id) ON DELETE SET NULL,
    finalized_at       TIMESTAMPTZ,
    paid_at            TIMESTAMPTZ,
    created_by         BIGINT REFERENCES users(id) ON DELETE SET NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, period_key, run_type)
);

CREATE TABLE payroll_items (
    id                       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id                UUID NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    payroll_run_id           BIGINT NOT NULL REFERENCES payroll_runs(id) ON DELETE CASCADE,
    employee_id              BIGINT NOT NULL REFERENCES employees(id),
    branch_id                BIGINT NOT NULL REFERENCES branches(id), -- snapshot cabang saat gajian

    -- Snapshot identitas pajak/kerja saat payroll dikunci
    ptkp_snapshot            VARCHAR(8) NOT NULL,
    ter_category             CHAR(1), -- A, B, atau C (Jan-Nov)
    ter_rate                 NUMERIC(6,5),
    present_days             SMALLINT NOT NULL DEFAULT 0,
    late_days                SMALLINT NOT NULL DEFAULT 0,
    late_minutes             INTEGER NOT NULL DEFAULT 0,
    absent_days              SMALLINT NOT NULL DEFAULT 0,

    -- Ringkasan nominal (Rp integer)
    total_earnings           BIGINT NOT NULL DEFAULT 0,
    gross_taxable            BIGINT NOT NULL DEFAULT 0,
    bpjs_kes_company         BIGINT NOT NULL DEFAULT 0,
    bpjs_kes_employee        BIGINT NOT NULL DEFAULT 0,
    bpjs_jht_company         BIGINT NOT NULL DEFAULT 0,
    bpjs_jht_employee        BIGINT NOT NULL DEFAULT 0,
    bpjs_jp_company          BIGINT NOT NULL DEFAULT 0,
    bpjs_jp_employee         BIGINT NOT NULL DEFAULT 0,
    bpjs_jkk_company         BIGINT NOT NULL DEFAULT 0,
    bpjs_jkm_company         BIGINT NOT NULL DEFAULT 0,
    pph21_amount             BIGINT NOT NULL DEFAULT 0, -- bisa negatif saat lebih bayar di Des
    total_deductions         BIGINT NOT NULL DEFAULT 0,
    take_home_pay            BIGINT NOT NULL DEFAULT 0,
    total_company_cost       BIGINT NOT NULL DEFAULT 0,

    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (payroll_run_id, employee_id)
);
CREATE INDEX idx_payroll_items_branch ON payroll_items (payroll_run_id, branch_id);

CREATE TABLE payroll_item_lines (
    id                    BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payroll_item_id       BIGINT NOT NULL REFERENCES payroll_items(id) ON DELETE CASCADE,
    line_type             VARCHAR(16) NOT NULL CHECK (line_type IN ('earning', 'deduction', 'benefit')),
    component_code        VARCHAR(40) NOT NULL, -- base_salary, fixed_allowance, meal, transport, overtime, bonus, thr, late_penalty, absent, kasbon, bpjs_*, pph21, reimburse
    label                 VARCHAR(120) NOT NULL,
    amount                BIGINT NOT NULL,
    is_taxable            BOOLEAN NOT NULL DEFAULT TRUE,
    loan_installment_id   BIGINT REFERENCES loan_installments(id) ON DELETE SET NULL,
    reimbursement_id      BIGINT REFERENCES reimbursements(id) ON DELETE SET NULL,
    meta                  JSONB, -- contoh: { "days": 20, "rate": 35000 } atau { "minutes": 42 }
    created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_payroll_lines_item ON payroll_item_lines (payroll_item_id);
