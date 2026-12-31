<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeCompensation;
use App\Models\LeaveType;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use App\Models\WorkSchedule;
use Database\Seeders\RoleSeeder;
use Database\Seeders\StatutoryRateSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ApiV1EssTest extends TestCase
{
    use RefreshDatabase;

    protected Company $company;

    protected Branch $jkt;

    protected LeaveType $annualLeave;

    protected ReimbursementCategory $medical;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, StatutoryRateSeeder::class]);

        $this->company = Company::query()->create(['name' => 'PT API Nusantara']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'latitude' => -6.224912,
            'longitude' => 106.808721,
            'geofence_radius_m' => 150,
            'is_head_office' => true,
        ]);
        WorkSchedule::query()->create([
            'company_id' => $this->company->id,
            'name' => 'Reguler',
            'start_time' => '08:30:00',
            'end_time' => '17:30:00',
            'break_minutes' => 60,
            'late_grace_minutes' => 10,
            'is_default' => true,
        ]);
        $this->annualLeave = LeaveType::query()->create([
            'company_id' => $this->company->id,
            'code' => 'annual',
            'name' => 'Cuti Tahunan',
            'default_quota_days' => 12,
            'deducts_annual' => true,
            'is_paid' => true,
            'requires_attachment' => false,
        ]);
        $this->medical = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'medical',
            'name' => 'Kesehatan',
            'monthly_limit' => 500000,
            'requires_receipt' => true,
            'is_active' => true,
        ]);
    }

    private function makeEmpUser(string $roleSlug, string $nip, ?Employee $manager = null): array
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('slug', $roleSlug)->firstOrFail();
        $user->roles()->attach($role->id);

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $this->jkt->id,
            'manager_id' => $manager?->id,
            'user_id' => $user->id,
            'nip' => $nip,
            'full_name' => "API {$nip}",
            'work_email' => strtolower($nip).'@api.test',
            'employment_status' => 'pkwtt',
            'work_mode' => 'hybrid',
            'join_date' => '2026-01-01',
            'ptkp_status' => 'TK/0',
        ]);

        EmployeeCompensation::query()->create([
            'employee_id' => $emp->id,
            'effective_from' => '2026-01-01',
            'base_salary' => 8000000,
        ]);

        return [$user, $emp];
    }

    public function test_sanctum_login_me_and_logout_lifecycle(): void
    {
        [$user] = $this->makeEmpUser(Role::EMPLOYEE, 'API-01');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'iPhone Test',
        ]);

        $login->assertOk()->assertJsonStructure(['token', 'token_type', 'expires_at', 'user' => ['id', 'email', 'employee']]);
        $token = (string) $login->json('token');

        $this->withToken($token)->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('user.email', $user->email);

        $this->withToken($token)->postJson('/api/v1/auth/logout')->assertOk();

        // Token revoked: guard must clear cache between assertions in same test process
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_inactive_user_cannot_login_via_api(): void
    {
        $user = User::factory()->create(['is_active' => false]);

        $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'Android',
        ])->assertForbidden();
    }

    public function test_clock_in_with_mock_gps_flags_review_and_audits(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-29 08:20:00', 'Asia/Jakarta'));
        [$user, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'API-02');
        $token = $user->createToken('Flutter', ['ess'])->plainTextToken;

        $this->withToken($token)->postJson('/api/v1/attendance/clock-in', [
            'work_mode' => 'wfo',
            'lat' => -6.224912,
            'lng' => 106.808721,
            'is_mock_location' => true,
        ])->assertCreated()->assertJsonPath('record.needs_review', true);

        $rec = AttendanceRecord::query()->where('employee_id', $emp->id)->firstOrFail();
        $this->assertTrue($rec->needs_review);
        $this->assertSame('mobile_pwa', $rec->clock_in_source);
        $this->assertNotNull(AuditLog::query()->where('action', 'attendance.mock_gps_detected')->first());

        Carbon::setTestNow(Carbon::parse('2026-12-29 17:35:00', 'Asia/Jakarta'));
        $this->withToken($token)->postJson('/api/v1/attendance/clock-out', [
            'lat' => -6.224912,
            'lng' => 106.808721,
        ])->assertOk();

        Carbon::setTestNow();
    }

    public function test_ess_leave_overtime_reimbursement_and_manager_approval(): void
    {
        Storage::fake('private');
        [$mgrUser, $mgrEmp] = $this->makeEmpUser(Role::MANAGER, 'MGR-API');
        [$empUser] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-API', $mgrEmp);

        $empToken = $empUser->createToken('Flutter-Emp', ['ess'])->plainTextToken;
        $mgrToken = $mgrUser->createToken('Flutter-Mgr', ['ess'])->plainTextToken;

        // Submit leave
        $leaveRes = $this->withToken($empToken)->postJson('/api/v1/leaves', [
            'leave_type_id' => $this->annualLeave->id,
            'start_date' => '2026-12-30',
            'end_date' => '2026-12-30',
            'reason' => 'Urusan keluarga',
        ])->assertCreated();
        $leaveId = $leaveRes->json('data.id');

        // Submit overtime
        $this->withToken($empToken)->postJson('/api/v1/overtimes', [
            'work_date' => '2026-12-29',
            'start_time' => '18:00',
            'end_time' => '20:00',
            'reason' => 'Rilis API',
        ])->assertCreated();

        // Submit reimbursement
        $this->withToken($empToken)->post('/api/v1/reimbursements', [
            'category_id' => $this->medical->id,
            'transaction_date' => '2026-12-29',
            'merchant' => 'Apotek',
            'amount' => 120000,
            'description' => 'Obat',
            'receipt' => UploadedFile::fake()->image('nota.jpg', 200, 200),
        ])->assertCreated();

        // Manager fetches pending queue (reset Sanctum cached guard in same test process)
        $this->app['auth']->forgetGuards();
        $queue = $this->withToken($mgrToken)->getJson('/api/v1/approvals')->assertOk();
        $queue->assertJsonCount(1, 'leaves')
            ->assertJsonCount(1, 'overtimes')
            ->assertJsonCount(1, 'reimbursements');

        // Manager approves leave -> moves to pending_hr
        $this->withToken($mgrToken)->postJson("/api/v1/approvals/leaves/{$leaveId}", [
            'decision' => 'approve',
            'decision_note' => 'OK via mobile',
        ])->assertOk()->assertJsonPath('status', 'pending_hr');
    }

    public function test_payslip_endpoint_is_strictly_owner_only(): void
    {
        [$ownerUser, $ownerEmp] = $this->makeEmpUser(Role::EMPLOYEE, 'OWN-01');
        [$otherUser] = $this->makeEmpUser(Role::EMPLOYEE, 'OTH-01');

        $run = PayrollRun::query()->create([
            'company_id' => $this->company->id,
            'period_key' => '2026-11',
            'run_type' => 'regular',
            'label' => 'Gaji Nov 2026',
            'pay_date' => '2026-11-25',
            'status' => 'finalized',
        ]);

        $item = PayrollItem::query()->create([
            'payroll_run_id' => $run->id,
            'employee_id' => $ownerEmp->id,
            'branch_id' => $this->jkt->id,
            'ptkp_snapshot' => 'TK/0',
            'total_earnings' => 8000000,
            'gross_taxable' => 8000000,
            'total_deductions' => 500000,
            'take_home_pay' => 7500000,
        ]);

        $ownerToken = $ownerUser->createToken('Owner', ['ess'])->plainTextToken;
        $otherToken = $otherUser->createToken('Other', ['ess'])->plainTextToken;

        $this->withToken($ownerToken)->getJson("/api/v1/payslips/{$item->public_id}")
            ->assertOk()
            ->assertJsonPath('payslip.take_home_pay', 7500000);

        $this->app['auth']->forgetGuards();
        $this->withToken($otherToken)->getJson("/api/v1/payslips/{$item->public_id}")
            ->assertForbidden();
    }

    public function test_approval_queue_excludes_own_requests_for_non_super_admin(): void
    {
        Storage::fake('private');
        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-SELF');
        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-SELF');
        [$superUser] = $this->makeEmpUser(Role::SUPER_ADMIN, 'SA-BOSS');

        $hrToken = $hrUser->createToken('HR', ['ess'])->plainTextToken;
        $finToken = $finUser->createToken('FIN', ['ess'])->plainTextToken;
        $superToken = $superUser->createToken('SA', ['ess'])->plainTextToken;

        // HR Admin submits own leave & overtime
        $this->withToken($hrToken)->postJson('/api/v1/leaves', [
            'leave_type_id' => $this->annualLeave->id,
            'start_date' => '2026-12-30',
            'end_date' => '2026-12-30',
            'reason' => 'Cuti HR sendiri',
        ])->assertCreated();

        $this->withToken($hrToken)->postJson('/api/v1/overtimes', [
            'work_date' => '2026-12-29',
            'start_time' => '18:00',
            'end_time' => '20:00',
            'reason' => 'Lembur HR sendiri',
        ])->assertCreated();

        // Finance submits own reimbursement
        $this->app['auth']->forgetGuards();
        $this->withToken($finToken)->post('/api/v1/reimbursements', [
            'category_id' => $this->medical->id,
            'transaction_date' => '2026-12-29',
            'merchant' => 'Apotek Finance',
            'amount' => 100000,
            'description' => 'Klaim sendiri',
            'receipt' => UploadedFile::fake()->image('nota.jpg', 200, 200),
        ])->assertCreated();

        // HR Admin should NOT see their own leave or overtime in approval queue
        $this->app['auth']->forgetGuards();
        $this->withToken($hrToken)->getJson('/api/v1/approvals')
            ->assertOk()
            ->assertJsonCount(0, 'leaves')
            ->assertJsonCount(0, 'overtimes');

        // Finance should NOT see their own reimbursement in approval queue
        $this->app['auth']->forgetGuards();
        $this->withToken($finToken)->getJson('/api/v1/approvals')
            ->assertOk()
            ->assertJsonCount(0, 'reimbursements');

        // Super Admin still sees all three items
        $this->app['auth']->forgetGuards();
        $this->withToken($superToken)->getJson('/api/v1/approvals')
            ->assertOk()
            ->assertJsonCount(1, 'leaves')
            ->assertJsonCount(1, 'overtimes')
            ->assertJsonCount(1, 'reimbursements');

        // Sidebar navBadges (ActionCounterService) also exclude self requests
        $counters = app(\App\Services\ActionCounterService::class);
        $this->assertSame(0, $counters->forUser($hrUser->fresh())['kehadiran']);
        $this->assertSame(0, $counters->forUser($finUser->fresh())['reimbursement']);
        $this->assertSame(2, $counters->forUser($superUser->fresh())['kehadiran']);
        $this->assertSame(1, $counters->forUser($superUser->fresh())['reimbursement']);
    }

    public function test_sliding_token_expiry_and_explicit_refresh_rotate_token(): void
    {
        [$user] = $this->makeEmpUser('employee', 'ND-SLD');

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => $user->email,
            'password' => 'password',
            'device_name' => 'Pixel 9 Test',
        ])->assertOk();

        $oldTokenPlain = $login->json('token');
        $tokenModel = $user->tokens()->firstOrFail();

        // Token baru (>23 hari tersisa) tidak diperpanjang ulang pada request biasa
        $originalExpiry = $tokenModel->expires_at->copy();
        $this->withToken($oldTokenPlain)->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('token_expires_at', $originalExpiry->toISOString());
        $this->assertSame(
            $originalExpiry->timestamp,
            $tokenModel->fresh()->expires_at->timestamp,
        );

        // Token yang tinggal 10 hari otomatis diperpanjang (sliding) ke ~30 hari
        $nearExpiry = now()->addDays(10);
        $tokenModel->forceFill(['expires_at' => $nearExpiry])->save();

        $this->app['auth']->forgetGuards();
        $meRes = $this->withToken($oldTokenPlain)->getJson('/api/v1/auth/me')->assertOk();
        $extended = Carbon::parse($meRes->json('token_expires_at'));
        $this->assertTrue($extended->gt(now()->addDays(29)));
        $this->assertSame($extended->timestamp, $tokenModel->fresh()->expires_at->timestamp);

        // Rotasi eksplisit via POST /auth/refresh menerbitkan token baru & mencabut token lama
        $this->app['auth']->forgetGuards();
        $refresh = $this->withToken($oldTokenPlain)->postJson('/api/v1/auth/refresh')
            ->assertOk()
            ->assertJsonStructure(['token', 'token_type', 'expires_at', 'user']);

        $newTokenPlain = $refresh->json('token');
        $this->assertNotSame($oldTokenPlain, $newTokenPlain);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'api.token_refreshed',
            'actor_id' => $user->id,
        ]);

        // Token lama sudah tidak berlaku
        $this->app['auth']->forgetGuards();
        $this->withToken($oldTokenPlain)->getJson('/api/v1/auth/me')->assertUnauthorized();

        // Token baru aktif & bisa dipakai
        $this->app['auth']->forgetGuards();
        $this->withToken($newTokenPlain)->getJson('/api/v1/auth/me')->assertOk();
    }
}
