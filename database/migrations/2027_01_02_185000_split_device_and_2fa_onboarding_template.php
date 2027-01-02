<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $combinedTemplates = DB::table('onboarding_templates')
            ->where('title', 'Terima perangkat kerja & aktifkan 2FA')
            ->get();

        foreach ($combinedTemplates as $tpl) {
            DB::table('onboarding_templates')
                ->where('id', $tpl->id)
                ->update([
                    'title' => 'Aktifkan keamanan 2FA',
                    'description' => 'Aktifkan autentikasi dua faktor pada menu Keamanan Akun.',
                    'category' => 'it',
                    'verification_mode' => 'auto_2fa',
                    'sort_order' => (int) $tpl->sort_order + 1,
                ]);

            $alreadyHasAssetTpl = DB::table('onboarding_templates')
                ->where('company_id', $tpl->company_id)
                ->where('verification_mode', 'auto_asset')
                ->exists();

            if (! $alreadyHasAssetTpl) {
                DB::table('onboarding_templates')->insert([
                    'company_id' => $tpl->company_id,
                    'title' => 'Terima perangkat kerja',
                    'description' => 'Pastikan serah terima perangkat kerja sudah tercatat di tab Aset.',
                    'category' => 'it',
                    'verification_mode' => 'auto_asset',
                    'sort_order' => (int) $tpl->sort_order,
                    'is_active' => $tpl->is_active,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }

        $assetTplId = DB::table('onboarding_templates')
            ->where('verification_mode', 'auto_asset')
            ->value('id');

        $combinedItems = DB::table('employee_onboarding_items')
            ->where('title', 'Terima perangkat kerja & aktifkan 2FA')
            ->get();

        foreach ($combinedItems as $item) {
            DB::table('employee_onboarding_items')
                ->where('id', $item->id)
                ->update([
                    'title' => 'Aktifkan keamanan 2FA',
                    'description' => 'Aktifkan autentikasi dua faktor pada menu Keamanan Akun.',
                    'verification_mode' => 'auto_2fa',
                ]);

            $alreadyHasAssetItem = DB::table('employee_onboarding_items')
                ->where('employee_id', $item->employee_id)
                ->where('verification_mode', 'auto_asset')
                ->exists();

            if (! $alreadyHasAssetItem) {
                DB::table('employee_onboarding_items')->insert([
                    'employee_id' => $item->employee_id,
                    'template_id' => $assetTplId,
                    'title' => 'Terima perangkat kerja',
                    'description' => 'Pastikan serah terima perangkat kerja sudah tercatat di tab Aset.',
                    'category' => 'it',
                    'verification_mode' => 'auto_asset',
                    'status' => $item->is_completed ? 'completed' : 'pending',
                    'is_completed' => (bool) $item->is_completed,
                    'completed_at' => $item->completed_at,
                    'completed_by' => $item->completed_by,
                    'due_date' => $item->due_date,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        // Non-destructive data split migration
    }
};
