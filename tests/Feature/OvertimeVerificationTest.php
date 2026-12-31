<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeCompensation;
use App\Models\OvertimeRequest;
use App\Models\Role;
use App\Models\User;
use App\Models\WorkSchedule;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class OvertimeVerificationTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Branch $jkt;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class]);

        $this->company = Company::query()->create(['name' => 'PT Lembur Uji']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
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
    }

    /**
     * @return array{0: User, 1: Employee}
     */
    private function makeEmpUser(string $roleSlug, string $nip, ?Employee $manager = null): array
    {
        $user = User::factory()->create(['is_active' => true]);
        $roleId = Role::query()->where('slug', $roleSlug)->value('id');
        $user->roles()->attach($roleId);

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'user_id' => $user->id,
            'branch_id' => $this->jkt->id,
            'manager_id' => $manager?->id,
            'nip' => $nip,
            'full_name' => 'User '.$nip,
            'work_email' => strtolower($nip).'@lembur.test',
            'employment_status' => 'pkwtt',
            'work_mode' => 'wfo',
            'join_date' => '2025-01-01',
            'ptkp_status' => 'TK/0',
            'is_active' => true,
        ]);

        EmployeeCompensation::query()->create([
            'employee_id' => $emp->id,
            'effective_from' => '2026-01-01',
            'base_salary' => 10000000,
        ]);

        return [$user, $emp];
    }

    public function test_overtime_evidence_upload_and_authorization(): void
    {
        Storage::fake('private');
        [$mgrUser, $mgrEmp] = $this->makeEmpUser(Role::MANAGER, 'MGR-OT');
        [$empUser] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-OT', $mgrEmp);
        [$otherUser] = $this->makeEmpUser(Role::EMPLOYEE, 'OTHER-OT');
        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-OT');

        $this->actingAs($empUser)->post('/kehadiran/lembur', [
            'work_date' => '2026-12-30',
            'start_time' => '18:00',
            'end_time' => '22:00',
            'reason' => 'Closing akhir tahun',
            'attachment' => UploadedFile::fake()->image('bukti-closing.jpg', 300, 300),
        ])->assertRedirect();

        $ot = OvertimeRequest::query()->with('attachment')->firstOrFail();
        $this->assertNotNull($ot->attachment_id);
        Storage::disk('private')->assertExists($ot->attachment->storage_path);

        $url = route('lampiran.show', $ot->attachment->public_id);
        $this->actingAs($empUser)->get($url)->assertOk();
        $this->actingAs($mgrUser)->get($url)->assertOk();
        $this->actingAs($hrUser)->get($url)->assertOk();
        $this->actingAs($otherUser)->get($url)->assertForbidden();
    }

    public function test_attendance_cross_check_and_approved_minutes_adjustment(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-30 23:00:00', 'Asia/Jakarta'));

        [$mgrUser, $mgrEmp] = $this->makeEmpUser(Role::MANAGER, 'MGR-CHK');
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-CHK', $mgrEmp);
        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-CHK');

        // Actual attendance clocked out at 20:05 (partial for 18:00-22:00 -> 125 min)
        AttendanceRecord::query()->create([
            'employee_id' => $emp->id,
            'branch_id' => $this->jkt->id,
            'work_date' => '2026-12-30',
            'work_mode' => 'wfo',
            'status' => 'present',
            'clock_in_at' => Carbon::parse('2026-12-30 08:25:00', 'Asia/Jakarta'),
            'clock_out_at' => Carbon::parse('2026-12-30 20:05:00', 'Asia/Jakarta'),
            'clock_in_source' => 'mobile_pwa',
            'clock_out_source' => 'mobile_pwa',
            'needs_review' => false,
        ]);

        $this->actingAs($empUser)->post('/kehadiran/lembur', [
            'work_date' => '2026-12-30',
            'start_time' => '18:00',
            'end_time' => '22:00',
            'reason' => 'Deploy rilis',
        ])->assertRedirect();

        $ot = OvertimeRequest::query()->firstOrFail();

        $this->actingAs($mgrUser)->get('/kehadiran?tab=persetujuan')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('pendingOvertimes.0.attendance_check.status', 'partial')
                ->where('pendingOvertimes.0.attendance_check.clock_in_at', '08:25')
                ->where('pendingOvertimes.0.attendance_check.clock_out_at', '20:05')
                ->where('pendingOvertimes.0.attendance_check.suggested_minutes', 125)
        );

        // Manager approves with adjusted minutes (125) -> pending_hr
        $this->actingAs($mgrUser)->post("/kehadiran/lembur/{$ot->id}/keputusan", [
            'decision' => 'approve',
            'approved_minutes' => 125,
            'decision_note' => 'Sesuai absen pulang 20:05',
        ])->assertRedirect();

        $ot->refresh();
        $this->assertSame('pending_hr', $ot->status);
        $this->assertSame(125, $ot->approved_minutes);
        $this->assertSame(125, $ot->effectiveMinutes());

        // HR finalizes approval keeping 125 minutes
        $this->actingAs($hrUser)->post("/kehadiran/lembur/{$ot->id}/keputusan", [
            'decision' => 'approve',
        ])->assertRedirect();

        $ot->refresh();
        $this->assertSame('approved', $ot->status);
        $this->assertSame(125, $ot->approved_minutes);
        $this->assertSame(125, $ot->effectiveMinutes());

        Carbon::setTestNow();
    }

    public function test_overtime_overlap_rejected_overnight_supported_and_approved_minutes_capped(): void
    {
        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-OV');
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-OV');

        // Overnight overtime 22:00 -> 02:00 = 240 min
        $this->actingAs($empUser)->post('/kehadiran/lembur', [
            'work_date' => '2026-12-30',
            'start_time' => '22:00',
            'end_time' => '02:00',
            'reason' => 'Maintenance server malam',
        ])->assertRedirect();

        $ot = OvertimeRequest::query()->where('employee_id', $emp->id)->firstOrFail();
        $this->assertSame(240, $ot->duration_minutes);

        // Overlapping submission rejected
        $this->actingAs($empUser)->post('/kehadiran/lembur', [
            'work_date' => '2026-12-30',
            'start_time' => '23:00',
            'end_time' => '01:00',
            'reason' => 'Duplikat',
        ])->assertSessionHasErrors('start_time');

        // Reject without reason blocked
        $this->actingAs($hrUser)->post("/kehadiran/lembur/{$ot->id}/keputusan", [
            'decision' => 'reject',
            'decision_note' => '',
        ])->assertSessionHasErrors('decision_note');

        // Approving more minutes than requested is blocked
        $this->actingAs($hrUser)->post("/kehadiran/lembur/{$ot->id}/keputusan", [
            'decision' => 'approve',
            'approved_minutes' => 300,
        ])->assertSessionHasErrors('approved_minutes');

        // Bulk approve works
        $this->actingAs($hrUser)->post('/kehadiran/bulk-lembur', [
            'ids' => [$ot->id],
            'decision' => 'approve',
        ])->assertRedirect();

        $this->assertSame('approved', $ot->refresh()->status);
    }
}
