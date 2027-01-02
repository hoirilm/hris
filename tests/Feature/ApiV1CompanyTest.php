<?php

namespace Tests\Feature;

use App\Models\Announcement;
use App\Models\AssetHandoverLog;
use App\Models\Company;
use App\Models\CompanyTask;
use App\Models\Employee;
use App\Models\EmployeeAsset;
use App\Models\EmployeeOnboardingItem;
use App\Models\EmployeeReprimand;
use App\Models\Poll;
use App\Models\PollOption;
use App\Models\Role;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ApiV1CompanyTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_employee_can_fetch_overview_and_safe_directory_without_pii(): void
    {
        $user = User::query()->where('email', 'dimas@nusantaradigital.test')->firstOrFail();
        Sanctum::actingAs($user, ['ess']);

        $this->getJson('/api/v1/company/overview')
            ->assertOk()
            ->assertJsonStructure([
                'unread_announcements',
                'documents_count',
                'active_polls',
                'open_tasks',
                'pending_onboarding',
                'assigned_assets',
                'active_reprimands',
                'directory_count',
            ]);

        $res = $this->getJson('/api/v1/company/directory')
            ->assertOk()
            ->assertJsonStructure(['employees']);

        $first = $res->json('employees.0');
        $this->assertNotNull($first, 'Directory response: '.json_encode($res->json()));
        $this->assertArrayHasKey('full_name', $first);
        $this->assertArrayHasKey('work_mode', $first);
        $this->assertArrayNotHasKey('nik_encrypted', $first);
        $this->assertArrayNotHasKey('npwp_encrypted', $first);
        $this->assertArrayNotHasKey('bank_account_encrypted', $first);
        $this->assertArrayNotHasKey('phone', $first);
        $this->assertArrayNotHasKey('address', $first);

        $detail = $this->getJson('/api/v1/company/directory/'.$first['public_id'])
            ->assertOk()
            ->assertJsonStructure(['employee' => ['public_id', 'full_name', 'subordinates']]);
        $this->assertArrayNotHasKey('phone', $detail->json('employee'));
    }

    public function test_announcement_read_syncs_notification_and_poll_vote_works(): void
    {
        $user = User::query()->where('email', 'dimas@nusantaradigital.test')->firstOrFail();
        $companyId = (int) Company::query()->value('id');
        Sanctum::actingAs($user, ['ess']);

        $announcement = Announcement::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => $companyId,
            'title' => 'Pengumuman API Test',
            'body' => 'Isi pengumuman uji coba sinkronisasi.',
            'category' => 'info',
            'target_scope' => 'all',
            'is_pinned' => true,
            'published_at' => now()->subMinute(),
            'created_by' => $user->id,
        ]);

        $notif = UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $user->id,
            'type' => 'announcement',
            'title' => 'Pengumuman Baru',
            'body' => 'Isi pengumuman.',
            'link_url' => '/perusahaan?tab=pengumuman',
            'entity_type' => 'Announcement',
            'entity_id' => $announcement->id,
        ]);

        $this->postJson("/api/v1/company/announcements/{$announcement->public_id}/read")
            ->assertOk();

        $this->assertNotNull($notif->refresh()->read_at);

        $poll = Poll::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => $companyId,
            'question' => 'Pilihan outing?',
            'target_scope' => 'all',
            'status' => 'active',
            'created_by' => $user->id,
        ]);
        $optA = PollOption::query()->create(['poll_id' => $poll->id, 'label' => 'Bandung']);
        PollOption::query()->create(['poll_id' => $poll->id, 'label' => 'Yogyakarta']);

        $this->postJson("/api/v1/company/polls/{$poll->public_id}/vote", ['option_id' => $optA->id])
            ->assertOk();

        $this->getJson('/api/v1/company/polls')
            ->assertOk()
            ->assertJsonFragment(['my_option_id' => $optA->id]);
    }

    public function test_onboarding_proof_replace_deletes_old_file_and_reprimand_acknowledge(): void
    {
        Storage::fake('local');
        $user = User::query()->where('email', 'dimas@nusantaradigital.test')->firstOrFail();
        $emp = $user->employee;
        $this->assertNotNull($emp);
        Sanctum::actingAs($user, ['ess']);

        $item = EmployeeOnboardingItem::query()->create([
            'employee_id' => $emp->id,
            'title' => 'Upload KTP',
            'category' => 'document',
            'verification_mode' => 'require_proof',
            'status' => 'pending',
            'is_completed' => false,
        ]);

        $file1 = UploadedFile::fake()->image('ktp1.png', 200, 200);
        $this->postJson("/api/v1/company/onboarding/{$item->id}/submit", [
            'notes' => 'Bukti awal',
            'proof' => $file1,
        ])->assertOk();

        $item->refresh();
        $oldAttId = $item->proof_attachment_id;
        $this->assertNotNull($oldAttId);
        $this->assertSame('submitted', $item->status);

        $file2 = UploadedFile::fake()->image('ktp2.png', 200, 200);
        $this->postJson("/api/v1/company/onboarding/{$item->id}/submit", [
            'notes' => 'Bukti revisi',
            'proof' => $file2,
        ])->assertOk();

        $item->refresh();
        $this->assertNotSame($oldAttId, $item->proof_attachment_id);
        $this->assertDatabaseMissing('attachments', ['id' => $oldAttId]);

        $hr = User::query()->whereHas('roles', fn ($q) => $q->whereIn('slug', [Role::HR_ADMIN, Role::SUPER_ADMIN]))->firstOrFail();
        $rep = EmployeeReprimand::query()->create([
            'public_id' => (string) Str::uuid(),
            'employee_id' => $emp->id,
            'type' => 'verbal',
            'category' => 'kedisiplinan',
            'description' => 'Pengingat keterlambatan.',
            'issued_date' => now()->toDateString(),
            'status' => 'active',
            'issued_by' => $hr->id,
        ]);

        $this->postJson("/api/v1/company/reprimands/{$rep->public_id}/acknowledge")
            ->assertOk();
        $this->assertNotNull($rep->refresh()->acknowledged_at);

        // Another employee cannot acknowledge someone else's reprimand
        $otherEmp = Employee::query()->where('id', '!=', $emp->id)->whereNotNull('user_id')->firstOrFail();
        Sanctum::actingAs($otherEmp->user, ['ess']);
        $this->postJson("/api/v1/company/reprimands/{$rep->public_id}/acknowledge")
            ->assertForbidden();
    }

    public function test_assignee_cannot_mark_task_done_only_creator_or_hr_can(): void
    {
        $hr = User::query()->whereHas('roles', fn ($q) => $q->whereIn('slug', [Role::HR_ADMIN, Role::SUPER_ADMIN]))->firstOrFail();
        $assigneeUser = User::query()->where('email', 'dimas@nusantaradigital.test')->firstOrFail();
        $assigneeEmp = $assigneeUser->employee;
        $this->assertNotNull($assigneeEmp);

        $task = CompanyTask::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => (int) Company::query()->value('id'),
            'title' => 'Review Kontrak Q1',
            'assigned_to_employee_id' => $assigneeEmp->id,
            'created_by' => $hr->id,
            'priority' => 'medium',
            'status' => 'in_progress',
        ]);

        // Assignee can submit for review
        Sanctum::actingAs($assigneeUser, ['ess']);
        $this->postJson("/api/v1/company/tasks/{$task->public_id}/status", ['status' => 'in_review'])
            ->assertOk();

        // Assignee cannot mark done directly
        $this->postJson("/api/v1/company/tasks/{$task->public_id}/status", ['status' => 'done'])
            ->assertForbidden();

        // HR/Creator can mark done
        Sanctum::actingAs($hr, ['ess']);
        $this->postJson("/api/v1/company/tasks/{$task->public_id}/status", ['status' => 'done'])
            ->assertOk();
        $this->assertSame('done', $task->refresh()->status);
    }

    public function test_employee_can_view_asset_handovers_and_report_issue_for_own_asset_only(): void
    {
        $ownerUser = User::query()->where('email', 'dimas@nusantaradigital.test')->firstOrFail();
        $ownerEmp = $ownerUser->employee;
        $this->assertNotNull($ownerEmp);
        $hr = User::query()->whereHas('roles', fn ($q) => $q->whereIn('slug', [Role::HR_ADMIN, Role::SUPER_ADMIN]))->firstOrFail();

        $asset = EmployeeAsset::query()->create([
            'employee_id' => $ownerEmp->id,
            'branch_id' => $ownerEmp->branch_id,
            'asset_name' => 'MacBook Air M3 Test',
            'category' => 'laptop',
            'asset_code' => 'AST-TEST-001',
            'assigned_date' => now()->subDays(10)->toDateString(),
            'condition' => 'good',
            'status' => 'borrowed',
            'created_by' => $hr->id,
        ]);

        AssetHandoverLog::query()->create([
            'asset_id' => $asset->id,
            'to_employee_id' => $ownerEmp->id,
            'event_type' => 'assigned',
            'condition' => 'good',
            'notes' => 'Diserahkan lengkap dengan charger.',
            'acted_by' => $hr->id,
        ]);

        Sanctum::actingAs($ownerUser, ['ess']);
        $this->getJson('/api/v1/company/assets')
            ->assertOk()
            ->assertJsonFragment([
                'id' => $asset->id,
                'name' => 'MacBook Air M3 Test',
                'asset_code' => 'AST-TEST-001',
            ])
            ->assertJsonFragment([
                'event_type' => 'assigned',
                'notes' => 'Diserahkan lengkap dengan charger.',
            ]);

        $this->postJson("/api/v1/company/assets/{$asset->id}/report", [
            'issue_type' => 'damaged',
            'description' => 'Rus',
        ])->assertStatus(422);

        $this->postJson("/api/v1/company/assets/{$asset->id}/report", [
            'issue_type' => 'damaged',
            'description' => 'Layar berkedip saat digunakan bekerja.',
        ])->assertOk();

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'asset.issue_reported',
            'entity_id' => $asset->id,
        ]);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $hr->id,
            'entity_type' => 'EmployeeAsset',
            'entity_id' => $asset->id,
        ]);

        $otherEmp = Employee::query()->where('id', '!=', $ownerEmp->id)->whereNotNull('user_id')->firstOrFail();
        Sanctum::actingAs($otherEmp->user, ['ess']);
        $this->postJson("/api/v1/company/assets/{$asset->id}/report", [
            'issue_type' => 'lost',
            'description' => 'Coba lapor aset milik orang lain.',
        ])->assertForbidden();
    }
}
