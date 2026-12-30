<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table) {
            $table->string('tax_method', 12)->default('gross')->after('ptkp_status');
        });
        DB::statement("ALTER TABLE employees ADD CONSTRAINT chk_emp_tax_method CHECK (tax_method IN ('gross', 'gross_up', 'nett'))");

        Schema::table('payroll_items', function (Blueprint $table) {
            $table->bigInteger('bpjs_basis')->default(0)->after('gross_taxable');
            $table->string('tax_method_snapshot', 12)->default('gross')->after('ptkp_snapshot');
            $table->bigInteger('pph21_allowance')->default(0)->after('pph21_amount');
        });

        DB::statement('ALTER TABLE payroll_runs DROP CONSTRAINT IF EXISTS chk_pr_type');
        DB::statement("ALTER TABLE payroll_runs ADD CONSTRAINT chk_pr_type CHECK (run_type IN ('regular', 'thr', 'bonus', 'correction'))");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE payroll_runs DROP CONSTRAINT IF EXISTS chk_pr_type');
        DB::statement("ALTER TABLE payroll_runs ADD CONSTRAINT chk_pr_type CHECK (run_type IN ('regular', 'thr', 'bonus'))");

        Schema::table('payroll_items', function (Blueprint $table) {
            $table->dropColumn(['bpjs_basis', 'tax_method_snapshot', 'pph21_allowance']);
        });

        DB::statement('ALTER TABLE employees DROP CONSTRAINT IF EXISTS chk_emp_tax_method');
        Schema::table('employees', function (Blueprint $table) {
            $table->dropColumn('tax_method');
        });
    }
};
