<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE payroll_runs DROP CONSTRAINT IF EXISTS payroll_runs_company_id_period_key_run_type_unique');
        DB::statement("CREATE UNIQUE INDEX IF NOT EXISTS uq_payroll_runs_company_period_type ON payroll_runs (company_id, period_key, run_type) WHERE run_type <> 'correction'");
    }

    public function down(): void
    {
        DB::statement('DROP INDEX IF EXISTS uq_payroll_runs_company_period_type');
        DB::statement('ALTER TABLE payroll_runs ADD CONSTRAINT payroll_runs_company_id_period_key_run_type_unique UNIQUE (company_id, period_key, run_type)');
    }
};
