<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->string('entity_type', 60)->nullable()->after('type');
            $table->unsignedBigInteger('entity_id')->nullable()->after('entity_type');
            $table->index(['user_id', 'entity_type', 'entity_id'], 'idx_user_notifications_entity');
        });
    }

    public function down(): void
    {
        Schema::table('user_notifications', function (Blueprint $table): void {
            $table->dropIndex('idx_user_notifications_entity');
            $table->dropColumn(['entity_type', 'entity_id']);
        });
    }
};
