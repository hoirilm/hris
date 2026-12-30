<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('audit_logs', function (Blueprint $table): void {
            $table->string('source', 20)->default('web')->after('ip_address');
            $table->decimal('latitude', 10, 7)->nullable()->after('source');
            $table->decimal('longitude', 10, 7)->nullable()->after('latitude');
            $table->index('source', 'idx_audit_logs_source');
        });
    }

    public function down(): void
    {
        Schema::table('audit_logs', function (Blueprint $table): void {
            $table->dropIndex('idx_audit_logs_source');
            $table->dropColumn(['source', 'latitude', 'longitude']);
        });
    }
};
