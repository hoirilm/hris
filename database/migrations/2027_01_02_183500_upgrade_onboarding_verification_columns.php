<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('onboarding_templates', function (Blueprint $table): void {
            $table->string('verification_mode', 32)->default('manual_note')->after('category');
            $table->string('action_url', 255)->nullable()->after('verification_mode');
        });

        Schema::table('employee_onboarding_items', function (Blueprint $table): void {
            $table->string('verification_mode', 32)->default('manual_note')->after('category');
            $table->string('action_url', 255)->nullable()->after('verification_mode');
            $table->string('status', 20)->default('pending')->after('action_url');
            $table->foreignId('proof_attachment_id')->nullable()->after('status')->constrained('attachments')->nullOnDelete();
            $table->timestampTz('submitted_at')->nullable()->after('proof_attachment_id');
            $table->foreignId('submitted_by')->nullable()->after('submitted_at')->constrained('users')->nullOnDelete();
            $table->timestampTz('reviewed_at')->nullable()->after('submitted_by');
            $table->foreignId('reviewed_by')->nullable()->after('reviewed_at')->constrained('users')->nullOnDelete();
            $table->text('review_note')->nullable()->after('reviewed_by');
        });

        // Smart one-time backfill for existing templates & checklist items
        foreach (['onboarding_templates', 'employee_onboarding_items'] as $tableName) {
            $rows = DB::table($tableName)->get(['id', 'title']);
            foreach ($rows as $row) {
                $lower = mb_strtolower((string) $row->title);
                $mode = 'manual_note';
                if (str_contains($lower, 'npwp') || str_contains($lower, 'rekening') || str_contains($lower, 'data pribadi')) {
                    $mode = 'auto_profile';
                } elseif (str_contains($lower, '2fa')) {
                    $mode = 'auto_2fa';
                } elseif (str_contains($lower, 'perangkat') || str_contains($lower, 'aset')) {
                    $mode = 'auto_asset';
                } elseif (str_contains($lower, 'pkwt') || str_contains($lower, 'pkwtt') || str_contains($lower, 'nda') || str_contains($lower, 'kontrak')) {
                    $mode = 'require_proof';
                }
                DB::table($tableName)->where('id', $row->id)->update(['verification_mode' => $mode]);
            }
        }

        DB::table('employee_onboarding_items')
            ->where('is_completed', true)
            ->update(['status' => 'completed']);
    }

    public function down(): void
    {
        Schema::table('employee_onboarding_items', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('reviewed_by');
            $table->dropConstrainedForeignId('submitted_by');
            $table->dropConstrainedForeignId('proof_attachment_id');
            $table->dropColumn([
                'verification_mode',
                'action_url',
                'status',
                'submitted_at',
                'reviewed_at',
                'review_note',
            ]);
        });

        Schema::table('onboarding_templates', function (Blueprint $table): void {
            $table->dropColumn(['verification_mode', 'action_url']);
        });
    }
};
