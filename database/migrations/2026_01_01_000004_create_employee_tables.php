<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employees', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->foreignId('branch_id')->constrained('branches');
            $table->foreignId('department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->foreignId('job_position_id')->nullable()->constrained('job_positions')->nullOnDelete();
            $table->foreignId('work_schedule_id')->nullable()->constrained('work_schedules')->nullOnDelete();
            $table->unsignedBigInteger('manager_id')->nullable();
            $table->foreignId('user_id')->nullable()->unique()->constrained('users')->nullOnDelete();

            $table->string('nip', 40);
            $table->string('fingerprint_pin', 40)->nullable();
            $table->string('full_name', 160);
            $table->string('work_email', 150);
            $table->string('phone', 40)->nullable();
            $table->string('gender', 16)->nullable();
            $table->date('birth_date')->nullable();
            $table->string('marital_status', 24)->nullable();
            $table->text('address')->nullable();

            $table->text('nik_encrypted')->nullable();
            $table->char('nik_hash', 64)->nullable();
            $table->text('npwp_encrypted')->nullable();
            $table->text('bank_account_encrypted')->nullable();
            $table->string('bank_name', 60)->nullable();
            $table->string('bank_account_holder', 160)->nullable();

            $table->string('employment_status', 20);
            $table->string('work_mode', 16)->default('hybrid');
            $table->date('join_date');
            $table->date('contract_end_date')->nullable();
            $table->date('resign_date')->nullable();

            $table->string('ptkp_status', 8)->default('TK/0');
            $table->boolean('bpjs_kes_active')->default(true);
            $table->string('bpjs_kes_number', 40)->nullable();
            $table->boolean('bpjs_tk_active')->default(true);
            $table->string('bpjs_tk_number', 40)->nullable();

            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
            $table->softDeletesTz();

            $table->unique(['company_id', 'nip']);
            $table->unique(['company_id', 'work_email']);
            $table->index('manager_id', 'idx_employees_manager');
        });

        Schema::table('employees', function (Blueprint $table) {
            $table->foreign('manager_id')->references('id')->on('employees')->nullOnDelete();
        });

        DB::statement("ALTER TABLE employees ADD CONSTRAINT chk_emp_gender CHECK (gender IS NULL OR gender IN ('male', 'female'))");
        DB::statement("ALTER TABLE employees ADD CONSTRAINT chk_emp_marital CHECK (marital_status IS NULL OR marital_status IN ('single', 'married', 'divorced', 'widowed'))");
        DB::statement("ALTER TABLE employees ADD CONSTRAINT chk_emp_status CHECK (employment_status IN ('pkwtt', 'pkwt', 'probation', 'intern'))");
        DB::statement("ALTER TABLE employees ADD CONSTRAINT chk_emp_work_mode CHECK (work_mode IN ('wfo', 'hybrid', 'wfa'))");
        DB::statement("ALTER TABLE employees ADD CONSTRAINT chk_emp_ptkp CHECK (ptkp_status IN ('TK/0','TK/1','TK/2','TK/3','K/0','K/1','K/2','K/3'))");
        DB::statement('CREATE UNIQUE INDEX uq_employees_nik_hash ON employees (company_id, nik_hash) WHERE nik_hash IS NOT NULL AND deleted_at IS NULL');
        DB::statement('CREATE UNIQUE INDEX uq_employees_branch_pin ON employees (branch_id, fingerprint_pin) WHERE fingerprint_pin IS NOT NULL AND deleted_at IS NULL');
        DB::statement('CREATE INDEX idx_employees_branch_dept ON employees (branch_id, department_id) WHERE is_active = TRUE');

        Schema::table('departments', function (Blueprint $table) {
            $table->foreign('head_employee_id', 'fk_departments_head_employee')
                ->references('id')->on('employees')->nullOnDelete();
        });

        Schema::create('employee_compensations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->date('effective_from');
            $table->date('effective_to')->nullable();
            $table->bigInteger('base_salary');
            $table->bigInteger('fixed_allowance')->default(0);
            $table->bigInteger('daily_meal_allowance')->default(0);
            $table->bigInteger('daily_transport_allow')->default(0);
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampTz('created_at')->useCurrent();
        });
        DB::statement('ALTER TABLE employee_compensations ADD CONSTRAINT chk_comp_amounts CHECK (base_salary >= 0 AND fixed_allowance >= 0 AND daily_meal_allowance >= 0 AND daily_transport_allow >= 0)');
        DB::statement('ALTER TABLE employee_compensations ADD CONSTRAINT chk_comp_dates CHECK (effective_to IS NULL OR effective_to >= effective_from)');
        DB::statement('CREATE INDEX idx_comp_employee_effective ON employee_compensations (employee_id, effective_from DESC)');

        Schema::create('employee_documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->foreignId('attachment_id')->constrained('attachments')->restrictOnDelete();
            $table->string('doc_type', 40);
            $table->string('title', 150);
            $table->date('expires_at')->nullable();
            $table->timestampTz('created_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_documents');
        Schema::dropIfExists('employee_compensations');
        Schema::table('departments', function (Blueprint $table) {
            $table->dropForeign('fk_departments_head_employee');
        });
        Schema::dropIfExists('employees');
    }
};
