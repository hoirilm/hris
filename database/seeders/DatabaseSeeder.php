<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeCompensation;
use App\Models\Holiday;
use App\Models\JobPosition;
use App\Models\LeaveType;
use App\Models\PayrollSetting;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use App\Models\WorkSchedule;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            RoleSeeder::class,
            StatutoryRateSeeder::class,
        ]);

        $company = Company::query()->updateOrCreate(
            ['name' => 'PT Nusantara Digital Mandiri'],
            [
                'legal_name' => 'PT Nusantara Digital Mandiri',
                'npwp' => '01.234.567.8-012.000',
                'bpjs_tk_code' => 'NPP-88012345',
                'bpjs_kes_code' => 'BU-00123456',
                'address' => 'Jl. Jend. Sudirman Kav. 52-53, Jakarta Selatan',
                'phone' => '021-5550199',
                'email' => 'hr@nusantaradigital.test',
            ],
        );

        $jkt = Branch::query()->updateOrCreate(
            ['company_id' => $company->id, 'code' => 'JKT'],
            [
                'name' => 'Kantor Pusat Jakarta',
                'address' => 'Gedung Equity Tower Lt. 12, SCBD, Jakarta Selatan',
                'city' => 'Jakarta Selatan',
                'timezone' => 'Asia/Jakarta',
                'latitude' => -6.224912,
                'longitude' => 106.808721,
                'geofence_radius_m' => 150,
                'require_selfie_wfo' => false,
                'require_selfie_wfa' => true,
                'is_head_office' => true,
                'is_active' => true,
            ],
        );

        $bdg = Branch::query()->updateOrCreate(
            ['company_id' => $company->id, 'code' => 'BDG'],
            [
                'name' => 'Cabang Bandung',
                'address' => 'Jl. Dipatiukur No. 48, Coblong, Bandung',
                'city' => 'Bandung',
                'timezone' => 'Asia/Jakarta',
                'latitude' => -6.893524,
                'longitude' => 107.615291,
                'geofence_radius_m' => 150,
                'require_selfie_wfo' => false,
                'require_selfie_wfa' => true,
                'is_head_office' => false,
                'is_active' => true,
            ],
        );

        $sby = Branch::query()->updateOrCreate(
            ['company_id' => $company->id, 'code' => 'SBY'],
            [
                'name' => 'Cabang Surabaya',
                'address' => 'Jl. Basuki Rahmat No. 89, Genteng, Surabaya',
                'city' => 'Surabaya',
                'timezone' => 'Asia/Jakarta',
                'latitude' => -7.266587,
                'longitude' => 112.741086,
                'geofence_radius_m' => 150,
                'require_selfie_wfo' => false,
                'require_selfie_wfa' => true,
                'is_head_office' => false,
                'is_active' => true,
            ],
        );

        $depts = [];
        foreach ([
            ['ENG', 'Engineering & IT'],
            ['HR', 'People & Culture'],
            ['FIN', 'Finance & Accounting'],
            ['SLS', 'Sales & Marketing'],
            ['OPS', 'Operations'],
        ] as [$code, $name]) {
            $depts[$code] = Department::query()->updateOrCreate(
                ['company_id' => $company->id, 'code' => $code],
                ['name' => $name, 'is_active' => true],
            );
        }

        $positions = [];
        foreach ([
            ['DIR', 'Director', 5, 'Executive'],
            ['MGR', 'Manager', 4, 'Manager'],
            ['LEAD', 'Team Lead', 3, 'Lead'],
            ['SR', 'Senior Specialist', 2, 'Senior'],
            ['STF', 'Staff', 1, 'Staff'],
        ] as [$code, $name, $rank, $level]) {
            $positions[$code] = JobPosition::query()->updateOrCreate(
                ['company_id' => $company->id, 'code' => $code],
                ['name' => $name, 'level_rank' => $rank, 'level_name' => $level],
            );
        }

        $defaultSchedule = WorkSchedule::query()->updateOrCreate(
            ['company_id' => $company->id, 'branch_id' => null, 'name' => 'Jam Kantor Reguler (Sen-Jum)'],
            [
                'start_time' => '08:30:00',
                'end_time' => '17:30:00',
                'break_minutes' => 60,
                'late_grace_minutes' => 10,
                'is_default' => true,
            ],
        );

        foreach ([
            ['2026-01-01', 'Tahun Baru 2026', false],
            ['2026-03-19', 'Hari Suci Nyepi', false],
            ['2026-03-20', 'Idul Fitri 1447 H', false],
            ['2026-05-01', 'Hari Buruh Internasional', false],
            ['2026-08-17', 'Hari Kemerdekaan RI', false],
            ['2026-12-25', 'Hari Raya Natal', false],
        ] as [$date, $name, $joint]) {
            Holiday::query()->updateOrCreate(
                ['company_id' => $company->id, 'branch_id' => null, 'holiday_date' => $date],
                ['name' => $name, 'is_joint_leave' => $joint],
            );
        }

        foreach ([
            ['annual', 'Cuti Tahunan', 12, true, true, false, 3],
            ['sick', 'Cuti Sakit', 0, false, true, true, 0],
            ['marriage', 'Cuti Menikah', 3, false, true, true, 0],
            ['maternity', 'Cuti Melahirkan', 90, false, true, true, 0],
            ['bereavement', 'Cuti Duka', 2, false, true, false, 0],
            ['unpaid', 'Izin Tidak Dibayar', 0, false, false, false, 0],
        ] as [$code, $name, $quota, $deducts, $paid, $att, $carry]) {
            LeaveType::query()->updateOrCreate(
                ['company_id' => $company->id, 'code' => $code],
                [
                    'name' => $name,
                    'default_quota_days' => $quota,
                    'deducts_annual' => $deducts,
                    'is_paid' => $paid,
                    'requires_attachment' => $att,
                    'max_carry_over_days' => $carry,
                    'is_active' => true,
                ],
            );
        }

        foreach ([
            ['medical', 'Kesehatan / Medis', 1000000, 6000000, true, false],
            ['transport', 'Transport Dinas', 1500000, null, true, false],
            ['meal_client', 'Jamuan Klien', 1000000, null, true, false],
            ['internet', 'Internet & Pulsa Kerja', 300000, null, true, false],
            ['office_supply', 'Perlengkapan Kerja', 500000, null, true, false],
        ] as [$code, $name, $monthly, $annual, $receipt, $taxable]) {
            ReimbursementCategory::query()->updateOrCreate(
                ['company_id' => $company->id, 'code' => $code],
                [
                    'name' => $name,
                    'monthly_limit' => $monthly,
                    'annual_limit' => $annual,
                    'requires_receipt' => $receipt,
                    'is_taxable' => $taxable,
                    'is_active' => true,
                ],
            );
        }

        PayrollSetting::query()->updateOrCreate(
            ['company_id' => $company->id, 'branch_id' => null],
            [
                'payday_day' => 25,
                'attendance_cutoff_day' => 20,
                'prorate_divisor' => 21,
                'late_penalty_mode' => 'per_minute',
                'late_penalty_config' => ['rate_per_minute' => 2000, 'grace_minutes' => 10],
                'absent_deduction_mode' => 'prorate_daily',
                'jkk_rate' => 0.00240,
                'overtime_hourly_divisor' => 173.00,
            ],
        );

        $roleIds = Role::query()->pluck('id', 'slug');
        $demoPassword = Hash::make('password123');

        $makeUser = function (string $name, string $email, array $roleSlugs, array $branchIds = []) use ($demoPassword, $roleIds): User {
            $user = User::query()->updateOrCreate(
                ['email' => $email],
                [
                    'name' => $name,
                    'password' => $demoPassword,
                    'email_verified_at' => now(),
                    'is_active' => true,
                ],
            );
            $user->roles()->sync(collect($roleSlugs)->map(fn ($s) => $roleIds[$s])->all());
            if (! empty($branchIds)) {
                $user->branchScopes()->sync($branchIds);
            }

            return $user;
        };

        $adminUser = $makeUser('Hoiril Mochtar', 'admin@nusantaradigital.test', [Role::SUPER_ADMIN]);
        $hrUser = $makeUser('Ratna Sari', 'hr@nusantaradigital.test', [Role::HR_ADMIN]);
        $finUser = $makeUser('Budi Santoso', 'finance@nusantaradigital.test', [Role::PAYROLL_FINANCE]);
        $bdgAdminUser = $makeUser('Siti Rahma', 'admin.bdg@nusantaradigital.test', [Role::BRANCH_ADMIN], [$bdg->id]);
        $mgrUser = $makeUser('Agus Wijaya', 'agus@nusantaradigital.test', [Role::MANAGER]);
        $empUser = $makeUser('Dimas Pratama', 'dimas@nusantaradigital.test', [Role::EMPLOYEE]);
        $nadiaUser = $makeUser('Nadia Putri', 'nadia@nusantaradigital.test', [Role::EMPLOYEE]);

        $employeesData = [
            ['EMP-001', '1001', 'Hoiril Mochtar', 'admin@nusantaradigital.test', $jkt, 'ENG', 'DIR', 'pkwtt', 'hybrid', 'K/1', '3171010101890001', '012345678901234', 'BCA', '5270123456', 32000000, 5000000, $adminUser, null],
            ['EMP-002', '1002', 'Ratna Sari', 'hr@nusantaradigital.test', $jkt, 'HR', 'MGR', 'pkwtt', 'wfo', 'K/0', '3171024205910002', '012345678901235', 'Mandiri', '1240009876543', 18000000, 2500000, $hrUser, 'EMP-001'],
            ['EMP-003', '1003', 'Budi Santoso', 'finance@nusantaradigital.test', $jkt, 'FIN', 'MGR', 'pkwtt', 'wfo', 'K/2', '3171031108880003', '012345678901236', 'BCA', '5270654321', 19000000, 2500000, $finUser, 'EMP-001'],
            ['EMP-004', '1004', 'Dimas Pratama', 'dimas@nusantaradigital.test', $jkt, 'ENG', 'SR', 'pkwtt', 'hybrid', 'TK/0', '3171042003950004', '012345678901237', 'BNI', '0887766554', 14000000, 1500000, $empUser, 'EMP-001'],
            ['EMP-005', '1005', 'Nadia Putri', 'nadia@nusantaradigital.test', $jkt, 'SLS', 'LEAD', 'pkwtt', 'hybrid', 'TK/0', '3171055507940005', null, 'BCA', '5270987612', 12500000, 1000000, $nadiaUser, 'EMP-002'],
            ['EMP-006', '1006', 'Rizky Hidayat', 'rizky@nusantaradigital.test', $jkt, 'OPS', 'STF', 'pkwt', 'wfo', 'TK/0', '3171061909970006', null, 'BRI', '033001023456501', 7200000, 500000, null, 'EMP-002'],
            ['EMP-007', '2001', 'Siti Rahma', 'admin.bdg@nusantaradigital.test', $bdg, 'HR', 'LEAD', 'pkwtt', 'wfo', 'K/1', '3273014804920007', '012345678901240', 'BCA', '7770123499', 11000000, 1000000, $bdgAdminUser, 'EMP-002'],
            ['EMP-008', '2002', 'Fajar Nugroho', 'fajar@nusantaradigital.test', $bdg, 'ENG', 'SR', 'pkwtt', 'hybrid', 'K/0', '3273021406930008', '012345678901241', 'Mandiri', '1310004567890', 13000000, 1000000, null, 'EMP-001'],
            ['EMP-009', '2003', 'Aulia Kusuma', 'aulia@nusantaradigital.test', $bdg, 'SLS', 'STF', 'pkwt', 'hybrid', 'TK/0', '3273036211980009', null, 'BCA', '7770876543', 6500000, 500000, null, 'EMP-007'],
            ['EMP-010', '3001', 'Agus Wijaya', 'agus@nusantaradigital.test', $sby, 'OPS', 'MGR', 'pkwtt', 'wfo', 'K/3', '3578010501870010', '012345678901245', 'BCA', '0880123456', 16000000, 2000000, $mgrUser, 'EMP-001'],
            ['EMP-011', '3002', 'Dewi Lestari', 'dewi@nusantaradigital.test', $sby, 'FIN', 'STF', 'pkwtt', 'wfo', 'TK/1', '3578025903960011', null, 'Mandiri', '1420009988776', 7500000, 600000, null, 'EMP-003'],
            ['EMP-012', '3003', 'Yoga Mahendra', 'yoga@nusantaradigital.test', $sby, 'SLS', 'STF', 'probation', 'wfa', 'TK/0', '3578031708990012', null, 'BNI', '1122334455', 5800000, 400000, null, 'EMP-010'],
        ];

        $created = [];
        foreach ($employeesData as [$nip, $pin, $name, $email, $branch, $deptCode, $posCode, $status, $mode, $ptkp, $nik, $npwp, $bank, $accNo, $base, $fixed, $user, $mgrNip]) {
            $employee = Employee::query()->updateOrCreate(
                ['company_id' => $company->id, 'nip' => $nip],
                [
                    'branch_id' => $branch->id,
                    'department_id' => $depts[$deptCode]->id,
                    'job_position_id' => $positions[$posCode]->id,
                    'work_schedule_id' => $defaultSchedule->id,
                    'manager_id' => $mgrNip && isset($created[$mgrNip]) ? $created[$mgrNip]->id : null,
                    'user_id' => $user?->id,
                    'fingerprint_pin' => $pin,
                    'full_name' => $name,
                    'work_email' => $email,
                    'phone' => '0812'.substr($nip, -3).'8899',
                    'employment_status' => $status,
                    'work_mode' => $mode,
                    'join_date' => $status === 'probation' ? '2026-11-01' : '2024-02-01',
                    'contract_end_date' => in_array($status, ['pkwt', 'probation'], true) ? '2027-02-01' : null,
                    'ptkp_status' => $ptkp,
                    'nik_encrypted' => $nik,
                    'npwp_encrypted' => $npwp,
                    'bank_name' => $bank,
                    'bank_account_holder' => $name,
                    'bank_account_encrypted' => $accNo,
                    'bpjs_kes_active' => true,
                    'bpjs_tk_active' => true,
                    'is_active' => true,
                ],
            );
            $created[$nip] = $employee;

            EmployeeCompensation::query()->updateOrCreate(
                ['employee_id' => $employee->id, 'effective_from' => '2026-01-01'],
                [
                    'base_salary' => $base,
                    'fixed_allowance' => $fixed,
                    'daily_meal_allowance' => 35000,
                    'daily_transport_allow' => 25000,
                    'notes' => 'Data awal demo',
                    'created_by' => $adminUser->id,
                ],
            );
        }
    }
}
