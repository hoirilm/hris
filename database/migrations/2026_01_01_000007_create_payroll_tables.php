<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payroll_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->cascadeOnDelete();
            $table->smallInteger('payday_day')->default(25);
            $table->smallInteger('attendance_cutoff_day')->default(20);
            $table->smallInteger('prorate_divisor')->default(21);
            $table->string('late_penalty_mode', 24)->default('per_minute');
            $table->jsonb('late_penalty_config')->default('{}');
            $table->string('absent_deduction_mode', 24)->default('prorate_daily');
            $table->decimal('jkk_rate', 6, 5)->default(0.00240);
            $table->decimal('overtime_hourly_divisor', 6, 2)->default(173.00);
            $table->timestampTz('updated_at')->useCurrent();
        });
        DB::statement('ALTER TABLE payroll_settings ADD CONSTRAINT chk_ps_days CHECK (payday_day BETWEEN 1 AND 31 AND attendance_cutoff_day BETWEEN 1 AND 31 AND prorate_divisor BETWEEN 1 AND 31)');
        DB::statement("ALTER TABLE payroll_settings ADD CONSTRAINT chk_ps_late_mode CHECK (late_penalty_mode IN ('none', 'per_minute', 'tiered', 'flat_per_day'))");
        DB::statement("ALTER TABLE payroll_settings ADD CONSTRAINT chk_ps_absent_mode CHECK (absent_deduction_mode IN ('none', 'prorate_daily', 'fixed'))");
        DB::statement('CREATE UNIQUE INDEX uq_payroll_settings_scope ON payroll_settings (company_id, COALESCE(branch_id, 0))');

        Schema::create('statutory_rates', function (Blueprint $table) {
            $table->id();
            $table->string('rate_type', 32);
            $table->date('effective_from');
            $table->date('effective_to')->nullable();
            $table->jsonb('payload');
            $table->string('reference_doc', 120)->nullable();
            $table->timestampTz('created_at')->useCurrent();
        });
        DB::statement('CREATE INDEX idx_statutory_rates_lookup ON statutory_rates (rate_type, effective_from DESC)');

        Schema::create('employee_loans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->string('loan_type', 24)->default('kasbon');
            $table->bigInteger('principal_amount');
            $table->smallInteger('tenor_months');
            $table->bigInteger('installment_amount');
            $table->bigInteger('remaining_amount');
            $table->char('start_period', 7);
            $table->text('reason');
            $table->string('status', 20)->default('pending');
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('approved_at')->nullable();
            $table->timestampsTz();
            $table->index(['employee_id', 'status'], 'idx_loans_emp_status');
        });
        DB::statement("ALTER TABLE employee_loans ADD CONSTRAINT chk_loan_type CHECK (loan_type IN ('kasbon', 'loan'))");
        DB::statement('ALTER TABLE employee_loans ADD CONSTRAINT chk_loan_amounts CHECK (principal_amount > 0 AND tenor_months > 0 AND installment_amount > 0 AND remaining_amount >= 0)');
        DB::statement("ALTER TABLE employee_loans ADD CONSTRAINT chk_loan_status CHECK (status IN ('pending', 'active', 'paid_off', 'rejected', 'cancelled'))");

        Schema::create('loan_installments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('loan_id')->constrained('employee_loans')->cascadeOnDelete();
            $table->smallInteger('sequence_no');
            $table->char('period_key', 7);
            $table->bigInteger('amount');
            $table->string('status', 20)->default('scheduled');
            $table->timestampTz('paid_at')->nullable();
            $table->unique(['loan_id', 'sequence_no']);
            $table->index(['period_key', 'status'], 'idx_installments_period');
        });
        DB::statement('ALTER TABLE loan_installments ADD CONSTRAINT chk_inst_amount CHECK (amount > 0)');
        DB::statement("ALTER TABLE loan_installments ADD CONSTRAINT chk_inst_status CHECK (status IN ('scheduled', 'deducted', 'paid', 'skipped'))");

        Schema::create('payroll_runs', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->char('period_key', 7);
            $table->string('run_type', 16)->default('regular');
            $table->string('label', 80);
            $table->date('cutoff_start_date')->nullable();
            $table->date('cutoff_end_date')->nullable();
            $table->date('pay_date');
            $table->string('status', 20)->default('draft');
            $table->boolean('is_tax_reconcile')->default(false);
            $table->foreignId('finalized_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('finalized_at')->nullable();
            $table->timestampTz('paid_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->unique(['company_id', 'period_key', 'run_type']);
        });
        DB::statement("ALTER TABLE payroll_runs ADD CONSTRAINT chk_pr_type CHECK (run_type IN ('regular', 'thr', 'bonus'))");
        DB::statement("ALTER TABLE payroll_runs ADD CONSTRAINT chk_pr_status CHECK (status IN ('draft', 'review', 'finalized', 'paid'))");

        Schema::create('payroll_items', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('payroll_run_id')->constrained('payroll_runs')->cascadeOnDelete();
            $table->foreignId('employee_id')->constrained('employees');
            $table->foreignId('branch_id')->constrained('branches');

            $table->string('ptkp_snapshot', 8);
            $table->char('ter_category', 1)->nullable();
            $table->decimal('ter_rate', 6, 5)->nullable();
            $table->smallInteger('present_days')->default(0);
            $table->smallInteger('late_days')->default(0);
            $table->integer('late_minutes')->default(0);
            $table->smallInteger('absent_days')->default(0);

            $table->bigInteger('total_earnings')->default(0);
            $table->bigInteger('gross_taxable')->default(0);
            $table->bigInteger('bpjs_kes_company')->default(0);
            $table->bigInteger('bpjs_kes_employee')->default(0);
            $table->bigInteger('bpjs_jht_company')->default(0);
            $table->bigInteger('bpjs_jht_employee')->default(0);
            $table->bigInteger('bpjs_jp_company')->default(0);
            $table->bigInteger('bpjs_jp_employee')->default(0);
            $table->bigInteger('bpjs_jkk_company')->default(0);
            $table->bigInteger('bpjs_jkm_company')->default(0);
            $table->bigInteger('pph21_amount')->default(0);
            $table->bigInteger('total_deductions')->default(0);
            $table->bigInteger('take_home_pay')->default(0);
            $table->bigInteger('total_company_cost')->default(0);

            $table->timestampsTz();
            $table->unique(['payroll_run_id', 'employee_id']);
            $table->index(['payroll_run_id', 'branch_id'], 'idx_payroll_items_branch');
        });

        Schema::create('payroll_item_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('payroll_item_id')->constrained('payroll_items')->cascadeOnDelete();
            $table->string('line_type', 16);
            $table->string('component_code', 40);
            $table->string('label', 120);
            $table->bigInteger('amount');
            $table->boolean('is_taxable')->default(true);
            $table->foreignId('loan_installment_id')->nullable()->constrained('loan_installments')->nullOnDelete();
            $table->foreignId('reimbursement_id')->nullable()->constrained('reimbursements')->nullOnDelete();
            $table->jsonb('meta')->nullable();
            $table->timestampTz('created_at')->useCurrent();
            $table->index('payroll_item_id', 'idx_payroll_lines_item');
        });
        DB::statement("ALTER TABLE payroll_item_lines ADD CONSTRAINT chk_pil_type CHECK (line_type IN ('earning', 'deduction', 'benefit'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('payroll_item_lines');
        Schema::dropIfExists('payroll_items');
        Schema::dropIfExists('payroll_runs');
        Schema::dropIfExists('loan_installments');
        Schema::dropIfExists('employee_loans');
        Schema::dropIfExists('statutory_rates');
        Schema::dropIfExists('payroll_settings');
    }
};
