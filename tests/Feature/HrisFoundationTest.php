<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditLogger;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use LogicException;
use Tests\TestCase;

class HrisFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected Company $company;
    protected Branch $jkt;
    protected Branch $bdg;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $this->company = Company::query()->create(['name' => 'PT Uji Nusantara']);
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

    public function test_employee_nik_is_encrypted_blind_indexed_and_deduped(): void
    {
        $admin = $this->userWithRole(Role::SUPER_ADMIN);
        $this->actingAs($admin);

        $nik = '3171010101900099';
        $res = $this->post('/karyawan', [
            'branch_id' => $this->jkt->id,
            'nip' => 'TST-001',
            'full_name' => 'Budi Uji',
            'work_email' => 'budi.uji@test.id',
            'nik' => $nik,
            'employment_status' => 'pkwtt',
            'work_mode' => 'hybrid',
            'join_date' => '2026-01-10',
            'ptkp_status' => 'TK/0',
            'base_salary' => 9500000,
        ]);

        $employee = Employee::query()->where('nip', 'TST-001')->firstOrFail();
        $res->assertRedirect(route('karyawan.show', $employee));

        // Raw DB value must not contain plaintext NIK
        $raw = DB::table('employees')->where('id', $employee->id)->first();
        $this->assertNotSame($nik, $raw->nik_encrypted);
        $this->assertStringNotContainsString($nik, (string) $raw->nik_encrypted);
        $this->assertSame(64, strlen((string) $raw->nik_hash));
        $this->assertSame($nik, $employee->nik_encrypted);

        // Duplicate NIK must be rejected via blind index
        $dup = $this->post('/karyawan', [
            'branch_id' => $this->jkt->id,
            'nip' => 'TST-002',
            'full_name' => 'Duplikat NIK',
            'work_email' => 'dup@test.id',
            'nik' => $nik,
            'employment_status' => 'pkwtt',
            'work_mode' => 'wfo',
            'join_date' => '2026-01-11',
            'ptkp_status' => 'TK/0',
        ]);
        $dup->assertSessionHasErrors('nik');

        // Audit log must exist and never contain plaintext NIK
        $log = AuditLog::query()->where('action', 'employee.created')->latest('id')->first();
        $this->assertNotNull($log);
        $this->assertStringNotContainsString($nik, json_encode($log->toArray()));
    }

    public function test_branch_admin_cannot_access_other_branch_or_audit_logs(): void
    {
        $jktEmp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $this->jkt->id,
            'nip' => 'JKT-001',
            'full_name' => 'Karyawan Jakarta',
            'work_email' => 'jkt@test.id',
            'employment_status' => 'pkwtt',
            'work_mode' => 'wfo',
            'join_date' => '2026-01-01',
            'ptkp_status' => 'TK/0',
        ]);

        $bdgAdmin = $this->userWithRole(Role::BRANCH_ADMIN, [$this->bdg->id]);
        $this->actingAs($bdgAdmin);

        $this->get(route('karyawan.show', $jktEmp))->assertForbidden();
        $this->get('/pengaturan/audit-log')->assertForbidden();
        $this->get('/pengaturan/cabang')->assertForbidden();
    }

    public function test_private_document_download_blocks_unauthorized_user(): void
    {
        Storage::fake('private');
        $admin = $this->userWithRole(Role::SUPER_ADMIN);
        $otherEmpUser = $this->userWithRole(Role::EMPLOYEE);

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $this->jkt->id,
            'nip' => 'DOC-001',
            'full_name' => 'Pemilik Dokumen',
            'work_email' => 'doc@test.id',
            'employment_status' => 'pkwt',
            'work_mode' => 'hybrid',
            'join_date' => '2026-01-01',
            'ptkp_status' => 'TK/0',
        ]);

        $this->actingAs($admin)->post("/karyawan/{$emp->public_id}/dokumen", [
            'doc_type' => 'pkwt',
            'title' => 'Kontrak Rahasia',
            'file' => UploadedFile::fake()->create('kontrak.pdf', 100, 'application/pdf'),
        ])->assertRedirect();

        $doc = $emp->documents()->firstOrFail();
        Storage::disk('private')->assertExists($doc->attachment->storage_path);

        $this->actingAs($otherEmpUser)->get(route('lampiran.show', $doc->attachment->public_id))->assertForbidden();
        $this->actingAs($admin)->get(route('lampiran.show', $doc->attachment->public_id))->assertOk();
    }

    public function test_audit_log_is_append_only_and_redacts_secrets(): void
    {
        $log = AuditLogger::record('test.secret', null, null, [
            'password' => 'super-secret',
            'nik' => '3171010101900001',
            'note' => 'ok',
        ]);

        $this->assertSame('[REDACTED]', $log->new_values['password']);
        $this->assertSame('[REDACTED]', $log->new_values['nik']);
        $this->assertSame('ok', $log->new_values['note']);

        $this->expectException(LogicException::class);
        $log->update(['action' => 'tampered']);
    }

    public function test_inactive_user_is_logged_out_immediately(): void
    {
        $user = User::factory()->create(['is_active' => false]);
        $this->actingAs($user)->get(route('dashboard'))->assertRedirect(route('login'));
        $this->assertGuest();
    }
}
