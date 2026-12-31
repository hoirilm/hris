<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Department;
use App\Models\Employee;
use App\Models\JobPosition;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OrganizationModuleTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Branch $branch;

    private User $hrAdmin;

    private User $employeeUser;

    private Employee $employee;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $this->company = Company::query()->create(['name' => 'PT Awal']);
        $this->branch = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => true,
        ]);

        $this->hrAdmin = User::factory()->create(['is_active' => true]);
        $this->hrAdmin->roles()->attach(Role::query()->where('slug', Role::HR_ADMIN)->value('id'));

        $this->employeeUser = User::factory()->create(['is_active' => true]);
        $this->employeeUser->roles()->attach(Role::query()->where('slug', Role::EMPLOYEE)->value('id'));
        $this->employee = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $this->branch->id,
            'user_id' => $this->employeeUser->id,
            'nip' => 'ORG-001',
            'full_name' => 'Raka Pratama',
            'work_email' => 'raka@org.test',
            'employment_status' => 'pkwtt',
            'work_mode' => 'wfo',
            'join_date' => '2026-01-01',
            'ptkp_status' => 'TK/0',
        ]);
    }

    public function test_employee_cannot_access_organization_settings(): void
    {
        $this->actingAs($this->employeeUser)->get('/pengaturan/organisasi')->assertForbidden();
        $this->actingAs($this->employeeUser)->put('/pengaturan/organisasi/perusahaan', ['name' => 'Hack'])->assertForbidden();
    }

    public function test_company_department_and_position_crud_with_guards_and_normalization(): void
    {
        // Update company
        $this->actingAs($this->hrAdmin)->put('/pengaturan/organisasi/perusahaan', [
            'name' => 'PT Nusantara Baru',
            'legal_name' => 'PT Nusantara Baru Tbk',
            'npwp' => '01.234.567.8-901.000',
            'bpjs_tk_code' => 'TK-99',
            'bpjs_kes_code' => 'KES-99',
            'email' => 'hr@nusantara.test',
        ])->assertRedirect();

        $this->company->refresh();
        $this->assertSame('PT Nusantara Baru', $this->company->name);
        $this->assertSame('hr@nusantara.test', $this->company->email);

        // Create department normalizes code to uppercase
        $this->actingAs($this->hrAdmin)->post('/pengaturan/organisasi/departemen', [
            'code' => 'eng',
            'name' => 'Engineering',
            'head_employee_id' => $this->employee->id,
        ])->assertRedirect();

        $dept = Department::query()->firstOrFail();
        $this->assertSame('ENG', $dept->code);
        $this->assertSame($this->employee->id, $dept->head_employee_id);

        // Case-insensitive duplicate code rejected
        $this->actingAs($this->hrAdmin)->post('/pengaturan/organisasi/departemen', [
            'code' => 'Eng',
            'name' => 'Engineering Dup',
        ])->assertSessionHasErrors('code');

        // Cannot delete department with assigned employee
        $this->employee->update(['department_id' => $dept->id]);
        $this->actingAs($this->hrAdmin)->delete("/pengaturan/organisasi/departemen/{$dept->id}")
            ->assertSessionHasErrors('department');

        // Create position with proper level_rank & level_name
        $this->actingAs($this->hrAdmin)->post('/pengaturan/organisasi/jabatan', [
            'code' => 'dir',
            'name' => 'Engineering Director',
            'level_rank' => 6,
            'level_name' => 'Director / C-Level',
        ])->assertRedirect();

        $pos = JobPosition::query()->firstOrFail();
        $this->assertSame('DIR', $pos->code);
        $this->assertSame('Director / C-Level', $pos->level_name);

        // Update position
        $this->actingAs($this->hrAdmin)->put("/pengaturan/organisasi/jabatan/{$pos->id}", [
            'code' => 'VP_ENG',
            'name' => 'VP Engineering',
            'level_rank' => 5,
            'level_name' => 'Head / VP',
        ])->assertRedirect();
        $this->assertSame('VP_ENG', $pos->refresh()->code);
        $this->assertSame(5, $pos->level_rank);

        // Delete unused position succeeds
        $this->actingAs($this->hrAdmin)->delete("/pengaturan/organisasi/jabatan/{$pos->id}")->assertRedirect();
        $this->assertNull(JobPosition::query()->find($pos->id));

        // Update department to inactive
        $this->actingAs($this->hrAdmin)->put("/pengaturan/organisasi/departemen/{$dept->id}", [
            'code' => 'ENG',
            'name' => 'Engineering & Platform',
            'head_employee_id' => null,
            'is_active' => false,
        ])->assertRedirect();
        $this->assertFalse($dept->refresh()->is_active);
        $this->assertNull($dept->head_employee_id);
    }
}
