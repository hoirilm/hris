<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Database-level immutability trigger on audit_logs (PostgreSQL)
        DB::statement(<<<'SQL'
            CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
            RETURNS TRIGGER AS $$
            BEGIN
                RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted';
            END;
            $$ LANGUAGE plpgsql;
        SQL);
        DB::statement('DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs');
        DB::statement('CREATE TRIGGER trg_audit_logs_immutable BEFORE UPDATE OR DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation()');

        // 2. Announcements & Read receipts
        Schema::create('announcements', function (Blueprint $table): void {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('title', 200);
            $table->text('body');
            $table->string('category', 24)->default('info');
            $table->string('target_scope', 24)->default('all');
            $table->foreignId('target_branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->foreignId('target_department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->foreignId('attachment_id')->nullable()->constrained('attachments')->nullOnDelete();
            $table->boolean('is_pinned')->default(false);
            $table->timestampTz('published_at')->useCurrent();
            $table->timestampTz('expires_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->index(['company_id', 'is_pinned', 'published_at'], 'idx_announcements_feed');
        });
        DB::statement("ALTER TABLE announcements ADD CONSTRAINT chk_announcements_cat CHECK (category IN ('info', 'policy', 'holiday', 'urgent'))");
        DB::statement("ALTER TABLE announcements ADD CONSTRAINT chk_announcements_scope CHECK (target_scope IN ('all', 'branch', 'department'))");

        Schema::create('announcement_reads', function (Blueprint $table): void {
            $table->foreignId('announcement_id')->constrained('announcements')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestampTz('read_at')->useCurrent();
            $table->primary(['announcement_id', 'user_id']);
        });

        // 3. Company Files (SOP, Policies, Templates)
        Schema::create('company_files', function (Blueprint $table): void {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('title', 200);
            $table->text('description')->nullable();
            $table->string('category', 24)->default('sop');
            $table->string('version', 20)->default('1.0');
            $table->string('target_scope', 24)->default('all');
            $table->foreignId('target_branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->foreignId('target_department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->foreignId('attachment_id')->constrained('attachments')->cascadeOnDelete();
            $table->boolean('is_active')->default(true);
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->index(['company_id', 'category', 'is_active'], 'idx_company_files_cat');
        });
        DB::statement("ALTER TABLE company_files ADD CONSTRAINT chk_company_files_cat CHECK (category IN ('sop', 'policy', 'template', 'handbook', 'other'))");
        DB::statement("ALTER TABLE company_files ADD CONSTRAINT chk_company_files_scope CHECK (target_scope IN ('all', 'branch', 'department'))");

        // 4. Upgrade employee_assets for centralized inventory pool + handover history
        Schema::table('employee_assets', function (Blueprint $table): void {
            $table->foreignId('branch_id')->nullable()->after('employee_id')->constrained('branches')->nullOnDelete();
        });
        DB::statement('ALTER TABLE employee_assets ALTER COLUMN employee_id DROP NOT NULL');
        DB::statement('ALTER TABLE employee_assets ALTER COLUMN assigned_date DROP NOT NULL');
        DB::statement('ALTER TABLE employee_assets DROP CONSTRAINT IF EXISTS chk_emp_asset_status');
        DB::statement("ALTER TABLE employee_assets ADD CONSTRAINT chk_emp_asset_status CHECK (status IN ('available', 'borrowed', 'returned', 'damaged', 'lost'))");

        Schema::create('asset_handover_logs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('asset_id')->constrained('employee_assets')->cascadeOnDelete();
            $table->foreignId('from_employee_id')->nullable()->constrained('employees')->nullOnDelete();
            $table->foreignId('to_employee_id')->nullable()->constrained('employees')->nullOnDelete();
            $table->string('event_type', 24);
            $table->string('condition', 24)->default('good');
            $table->string('notes', 300)->nullable();
            $table->foreignId('acted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['asset_id', 'created_at'], 'idx_asset_handover_asset');
        });
        DB::statement("ALTER TABLE asset_handover_logs ADD CONSTRAINT chk_asset_handover_event CHECK (event_type IN ('created', 'assigned', 'returned', 'transferred', 'status_changed'))");

        // 5. Reprimands (SP1/SP2/SP3, Teguran)
        Schema::create('employee_reprimands', function (Blueprint $table): void {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->string('type', 20);
            $table->string('category', 100);
            $table->text('description');
            $table->date('issued_date');
            $table->date('valid_until')->nullable();
            $table->string('status', 20)->default('active');
            $table->foreignId('attachment_id')->nullable()->constrained('attachments')->nullOnDelete();
            $table->timestampTz('acknowledged_at')->nullable();
            $table->foreignId('issued_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->index(['employee_id', 'status'], 'idx_reprimands_emp_status');
        });
        DB::statement("ALTER TABLE employee_reprimands ADD CONSTRAINT chk_reprimand_type CHECK (type IN ('verbal', 'written', 'sp1', 'sp2', 'sp3'))");
        DB::statement("ALTER TABLE employee_reprimands ADD CONSTRAINT chk_reprimand_status CHECK (status IN ('active', 'expired', 'revoked'))");

        // 6. Company Tasks
        Schema::create('company_tasks', function (Blueprint $table): void {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('title', 200);
            $table->text('description')->nullable();
            $table->foreignId('assigned_to_employee_id')->constrained('employees')->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->date('due_date')->nullable();
            $table->string('priority', 16)->default('medium');
            $table->string('status', 20)->default('todo');
            $table->timestampTz('completed_at')->nullable();
            $table->timestampsTz();
            $table->index(['assigned_to_employee_id', 'status'], 'idx_tasks_assignee_status');
        });
        DB::statement("ALTER TABLE company_tasks ADD CONSTRAINT chk_task_priority CHECK (priority IN ('low', 'medium', 'high'))");
        DB::statement("ALTER TABLE company_tasks ADD CONSTRAINT chk_task_status CHECK (status IN ('todo', 'in_progress', 'done'))");

        // 7. Onboarding Templates & Employee Checklist Instances
        Schema::create('onboarding_templates', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('title', 180);
            $table->string('description', 300)->nullable();
            $table->string('category', 24)->default('admin');
            $table->smallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
        });
        DB::statement("ALTER TABLE onboarding_templates ADD CONSTRAINT chk_onboarding_tpl_cat CHECK (category IN ('admin', 'document', 'it', 'culture', 'other'))");

        Schema::create('employee_onboarding_items', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->foreignId('template_id')->nullable()->constrained('onboarding_templates')->nullOnDelete();
            $table->string('title', 180);
            $table->string('description', 300)->nullable();
            $table->string('category', 24)->default('admin');
            $table->boolean('is_completed')->default(false);
            $table->timestampTz('completed_at')->nullable();
            $table->foreignId('completed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->date('due_date')->nullable();
            $table->string('notes', 300)->nullable();
            $table->timestampsTz();
            $table->index(['employee_id', 'is_completed'], 'idx_emp_onboarding_emp');
        });
        DB::statement("ALTER TABLE employee_onboarding_items ADD CONSTRAINT chk_onboarding_item_cat CHECK (category IN ('admin', 'document', 'it', 'culture', 'other'))");

        // 8. Polling & Voting
        Schema::create('polls', function (Blueprint $table): void {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('question', 240);
            $table->text('description')->nullable();
            $table->string('target_scope', 24)->default('all');
            $table->foreignId('target_branch_id')->nullable()->constrained('branches')->nullOnDelete();
            $table->foreignId('target_department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->boolean('is_anonymous')->default(false);
            $table->string('status', 16)->default('active');
            $table->timestampTz('closes_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->index(['company_id', 'status'], 'idx_polls_status');
        });
        DB::statement("ALTER TABLE polls ADD CONSTRAINT chk_polls_scope CHECK (target_scope IN ('all', 'branch', 'department'))");
        DB::statement("ALTER TABLE polls ADD CONSTRAINT chk_polls_status CHECK (status IN ('active', 'closed'))");

        Schema::create('poll_options', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('poll_id')->constrained('polls')->cascadeOnDelete();
            $table->string('label', 180);
            $table->smallInteger('sort_order')->default(0);
            $table->timestampsTz();
        });

        Schema::create('poll_votes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('poll_id')->constrained('polls')->cascadeOnDelete();
            $table->foreignId('poll_option_id')->constrained('poll_options')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestampTz('created_at')->useCurrent();
            $table->unique(['poll_id', 'user_id'], 'uq_poll_votes_user');
        });

        // 9. Persistent User Notifications
        Schema::create('user_notifications', function (Blueprint $table): void {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type', 24)->default('system');
            $table->string('title', 180);
            $table->text('body')->nullable();
            $table->string('link_url', 255)->nullable();
            $table->timestampTz('read_at')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['user_id', 'read_at', 'created_at'], 'idx_user_notifications_inbox');
        });
        DB::statement("ALTER TABLE user_notifications ADD CONSTRAINT chk_user_notifications_type CHECK (type IN ('announcement', 'task', 'reprimand', 'onboarding', 'poll', 'approval', 'system'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('user_notifications');
        Schema::dropIfExists('poll_votes');
        Schema::dropIfExists('poll_options');
        Schema::dropIfExists('polls');
        Schema::dropIfExists('employee_onboarding_items');
        Schema::dropIfExists('onboarding_templates');
        Schema::dropIfExists('company_tasks');
        Schema::dropIfExists('employee_reprimands');
        Schema::dropIfExists('asset_handover_logs');

        DB::statement('ALTER TABLE employee_assets DROP CONSTRAINT IF EXISTS chk_emp_asset_status');
        DB::statement("ALTER TABLE employee_assets ADD CONSTRAINT chk_emp_asset_status CHECK (status IN ('borrowed', 'returned', 'damaged', 'lost'))");
        Schema::table('employee_assets', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('branch_id');
        });

        Schema::dropIfExists('company_files');
        Schema::dropIfExists('announcement_reads');
        Schema::dropIfExists('announcements');

        DB::statement('DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs');
        DB::statement('DROP FUNCTION IF EXISTS prevent_audit_log_mutation()');
    }
};
