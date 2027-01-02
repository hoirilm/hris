<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('CREATE INDEX IF NOT EXISTS idx_user_notifications_sort ON user_notifications (user_id, created_at DESC, id DESC)');

            return;
        }

        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->index(['user_id', 'created_at', 'id'], 'idx_user_notifications_sort');
        });
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('DROP INDEX IF EXISTS idx_user_notifications_sort');

            return;
        }

        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->dropIndex('idx_user_notifications_sort');
        });
    }
};
