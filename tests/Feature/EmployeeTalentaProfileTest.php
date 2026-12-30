<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAsset;
use App\Models\EmployeeEducation;
use App\Models\EmployeeFamilyMember;
use App\Models\EmployeeLoan;
use App\Models\LeaveType;
use App\Models\OvertimeRequest;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EmployeeTalentaProfileTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Branch $jkt;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $this->company = Company::query()->create(['name' => 'PT Talenta Uji']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => true,
        ]);
    }

    private function makeEmp(string $roleSlug, string $nip): array
    {
        $user = User::factory()->create(['is_active' => true, 'email_verified_at' => now()]);
        $user->roles()->attach(Role::query()->where('slug', $roleSlug)->value('id'));

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $this->jkt->id,
            'user_id' => $user->id,
            'nip' => $nip,
            'full_name' => "Pegawai {$nip}",
            'work_email' => strtolower($nip).'@uji.test',
            'employment_status' => 'pkwtt',
            'work_mode' => 'hybrid',
            'join_date' => '2025-01-10',
            'ptkp_status' => 'TK/0',
        ]);

        return [$user, $emp];
    }

    public function test_hr_can_manage_family_education_payroll_info_and_assets(): void
    {
        [$hr] = $this->makeEmp(Role::HR_ADMIN, 'HR-01');
        [$empUser, $emp] = $this->makeEmp(Role::EMPLOYEE, 'EMP-01');
        [$colleague] = $this->makeEmp(Role::EMPLOYEE, 'EMP-02');

        // Family
        $this->actingAs($hr)->post("/karyawan/{$emp->public_id}/keluarga", [
            'full_name' => 'Siti Aisyah',
            'relationship' => 'spouse',
            'nik' => '3174010101900001',
            'phone' => '081234567890',
            'is_emergency_contact' => true,
            'is_bpjs_dependent' => true,
        ])->assertRedirect();
        $fam = EmployeeFamilyMember::query()->where('employee_id', $emp->id)->firstOrFail();

        // Education
        $this->actingAs($hr)->post("/karyawan/{$emp->public_id}/edukasi", [
            'degree' => 's1',
            'institution' => 'Institut Teknologi Bandung',
            'major' => 'Teknik Informatika',
            'start_year' => 2016,
            'end_year' => 2020,
            'gpa' => '3.80',
        ])->assertRedirect();
        $edu = EmployeeEducation::query()->where('employee_id', $emp->id)->firstOrFail();

        // Detailed BPJS, NPWP & Bank info
        $this->actingAs($hr)->put("/karyawan/{$emp->public_id}/payroll-info", [
            'ptkp_status' => 'K/1',
            'npwp_type' => 'personal',
            'npwp' => '1234567890123456',
            'bank_name' => 'BCA',
            'bank_branch' => 'KCP Sudirman',
            'bank_account_holder' => 'Pegawai EMP-01',
            'bank_account_number' => '5270111222',
            'bpjs_kes_active' => true,
            'bpjs_kes_number' => '0001234567890',
            'bpjs_kes_faskes' => 'Klinik Sehat Jakarta',
            'bpjs_kes_family_count' => 2,
            'bpjs_tk_active' => true,
            'bpjs_tk_number' => '24001234567',
            'bpjs_tk_npp' => 'NPP-9988',
            'bpjs_tk_jht_active' => true,
            'bpjs_tk_jp_active' => true,
            'bpjs_tk_jkk_active' => true,
            'bpjs_tk_jkm_active' => true,
        ])->assertRedirect();

        // Office asset
        $this->actingAs($hr)->post("/karyawan/{$emp->public_id}/aset", [
            'asset_name' => 'MacBook Pro 14',
            'category' => 'laptop',
            'asset_code' => 'INV-LT-01',
            'assigned_date' => '2026-01-15',
            'condition' => 'good',
        ])->assertRedirect();
        $asset = EmployeeAsset::query()->where('employee_id', $emp->id)->firstOrFail();

        $this->actingAs($hr)->put("/karyawan/{$emp->public_id}/aset/{$asset->id}", [
            'status' => 'returned',
            'condition' => 'good',
            'returned_date' => '2026-12-01',
        ])->assertRedirect();
        $this->assertSame('returned', $asset->refresh()->status);

        // Time management & Finance fixtures
        AttendanceRecord::query()->create([
            'employee_id' => $emp->id,
            'branch_id' => $this->jkt->id,
            'work_date' => now()->toDateString(),
            'work_mode' => 'wfo',
            'status' => 'present',
            'late_minutes' => 0,
            'work_minutes' => 480,
        ]);
        OvertimeRequest::query()->create([
            'employee_id' => $emp->id,
            'work_date' => now()->toDateString(),
            'start_time' => '18:00',
            'end_time' => '20:00',
            'duration_minutes' => 120,
            'approved_minutes' => 120,
            'reason' => 'Rilis',
            'status' => 'approved',
        ]);
        LeaveType::query()->create([
            'company_id' => $this->company->id,
            'code' => 'annual',
            'name' => 'Cuti Tahunan',
            'default_quota' => 12,
        ]);
        EmployeeLoan::query()->create([
            'employee_id' => $emp->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 1000000,
            'tenor_months' => 2,
            'installment_amount' => 500000,
            'remaining_amount' => 500000,
            'start_period' => '2026-12',
            'reason' => 'Kebutuhan',
            'status' => 'active',
        ]);
        $cat = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'med',
            'name' => 'Medis',
            'requires_receipt' => false,
            'is_active' => true,
        ]);
        Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $cat->id,
            'transaction_date' => now()->toDateString(),
            'merchant' => 'Kimia Farma',
            'amount' => 150000,
            'description' => 'Obat',
            'status' => 'paid',
            'payout_method' => 'separate',
            'paid_at' => now(),
        ]);

        // Employee sees full self profile including finance summary, family, education, assets, time management
        $this->actingAs($empUser)
            ->get("/karyawan/{$emp->public_id}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('employee.bpjs_kes_faskes', 'Klinik Sehat Jakarta')
                ->where('employee.bpjs_tk_npp', 'NPP-9988')
                ->where('employee.bank_branch', 'KCP Sudirman')
                ->where('familyMembers.0.full_name', 'Siti Aisyah')
                ->where('educations.0.institution', 'Institut Teknologi Bandung')
                ->where('assets.0.asset_name', 'MacBook Pro 14')
                ->where('timeManagement.summary.present_days', 1)
                ->where('timeManagement.summary.approved_overtime_minutes', 120)
                ->where('financeSummary.summary.active_loan_count', 1)
                ->where('financeSummary.summary.paid_reimb_amount', 150000)
            );

        // Colleague cannot see private tabs/data
        $this->actingAs($colleague)
            ->get("/karyawan/{$emp->public_id}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('abilities.view_private', false)
                ->where('familyMembers', [])
                ->where('educations', [])
                ->where('assets', [])
                ->where('timeManagement', null)
                ->where('financeSummary', null)
            );

        // Colleague cannot mutate family/assets
        $this->actingAs($colleague)->delete("/karyawan/{$emp->public_id}/keluarga/{$fam->id}")->assertForbidden();
        $this->actingAs($colleague)->delete("/karyawan/{$emp->public_id}/edukasi/{$edu->id}")->assertForbidden();
        $this->actingAs($empUser)->delete("/karyawan/{$emp->public_id}/aset/{$asset->id}")->assertForbidden();

        // HR cleans up
        $this->actingAs($hr)->delete("/karyawan/{$emp->public_id}/keluarga/{$fam->id}")->assertRedirect();
        $this->actingAs($hr)->delete("/karyawan/{$emp->public_id}/edukasi/{$edu->id}")->assertRedirect();
        $this->actingAs($hr)->delete("/karyawan/{$emp->public_id}/aset/{$asset->id}")->assertRedirect();
    }
}
