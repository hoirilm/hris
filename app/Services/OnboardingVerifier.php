<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\EmployeeOnboardingItem;

class OnboardingVerifier
{
    /** @var list<string> */
    public const MODES = [
        'manual_note',
        'require_proof',
        'hr_only',
        'auto_profile',
        'auto_2fa',
        'auto_asset',
        'auto_contract',
    ];

    /** @var list<string> */
    public const AUTO_MODES = [
        'auto_profile',
        'auto_2fa',
        'auto_asset',
        'auto_contract',
    ];

    public static function isAuto(string $mode): bool
    {
        return in_array($mode, self::AUTO_MODES, true);
    }

    /**
     * Evaluate an onboarding item against live system records without N+1 queries.
     *
     * @param  array{asset_employee_ids: array<int, bool>, contract_employee_ids: array<int, bool>}  $context
     * @return array{
     *     is_auto: bool,
     *     auto_passed: bool,
     *     missing: list<string>,
     *     summary: string|null,
     *     effective_status: string,
     *     effective_completed: bool,
     *     action_url: string|null,
     *     action_label: string|null
     * }
     */
    public static function evaluate(EmployeeOnboardingItem $item, ?Employee $employee, array $context): array
    {
        $mode = (string) ($item->verification_mode ?: 'manual_note');
        $customUrl = AppNotifier::safeInternalUrl($item->action_url);
        $baseStatus = (string) ($item->status ?: ($item->is_completed ? 'completed' : 'pending'));

        if ($employee === null || ! self::isAuto($mode)) {
            return [
                'is_auto' => false,
                'auto_passed' => false,
                'missing' => [],
                'summary' => null,
                'effective_status' => $baseStatus,
                'effective_completed' => $baseStatus === 'completed' || (bool) $item->is_completed,
                'action_url' => $customUrl,
                'action_label' => $customUrl !== null ? 'Buka Halaman' : null,
            ];
        }

        $missing = [];
        $passed = false;
        $summary = null;
        $defaultUrl = null;
        $defaultLabel = null;

        switch ($mode) {
            case 'auto_profile':
                $checks = [
                    'No. Telepon' => filled($employee->phone),
                    'Alamat' => filled($employee->address),
                    'NIK' => filled($employee->nik_encrypted),
                    'NPWP' => filled($employee->npwp_encrypted),
                    'No. Rekening' => filled($employee->bank_account_encrypted),
                ];
                $filledCount = 0;
                foreach ($checks as $label => $ok) {
                    if ($ok) {
                        $filledCount++;
                    } else {
                        $missing[] = $label;
                    }
                }
                $passed = $missing === [];
                $summary = $passed ? 'Seluruh 5 data utama lengkap' : "{$filledCount}/5 data utama terisi";
                $defaultUrl = "/karyawan/{$employee->public_id}";
                $defaultLabel = 'Lengkapi Data';
                break;

            case 'auto_2fa':
                $has2fa = $employee->user !== null && $employee->user->hasEnabledTwoFactorAuthentication();
                $passed = $has2fa;
                if (! $passed) {
                    $missing[] = 'Aktifkan 2FA';
                }
                $summary = $passed ? 'Autentikasi 2FA aktif' : '2FA belum aktif pada akun';
                $defaultUrl = '/settings/security';
                $defaultLabel = 'Aktifkan 2FA';
                break;

            case 'auto_asset':
                $hasAsset = isset($context['asset_employee_ids'][(int) $employee->id]);
                $passed = $hasAsset;
                if (! $passed) {
                    $missing[] = 'Serah terima aset kerja';
                }
                $summary = $passed ? 'Aset kerja tercatat dipinjam' : 'Belum ada aset kerja tercatat';
                $defaultUrl = '/perusahaan?tab=aset';
                $defaultLabel = 'Lihat Aset';
                break;

            case 'auto_contract':
                $hasContract = isset($context['contract_employee_ids'][(int) $employee->id]);
                $passed = $hasContract;
                if (! $passed) {
                    $missing[] = 'Dokumen PKWT/PKWTT/SK';
                }
                $summary = $passed ? 'Dokumen kontrak tersedia' : 'Dokumen kontrak belum diunggah';
                $defaultUrl = "/karyawan/{$employee->public_id}";
                $defaultLabel = 'Lihat Dokumen';
                break;
        }

        return [
            'is_auto' => true,
            'auto_passed' => $passed,
            'missing' => $missing,
            'summary' => $summary,
            'effective_status' => $passed ? 'completed' : 'pending',
            'effective_completed' => $passed,
            'action_url' => $customUrl ?? $defaultUrl,
            'action_label' => $customUrl !== null ? 'Buka Halaman' : $defaultLabel,
        ];
    }
}
