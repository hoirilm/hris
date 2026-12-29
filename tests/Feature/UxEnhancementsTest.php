<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UxEnhancementsTest extends TestCase
{
    use RefreshDatabase;

    protected Company $company;

    protected Branch $jkt;

    protected Branch $bdg;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $this->company = Company::query()->create(['name' => 'PT UX Nusantara']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => true,
        ]);
        $this->bdg = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'BDG',
            'name' => 'Bandung',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
        ]);
    }

    private function userWithRole(string $slug, array $branchIds = []): User
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('slug', $slug)->firstOrFail();
        $user->roles()->attach($role->id);
        if (! empty($branchIds)) {
            $user->branchScopes()->sync($branchIds);
        }

        return $user;
    }

    private function makeEmp(Branch $branch, string $nip, string $name, ?Employee $manager = null): Employee
    {
        return Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $branch->id,
            'manager_id' => $manager?->id,
            'nip' => $nip,
            'full_name' => $name,
            'work_email' => strtolower($nip).'@ux.test',
            'employment_status' => 'pkwtt',
            'work_mode' => 'hybrid',
            'join_date' => '2026-01-01',
            'ptkp_status' => 'TK/0',
            'is_active' => true,
        ]);
    }

    public function test_global_search_respects_branch_scope(): void
    {
        $this->makeEmp($this->jkt, 'JKT-01', 'Rina Jakarta');
        $this->makeEmp($this->bdg, 'BDG-01', 'Rina Bandung');

        $bdgAdmin = $this->userWithRole(Role::BRANCH_ADMIN, [$this->bdg->id]);
        $res = $this->actingAs($bdgAdmin)->getJson('/cari?q=Rina');

        $res->assertOk()->assertJsonCount(1, 'employees');
        $this->assertSame('Rina Bandung', $res->json('employees.0.full_name'));
    }

    public function test_employee_csv_export_and_bulk_status_respect_branch_scope(): void
    {
        $jktEmp = $this->makeEmp($this->jkt, 'JKT-02', 'Andi Pusat');
        $bdgEmp = $this->makeEmp($this->bdg, 'BDG-02', 'Siti Cabang');

        $bdgAdmin = $this->userWithRole(Role::BRANCH_ADMIN, [$this->bdg->id]);

        $csvRes = $this->actingAs($bdgAdmin)->get('/karyawan/export');
        $csvRes->assertOk();
        $content = $csvRes->streamedContent();
        $this->assertStringContainsString('Siti Cabang', $content);
        $this->assertStringNotContainsString('Andi Pusat', $content);
        $this->assertNotNull(AuditLog::query()->where('action', 'employee.exported')->first());

        // Bulk deactivate targeting BOTH branches -> only BDG employee must be updated!
        $this->actingAs($bdgAdmin)->post('/karyawan/bulk', [
            'action' => 'deactivate',
            'public_ids' => [$jktEmp->public_id, $bdgEmp->public_id],
        ])->assertRedirect();

        $this->assertTrue($jktEmp->refresh()->is_active);
        $this->assertFalse($bdgEmp->refresh()->is_active);
    }

    public function test_org_chart_page_renders_with_hierarchy(): void
    {
        $dir = $this->makeEmp($this->jkt, 'DIR-01', 'Direktur Utama');
        $this->makeEmp($this->jkt, 'MGR-01', 'Manajer IT', $dir);

        $admin = $this->userWithRole(Role::SUPER_ADMIN);
        $this->actingAs($admin)
            ->get('/karyawan/bagan')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('karyawan/org-chart')
                ->has('nodes', 2));
    }
}
