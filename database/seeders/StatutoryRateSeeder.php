<?php

namespace Database\Seeders;

use App\Models\StatutoryRate;
use Illuminate\Database\Seeder;

class StatutoryRateSeeder extends Seeder
{
    public function run(): void
    {
        $rates = [
            [
                'rate_type' => 'bpjs_kes_cap',
                'effective_from' => '2020-01-01',
                'effective_to' => null,
                'reference_doc' => 'Perpres 64/2020',
                'payload' => [
                    'wage_cap' => 12000000,
                    'company_rate' => 0.04,
                    'employee_rate' => 0.01,
                ],
            ],
            [
                'rate_type' => 'bpjs_jht',
                'effective_from' => '2015-07-01',
                'effective_to' => null,
                'reference_doc' => 'PP 46/2015',
                'payload' => [
                    'wage_cap' => null,
                    'company_rate' => 0.037,
                    'employee_rate' => 0.02,
                ],
            ],
            [
                'rate_type' => 'bpjs_jkm',
                'effective_from' => '2015-07-01',
                'effective_to' => null,
                'reference_doc' => 'PP 44/2015',
                'payload' => [
                    'wage_cap' => null,
                    'company_rate' => 0.003,
                    'employee_rate' => 0.0,
                ],
            ],
            [
                'rate_type' => 'bpjs_jp_cap',
                'effective_from' => '2025-03-01',
                'effective_to' => '2026-02-28',
                'reference_doc' => 'BPJS TK Maret 2025',
                'payload' => [
                    'wage_cap' => 10547400,
                    'company_rate' => 0.02,
                    'employee_rate' => 0.01,
                ],
            ],
            [
                'rate_type' => 'bpjs_jp_cap',
                'effective_from' => '2026-03-01',
                'effective_to' => null,
                'reference_doc' => 'BPJS TK 1 Maret 2026',
                'payload' => [
                    'wage_cap' => 11086300,
                    'company_rate' => 0.02,
                    'employee_rate' => 0.01,
                ],
            ],
            [
                'rate_type' => 'ptkp',
                'effective_from' => '2016-01-01',
                'effective_to' => null,
                'reference_doc' => 'PMK 101/2016 & PP 58/2023',
                'payload' => [
                    'TK/0' => ['annual' => 54000000, 'ter_category' => 'A'],
                    'TK/1' => ['annual' => 58500000, 'ter_category' => 'A'],
                    'K/0' => ['annual' => 58500000, 'ter_category' => 'A'],
                    'TK/2' => ['annual' => 63000000, 'ter_category' => 'B'],
                    'TK/3' => ['annual' => 67500000, 'ter_category' => 'B'],
                    'K/1' => ['annual' => 63000000, 'ter_category' => 'B'],
                    'K/2' => ['annual' => 67500000, 'ter_category' => 'B'],
                    'K/3' => ['annual' => 72000000, 'ter_category' => 'C'],
                ],
            ],
            [
                'rate_type' => 'pph21_art17',
                'effective_from' => '2022-01-01',
                'effective_to' => null,
                'reference_doc' => 'UU 7/2021 (HPP)',
                'payload' => [
                    'brackets' => [
                        ['min' => 0, 'max' => 60000000, 'rate' => 0.05],
                        ['min' => 60000000, 'max' => 250000000, 'rate' => 0.15],
                        ['min' => 250000000, 'max' => 500000000, 'rate' => 0.25],
                        ['min' => 500000000, 'max' => 5000000000, 'rate' => 0.30],
                        ['min' => 5000000000, 'max' => null, 'rate' => 0.35],
                    ],
                ],
            ],
            // Verified lower-band reference rows; full lampiran PP 58/2023 will be imported before Phase 3 live payroll run.
            [
                'rate_type' => 'pph21_ter_a',
                'effective_from' => '2024-01-01',
                'effective_to' => null,
                'reference_doc' => 'PP 58/2023 (partial seed - verifikasi lampiran penuh di Tahap 3)',
                'payload' => [
                    'complete' => false,
                    'brackets' => [
                        ['max' => 5400000, 'rate' => 0.0],
                        ['max' => 5650000, 'rate' => 0.0025],
                        ['max' => 5950000, 'rate' => 0.005],
                        ['max' => 6300000, 'rate' => 0.0075],
                        ['max' => 6750000, 'rate' => 0.01],
                        ['max' => 7500000, 'rate' => 0.0125],
                    ],
                ],
            ],
            [
                'rate_type' => 'pph21_ter_b',
                'effective_from' => '2024-01-01',
                'effective_to' => null,
                'reference_doc' => 'PP 58/2023 (partial seed - verifikasi lampiran penuh di Tahap 3)',
                'payload' => [
                    'complete' => false,
                    'brackets' => [
                        ['max' => 6200000, 'rate' => 0.0],
                        ['max' => 6500000, 'rate' => 0.0025],
                        ['max' => 6850000, 'rate' => 0.005],
                        ['max' => 7300000, 'rate' => 0.0075],
                        ['max' => 9200000, 'rate' => 0.01],
                        ['max' => 10750000, 'rate' => 0.015],
                    ],
                ],
            ],
            [
                'rate_type' => 'pph21_ter_c',
                'effective_from' => '2024-01-01',
                'effective_to' => null,
                'reference_doc' => 'PP 58/2023 (partial seed - verifikasi lampiran penuh di Tahap 3)',
                'payload' => [
                    'complete' => false,
                    'brackets' => [
                        ['max' => 6600000, 'rate' => 0.0],
                        ['max' => 6950000, 'rate' => 0.0025],
                        ['max' => 7350000, 'rate' => 0.005],
                        ['max' => 7800000, 'rate' => 0.0075],
                        ['max' => 8850000, 'rate' => 0.01],
                    ],
                ],
            ],
        ];

        foreach ($rates as $rate) {
            StatutoryRate::query()->updateOrCreate(
                [
                    'rate_type' => $rate['rate_type'],
                    'effective_from' => $rate['effective_from'],
                ],
                $rate,
            );
        }
    }
}
