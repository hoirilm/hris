<?php

namespace Tests\Feature;

use App\Models\AttendanceImport;
use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Holiday;
use App\Models\LeaveBalance;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\OvertimeRequest;
use App\Models\Role;
use App\Models\User;
use App\Models\WorkSchedule;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AttendanceModuleTest extends TestCase
{
    use RefreshDatabase;

    protected Company $company;

    protected Branch $jkt;

    protected Branch $bdg;

    protected LeaveType $annualLeave;

    protected LeaveType $sickLeave;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $this->company = Company::query()->create(['name' => 'PT Uji Kehadiran']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'latitude' => -6.224912,
            'longitude' => 106.808721,
            'geofence_radius_m' => 150,
            'require_selfie_wfo' => false,
            'require_selfie_wfa' => true,
            'is_head_office' => true,
        ]);
        $this->bdg = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'BDG',
            'name' => 'Bandung',
            'timezone' => 'Asia/Jakarta',
            'latitude' => -6.893524,
            'longitude' => 107.615291,
            'geofence_radius_m' => 150,
            'require_selfie_wfo' => false,
            'require_selfie_wfa' => false,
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

        $this->sickLeave = LeaveType::query()->create([
            'company_id' => $this->company->id,
            'code' => 'sick',
            'name' => 'Cuti Sakit',
            'default_quota_days' => 0,
            'deducts_annual' => false,
            'is_paid' => true,
            'requires_attachment' => true,
        ]);
    }

    private function makeEmployeeUser(string $roleSlug, Branch $branch, string $nip, string $pin, string $workMode = 'hybrid', ?Employee $manager = null): array
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('slug', $roleSlug)->firstOrFail();
        $user->roles()->attach($role->id);
        if ($roleSlug === Role::BRANCH_ADMIN) {
            $user->branchScopes()->sync([$branch->id]);
        }

        $employee = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $branch->id,
            'manager_id' => $manager?->id,
            'user_id' => $user->id,
            'nip' => $nip,
            'fingerprint_pin' => $pin,
            'full_name' => "User {$nip}",
            'work_email' => strtolower($nip).'@test.id',
            'employment_status' => 'pkwtt',
            'work_mode' => $workMode,
            'join_date' => '2026-01-01',
            'ptkp_status' => 'TK/0',
        ]);

        return [$user, $employee];
    }

    public function test_wfo_clock_in_out_tracks_lateness_and_duration(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-23 09:05:00', 'Asia/Jakarta'));
        [$user, $employee] = $this->makeEmployeeUser(Role::EMPLOYEE, $this->jkt, 'EMP-101', '1001');

        $this->actingAs($user)->post('/kehadiran/clock-in', [
            'work_mode' => 'wfo',
            'lat' => -6.224912,
            'lng' => 106.808721,
        ])->assertRedirect();

        $record = AttendanceRecord::query()->where('employee_id', $employee->id)->firstOrFail();
        $this->assertSame('late', $record->status);
        $this->assertSame(35, $record->late_minutes);
        $this->assertFalse($record->needs_review);
        $this->assertSame(0, $record->clock_in_distance_m);

        Carbon::setTestNow(Carbon::parse('2026-12-23 18:05:00', 'Asia/Jakarta'));
        $this->actingAs($user)->post('/kehadiran/clock-out', [
            'lat' => -6.224912,
            'lng' => 106.808721,
        ])->assertRedirect();

        $record->refresh();
        $this->assertNotNull($record->clock_out_at);
        $this->assertSame(480, $record->work_minutes); // 9h - 1h break = 8h
        $this->assertSame(0, $record->early_leave_minutes);
        Carbon::setTestNow();
    }

    public function test_wfo_outside_geofence_is_flagged_for_review(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-23 08:20:00', 'Asia/Jakarta'));
        [$user, $employee] = $this->makeEmployeeUser(Role::EMPLOYEE, $this->jkt, 'EMP-102', '1002');

        $this->actingAs($user)->post('/kehadiran/clock-in', [
            'work_mode' => 'wfo',
            'lat' => -6.250000, // > 2 km away
            'lng' => 106.808721,
        ])->assertRedirect();

        $record = AttendanceRecord::query()->where('employee_id', $employee->id)->firstOrFail();
        $this->assertTrue($record->needs_review);
        $this->assertGreaterThan(150, $record->clock_in_distance_m);
        Carbon::setTestNow();
    }

    public function test_wfa_requires_selfie_and_protects_private_file(): void
    {
        Storage::fake('private');
        Carbon::setTestNow(Carbon::parse('2026-12-23 08:25:00', 'Asia/Jakarta'));

        [$user, $employee] = $this->makeEmployeeUser(Role::EMPLOYEE, $this->jkt, 'EMP-103', '1003', 'hybrid');
        [$otherUser] = $this->makeEmployeeUser(Role::EMPLOYEE, $this->jkt, 'EMP-104', '1004');
        [$hrUser] = $this->makeEmployeeUser(Role::HR_ADMIN, $this->jkt, 'HR-001', '9001');

        // Missing selfie on JKT WFA must fail validation
        $this->actingAs($user)->post('/kehadiran/clock-in', [
            'work_mode' => 'wfa',
        ])->assertSessionHasErrors('selfie');

        // Upload valid selfie
        $this->actingAs($user)->post('/kehadiran/clock-in', [
            'work_mode' => 'wfa',
            'selfie' => UploadedFile::fake()->image('selfie.jpg', 300, 300),
        ])->assertRedirect();

        $record = AttendanceRecord::query()->with('clockInSelfie')->where('employee_id', $employee->id)->firstOrFail();
        $this->assertSame('wfa', $record->status);
        $this->assertNotNull($record->clockInSelfie);
        Storage::disk('private')->assertExists($record->clockInSelfie->storage_path);

        // Unauthorized employee blocked; owner and HR allowed
        $this->actingAs($otherUser)->get(route('lampiran.show', $record->clockInSelfie->public_id))->assertForbidden();
        $this->actingAs($user)->get(route('lampiran.show', $record->clockInSelfie->public_id))->assertOk();
        $this->actingAs($hrUser)->get(route('lampiran.show', $record->clockInSelfie->public_id))->assertOk();
        Carbon::setTestNow();
    }

    public function test_fingerprint_import_dedupes_and_flags_conflicts_without_overwriting_web(): void
    {
        Storage::fake('private');
        [$hr] = $this->makeEmployeeUser(Role::HR_ADMIN, $this->jkt, 'HR-002', '9002');
        [$empUser, $emp1] = $this->makeEmployeeUser(Role::EMPLOYEE, $this->jkt, 'EMP-201', '501');
        [, $emp2] = $this->makeEmployeeUser(Role::EMPLOYEE, $this->jkt, 'EMP-202', '502');

        // Existing valid web clock-in for emp1 on 2026-12-21
        AttendanceRecord::query()->create([
            'employee_id' => $emp1->id,
            'branch_id' => $this->jkt->id,
            'work_date' => '2026-12-21',
            'work_mode' => 'wfo',
            'status' => 'present',
            'clock_in_at' => Carbon::parse('2026-12-21 08:25:00', 'Asia/Jakarta')->utc(),
            'clock_in_source' => 'web',
        ]);

        $csvContent = implode("\n", [
            'PIN,Timestamp,Type',
            '501,2026-12-21 08:45:00,in',
            '502,2026-12-21 08:15:00,in',
            '502,2026-12-21 17:40:00,out',
            '999,2026-12-21 08:00:00,in',
        ]);
        $file1 = UploadedFile::fake()->createWithContent('zk.csv', $csvContent);

        $this->actingAs($hr)->post('/kehadiran/fingerprint/import', [
            'branch_id' => $this->jkt->id,
            'source_device' => 'zkteco',
            'pin_column' => 0,
            'timestamp_column' => 1,
            'punch_type_column' => 2,
            'file' => $file1,
        ])->assertRedirect();

        $imp1 = AttendanceImport::query()->latest('id')->firstOrFail();
        $this->assertSame(4, $imp1->total_rows);
        $this->assertSame(3, $imp1->matched_rows);
        $this->assertSame(1, $imp1->unmatched_rows);
        $this->assertSame(0, $imp1->duplicate_rows);

        // emp1 web record preserved, flagged needs_review due to conflict
        $rec1 = AttendanceRecord::query()->where('employee_id', $emp1->id)->whereDate('work_date', '2026-12-21')->firstOrFail();
        $this->assertSame('web', $rec1->clock_in_source);
        $this->assertTrue($rec1->needs_review);

        // emp2 fingerprint record created cleanly with both clock-in & clock-out
        $rec2 = AttendanceRecord::query()->where('employee_id', $emp2->id)->whereDate('work_date', '2026-12-21')->firstOrFail();
        $this->assertSame('fingerprint', $rec2->clock_in_source);
        $this->assertSame('present', $rec2->status);
        $this->assertNotNull($rec2->clock_out_at);

        // Re-uploading the exact same CSV produces 0 matched and 4 duplicates
        $file2 = UploadedFile::fake()->createWithContent('zk-repeat.csv', $csvContent);
        $this->actingAs($hr)->post('/kehadiran/fingerprint/import', [
            'branch_id' => $this->jkt->id,
            'source_device' => 'zkteco',
            'pin_column' => 0,
            'timestamp_column' => 1,
            'punch_type_column' => 2,
            'file' => $file2,
        ])->assertRedirect();

        $imp2 = AttendanceImport::query()->latest('id')->firstOrFail();
        $this->assertSame(0, $imp2->matched_rows);
        $this->assertSame(4, $imp2->duplicate_rows);
        $this->assertSame(0, $imp2->unmatched_rows);
    }

    public function test_leave_two_stage_approval_deducts_balance_and_skips_holidays(): void
    {
        Holiday::query()->create([
            'company_id' => $this->company->id,
            'holiday_date' => '2026-12-25',
            'name' => 'Natal',
        ]);

        [$mgrUser, $mgrEmp] = $this->makeEmployeeUser(Role::MANAGER, $this->jkt, 'MGR-001', '7001');
        [$empUser, $emp] = $this->makeEmployeeUser(Role::EMPLOYEE, $this->jkt, 'EMP-301', '7002', 'hybrid', $mgrEmp);
        [$hrUser] = $this->makeEmployeeUser(Role::HR_ADMIN, $this->jkt, 'HR-003', '9003');

        // Thu 2026-12-24 to Mon 2026-12-28 -> skips Fri 25 (holiday), Sat 26, Sun 27 => 2 working days!
        $this->actingAs($empUser)->post('/kehadiran/cuti', [
            'leave_type_id' => $this->annualLeave->id,
            'start_date' => '2026-12-24',
            'end_date' => '2026-12-28',
            'reason' => 'Cuti akhir tahun',
        ])->assertRedirect();

        $leave = LeaveRequest::query()->where('employee_id', $emp->id)->firstOrFail();
        $this->assertSame('pending_manager', $leave->status);
        $this->assertSame(2.0, (float) $leave->days_count);

        // Manager approves -> pending_hr (balance not yet deducted)
        $this->actingAs($mgrUser)->post("/kehadiran/cuti/{$leave->id}/keputusan", [
            'decision' => 'approve',
            'decision_note' => 'Silakan',
        ])->assertRedirect();

        $leave->refresh();
        $this->assertSame('pending_hr', $leave->status);

        // HR approves -> approved, balance deducted by 2, attendance marked leave
        $this->actingAs($hrUser)->post("/kehadiran/cuti/{$leave->id}/keputusan", [
            'decision' => 'approve',
        ])->assertRedirect();

        $leave->refresh();
        $this->assertSame('approved', $leave->status);

        $balance = LeaveBalance::query()->where('employee_id', $emp->id)->where('year', 2026)->firstOrFail();
        $this->assertSame(2.0, (float) $balance->used_days);
        $this->assertSame(10.0, $balance->remainingDays());

        $this->assertSame(2, AttendanceRecord::query()->where('employee_id', $emp->id)->where('status', 'leave')->count());
    }

    public function test_overtime_two_stage_approval_and_branch_isolation(): void
    {
        [$mgrUser, $mgrEmp] = $this->makeEmployeeUser(Role::MANAGER, $this->jkt, 'MGR-002', '8001');
        [$empUser, $emp] = $this->makeEmployeeUser(Role::EMPLOYEE, $this->jkt, 'EMP-401', '8002', 'wfo', $mgrEmp);
        [$bdgAdmin] = $this->makeEmployeeUser(Role::BRANCH_ADMIN, $this->bdg, 'BDG-001', '8003');
        [$hrUser] = $this->makeEmployeeUser(Role::HR_ADMIN, $this->jkt, 'HR-004', '9004');

        $this->actingAs($empUser)->post('/kehadiran/lembur', [
            'work_date' => '2026-12-23',
            'start_time' => '18:00',
            'end_time' => '20:30',
            'reason' => 'Deploy rilis akhir tahun',
        ])->assertRedirect();

        $ot = OvertimeRequest::query()->where('employee_id', $emp->id)->firstOrFail();
        $this->assertSame(150, $ot->duration_minutes);
        $this->assertSame('pending_manager', $ot->status);

        // Bandung branch admin cannot approve Jakarta employee's overtime
        $this->actingAs($bdgAdmin)->post("/kehadiran/lembur/{$ot->id}/keputusan", [
            'decision' => 'approve',
        ])->assertForbidden();

        // Manager approves -> pending_hr; HR approves -> approved
        $this->actingAs($mgrUser)->post("/kehadiran/lembur/{$ot->id}/keputusan", ['decision' => 'approve'])->assertRedirect();
        $this->assertSame('pending_hr', $ot->refresh()->status);

        $this->actingAs($hrUser)->post("/kehadiran/lembur/{$ot->id}/keputusan", ['decision' => 'approve'])->assertRedirect();
        $this->assertSame('approved', $ot->refresh()->status);
    }
}
