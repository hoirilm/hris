<?php

namespace Database\Seeders;

use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeAsset;
use App\Models\EmployeeCompensation;
use App\Models\EmployeeEducation;
use App\Models\EmployeeFamilyMember;
use App\Models\EmployeeLoan;
use App\Models\Holiday;
use App\Models\JobPosition;
use App\Models\LeaveBalance;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\LoanInstallment;
use App\Models\OvertimeRequest;
use App\Models\PayrollRun;
use App\Models\PayrollSetting;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use App\Models\WorkSchedule;
use App\Services\PayrollCalculatorService;
use Faker\Factory as FakerFactory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $faker = FakerFactory::create('id_ID');
        $faker->seed(20261231);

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

        $holidays = [
            ['2026-01-01', 'Tahun Baru 2026', false],
            ['2026-03-19', 'Hari Suci Nyepi', false],
            ['2026-03-20', 'Idul Fitri 1447 H', false],
            ['2026-05-01', 'Hari Buruh Internasional', false],
            ['2026-08-17', 'Hari Kemerdekaan RI', false],
            ['2026-12-25', 'Hari Raya Natal', false],
        ];
        $holidayDates = [];
        foreach ($holidays as [$date, $name, $joint]) {
            Holiday::query()->updateOrCreate(
                ['company_id' => $company->id, 'branch_id' => null, 'holiday_date' => $date],
                ['name' => $name, 'is_joint_leave' => $joint],
            );
            $holidayDates[$date] = true;
        }

        $leaveTypes = [];
        foreach ([
            ['annual', 'Cuti Tahunan', 12, true, true, false, 3],
            ['sick', 'Cuti Sakit', 0, false, true, true, 0],
            ['marriage', 'Cuti Menikah', 3, false, true, true, 0],
            ['maternity', 'Cuti Melahirkan', 90, false, true, true, 0],
            ['bereavement', 'Cuti Duka', 2, false, true, false, 0],
            ['unpaid', 'Izin Tidak Dibayar', 0, false, false, false, 0],
        ] as [$code, $name, $quota, $deducts, $paid, $att, $carry]) {
            $leaveTypes[$code] = LeaveType::query()->updateOrCreate(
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

        $reimbCats = [];
        foreach ([
            ['medical', 'Kesehatan / Medis', 1000000, 6000000, true, false],
            ['transport', 'Transport Dinas', 1500000, null, true, false],
            ['meal_client', 'Jamuan Klien', 1000000, null, true, false],
            ['internet', 'Internet & Pulsa Kerja', 300000, null, true, false],
            ['office_supply', 'Perlengkapan Kerja', 500000, null, true, false],
        ] as [$code, $name, $monthly, $annual, $receipt, $taxable]) {
            $reimbCats[$code] = ReimbursementCategory::query()->updateOrCreate(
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
                'late_penalty_config' => [
                    'rate_per_minute' => 2000,
                    'flat_per_day' => 25000,
                    'absent_fixed_amount' => 0,
                    'max_loan_ratio_pct' => 30,
                    'default_bank_format' => 'bca',
                    'payroll_approver_mode' => 'hr_or_director',
                    'prevent_self_approval' => false,
                ],
                'absent_deduction_mode' => 'prorate_daily',
                'jkk_rate' => 0.00240,
                'overtime_hourly_divisor' => 173.00,
            ],
        );

        // Example branch-level payroll setting override for Bandung
        PayrollSetting::query()->updateOrCreate(
            ['company_id' => $company->id, 'branch_id' => $bdg->id],
            [
                'payday_day' => 28,
                'attendance_cutoff_day' => 20,
                'prorate_divisor' => 21,
                'late_penalty_mode' => 'flat_per_day',
                'late_penalty_config' => [
                    'rate_per_minute' => 2000,
                    'flat_per_day' => 30000,
                    'absent_fixed_amount' => 0,
                ],
                'absent_deduction_mode' => 'prorate_daily',
                'jkk_rate' => 0.00540,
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

        // 20 Realistic Employee Accounts covering EVERY role, department, position, branch, status & tax method
        $accounts = [
            // [nip, pin, name, email, gender, branch, dept, pos, status, mode, ptkp, tax_method, join, contract_end, bank, bank_branch, base, fixed, roles, branchScope, mgrNip]
            ['EMP-001', '1001', 'Hoiril Mochtar', 'admin@nusantaradigital.test', 'male', $jkt, 'ENG', 'DIR', 'pkwtt', 'hybrid', 'K/1', 'gross', '2022-01-10', null, 'BCA', 'KCU SCBD Jakarta', 35000000, 6000000, [Role::SUPER_ADMIN], [], null],
            ['EMP-002', '1002', 'Ratna Sari', 'hr@nusantaradigital.test', 'female', $jkt, 'HR', 'MGR', 'pkwtt', 'wfo', 'K/0', 'gross', '2022-06-01', null, 'Mandiri', 'KC Sudirman', 20000000, 3000000, [Role::HR_ADMIN], [], 'EMP-001'],
            ['EMP-003', '1003', 'Budi Santoso', 'finance@nusantaradigital.test', 'male', $jkt, 'FIN', 'MGR', 'pkwtt', 'wfo', 'K/2', 'gross_up', '2022-08-15', null, 'BCA', 'KCU Thamrin', 21000000, 3000000, [Role::PAYROLL_FINANCE], [], 'EMP-001'],
            ['EMP-004', '1004', 'Raka Pratama', 'raka@nusantaradigital.test', 'male', $jkt, 'ENG', 'LEAD', 'pkwtt', 'hybrid', 'K/0', 'gross', '2023-02-01', null, 'BCA', 'KCP Kuningan', 18000000, 2000000, [Role::MANAGER], [], 'EMP-001'],
            ['EMP-005', '1005', 'Dimas Pratama', 'dimas@nusantaradigital.test', 'male', $jkt, 'ENG', 'SR', 'pkwtt', 'hybrid', 'TK/0', 'gross', '2024-03-01', null, 'BNI', 'KC Senayan', 14500000, 1500000, [Role::EMPLOYEE], [], 'EMP-004'],
            ['EMP-006', '1006', 'Nadia Putri', 'nadia@nusantaradigital.test', 'female', $jkt, 'SLS', 'LEAD', 'pkwtt', 'hybrid', 'TK/0', 'gross', '2023-05-15', null, 'BCA', 'KCP Kemang', 13500000, 1200000, [Role::EMPLOYEE], [], 'EMP-002'],
            ['EMP-007', '1007', 'Rizky Hidayat', 'rizky@nusantaradigital.test', 'male', $jkt, 'OPS', 'STF', 'pkwt', 'wfo', 'TK/0', 'gross', '2025-02-01', '2027-02-01', 'BRI', 'KC Gatot Subroto', 7500000, 600000, [Role::EMPLOYEE], [], 'EMP-002'],
            ['EMP-008', '1008', 'Putri Maharani', 'putri@nusantaradigital.test', 'female', $jkt, 'FIN', 'SR', 'pkwtt', 'hybrid', 'K/1', 'nett', '2023-09-01', null, 'Mandiri', 'KC Plaza Mandiri', 13000000, 1200000, [Role::EMPLOYEE], [], 'EMP-003'],
            ['EMP-009', '1009', 'Bagas Saputra', 'bagas@nusantaradigital.test', 'male', $jkt, 'SLS', 'STF', 'probation', 'wfa', 'TK/0', 'gross', '2026-10-05', '2027-01-05', 'BNI', 'KC Tebet', 6500000, 500000, [Role::EMPLOYEE], [], 'EMP-006'],

            ['EMP-010', '2001', 'Siti Rahma', 'admin.bdg@nusantaradigital.test', 'female', $bdg, 'HR', 'LEAD', 'pkwtt', 'wfo', 'K/1', 'gross', '2023-01-16', null, 'BCA', 'KCU Dago Bandung', 12000000, 1200000, [Role::BRANCH_ADMIN], [$bdg->id], 'EMP-002'],
            ['EMP-011', '2002', 'Fajar Nugroho', 'fajar@nusantaradigital.test', 'male', $bdg, 'ENG', 'MGR', 'pkwtt', 'hybrid', 'K/2', 'gross_up', '2022-11-01', null, 'Mandiri', 'KC Asia Afrika', 19500000, 2500000, [Role::MANAGER], [], 'EMP-001'],
            ['EMP-012', '2003', 'Aulia Kusuma', 'aulia@nusantaradigital.test', 'female', $bdg, 'SLS', 'STF', 'pkwt', 'hybrid', 'TK/0', 'gross', '2025-04-01', '2027-04-01', 'BCA', 'KCP Dipatiukur', 6800000, 500000, [Role::EMPLOYEE], [], 'EMP-010'],
            ['EMP-013', '2004', 'Taufik Ramadhan', 'taufik@nusantaradigital.test', 'male', $bdg, 'ENG', 'SR', 'pkwtt', 'hybrid', 'K/0', 'gross', '2024-01-15', null, 'BNI', 'KC Bandung', 13500000, 1200000, [Role::EMPLOYEE], [], 'EMP-011'],
            ['EMP-014', '2005', 'Intan Permata', 'intan@nusantaradigital.test', 'female', $bdg, 'OPS', 'STF', 'intern', 'wfo', 'TK/0', 'gross', '2026-09-01', '2027-03-01', 'BRI', 'KC Naripan', 4500000, 300000, [Role::EMPLOYEE], [], 'EMP-010'],

            ['EMP-015', '3001', 'Agus Wijaya', 'agus@nusantaradigital.test', 'male', $sby, 'OPS', 'MGR', 'pkwtt', 'wfo', 'K/3', 'gross', '2022-04-01', null, 'BCA', 'KCU Darmo Surabaya', 17500000, 2200000, [Role::MANAGER], [], 'EMP-001'],
            ['EMP-016', '3002', 'Larasati Dewi', 'admin.sby@nusantaradigital.test', 'female', $sby, 'HR', 'SR', 'pkwtt', 'wfo', 'K/0', 'gross', '2023-07-01', null, 'Mandiri', 'KC Tunjungan', 11500000, 1000000, [Role::BRANCH_ADMIN], [$sby->id], 'EMP-002'],
            ['EMP-017', '3003', 'Dewi Lestari', 'dewi@nusantaradigital.test', 'female', $sby, 'FIN', 'STF', 'pkwtt', 'wfo', 'TK/1', 'gross', '2024-05-01', null, 'Mandiri', 'KC Basuki Rahmat', 8500000, 800000, [Role::PAYROLL_FINANCE], [], 'EMP-003'],
            ['EMP-018', '3004', 'Yoga Mahendra', 'yoga@nusantaradigital.test', 'male', $sby, 'SLS', 'STF', 'probation', 'wfa', 'TK/0', 'gross', '2026-10-12', '2027-01-12', 'BNI', 'KC Gubeng', 6200000, 500000, [Role::EMPLOYEE], [], 'EMP-015'],
            ['EMP-019', '3005', 'Hendra Gunawan', 'hendra@nusantaradigital.test', 'male', $sby, 'OPS', 'SR', 'pkwtt', 'wfo', 'K/1', 'gross', '2024-02-12', null, 'BRI', 'KC Pemuda Surabaya', 11000000, 1000000, [Role::EMPLOYEE], [], 'EMP-015'],
            ['EMP-020', '3006', 'Melati Kusumawati', 'melati@nusantaradigital.test', 'female', $sby, 'ENG', 'LEAD', 'pkwtt', 'hybrid', 'TK/0', 'nett', '2026-11-16', null, 'BCA', 'KCP Manyar', 15500000, 1500000, [Role::EMPLOYEE], [], 'EMP-011'],
        ];

        $universities = [
            ['Universitas Indonesia', 'Ilmu Komputer'],
            ['Institut Teknologi Bandung', 'Teknik Informatika'],
            ['Universitas Gadjah Mada', 'Manajemen'],
            ['Institut Teknologi Sepuluh Nopember', 'Sistem Informasi'],
            ['Universitas Padjadjaran', 'Akuntansi'],
            ['Universitas Bina Nusantara', 'Teknik Informatika'],
            ['Universitas Airlangga', 'Psikologi'],
            ['Universitas Diponegoro', 'Ekonomi'],
        ];

        $faskesList = [
            'JKT' => ['Klinik Medika SCBD', 'RS Jakarta Medical Center', 'Puskesmas Kebayoran Baru'],
            'BDG' => ['Klinik Padjadjaran Dago', 'RS Borromeus Bandung', 'Puskesmas Coblong'],
            'SBY' => ['Klinik Utama Darmo', 'RS Siloam Surabaya', 'Puskesmas Genteng'],
        ];

        $usersByNip = [];
        $employeesByNip = [];

        foreach ($accounts as $idx => $row) {
            [$nip, $pin, $name, $email, $gender, $branch, $deptCode, $posCode, $status, $mode, $ptkp, $taxMethod, $joinDate, $contractEnd, $bank, $bankBranch, $base, $fixed, $roles, $branchScope, $mgrNip] = $row;

            $user = $makeUser($name, $email, $roles, $branchScope);
            $usersByNip[$nip] = $user;

            $isMarried = str_starts_with($ptkp, 'K/');
            $dependents = (int) substr($ptkp, -1);
            $nikPrefix = match ($branch->code) {
                'BDG' => '3273',
                'SBY' => '3578',
                default => '3171',
            };
            $birthYear = match ($posCode) {
                'DIR' => 1987,
                'MGR' => $faker->numberBetween(1986, 1991),
                'LEAD' => $faker->numberBetween(1990, 1994),
                'SR' => $faker->numberBetween(1992, 1996),
                default => $faker->numberBetween(1997, 2002),
            };
            $birthDate = sprintf('%04d-%02d-%02d', $birthYear, $faker->numberBetween(1, 12), $faker->numberBetween(1, 28));
            $nik = $nikPrefix.sprintf('%02d%02d%02d%04d', $faker->numberBetween(1, 28), $faker->numberBetween(1, 12), $birthYear % 100, $idx + 101);
            $npwp = $status === 'intern' ? null : sprintf('01%013d', 234567890000 + $idx * 137);
            $accNo = sprintf('%s%06d', match ($bank) {
                'BCA' => '5270',
                'Mandiri' => '124000',
                'BNI' => '0887',
                default => '033001',
            }, 100100 + $idx * 2731);

            $employee = Employee::query()->updateOrCreate(
                ['company_id' => $company->id, 'nip' => $nip],
                [
                    'branch_id' => $branch->id,
                    'department_id' => $depts[$deptCode]->id,
                    'job_position_id' => $positions[$posCode]->id,
                    'work_schedule_id' => $defaultSchedule->id,
                    'manager_id' => $mgrNip && isset($employeesByNip[$mgrNip]) ? $employeesByNip[$mgrNip]->id : null,
                    'user_id' => $user->id,
                    'fingerprint_pin' => $pin,
                    'full_name' => $name,
                    'work_email' => $email,
                    'phone' => '08'.($idx % 2 === 0 ? '12' : '57').$faker->numerify('########'),
                    'gender' => $gender,
                    'birth_date' => $birthDate,
                    'marital_status' => $isMarried ? 'married' : 'single',
                    'address' => $faker->streetAddress().', '.$branch->city,
                    'employment_status' => $status,
                    'work_mode' => $mode,
                    'join_date' => $joinDate,
                    'contract_end_date' => $contractEnd,
                    'ptkp_status' => $ptkp,
                    'tax_method' => $taxMethod,
                    'nik_encrypted' => $nik,
                    'npwp_encrypted' => $npwp,
                    'npwp_type' => $npwp === null ? 'none' : ($gender === 'female' && $isMarried ? 'joint' : 'personal'),
                    'bank_name' => $bank,
                    'bank_branch' => $bankBranch,
                    'bank_account_holder' => $name,
                    'bank_account_encrypted' => $accNo,
                    'bpjs_kes_active' => $status !== 'intern',
                    'bpjs_kes_number' => $status !== 'intern' ? sprintf('000145%07d', 200100 + $idx * 19) : null,
                    'bpjs_kes_faskes' => $faskesList[$branch->code][$idx % 3],
                    'bpjs_kes_family_count' => $isMarried ? $dependents : 0,
                    'bpjs_tk_active' => $status !== 'intern',
                    'bpjs_tk_number' => $status !== 'intern' ? sprintf('22019%06d', 310100 + $idx * 17) : null,
                    'bpjs_tk_npp' => 'NPP-88012345',
                    'bpjs_tk_jht_active' => true,
                    'bpjs_tk_jp_active' => $status !== 'intern',
                    'bpjs_tk_jkk_active' => true,
                    'bpjs_tk_jkm_active' => true,
                    'is_active' => true,
                ],
            );
            $employeesByNip[$nip] = $employee;

            EmployeeCompensation::query()->updateOrCreate(
                ['employee_id' => $employee->id, 'effective_from' => '2026-01-01'],
                [
                    'base_salary' => $base,
                    'fixed_allowance' => $fixed,
                    'daily_meal_allowance' => $posCode === 'DIR' ? 50000 : ($posCode === 'MGR' ? 40000 : 35000),
                    'daily_transport_allow' => $mode === 'wfa' ? 0 : ($posCode === 'DIR' ? 35000 : 25000),
                    'notes' => 'Kompensasi aktif 2026',
                    'created_by' => $usersByNip['EMP-001']->id,
                ],
            );

            // Family members
            if ($isMarried) {
                EmployeeFamilyMember::query()->create([
                    'employee_id' => $employee->id,
                    'full_name' => $faker->name($gender === 'male' ? 'female' : 'male'),
                    'relationship' => 'spouse',
                    'birth_date' => sprintf('%04d-%02d-%02d', $birthYear + 1, $faker->numberBetween(1, 12), $faker->numberBetween(1, 28)),
                    'phone' => '0813'.$faker->numerify('########'),
                    'is_emergency_contact' => true,
                    'is_bpjs_dependent' => true,
                ]);
                for ($c = 1; $c <= min(2, $dependents); $c++) {
                    EmployeeFamilyMember::query()->create([
                        'employee_id' => $employee->id,
                        'full_name' => $faker->firstName().' '.explode(' ', $name)[count(explode(' ', $name)) - 1],
                        'relationship' => 'child',
                        'birth_date' => sprintf('%04d-%02d-%02d', 2018 + $c * 2, $faker->numberBetween(1, 12), $faker->numberBetween(1, 28)),
                        'is_emergency_contact' => false,
                        'is_bpjs_dependent' => true,
                    ]);
                }
            } else {
                EmployeeFamilyMember::query()->create([
                    'employee_id' => $employee->id,
                    'full_name' => $faker->name('female'),
                    'relationship' => 'parent',
                    'birth_date' => sprintf('%04d-%02d-%02d', $birthYear - 27, $faker->numberBetween(1, 12), $faker->numberBetween(1, 28)),
                    'phone' => '0815'.$faker->numerify('########'),
                    'is_emergency_contact' => true,
                    'is_bpjs_dependent' => false,
                ]);
            }

            // Education history
            [$campus, $major] = $universities[$idx % count($universities)];
            $gradYear = $birthYear + 22;
            EmployeeEducation::query()->create([
                'employee_id' => $employee->id,
                'degree' => $status === 'intern' ? 'd3' : ($posCode === 'DIR' ? 's2' : 's1'),
                'institution' => $campus,
                'major' => match ($deptCode) {
                    'FIN' => 'Akuntansi',
                    'HR' => 'Psikologi',
                    'SLS' => 'Manajemen',
                    'OPS' => 'Teknik Industri',
                    default => $major,
                },
                'start_year' => $gradYear - 4,
                'end_year' => min(2025, $gradYear),
                'gpa' => number_format($faker->randomFloat(2, 3.15, 3.92), 2),
            ]);

            // Office assets
            $laptopModel = match ($posCode) {
                'DIR', 'MGR' => 'MacBook Pro 14" M3',
                'LEAD', 'SR' => $deptCode === 'ENG' ? 'MacBook Air 13" M3' : 'Lenovo ThinkPad T14',
                default => 'Dell Latitude 5430',
            };
            EmployeeAsset::query()->create([
                'employee_id' => $employee->id,
                'asset_name' => $laptopModel,
                'category' => 'laptop',
                'asset_code' => sprintf('NDM-LTP-%03d', $idx + 1),
                'assigned_date' => $joinDate,
                'condition' => 'good',
                'status' => 'borrowed',
                'notes' => 'Unit inventaris kantor + charger',
                'created_by' => ($usersByNip['EMP-002'] ?? $usersByNip['EMP-001'])->id,
            ]);
            if (in_array($posCode, ['DIR', 'MGR', 'LEAD'], true)) {
                EmployeeAsset::query()->create([
                    'employee_id' => $employee->id,
                    'asset_name' => 'Monitor Dell UltraSharp 27"',
                    'category' => 'monitor',
                    'asset_code' => sprintf('NDM-MON-%03d', $idx + 1),
                    'assigned_date' => $joinDate,
                    'condition' => 'good',
                    'status' => 'borrowed',
                    'created_by' => ($usersByNip['EMP-002'] ?? $usersByNip['EMP-001'])->id,
                ]);
            }

            // Leave balances for 2026
            LeaveBalance::query()->updateOrCreate(
                ['employee_id' => $employee->id, 'leave_type_id' => $leaveTypes['annual']->id, 'year' => 2026],
                [
                    'quota_days' => $status === 'intern' ? 0 : 12,
                    'carry_over' => $status === 'pkwtt' ? $faker->numberBetween(0, 2) : 0,
                    'used_days' => $status === 'pkwtt' ? $faker->numberBetween(1, 5) : 0,
                ],
            );
        }

        // Seed 3 months of realistic Attendance Records (2026-10-01 to 2026-12-30)
        $attStart = Carbon::create(2026, 10, 1);
        $attEnd = Carbon::create(2026, 12, 30);
        foreach ($employeesByNip as $employee) {
            $empJoin = Carbon::parse($employee->join_date)->startOfDay();
            $branch = Branch::query()->find($employee->branch_id);
            $cursor = $attStart->copy();

            while ($cursor->lessThanOrEqualTo($attEnd)) {
                $dateStr = $cursor->toDateString();
                if (! $cursor->isWeekend() && ! isset($holidayDates[$dateStr]) && $cursor->greaterThanOrEqualTo($empJoin)) {
                    $roll = $faker->numberBetween(1, 100);
                    $isWfaDay = $employee->work_mode === 'wfa' || ($employee->work_mode === 'hybrid' && $cursor->isFriday());
                    $status = 'present';
                    $lateMin = 0;
                    $inHour = 8;
                    $inMin = $faker->numberBetween(10, 28);
                    $outHour = 17;
                    $outMin = $faker->numberBetween(30, 58);

                    if ($roll <= 2) {
                        $status = 'absent';
                    } elseif ($roll <= 6) {
                        $status = 'sick';
                    } elseif ($roll <= 16) {
                        $status = 'late';
                        $lateMin = $faker->numberBetween(12, 42);
                        $inMin = 30 + $lateMin;
                        if ($inMin >= 60) {
                            $inHour = 9;
                            $inMin -= 60;
                        }
                    } elseif ($isWfaDay) {
                        $status = 'wfa';
                    }

                    $clockIn = in_array($status, ['absent', 'sick'], true)
                        ? null
                        : $cursor->copy()->setTime($inHour, $inMin, $faker->numberBetween(0, 59));
                    $clockOut = in_array($status, ['absent', 'sick'], true)
                        ? null
                        : $cursor->copy()->setTime($outHour, $outMin, $faker->numberBetween(0, 59));
                    $workMin = ($clockIn && $clockOut) ? max(0, (int) $clockIn->diffInMinutes($clockOut) - 60) : 0;

                    AttendanceRecord::query()->create([
                        'employee_id' => $employee->id,
                        'branch_id' => $employee->branch_id,
                        'work_date' => $dateStr,
                        'work_mode' => $isWfaDay ? 'wfa' : 'wfo',
                        'status' => $status,
                        'clock_in_at' => $clockIn,
                        'clock_in_lat' => $clockIn ? (float) $branch->latitude + $faker->randomFloat(5, -0.0005, 0.0005) : null,
                        'clock_in_lng' => $clockIn ? (float) $branch->longitude + $faker->randomFloat(5, -0.0005, 0.0005) : null,
                        'clock_in_source' => $clockIn ? ($isWfaDay ? 'mobile_pwa' : 'fingerprint') : null,
                        'clock_out_at' => $clockOut,
                        'clock_out_lat' => $clockOut ? (float) $branch->latitude + $faker->randomFloat(5, -0.0005, 0.0005) : null,
                        'clock_out_lng' => $clockOut ? (float) $branch->longitude + $faker->randomFloat(5, -0.0005, 0.0005) : null,
                        'clock_out_source' => $clockOut ? ($isWfaDay ? 'mobile_pwa' : 'fingerprint') : null,
                        'late_minutes' => $lateMin,
                        'work_minutes' => $workMin,
                    ]);
                }
                $cursor->addDay();
            }
        }

        // Seed realistic Leave Requests (approved, unpaid approved, pending_manager, pending_hr, rejected)
        $leaveSeed = [
            ['EMP-005', 'annual', '2026-10-14', '2026-10-15', 2, 'Acara keluarga di Yogyakarta', 'approved', 'EMP-004', 'EMP-002'],
            ['EMP-006', 'sick', '2026-11-04', '2026-11-04', 1, 'Demam dan istirahat dokter', 'approved', 'EMP-002', 'EMP-002'],
            ['EMP-012', 'unpaid', '2026-12-07', '2026-12-08', 2, 'Keperluan mendesak di luar kota', 'approved', 'EMP-010', 'EMP-002'],
            ['EMP-005', 'annual', '2027-01-08', '2027-01-08', 1, 'Liburan keluarga awal tahun', 'pending_manager', null, null],
            ['EMP-013', 'annual', '2027-01-12', '2027-01-14', 3, 'Pulang kampung', 'pending_hr', 'EMP-011', null],
            ['EMP-019', 'annual', '2026-11-23', '2026-11-24', 2, 'Urusan pribadi', 'rejected', 'EMP-015', null],
        ];
        foreach ($leaveSeed as [$empNip, $ltCode, $s, $e, $days, $reason, $status, $mgrApproverNip, $hrApproverNip]) {
            LeaveRequest::query()->create([
                'employee_id' => $employeesByNip[$empNip]->id,
                'leave_type_id' => $leaveTypes[$ltCode]->id,
                'start_date' => $s,
                'end_date' => $e,
                'days_count' => $days,
                'reason' => $reason,
                'status' => $status,
                'manager_approver_id' => $mgrApproverNip ? $usersByNip[$mgrApproverNip]->id : null,
                'manager_decided_at' => $mgrApproverNip ? now()->subDays(5) : null,
                'hr_approver_id' => $hrApproverNip ? $usersByNip[$hrApproverNip]->id : null,
                'hr_decided_at' => $hrApproverNip ? now()->subDays(4) : null,
                'decision_note' => $status === 'rejected' ? 'Bentrok jadwal audit operasional' : null,
            ]);
        }

        // Seed realistic Overtime Requests
        $overtimeSeed = [
            ['EMP-005', '2026-10-16', '18:00', '21:00', 180, 'Deploy rilis modul v2.4', 'approved', 'EMP-004', 'EMP-002'],
            ['EMP-005', '2026-11-12', '18:00', '20:30', 150, 'Hotfix integrasi pembayaran', 'approved', 'EMP-004', 'EMP-002'],
            ['EMP-013', '2026-12-10', '18:00', '21:00', 180, 'Migrasi database server Bandung', 'approved', 'EMP-011', 'EMP-002'],
            ['EMP-019', '2026-12-11', '18:00', '20:00', 120, 'Stock opname gudang Surabaya', 'approved', 'EMP-015', 'EMP-002'],
            ['EMP-007', '2026-12-22', '18:00', '20:30', 150, 'Persiapan logistik akhir tahun', 'pending_manager', null, null],
            ['EMP-008', '2026-12-23', '18:00', '21:00', 180, 'Tutup buku pajak tahunan', 'pending_hr', 'EMP-003', null],
        ];
        foreach ($overtimeSeed as [$empNip, $date, $st, $et, $mins, $reason, $status, $mgrNip, $hrNip]) {
            OvertimeRequest::query()->create([
                'employee_id' => $employeesByNip[$empNip]->id,
                'work_date' => $date,
                'start_time' => $st.':00',
                'end_time' => $et.':00',
                'duration_minutes' => $mins,
                'reason' => $reason,
                'status' => $status,
                'manager_approver_id' => $mgrNip ? $usersByNip[$mgrNip]->id : null,
                'manager_decided_at' => $mgrNip ? now()->subDays(3) : null,
                'hr_approver_id' => $hrNip ? $usersByNip[$hrNip]->id : null,
                'hr_decided_at' => $hrNip ? now()->subDays(2) : null,
            ]);
        }

        // Seed realistic Reimbursements
        $reimbSeed = [
            ['EMP-005', 'internet', '2026-10-08', 'Biznet Home', 295000, 'Internet WFH Oktober', 'paid', 'payroll', 'EMP-004', 'EMP-003'],
            ['EMP-006', 'meal_client', '2026-11-11', 'Hoshino Coffee SCBD', 485000, 'Meeting klien prospek Q4', 'paid', 'separate', 'EMP-002', 'EMP-003'],
            ['EMP-011', 'transport', '2026-12-03', 'Traveloka Kereta Argo', 350000, 'Perjalanan dinas BDG-JKT', 'approved', 'payroll', 'EMP-001', 'EMP-003'],
            ['EMP-008', 'medical', '2026-12-09', 'Apotek Kimia Farma', 275000, 'Pembelian obat rawat jalan', 'approved', 'payroll', 'EMP-003', 'EMP-003'],
            ['EMP-018', 'transport', '2026-12-18', 'Bluebird Surabaya', 180000, 'Kunjungan klien kawasan Rungkut', 'pending_finance', 'separate', 'EMP-015', null],
            ['EMP-009', 'office_supply', '2026-12-26', 'Gramedia Matraman', 240000, 'Mouse & kabel adapter kerja', 'pending_manager', 'separate', null, null],
        ];
        foreach ($reimbSeed as [$empNip, $catCode, $date, $merchant, $amount, $desc, $status, $payout, $mgrNip, $finNip]) {
            Reimbursement::query()->create([
                'employee_id' => $employeesByNip[$empNip]->id,
                'category_id' => $reimbCats[$catCode]->id,
                'transaction_date' => $date,
                'merchant' => $merchant,
                'amount' => $amount,
                'description' => $desc,
                'status' => $status,
                'payout_method' => $payout,
                'manager_approver_id' => $mgrNip ? $usersByNip[$mgrNip]->id : null,
                'finance_approver_id' => $finNip ? $usersByNip[$finNip]->id : null,
                'paid_at' => $status === 'paid' ? now()->subDays(15) : null,
            ]);
        }

        // Seed realistic Loans & Installments
        // 1. Paid off kasbon
        $loan1 = EmployeeLoan::query()->create([
            'employee_id' => $employeesByNip['EMP-007']->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 1000000,
            'tenor_months' => 1,
            'installment_amount' => 1000000,
            'remaining_amount' => 0,
            'start_period' => '2026-09',
            'reason' => 'Servis motor operasional',
            'status' => 'paid_off',
            'approved_by' => $usersByNip['EMP-003']->id,
            'approved_at' => now()->subMonths(4),
        ]);
        LoanInstallment::query()->create([
            'loan_id' => $loan1->id,
            'sequence_no' => 1,
            'period_key' => '2026-09',
            'amount' => 1000000,
            'status' => 'paid',
            'paid_at' => now()->subMonths(3),
        ]);

        // 2. Active multi-month loan (started 2026-10, 4 months)
        $loan2 = EmployeeLoan::query()->create([
            'employee_id' => $employeesByNip['EMP-005']->id,
            'loan_type' => 'loan',
            'principal_amount' => 4000000,
            'tenor_months' => 4,
            'installment_amount' => 1000000,
            'remaining_amount' => 4000000,
            'start_period' => '2026-10',
            'reason' => 'Renovasi rumah keluarga',
            'status' => 'active',
            'approved_by' => $usersByNip['EMP-003']->id,
            'approved_at' => now()->subMonths(3),
        ]);
        foreach (['2026-10', '2026-11', '2026-12', '2027-01'] as $i => $pk) {
            LoanInstallment::query()->create([
                'loan_id' => $loan2->id,
                'sequence_no' => $i + 1,
                'period_key' => $pk,
                'amount' => 1000000,
                'status' => 'scheduled',
            ]);
        }

        // 3. Pending kasbon awaiting Finance decision
        EmployeeLoan::query()->create([
            'employee_id' => $employeesByNip['EMP-012']->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 2500000,
            'tenor_months' => 2,
            'installment_amount' => 1250000,
            'remaining_amount' => 2500000,
            'start_period' => '2027-01',
            'reason' => 'Biaya pendidikan adik',
            'status' => 'pending',
        ]);

        // Generate REAL calculated payroll runs via PayrollCalculatorService
        $calculator = app(PayrollCalculatorService::class);
        $finUser = $usersByNip['EMP-003'];
        $dirUser = $usersByNip['EMP-001'];

        $octRun = PayrollRun::query()->create([
            'company_id' => $company->id,
            'period_key' => '2026-10',
            'run_type' => 'regular',
            'label' => 'Gaji Oktober 2026',
            'cutoff_start_date' => '2026-10-01',
            'cutoff_end_date' => '2026-10-20',
            'pay_date' => '2026-10-25',
            'status' => 'draft',
            'is_tax_reconcile' => false,
            'created_by' => $finUser->id,
        ]);
        $calculator->generateRun($octRun, $finUser);
        $calculator->submitForReview($octRun, $finUser);
        $calculator->finalizeRun($octRun, $dirUser);
        $calculator->markPaid($octRun, $finUser, '2026-10-25', 'BCA-PYR-202610-001', 'Transfer massal KlikBCA selesai');

        $novRun = PayrollRun::query()->create([
            'company_id' => $company->id,
            'period_key' => '2026-11',
            'run_type' => 'regular',
            'label' => 'Gaji November 2026',
            'cutoff_start_date' => '2026-10-21',
            'cutoff_end_date' => '2026-11-20',
            'pay_date' => '2026-11-25',
            'status' => 'draft',
            'is_tax_reconcile' => false,
            'created_by' => $finUser->id,
        ]);
        $calculator->generateRun($novRun, $finUser);
        $calculator->submitForReview($novRun, $finUser);
        $calculator->finalizeRun($novRun, $dirUser);
        $calculator->markPaid($novRun, $finUser, '2026-11-25', 'BCA-PYR-202611-001', 'Transfer massal KlikBCA selesai');

        // December regular run in 'review' state (ready to approve!)
        $decRun = PayrollRun::query()->create([
            'company_id' => $company->id,
            'period_key' => '2026-12',
            'run_type' => 'regular',
            'label' => 'Gaji Desember 2026',
            'cutoff_start_date' => '2026-11-21',
            'cutoff_end_date' => '2026-12-20',
            'pay_date' => '2026-12-25',
            'status' => 'draft',
            'is_tax_reconcile' => true,
            'created_by' => $finUser->id,
        ]);
        $calculator->generateRun($decRun, $finUser);
        $calculator->submitForReview($decRun, $finUser);

        // December THR run (draft)
        $thrRun = PayrollRun::query()->create([
            'company_id' => $company->id,
            'period_key' => '2026-12',
            'run_type' => 'thr',
            'label' => 'THR 2026',
            'cutoff_start_date' => '2026-12-01',
            'cutoff_end_date' => '2026-12-20',
            'pay_date' => '2026-12-18',
            'status' => 'draft',
            'is_tax_reconcile' => false,
            'created_by' => $finUser->id,
        ]);
        $calculator->generateRun($thrRun, $finUser);

        // December Bonus run (draft — ready for Isi Bonus Massal!)
        $bonusRun = PayrollRun::query()->create([
            'company_id' => $company->id,
            'period_key' => '2026-12',
            'run_type' => 'bonus',
            'label' => 'Bonus Akhir Tahun 2026',
            'cutoff_start_date' => '2026-12-01',
            'cutoff_end_date' => '2026-12-20',
            'pay_date' => '2026-12-30',
            'status' => 'draft',
            'is_tax_reconcile' => false,
            'created_by' => $finUser->id,
        ]);
        $calculator->generateRun($bonusRun, $finUser);
    }
}
