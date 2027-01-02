<?php

namespace Tests\Feature;

use App\Models\Announcement;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CompanyTask;
use App\Models\Employee;
use App\Models\EmployeeLoan;
use App\Models\EmployeeReprimand;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\OvertimeRequest;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\PayrollSetting;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\AppNotifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotificationSystemTest extends TestCase
{
    use RefreshDatabase;

    private function makeEnv(): array
    {
        $company = Company::query()->firstOrCreate(['name' => 'PT Notif Test'], ['npwp' => '01.234.567.8-901.000']);
        $jkt = Branch::query()->firstOrCreate(['code' => 'JKT'], ['company_id' => $company->id, 'name' => 'Jakarta', 'timezone' => 'Asia/Jakarta', 'latitude' => -6.2, 'longitude' => 106.8, 'geofence_radius_m' => 150, 'is_active' => true]);
        $bdg = Branch::query()->firstOrCreate(['code' => 'BDG'], ['company_id' => $company->id, 'name' => 'Bandung', 'timezone' => 'Asia/Jakarta', 'latitude' => -6.9, 'longitude' => 107.6, 'geofence_radius_m' => 150, 'is_active' => true]);

        $adminRole = Role::query()->firstOrCreate(['slug' => 'super_admin'], ['name' => 'Super Admin']);
        $empRole = Role::query()->firstOrCreate(['slug' => 'employee'], ['name' => 'Employee']);

        $admin = User::factory()->create(['email' => 'sa@notif.test', 'email_verified_at' => now(), 'is_active' => true]);
        $admin->roles()->sync([$adminRole->id]);

        $jktUser = User::factory()->create(['email' => 'jkt@notif.test', 'email_verified_at' => now(), 'is_active' => true]);
        $jktUser->roles()->sync([$empRole->id]);
        $jktEmp = Employee::query()->create([
            'company_id' => $company->id, 'user_id' => $jktUser->id, 'branch_id' => $jkt->id,
            'nip' => 'N-001', 'full_name' => 'Budi JKT', 'work_email' => 'jkt@notif.test',
            'employment_status' => 'pkwt', 'work_mode' => 'wfo', 'join_date' => '2025-01-01',
            'contract_end_date' => now()->addDays(15)->toDateString(), 'is_active' => true,
        ]);

        $bdgUser = User::factory()->create(['email' => 'bdg@notif.test', 'email_verified_at' => now(), 'is_active' => true]);
        $bdgUser->roles()->sync([$empRole->id]);
        Employee::query()->create([
            'company_id' => $company->id, 'user_id' => $bdgUser->id, 'branch_id' => $bdg->id,
            'nip' => 'N-002', 'full_name' => 'Siti BDG', 'work_email' => 'bdg@notif.test',
            'employment_status' => 'pkwtt', 'work_mode' => 'wfo', 'join_date' => '2025-01-01', 'is_active' => true,
        ]);

        return compact('company', 'jkt', 'bdg', 'admin', 'jktUser', 'jktEmp', 'bdgUser');
    }

    public function test_blocks_protocol_relative_open_redirect_in_notifications(): void
    {
        $env = $this->makeEnv();

        $this->assertNull(AppNotifier::safeInternalUrl('//evil.example/phish'));
        $this->assertNull(AppNotifier::safeInternalUrl('https://evil.example'));
        $this->assertNull(AppNotifier::safeInternalUrl('/\\evil.example'));
        $this->assertSame('/perusahaan?tab=pengumuman', AppNotifier::safeInternalUrl('/perusahaan?tab=pengumuman'));

        $notif = UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $env['jktUser']->id,
            'type' => 'system',
            'title' => 'Unsafe Link',
            'link_url' => '//evil.example/phish',
        ]);

        $resp = $this->actingAs($env['jktUser'])->from('/notifikasi')->post("/notifikasi/{$notif->public_id}/baca");
        $resp->assertRedirect('/notifikasi');
        $this->assertNotNull($notif->fresh()->read_at);
    }

    public function test_two_way_sync_and_scope_guard_for_announcement_read_state(): void
    {
        $env = $this->makeEnv();

        $this->actingAs($env['admin'])->post('/perusahaan/pengumuman', [
            'title' => 'Khusus Jakarta',
            'body' => 'Info cabang JKT.',
            'category' => 'info',
            'target_scope' => 'branch',
            'target_branch_id' => $env['jkt']->id,
        ])->assertRedirect();

        $ann = Announcement::query()->firstOrFail();

        // Out-of-scope BDG user cannot mark JKT announcement read
        $this->actingAs($env['bdgUser'])->post("/perusahaan/pengumuman/{$ann->public_id}/baca")->assertForbidden();

        // Marking notification read also marks announcement_reads
        $notif = UserNotification::query()->where('user_id', $env['jktUser']->id)->where('entity_type', 'Announcement')->firstOrFail();
        $this->actingAs($env['jktUser'])->post("/notifikasi/{$notif->public_id}/baca", ['stay' => true])->assertRedirect();
        $this->assertNotNull($notif->fresh()->read_at);
        $this->assertTrue(DB::table('announcement_reads')->where('announcement_id', $ann->id)->where('user_id', $env['jktUser']->id)->exists());

        // Mark unread removes announcement_reads row symmetrically
        $this->actingAs($env['jktUser'])->post("/notifikasi/{$notif->public_id}/belum-baca")->assertRedirect();
        $this->assertNull($notif->fresh()->read_at);
        $this->assertFalse(DB::table('announcement_reads')->where('announcement_id', $ann->id)->where('user_id', $env['jktUser']->id)->exists());

        // Mark announcement read -> syncs notification back to read
        $this->actingAs($env['jktUser'])->post("/perusahaan/pengumuman/{$ann->public_id}/baca")->assertRedirect();
        $this->assertNotNull($notif->fresh()->read_at);
        $this->assertTrue(DB::table('announcement_reads')->where('announcement_id', $ann->id)->where('user_id', $env['jktUser']->id)->exists());

        // Clear read deletes only read notifications for this user
        $this->actingAs($env['jktUser'])->delete('/notifikasi/bersihkan')->assertRedirect();
        $this->assertSame(0, UserNotification::query()->where('user_id', $env['jktUser']->id)->count());
    }

    public function test_reminder_command_deduplicates_per_day(): void
    {
        $env = $this->makeEnv();

        CompanyTask::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => $env['company']->id,
            'title' => 'Submit Laporan',
            'assigned_to_employee_id' => $env['jktEmp']->id,
            'due_date' => now()->addDays(2)->toDateString(),
            'priority' => 'high',
            'status' => 'todo',
        ]);

        Artisan::call('hris:send-reminders');
        $firstCount = UserNotification::query()->count();
        $this->assertSame(2, $firstCount); // 1 task reminder for jktUser + 1 contract reminder for admin

        // Running again same day produces zero duplicates
        Artisan::call('hris:send-reminders');
        $this->assertSame($firstCount, UserNotification::query()->count());
    }

    public function test_api_v1_notification_endpoints(): void
    {
        $env = $this->makeEnv();
        AppNotifier::notifyUser($env['jktUser']->id, 'system', 'API Halo', 'Test body', '/perusahaan');
        $notif = UserNotification::query()->where('user_id', $env['jktUser']->id)->firstOrFail();

        Sanctum::actingAs($env['jktUser']);
        $this->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('unread_count', 1)
            ->assertJsonPath('data.0.id', $notif->public_id);

        $this->postJson("/api/v1/notifications/{$notif->public_id}/read")->assertOk();
        $this->assertNotNull($notif->fresh()->read_at);

        AppNotifier::notifyUser($env['jktUser']->id, 'approval', 'Cuti Disetujui', null, '/kehadiran');
        $this->postJson('/api/v1/notifications/read-all')
            ->assertOk()
            ->assertJsonPath('updated', 1);

        // API v1 markUnread & clearRead parity + two-way announcement_reads sync
        $ann = Announcement::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => $env['company']->id,
            'title' => 'Pengumuman API',
            'body' => 'Isi pengumuman.',
            'category' => 'info',
            'target_scope' => 'all',
            'published_at' => now(),
            'created_by' => $env['admin']->id,
        ]);
        $annNotif = UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $env['jktUser']->id,
            'type' => 'announcement',
            'entity_type' => 'Announcement',
            'entity_id' => $ann->id,
            'title' => 'Pengumuman API',
            'link_url' => '/perusahaan?tab=pengumuman',
        ]);

        $this->postJson("/api/v1/notifications/{$annNotif->public_id}/read")->assertOk();
        $this->assertTrue(DB::table('announcement_reads')->where('announcement_id', $ann->id)->where('user_id', $env['jktUser']->id)->exists());

        $this->postJson("/api/v1/notifications/{$annNotif->public_id}/unread")->assertOk();
        $this->assertNull($annNotif->fresh()->read_at);
        $this->assertFalse(DB::table('announcement_reads')->where('announcement_id', $ann->id)->where('user_id', $env['jktUser']->id)->exists());

        // Clear read removes only read notifications
        $this->deleteJson('/api/v1/notifications/clear-read')
            ->assertOk()
            ->assertJsonPath('deleted', 2);
        $this->assertSame(1, UserNotification::query()->where('user_id', $env['jktUser']->id)->count());
    }

    public function test_orphan_announcement_notifications_do_not_cause_fk_error(): void
    {
        $env = $this->makeEnv();

        $orphan1 = UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $env['jktUser']->id,
            'type' => 'announcement',
            'entity_type' => 'Announcement',
            'entity_id' => 999999,
            'title' => 'Orphan Web',
            'link_url' => '/perusahaan?tab=pengumuman',
        ]);
        $orphan2 = UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $env['jktUser']->id,
            'type' => 'announcement',
            'entity_type' => 'Announcement',
            'entity_id' => 999998,
            'title' => 'Orphan API',
            'link_url' => '/perusahaan?tab=pengumuman',
        ]);

        $this->actingAs($env['jktUser'])->post("/notifikasi/{$orphan1->public_id}/baca", ['stay' => true])->assertRedirect();
        $this->assertNotNull($orphan1->fresh()->read_at);

        $this->actingAs($env['jktUser'])->post('/notifikasi/baca-semua')->assertRedirect();
        $this->assertNotNull($orphan2->fresh()->read_at);

        // API orphan safety
        $orphan3 = UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $env['jktUser']->id,
            'type' => 'announcement',
            'entity_type' => 'Announcement',
            'entity_id' => 999997,
            'title' => 'Orphan API 2',
            'link_url' => '/perusahaan?tab=pengumuman',
        ]);
        Sanctum::actingAs($env['jktUser']);
        $this->postJson("/api/v1/notifications/{$orphan3->public_id}/read")->assertOk();
        $this->postJson('/api/v1/notifications/read-all')->assertOk();
        $this->assertSame(0, DB::table('announcement_reads')->whereIn('announcement_id', [999999, 999998, 999997])->count());
    }

    public function test_company_cleanup_and_reprimand_revoke_notifications(): void
    {
        $env = $this->makeEnv();

        $ann = Announcement::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => $env['company']->id,
            'title' => 'Hapus Saya',
            'body' => 'Body',
            'category' => 'info',
            'target_scope' => 'all',
            'published_at' => now(),
            'created_by' => $env['admin']->id,
        ]);
        AppNotifier::notifyUser($env['jktUser']->id, 'announcement', 'Hapus Saya', null, '/perusahaan?tab=pengumuman', 'Announcement', $ann->id);

        $this->actingAs($env['admin'])->delete("/perusahaan/pengumuman/{$ann->public_id}")->assertRedirect();
        $this->assertSame(0, UserNotification::query()->where('entity_type', 'Announcement')->where('entity_id', $ann->id)->count());

        $task = CompanyTask::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => $env['company']->id,
            'title' => 'Tugas Hapus',
            'assigned_to_employee_id' => $env['jktEmp']->id,
            'created_by' => $env['admin']->id,
            'priority' => 'medium',
            'status' => 'todo',
        ]);
        AppNotifier::notifyUser($env['jktUser']->id, 'task', 'Tugas Hapus', null, '/perusahaan?tab=tugas', 'CompanyTask', $task->id);
        AppNotifier::notifyUser($env['jktUser']->id, 'task', 'Reminder Hapus', null, '/perusahaan?tab=tugas', 'CompanyTaskReminder', $task->id);

        $this->actingAs($env['admin'])->delete("/perusahaan/tugas/{$task->public_id}")->assertRedirect();
        $this->assertSame(0, UserNotification::query()->whereIn('entity_type', ['CompanyTask', 'CompanyTaskReminder'])->where('entity_id', $task->id)->count());

        $sp = EmployeeReprimand::query()->create([
            'public_id' => (string) Str::uuid(),
            'employee_id' => $env['jktEmp']->id,
            'type' => 'sp1',
            'category' => 'Keterlambatan',
            'description' => 'Terlambat 3x.',
            'issued_date' => now()->toDateString(),
            'status' => 'active',
            'issued_by' => $env['admin']->id,
        ]);

        $this->actingAs($env['admin'])->post("/perusahaan/sp/{$sp->public_id}/cabut")->assertRedirect();
        $this->assertSame(1, UserNotification::query()
            ->where('user_id', $env['jktUser']->id)
            ->where('entity_type', 'EmployeeReprimand')
            ->where('entity_id', $sp->id)
            ->count());
    }

    public function test_api_v1_approvals_send_notifications_to_employees(): void
    {
        $env = $this->makeEnv();

        $leaveType = LeaveType::query()->firstOrCreate(
            ['code' => 'ANNUAL_NOTIF'],
            ['company_id' => $env['company']->id, 'name' => 'Cuti Tahunan', 'default_quota' => 12, 'is_paid' => true, 'requires_attachment' => false, 'is_active' => true],
        );
        $leave = LeaveRequest::query()->create([
            'employee_id' => $env['jktEmp']->id,
            'leave_type_id' => $leaveType->id,
            'start_date' => now()->addDays(5)->toDateString(),
            'end_date' => now()->addDays(5)->toDateString(),
            'days_count' => 1,
            'reason' => 'Keperluan keluarga',
            'status' => 'pending_hr',
        ]);

        $overtime = OvertimeRequest::query()->create([
            'employee_id' => $env['jktEmp']->id,
            'work_date' => now()->toDateString(),
            'start_time' => '18:00:00',
            'end_time' => '20:00:00',
            'duration_minutes' => 120,
            'reason' => 'Rilis fitur',
            'status' => 'pending_hr',
        ]);

        $cat = ReimbursementCategory::query()->firstOrCreate(
            ['code' => 'OPS_NOTIF'],
            ['company_id' => $env['company']->id, 'name' => 'Operasional', 'requires_receipt' => false, 'is_taxable' => false, 'is_active' => true],
        );
        $claim = Reimbursement::query()->create([
            'public_id' => (string) Str::uuid(),
            'employee_id' => $env['jktEmp']->id,
            'category_id' => $cat->id,
            'transaction_date' => now()->toDateString(),
            'merchant' => 'Toko Alat Tulis',
            'amount' => 75000,
            'description' => 'Beli ATK',
            'status' => 'pending_finance',
            'payout_method' => 'separate',
        ]);

        Sanctum::actingAs($env['admin']);
        $this->postJson("/api/v1/approvals/leaves/{$leave->id}", ['decision' => 'approve'])->assertOk();
        $this->postJson("/api/v1/approvals/overtimes/{$overtime->id}", ['decision' => 'approve'])->assertOk();
        $this->postJson("/api/v1/approvals/reimbursements/{$claim->public_id}", ['decision' => 'approve'])->assertOk();

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['jktUser']->id,
            'entity_type' => 'LeaveRequest',
            'entity_id' => $leave->id,
        ]);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['jktUser']->id,
            'entity_type' => 'OvertimeRequest',
            'entity_id' => $overtime->id,
        ]);
        $claimNotif = UserNotification::query()
            ->where('user_id', $env['jktUser']->id)
            ->where('entity_type', 'Reimbursement')
            ->where('entity_id', $claim->id)
            ->firstOrFail();
        $this->assertStringContainsString('Toko Alat Tulis', (string) $claimNotif->body);
    }

    public function test_payroll_review_pay_and_loan_decisions_send_notifications(): void
    {
        $env = $this->makeEnv();

        $financeRole = Role::query()->firstOrCreate(['slug' => 'payroll_finance'], ['name' => 'Payroll Finance']);
        $financeUser = User::factory()->create(['email' => 'fin@notif.test', 'email_verified_at' => now(), 'is_active' => true]);
        $financeUser->roles()->sync([$financeRole->id]);

        $run = PayrollRun::query()->create([
            'company_id' => $env['company']->id,
            'period_key' => '2027-01',
            'run_type' => 'regular',
            'label' => 'Payroll Jan 2027',
            'pay_date' => '2027-01-25',
            'status' => 'draft',
            'created_by' => $financeUser->id,
        ]);
        $item = PayrollItem::query()->create([
            'payroll_run_id' => $run->id,
            'employee_id' => $env['jktEmp']->id,
            'branch_id' => $env['jkt']->id,
            'ptkp_snapshot' => 'TK/0',
            'ter_category' => 'A',
            'ter_rate' => 0,
            'present_days' => 20,
            'late_days' => 0,
            'late_minutes' => 0,
            'absent_days' => 0,
            'total_earnings' => 5000000,
            'gross_taxable' => 5000000,
            'total_deductions' => 0,
            'take_home_pay' => 5000000,
            'total_company_cost' => 5000000,
        ]);

        // Finance submits -> admin notified
        $this->actingAs($financeUser)->post("/payroll/run/{$run->public_id}/ajukan-review")->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['admin']->id,
            'entity_type' => 'PayrollRun',
            'entity_id' => $run->id,
            'title' => 'Payroll Menunggu Persetujuan',
        ]);

        // Admin rejects review -> finance notified
        $this->actingAs($env['admin'])->post("/payroll/run/{$run->public_id}/tolak-review", ['reason' => 'Perlu cek ulang lembur'])->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $financeUser->id,
            'entity_type' => 'PayrollRun',
            'entity_id' => $run->id,
            'title' => 'Payroll Dikembalikan ke Draft',
        ]);

        // Mark paid directly after setting finalized status -> employee notified with slip link
        $run->update(['status' => 'finalized']);
        $this->actingAs($financeUser)->post("/payroll/run/{$run->public_id}/bayar", ['send_emails' => false])->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['jktUser']->id,
            'entity_type' => 'PayrollItem',
            'entity_id' => $item->id,
            'title' => 'Slip Gaji Tersedia',
        ]);

        // Loan approve & reject
        $loanApprove = EmployeeLoan::query()->create([
            'employee_id' => $env['jktEmp']->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 1000000,
            'tenor_months' => 2,
            'installment_amount' => 500000,
            'remaining_amount' => 1000000,
            'start_period' => '2027-02',
            'reason' => 'Darurat',
            'status' => 'pending',
        ]);
        $this->actingAs($financeUser)->post("/payroll/kasbon/{$loanApprove->id}/setujui")->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['jktUser']->id,
            'entity_type' => 'EmployeeLoan',
            'entity_id' => $loanApprove->id,
            'title' => 'Pengajuan Kasbon Disetujui',
        ]);

        $loanReject = EmployeeLoan::query()->create([
            'employee_id' => $env['jktEmp']->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 2000000,
            'tenor_months' => 2,
            'installment_amount' => 1000000,
            'remaining_amount' => 2000000,
            'start_period' => '2027-02',
            'reason' => 'Pribadi',
            'status' => 'pending',
        ]);
        $this->actingAs($financeUser)->post("/payroll/kasbon/{$loanReject->id}/tolak")->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['jktUser']->id,
            'entity_type' => 'EmployeeLoan',
            'entity_id' => $loanReject->id,
            'title' => 'Pengajuan Kasbon Ditolak',
        ]);
    }

    public function test_reminder_command_prunes_read_notifications_older_than_90_days(): void
    {
        $env = $this->makeEnv();

        $oldRead = UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $env['jktUser']->id,
            'type' => 'system',
            'title' => 'Lama Dibaca',
            'read_at' => now()->subDays(95),
        ]);
        $recentRead = UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $env['jktUser']->id,
            'type' => 'system',
            'title' => 'Baru Dibaca',
            'read_at' => now()->subDays(30),
        ]);
        $oldUnread = UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $env['jktUser']->id,
            'type' => 'system',
            'title' => 'Lama Belum Dibaca',
            'read_at' => null,
        ]);
        DB::table('user_notifications')->where('id', $oldUnread->id)->update(['created_at' => now()->subDays(120)]);

        Artisan::call('hris:send-reminders');

        $this->assertDatabaseMissing('user_notifications', ['id' => $oldRead->id]);
        $this->assertDatabaseHas('user_notifications', ['id' => $recentRead->id]);
        $this->assertDatabaseHas('user_notifications', ['id' => $oldUnread->id]);
    }

    public function test_payroll_review_notification_respects_director_only_policy(): void
    {
        $env = $this->makeEnv();

        $hrRole = Role::query()->firstOrCreate(['slug' => 'hr_admin'], ['name' => 'HR Admin']);
        $finRole = Role::query()->firstOrCreate(['slug' => 'payroll_finance'], ['name' => 'Payroll Finance']);

        $hrUser = User::factory()->create(['email' => 'hr@notif.test', 'email_verified_at' => now(), 'is_active' => true]);
        $hrUser->roles()->sync([$hrRole->id]);

        $finUser = User::factory()->create(['email' => 'fin@notif.test', 'email_verified_at' => now(), 'is_active' => true]);
        $finUser->roles()->sync([$finRole->id]);

        PayrollSetting::query()->updateOrCreate(
            ['company_id' => $env['company']->id],
            ['late_penalty_config' => ['payroll_approver_mode' => 'director_only']],
        );

        $run = PayrollRun::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => $env['company']->id,
            'period_key' => '2027-01',
            'run_type' => 'regular',
            'label' => 'Payroll Januari 2027',
            'period_start' => '2027-01-01',
            'period_end' => '2027-01-31',
            'pay_date' => '2027-01-25',
            'status' => 'draft',
            'employee_count' => 1,
            'total_gross' => 10000000,
            'total_deductions' => 500000,
            'total_net' => 9500000,
            'created_by' => $finUser->id,
        ]);

        PayrollItem::query()->create([
            'public_id' => (string) Str::uuid(),
            'payroll_run_id' => $run->id,
            'employee_id' => $env['jktEmp']->id,
            'branch_id' => $env['jkt']->id,
            'ptkp_snapshot' => 'TK/0',
            'ter_category' => 'A',
            'ter_rate' => 0,
            'total_earnings' => 10000000,
            'gross_taxable' => 10000000,
            'total_deductions' => 500000,
            'take_home_pay' => 9500000,
            'total_company_cost' => 10000000,
        ]);

        $this->actingAs($finUser)->post("/payroll/run/{$run->public_id}/ajukan-review")
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['admin']->id,
            'entity_type' => 'PayrollRun',
            'entity_id' => $run->id,
        ]);
        $this->assertDatabaseMissing('user_notifications', [
            'user_id' => $hrUser->id,
            'entity_type' => 'PayrollRun',
            'entity_id' => $run->id,
        ]);
    }

    public function test_reimbursement_manager_approval_notifies_finance_stage(): void
    {
        $env = $this->makeEnv();

        $mgrRole = Role::query()->firstOrCreate(['slug' => 'manager'], ['name' => 'Manager']);
        $finRole = Role::query()->firstOrCreate(['slug' => 'payroll_finance'], ['name' => 'Payroll Finance']);

        $mgrUser = User::factory()->create(['email' => 'mgr@notif.test', 'email_verified_at' => now(), 'is_active' => true]);
        $mgrUser->roles()->sync([$mgrRole->id]);
        $mgrEmp = Employee::query()->create([
            'company_id' => $env['company']->id, 'user_id' => $mgrUser->id, 'branch_id' => $env['jkt']->id,
            'nip' => 'N-MGR', 'full_name' => 'Manajer JKT', 'work_email' => 'mgr@notif.test',
            'employment_status' => 'pkwtt', 'work_mode' => 'wfo', 'join_date' => '2024-01-01', 'is_active' => true,
        ]);
        $env['jktEmp']->update(['manager_id' => $mgrEmp->id]);

        $finUser = User::factory()->create(['email' => 'fin2@notif.test', 'email_verified_at' => now(), 'is_active' => true]);
        $finUser->roles()->sync([$finRole->id]);

        $cat = ReimbursementCategory::query()->firstOrCreate(
            ['code' => 'TRV'],
            ['company_id' => $env['company']->id, 'name' => 'Perjalanan', 'is_taxable' => false, 'is_active' => true, 'requires_receipt' => false],
        );

        $claim = Reimbursement::query()->create([
            'public_id' => (string) Str::uuid(),
            'employee_id' => $env['jktEmp']->id,
            'category_id' => $cat->id,
            'branch_id' => $env['jkt']->id,
            'transaction_date' => now()->toDateString(),
            'merchant' => 'Hotel Santika',
            'description' => 'Dinas luar kota',
            'amount' => 750000,
            'status' => 'pending_manager',
        ]);

        $this->actingAs($mgrUser)->post("/reimbursement/{$claim->public_id}/keputusan", [
            'decision' => 'approve',
            'decision_note' => 'Sesuai surat tugas.',
        ])->assertRedirect();

        $this->assertSame('pending_finance', $claim->fresh()->status);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $finUser->id,
            'type' => 'approval',
            'title' => 'Klaim Menunggu Verifikasi Finance',
            'entity_type' => 'Reimbursement',
            'entity_id' => $claim->id,
        ]);
    }
}
