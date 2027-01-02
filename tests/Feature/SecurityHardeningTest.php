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
use Illuminate\Http\Request;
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

    public function test_audit_log_records_source_and_valid_coordinates_and_filters(): void
    {
        $admin = $this->userWithRole(Role::SUPER_ADMIN);

        // Mobile header + valid GPS headers
        $req = Request::create('/api/v1/attendance/clock-in', 'POST', [], [], [], [
            'HTTP_X_CLIENT_PLATFORM' => 'android',
            'HTTP_X_CLIENT_LAT' => '-6.2087634',
            'HTTP_X_CLIENT_LNG' => '106.845599',
        ]);
        $mobileLog = AuditLogger::record('api.clock_in', actor: $admin, request: $req);
        $this->assertSame('mobile', $mobileLog->source);
        $this->assertSame(-6.2087634, $mobileLog->latitude);
        $this->assertSame(106.845599, $mobileLog->longitude);

        // Web request with out-of-range coordinates safely ignored
        $badReq = Request::create('/beranda', 'GET', ['latitude' => 999, 'longitude' => 500]);
        $webLog = AuditLogger::record('employee.viewed', actor: $admin, request: $badReq);
        $this->assertSame('web', $webLog->source);
        $this->assertNull($webLog->latitude);
        $this->assertNull($webLog->longitude);

        // Filter by source=mobile on /pengaturan/audit-log
        $this->actingAs($admin)
            ->get('/pengaturan/audit-log?source=mobile')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('filters.source', 'mobile')
                ->where('logs.data.0.source', 'mobile')
                ->where('logs.data.0.latitude', -6.2087634)
                ->where('logs.data.0.longitude', 106.845599)
            );
    }

    public function test_audit_log_handles_invalid_dates_case_insensitive_filter_and_wildcard_escape(): void
    {
        $admin = $this->userWithRole(Role::SUPER_ADMIN);

        AuditLogger::record('employee.updated', actor: $admin, newValues: ['note' => 'ok']);
        AuditLogger::record('auth.login', actor: $admin, newValues: ['note' => 'login']);

        // Invalid dates must not cause HTTP 500
        $this->actingAs($admin)
            ->get('/pengaturan/audit-log?date_from=not-a-date&date_to=2027-02-31')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('filters.date_from', '')
                ->where('filters.date_to', '')
            );

        // Case-insensitive prefix filter matches
        $this->actingAs($admin)
            ->get('/pengaturan/audit-log?action=EMPLOYEE.')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('logs.data.0.action', 'employee.updated')
                ->where('logs.total', 1)
            );

        // Wildcard % must be treated literally (returns 0 rows, not all rows)
        $this->actingAs($admin)
            ->get('/pengaturan/audit-log?action=%25')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('logs.total', 0)
            );
    }

    public function test_audit_log_actor_filter_scopes_strictly_to_matching_actor(): void
    {
        $admin = $this->userWithRole(Role::SUPER_ADMIN);
        $dimas = User::factory()->create([
            'name' => 'Dimas Pratama',
            'email' => 'dimas@example.test',
        ]);
        $siti = User::factory()->create([
            'name' => 'Siti Rahma',
            'email' => 'siti@example.test',
        ]);

        AuditLogger::record('auth.login', actor: $dimas, newValues: ['user' => 'dimas']);
        AuditLogger::record('auth.login', actor: $siti, newValues: ['user' => 'siti']);
        AuditLogger::record('auth.login', actor: $admin, newValues: ['user' => 'admin']);

        // Matching by name must NOT leak other actors even when email OR matches a row in users
        $this->actingAs($admin)
            ->get('/pengaturan/audit-log?actor=dimas')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('logs.total', 1)
                ->where('logs.data.0.actor_name', 'Dimas Pratama')
            );

        // Matching by email domain/prefix must NOT leak other actors
        $this->actingAs($admin)
            ->get('/pengaturan/audit-log?actor=siti%40')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('logs.total', 1)
                ->where('logs.data.0.actor_name', 'Siti Rahma')
            );
    }

    public function test_audit_logger_redacts_extended_secret_keys(): void
    {
        $admin = $this->userWithRole(Role::SUPER_ADMIN);

        $log = AuditLogger::record('security.test', actor: $admin, newValues: [
            'token' => 'tok-123',
            'api_key' => 'key-456',
            'otp' => '998877',
            'current_password' => 'oldpass',
            'secret' => 's3cr3t',
            'fingerprint_pin' => '1234',
            'credential_id' => 'cred-xyz',
            'safe_field' => 'visible',
        ]);

        $fresh = $log->fresh();
        foreach (['token', 'api_key', 'otp', 'current_password', 'secret', 'fingerprint_pin', 'credential_id'] as $key) {
            $this->assertSame('[REDACTED]', $fresh->new_values[$key], "Expected {$key} to be redacted");
        }
        $this->assertSame('visible', $fresh->new_values['safe_field']);
    }

    public function test_audit_log_export_audits_itself_and_neutralizes_csv_formulas(): void
    {
        $admin = $this->userWithRole(Role::SUPER_ADMIN);

        AuditLogger::record('employee.note', actor: $admin, reason: '=CMD|calc!A0');

        $response = $this->actingAs($admin)->get('/pengaturan/audit-log/export');
        $response->assertOk();
        $response->assertHeader('X-Content-Type-Options', 'nosniff');

        $csv = $response->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $csv);
        $this->assertStringContainsString("'=CMD|calc!A0", $csv);
        $this->assertStringNotContainsString('"=CMD|calc!A0"', $csv);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'audit_log.exported',
            'actor_id' => $admin->id,
        ]);
    }
}
