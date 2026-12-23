<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendance_imports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('branch_id')->constrained('branches');
            $table->foreignId('attachment_id')->nullable()->constrained('attachments')->nullOnDelete();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('source_device', 80)->default('generic_csv');
            $table->integer('total_rows')->default(0);
            $table->integer('matched_rows')->default(0);
            $table->integer('duplicate_rows')->default(0);
            $table->integer('unmatched_rows')->default(0);
            $table->string('status', 20)->default('processing');
            $table->jsonb('error_summary')->nullable();
            $table->timestampsTz();
        });
        DB::statement("ALTER TABLE attendance_imports ADD CONSTRAINT chk_att_import_status CHECK (status IN ('processing', 'completed', 'failed'))");

        Schema::create('fingerprint_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('import_id')->constrained('attendance_imports')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches');
            $table->foreignId('employee_id')->nullable()->constrained('employees')->nullOnDelete();
            $table->string('fingerprint_pin', 40);
            $table->timestampTz('punched_at');
            $table->string('punch_type', 16)->default('unknown');
            $table->char('dedupe_key', 64)->unique();
            $table->string('match_status', 20)->default('matched');
            $table->timestampTz('created_at')->useCurrent();
            $table->index(['employee_id', 'punched_at'], 'idx_fp_logs_emp_time');
        });
        DB::statement("ALTER TABLE fingerprint_logs ADD CONSTRAINT chk_fp_punch_type CHECK (punch_type IN ('in', 'out', 'unknown'))");
        DB::statement("ALTER TABLE fingerprint_logs ADD CONSTRAINT chk_fp_match_status CHECK (match_status IN ('matched', 'unmatched_pin', 'conflict'))");

        Schema::create('attendance_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches');
            $table->date('work_date');
            $table->string('work_mode', 12)->default('wfo');
            $table->string('status', 20);

            $table->timestampTz('clock_in_at')->nullable();
            $table->string('clock_in_source', 16)->nullable();
            $table->double('clock_in_lat')->nullable();
            $table->double('clock_in_lng')->nullable();
            $table->integer('clock_in_distance_m')->nullable();
            $table->foreignId('clock_in_selfie_id')->nullable()->constrained('attachments')->nullOnDelete();

            $table->timestampTz('clock_out_at')->nullable();
            $table->string('clock_out_source', 16)->nullable();
            $table->double('clock_out_lat')->nullable();
            $table->double('clock_out_lng')->nullable();
            $table->integer('clock_out_distance_m')->nullable();
            $table->foreignId('clock_out_selfie_id')->nullable()->constrained('attachments')->nullOnDelete();

            $table->integer('late_minutes')->default(0);
            $table->integer('early_leave_minutes')->default(0);
            $table->integer('work_minutes')->default(0);
            $table->boolean('needs_review')->default(false);
            $table->text('notes')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('reviewed_at')->nullable();
            $table->timestampsTz();

            $table->unique(['employee_id', 'work_date']);
            $table->index(['branch_id', 'work_date'], 'idx_attendance_branch_date');
            $table->index(['status', 'work_date'], 'idx_attendance_status_date');
        });
        DB::statement("ALTER TABLE attendance_records ADD CONSTRAINT chk_att_work_mode CHECK (work_mode IN ('wfo', 'wfa'))");
        DB::statement("ALTER TABLE attendance_records ADD CONSTRAINT chk_att_status CHECK (status IN ('present', 'late', 'wfa', 'leave', 'sick', 'holiday', 'absent', 'incomplete'))");
        DB::statement("ALTER TABLE attendance_records ADD CONSTRAINT chk_att_in_src CHECK (clock_in_source IS NULL OR clock_in_source IN ('web', 'mobile_pwa', 'fingerprint', 'manual'))");
        DB::statement("ALTER TABLE attendance_records ADD CONSTRAINT chk_att_out_src CHECK (clock_out_source IS NULL OR clock_out_source IN ('web', 'mobile_pwa', 'fingerprint', 'manual'))");
        DB::statement('ALTER TABLE attendance_records ADD CONSTRAINT chk_att_minutes CHECK (late_minutes >= 0 AND early_leave_minutes >= 0 AND work_minutes >= 0)');

        Schema::create('overtime_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->date('work_date');
            $table->time('start_time');
            $table->time('end_time');
            $table->integer('duration_minutes');
            $table->text('reason');
            $table->string('status', 24)->default('pending_manager');
            $table->foreignId('manager_approver_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('manager_decided_at')->nullable();
            $table->foreignId('hr_approver_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('hr_decided_at')->nullable();
            $table->text('decision_note')->nullable();
            $table->bigInteger('calculated_amount')->nullable();
            $table->timestampsTz();
            $table->index(['status', 'work_date'], 'idx_overtime_status_date');
        });
        DB::statement('ALTER TABLE overtime_requests ADD CONSTRAINT chk_ot_duration CHECK (duration_minutes > 0)');
        DB::statement("ALTER TABLE overtime_requests ADD CONSTRAINT chk_ot_status CHECK (status IN ('pending_manager', 'pending_hr', 'approved', 'rejected', 'cancelled'))");

        Schema::create('leave_types', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('code', 32);
            $table->string('name', 80);
            $table->smallInteger('default_quota_days')->default(0);
            $table->boolean('deducts_annual')->default(false);
            $table->boolean('is_paid')->default(true);
            $table->boolean('requires_attachment')->default(false);
            $table->smallInteger('max_carry_over_days')->default(0);
            $table->boolean('is_active')->default(true);
            $table->unique(['company_id', 'code']);
        });

        Schema::create('leave_balances', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->foreignId('leave_type_id')->constrained('leave_types')->cascadeOnDelete();
            $table->smallInteger('year');
            $table->decimal('quota_days', 5, 2)->default(0);
            $table->decimal('carry_over', 5, 2)->default(0);
            $table->decimal('used_days', 5, 2)->default(0);
            $table->timestampTz('updated_at')->useCurrent();
            $table->unique(['employee_id', 'leave_type_id', 'year']);
        });
        DB::statement('ALTER TABLE leave_balances ADD CONSTRAINT chk_leave_bal_used CHECK (used_days >= 0)');

        Schema::create('leave_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->foreignId('leave_type_id')->constrained('leave_types');
            $table->date('start_date');
            $table->date('end_date');
            $table->decimal('days_count', 5, 2);
            $table->text('reason');
            $table->foreignId('delegate_employee_id')->nullable()->constrained('employees')->nullOnDelete();
            $table->foreignId('attachment_id')->nullable()->constrained('attachments')->nullOnDelete();
            $table->string('status', 24)->default('pending_manager');
            $table->foreignId('manager_approver_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('manager_decided_at')->nullable();
            $table->foreignId('hr_approver_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('hr_decided_at')->nullable();
            $table->text('decision_note')->nullable();
            $table->timestampsTz();
            $table->index(['status', 'start_date', 'end_date'], 'idx_leave_req_status_dates');
        });
        DB::statement('ALTER TABLE leave_requests ADD CONSTRAINT chk_leave_req_dates CHECK (end_date >= start_date AND days_count > 0)');
        DB::statement("ALTER TABLE leave_requests ADD CONSTRAINT chk_leave_req_status CHECK (status IN ('pending_manager', 'pending_hr', 'approved', 'rejected', 'cancelled'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('leave_requests');
        Schema::dropIfExists('leave_balances');
        Schema::dropIfExists('leave_types');
        Schema::dropIfExists('overtime_requests');
        Schema::dropIfExists('attendance_records');
        Schema::dropIfExists('fingerprint_logs');
        Schema::dropIfExists('attendance_imports');
    }
};
