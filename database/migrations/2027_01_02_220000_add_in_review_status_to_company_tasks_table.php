<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE company_tasks DROP CONSTRAINT IF EXISTS chk_task_status');
        DB::statement("ALTER TABLE company_tasks ADD CONSTRAINT chk_task_status CHECK (status IN ('todo', 'in_progress', 'in_review', 'done'))");
    }

    public function down(): void
    {
        DB::table('company_tasks')
            ->where('status', 'in_review')
            ->update(['status' => 'in_progress']);

        DB::statement('ALTER TABLE company_tasks DROP CONSTRAINT IF EXISTS chk_task_status');
        DB::statement("ALTER TABLE company_tasks ADD CONSTRAINT chk_task_status CHECK (status IN ('todo', 'in_progress', 'done'))");
    }
};
