<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reimbursement_categories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('code', 32);
            $table->string('name', 100);
            $table->bigInteger('monthly_limit')->nullable();
            $table->bigInteger('annual_limit')->nullable();
            $table->boolean('requires_receipt')->default(true);
            $table->boolean('is_taxable')->default(false);
            $table->boolean('is_active')->default(true);
            $table->unique(['company_id', 'code']);
        });

        Schema::create('reimbursements', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->default(DB::raw('gen_random_uuid()'))->unique();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->foreignId('category_id')->constrained('reimbursement_categories');
            $table->date('transaction_date');
            $table->string('merchant', 150);
            $table->bigInteger('amount');
            $table->text('description');
            $table->foreignId('receipt_id')->nullable()->constrained('attachments')->nullOnDelete();
            $table->string('status', 24)->default('pending_manager');
            $table->string('payout_method', 20)->default('separate');
            $table->foreignId('manager_approver_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('finance_approver_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('decision_note')->nullable();
            $table->timestampTz('paid_at')->nullable();
            $table->timestampsTz();
            $table->index(['status', 'transaction_date'], 'idx_reimburse_status_date');
        });
        DB::statement('ALTER TABLE reimbursements ADD CONSTRAINT chk_reimb_amount CHECK (amount > 0)');
        DB::statement("ALTER TABLE reimbursements ADD CONSTRAINT chk_reimb_status CHECK (status IN ('pending_manager', 'pending_finance', 'approved', 'paid', 'rejected', 'cancelled'))");
        DB::statement("ALTER TABLE reimbursements ADD CONSTRAINT chk_reimb_payout CHECK (payout_method IN ('separate', 'payroll'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('reimbursements');
        Schema::dropIfExists('reimbursement_categories');
    }
};
