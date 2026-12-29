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
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class SecurityHardeningTest extends TestCase
{
    use RefreshDatabase;

    protected Company $company;

    protected Branch $jkt;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $this->company = Company::query()->create(['name' => 'PT Keamanan Nusantara']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => true,
        ]);
    }

    private function userWithRole(string $slug): User
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('slug', $slug)->firstOrFail();
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_security_headers_are_applied_to_authenticated_responses(): void
    {
        $admin = $this->userWithRole(Role::SUPER_ADMIN);
        $res = $this->actingAs($admin)->get('/beranda');

        $res->assertOk();
        $res->assertHeader('X-Frame-Options', 'DENY');
        $res->assertHeader('X-Content-Type-Options', 'nosniff');
        $res->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $res->assertHeader('Cross-Origin-Opener-Policy', 'same-origin');
        $this->assertStringContainsString('no-store', (string) $res->headers->get('Cache-Control'));
    }

    public function test_pii_reveal_requires_password_authorizes_and_audits_without_secret(): void
    {
        $admin = $this->userWithRole(Role::SUPER_ADMIN);
        $otherEmp = $this->userWithRole(Role::EMPLOYEE);

        $nik = '3171010101908888';
        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $this->jkt->id,
            'nip' => 'SEC-001',
            'full_name' => 'Target PII',
            'work_email' => 'pii@test.id',
            'nik_encrypted' => $nik,
            'employment_status' => 'pkwtt',
            'work_mode' => 'wfo',
            'join_date' => '2026-01-01',
            'ptkp_status' => 'TK/0',
        ]);

        // Unauthorized employee blocked
        $this->actingAs($otherEmp)->postJson("/karyawan/{$emp->public_id}/ungkap-pii", [
            'field' => 'nik',
            'password' => 'password',
        ])->assertForbidden();

        // Wrong password rejected
        $this->actingAs($admin)->postJson("/karyawan/{$emp->public_id}/ungkap-pii", [
            'field' => 'nik',
            'password' => 'wrong-password',
        ])->assertUnprocessable();

        // Correct password reveals NIK & logs event WITHOUT plaintext NIK
        $ok = $this->actingAs($admin)->postJson("/karyawan/{$emp->public_id}/ungkap-pii", [
            'field' => 'nik',
            'password' => 'password',
            'reason' => 'Verifikasi BPJS',
        ]);

        $ok->assertOk()->assertJson([
            'field' => 'nik',
            'value' => $nik,
        ]);

        $log = AuditLog::query()->where('action', 'employee.pii_revealed')->latest('id')->first();
        $this->assertNotNull($log);
        $this->assertSame('nik', $log->new_values['field']);
        $this->assertStringNotContainsString($nik, json_encode($log->toArray()));
    }

    public function test_signed_attachment_url_blocks_tampering_and_idor(): void
    {
        Storage::fake('private');
        $admin = $this->userWithRole(Role::SUPER_ADMIN);
        $otherEmp = $this->userWithRole(Role::EMPLOYEE);

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $this->jkt->id,
            'nip' => 'DOC-SEC',
            'full_name' => 'Dokumen Aman',
            'work_email' => 'docsec@test.id',
            'employment_status' => 'pkwt',
            'work_mode' => 'wfo',
            'join_date' => '2026-01-01',
            'ptkp_status' => 'TK/0',
        ]);

        $this->actingAs($admin)->post("/karyawan/{$emp->public_id}/dokumen", [
            'doc_type' => 'ktp',
            'title' => 'Scan KTP',
            'file' => UploadedFile::fake()->create('ktp.pdf', 50, 'application/pdf'),
        ])->assertRedirect();

        $attachment = $emp->documents()->firstOrFail()->attachment;

        // Tampered / unsigned request to signed endpoint must fail 403
        $this->actingAs($admin)->get(route('lampiran.signed', $attachment->public_id))->assertForbidden();

        // Valid signed URL still blocks unauthorized employee (IDOR protection)
        $signedUrl = URL::temporarySignedRoute('lampiran.signed', now()->addMinutes(15), [
            'attachment' => $attachment->public_id,
        ]);
        $this->actingAs($otherEmp)->get($signedUrl)->assertForbidden();

        // Valid signed URL succeeds for authorized admin
        $this->actingAs($admin)->get($signedUrl)->assertOk();
    }

    public function test_privileged_2fa_enforcement_middleware_when_enabled(): void
    {
        config(['hris.enforce_privileged_2fa' => true]);

        $admin = $this->userWithRole(Role::SUPER_ADMIN);
        $employee = $this->userWithRole(Role::EMPLOYEE);

        // Privileged user without 2FA is redirected to security settings
        $this->actingAs($admin)->get('/beranda')->assertRedirect(route('security.edit'));

        // Regular employee is not blocked
        $this->actingAs($employee)->get('/beranda')->assertOk();
    }

    public function test_logout_event_is_recorded_in_audit_log(): void
    {
        $admin = $this->userWithRole(Role::SUPER_ADMIN);
        $this->actingAs($admin)->post('/logout')->assertRedirect('/');

        $this->assertNotNull(AuditLog::query()->where('action', 'auth.logout')->where('actor_id', $admin->id)->first());
    }
}
