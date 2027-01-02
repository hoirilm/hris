<?php

namespace Tests\Feature;

use App\Models\Announcement;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CompanyTask;
use App\Models\Employee;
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

        // Mark unread & then mark announcement read -> syncs notification back to read
        $this->actingAs($env['jktUser'])->post("/notifikasi/{$notif->public_id}/belum-baca")->assertRedirect();
        $this->assertNull($notif->fresh()->read_at);
        $this->actingAs($env['jktUser'])->post("/perusahaan/pengumuman/{$ann->public_id}/baca")->assertRedirect();
        $this->assertNotNull($notif->fresh()->read_at);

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
    }
}
