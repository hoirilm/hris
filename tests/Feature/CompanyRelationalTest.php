<?php

namespace Tests\Feature;

use App\Models\Announcement;
use App\Models\Attachment;
use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CompanyFile;
use App\Models\CompanyTask;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeAsset;
use App\Models\EmployeeOnboardingItem;
use App\Models\EmployeeReprimand;
use App\Models\JobPosition;
use App\Models\Poll;
use App\Models\Role;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CompanyRelationalTest extends TestCase
{
    use RefreshDatabase;

    private function setupCompanyEnv(): array
    {
        Storage::fake('private');
        $company = Company::query()->firstOrCreate(
            ['name' => 'PT Uji Nusantara'],
            ['npwp' => '01.234.567.8-901.000'],
        );
        $jkt = Branch::query()->firstOrCreate(['code' => 'JKT'], ['company_id' => $company->id, 'name' => 'Jakarta', 'timezone' => 'Asia/Jakarta', 'latitude' => -6.2, 'longitude' => 106.8, 'geofence_radius_m' => 150, 'is_active' => true]);
        $bdg = Branch::query()->firstOrCreate(['code' => 'BDG'], ['company_id' => $company->id, 'name' => 'Bandung', 'timezone' => 'Asia/Jakarta', 'latitude' => -6.9, 'longitude' => 107.6, 'geofence_radius_m' => 150, 'is_active' => true]);
        $dept = Department::query()->firstOrCreate(['code' => 'ENG'], ['company_id' => $company->id, 'name' => 'Engineering', 'is_active' => true]);
        $pos = JobPosition::query()->firstOrCreate(['code' => 'DEV'], ['company_id' => $company->id, 'name' => 'Engineer', 'level_name' => 'Staff', 'is_active' => true]);

        $adminRole = Role::query()->firstOrCreate(['slug' => 'super_admin'], ['name' => 'Super Admin']);
        $mgrRole = Role::query()->firstOrCreate(['slug' => 'manager'], ['name' => 'Manager']);
        $staffRole = Role::query()->firstOrCreate(['slug' => 'employee'], ['name' => 'Employee']);

        $admin = User::factory()->create(['email' => 'sa@test.local', 'email_verified_at' => now(), 'is_active' => true]);
        $admin->roles()->sync([$adminRole->id]);

        $manager = User::factory()->create(['email' => 'mgr@test.local', 'email_verified_at' => now(), 'is_active' => true]);
        $manager->roles()->sync([$mgrRole->id]);
        $mgrEmp = Employee::query()->create([
            'company_id' => $company->id, 'user_id' => $manager->id, 'branch_id' => $jkt->id,
            'department_id' => $dept->id, 'job_position_id' => $pos->id, 'nip' => 'T-MGR',
            'full_name' => 'Manager Satu', 'work_email' => 'mgr@test.local', 'employment_status' => 'pkwtt', 'work_mode' => 'wfo', 'join_date' => '2024-01-01', 'is_active' => true,
        ]);

        $staff = User::factory()->create(['email' => 'staff@test.local', 'email_verified_at' => now(), 'is_active' => true]);
        $staff->roles()->sync([$staffRole->id]);
        $staffEmp = Employee::query()->create([
            'company_id' => $company->id, 'user_id' => $staff->id, 'branch_id' => $jkt->id,
            'department_id' => $dept->id, 'job_position_id' => $pos->id, 'manager_id' => $mgrEmp->id, 'nip' => 'T-STF',
            'full_name' => 'Staff Satu', 'work_email' => 'staff@test.local', 'employment_status' => 'pkwtt', 'work_mode' => 'wfo', 'join_date' => '2025-01-01', 'is_active' => true,
        ]);

        $otherStaff = User::factory()->create(['email' => 'bdg@test.local', 'email_verified_at' => now(), 'is_active' => true]);
        $otherStaff->roles()->sync([$staffRole->id]);
        $otherEmp = Employee::query()->create([
            'company_id' => $company->id, 'user_id' => $otherStaff->id, 'branch_id' => $bdg->id,
            'department_id' => $dept->id, 'job_position_id' => $pos->id, 'nip' => 'T-BDG',
            'full_name' => 'Staff Bandung', 'work_email' => 'bdg@test.local', 'employment_status' => 'pkwtt', 'work_mode' => 'wfo', 'join_date' => '2025-01-01', 'is_active' => true,
        ]);

        return compact('company', 'jkt', 'bdg', 'dept', 'admin', 'manager', 'mgrEmp', 'staff', 'staffEmp', 'otherStaff', 'otherEmp');
    }

    public function test_enforces_database_level_immutability_on_audit_logs(): void
    {
        $env = $this->setupCompanyEnv();
        $log = AuditLog::query()->create([
            'actor_id' => $env['admin']->id,
            'action' => 'test.immutable',
            'source' => 'web',
        ]);

        $updateFailed = false;
        try {
            DB::table('audit_logs')->where('id', $log->id)->update(['action' => 'hacked']);
        } catch (QueryException) {
            $updateFailed = true;
        }
        $this->assertTrue($updateFailed);

        $deleteFailed = false;
        try {
            DB::table('audit_logs')->where('id', $log->id)->delete();
        } catch (QueryException) {
            $deleteFailed = true;
        }
        $this->assertTrue($deleteFailed);
    }

    public function test_admin_full_crud_and_private_file_access(): void
    {
        $env = $this->setupCompanyEnv();

        $this->actingAs($env['admin'])->post('/perusahaan/pengumuman', [
            'title' => 'Pengumuman Libur',
            'body' => 'Libur nasional minggu depan.',
            'category' => 'holiday',
            'target_scope' => 'all',
            'is_pinned' => true,
        ])->assertRedirect();

        $this->assertTrue(Announcement::query()->where('title', 'Pengumuman Libur')->exists());
        $this->assertTrue(UserNotification::query()->where('user_id', $env['staff']->id)->where('type', 'announcement')->exists());

        $pdf = UploadedFile::fake()->create('sop-cuti.pdf', 120, 'application/pdf');
        $this->actingAs($env['admin'])->post('/perusahaan/dokumen', [
            'title' => 'SOP Cuti Jakarta',
            'category' => 'sop',
            'version' => '1.0',
            'target_scope' => 'branch',
            'target_branch_id' => $env['jkt']->id,
            'file' => $pdf,
        ])->assertRedirect();

        $file = CompanyFile::query()->where('title', 'SOP Cuti Jakarta')->firstOrFail();
        $att = Attachment::query()->findOrFail($file->attachment_id);
        $this->actingAs($env['staff'])->get(route('lampiran.show', $att))->assertOk();
        $this->actingAs($env['otherStaff'])->get(route('lampiran.show', $att))->assertForbidden();

        $this->actingAs($env['admin'])->post('/perusahaan/polling', [
            'question' => 'Menu makan siang?',
            'target_scope' => 'all',
            'is_anonymous' => true,
            'options' => ['Soto', 'Rendang'],
        ])->assertRedirect();
        $poll = Poll::query()->firstOrFail();
        $opt = $poll->options()->firstOrFail();
        $this->actingAs($env['staff'])->post("/perusahaan/polling/{$poll->public_id}/vote", ['option_id' => $opt->id])->assertRedirect();
        $this->assertSame(1, $poll->votes()->count());

        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/template', [
            'title' => 'Setup Email Kerja',
            'category' => 'it',
            'verification_mode' => 'manual_note',
            'sort_order' => 1,
        ])->assertRedirect();
        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/terapkan', [
            'employee_id' => $env['staffEmp']->id,
        ])->assertRedirect();
        $item = EmployeeOnboardingItem::query()->where('employee_id', $env['staffEmp']->id)->firstOrFail();

        // Staff cannot blindly toggle manual_note item without note
        $this->actingAs($env['staff'])->patch("/perusahaan/onboarding/item/{$item->id}/toggle")->assertStatus(422);
        $this->actingAs($env['staff'])->post("/perusahaan/onboarding/item/{$item->id}/kirim", [
            'notes' => 'Email kerja sudah aktif & diuji kirim pesan.',
        ])->assertRedirect();
        $this->assertTrue($item->fresh()->is_completed);
        $this->assertSame('completed', $item->fresh()->status);

        $this->actingAs($env['admin'])->post('/perusahaan/aset', [
            'asset_name' => 'MacBook Air M3',
            'category' => 'laptop',
            'asset_code' => 'AST-001',
            'branch_id' => $env['jkt']->id,
            'condition' => 'good',
        ])->assertRedirect();
        $asset = EmployeeAsset::query()->where('asset_code', 'AST-001')->firstOrFail();
        $this->assertSame('available', $asset->status);
        $this->actingAs($env['admin'])->post("/perusahaan/aset/{$asset->id}/serah-terima", [
            'action' => 'assign',
            'employee_id' => $env['staffEmp']->id,
            'condition' => 'good',
        ])->assertRedirect();
        $this->assertSame('borrowed', $asset->fresh()->status);
        $this->assertSame(2, $asset->handovers()->count());

        $spPdf = UploadedFile::fake()->create('sp1.pdf', 80, 'application/pdf');
        $this->actingAs($env['admin'])->post('/perusahaan/sp', [
            'employee_id' => $env['staffEmp']->id,
            'type' => 'sp1',
            'category' => 'Keterlambatan',
            'description' => 'Terlambat 5 kali berturut-turut.',
            'issued_date' => now()->toDateString(),
            'attachment' => $spPdf,
        ])->assertRedirect();
        $rep = EmployeeReprimand::query()->firstOrFail();
        $repAtt = Attachment::query()->findOrFail($rep->attachment_id);
        $this->actingAs($env['staff'])->get(route('lampiran.show', $repAtt))->assertOk();
        $this->actingAs($env['manager'])->get(route('lampiran.show', $repAtt))->assertOk();
        $this->actingAs($env['otherStaff'])->get(route('lampiran.show', $repAtt))->assertForbidden();

        $this->actingAs($env['staff'])->post("/perusahaan/sp/{$rep->public_id}/konfirmasi")->assertRedirect();
        $this->assertNotNull($rep->fresh()->acknowledged_at);
    }

    public function test_rbac_restricts_staff_and_scopes_manager_tasks(): void
    {
        $env = $this->setupCompanyEnv();

        $this->actingAs($env['staff'])->post('/perusahaan/pengumuman', [
            'title' => 'Ilegal', 'body' => 'Tidak boleh', 'category' => 'info', 'target_scope' => 'all',
        ])->assertForbidden();

        $this->actingAs($env['manager'])->post('/perusahaan/tugas', [
            'title' => 'Rapikan dokumentasi API',
            'assigned_to_employee_id' => $env['staffEmp']->id,
            'priority' => 'high',
        ])->assertRedirect();
        $task = CompanyTask::query()->firstOrFail();

        $this->actingAs($env['manager'])->post('/perusahaan/tugas', [
            'title' => 'Lintas tim',
            'assigned_to_employee_id' => $env['otherEmp']->id,
            'priority' => 'low',
        ])->assertForbidden();

        $this->actingAs($env['staff'])->patch("/perusahaan/tugas/{$task->public_id}/status", ['status' => 'done'])->assertRedirect();
        $this->assertSame('done', $task->fresh()->status);
    }

    public function test_renders_company_notifications_and_audit_export(): void
    {
        $env = $this->setupCompanyEnv();

        $this->actingAs($env['staff'])->get('/perusahaan')->assertOk();
        $this->actingAs($env['staff'])->get('/notifikasi')->assertOk();
        $this->actingAs($env['staff'])->get('/pengaturan/audit-log/export')->assertForbidden();
        $this->actingAs($env['admin'])->get('/pengaturan/audit-log/export')->assertOk();
    }

    public function test_onboarding_verification_modes_auto_checks_and_proof_review(): void
    {
        $env = $this->setupCompanyEnv();

        // Create templates across all key modes
        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/template', [
            'title' => 'Lengkapi data pribadi, NPWP, dan rekening bank',
            'category' => 'document',
            'verification_mode' => 'auto_profile',
            'sort_order' => 1,
        ])->assertRedirect();

        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/template', [
            'title' => 'Tanda tangan PKWT & NDA',
            'category' => 'admin',
            'verification_mode' => 'require_proof',
            'sort_order' => 2,
        ])->assertRedirect();

        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/template', [
            'title' => 'Verifikasi akses internal HR',
            'category' => 'admin',
            'verification_mode' => 'hr_only',
            'sort_order' => 3,
        ])->assertRedirect();

        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/terapkan', [
            'employee_id' => $env['staffEmp']->id,
        ])->assertRedirect();

        $autoItem = EmployeeOnboardingItem::query()->where('verification_mode', 'auto_profile')->firstOrFail();
        $proofItem = EmployeeOnboardingItem::query()->where('verification_mode', 'require_proof')->firstOrFail();
        $hrItem = EmployeeOnboardingItem::query()->where('verification_mode', 'hr_only')->firstOrFail();

        // Auto item rejects manual toggle even for admin
        $this->actingAs($env['admin'])->patch("/perusahaan/onboarding/item/{$autoItem->id}/toggle")->assertStatus(422);

        // hr_only item rejects staff submission
        $this->actingAs($env['staff'])->post("/perusahaan/onboarding/item/{$hrItem->id}/kirim", [
            'notes' => 'Mencoba menyelesaikan sendiri',
        ])->assertForbidden();

        // require_proof item rejects empty submission
        $this->actingAs($env['staff'])->post("/perusahaan/onboarding/item/{$proofItem->id}/kirim", [
            'notes' => '',
        ])->assertSessionHasErrors('proof');

        // Upload proof PDF -> status becomes submitted & proof stays private
        $proofPdf = UploadedFile::fake()->create('pkwt-signed.pdf', 80, 'application/pdf');
        $this->actingAs($env['staff'])->post("/perusahaan/onboarding/item/{$proofItem->id}/kirim", [
            'notes' => 'Sudah ditandatangani.',
            'proof' => $proofPdf,
        ])->assertRedirect();
        $proofItem->refresh();
        $this->assertSame('submitted', $proofItem->status);
        $this->assertFalse($proofItem->is_completed);

        $att = Attachment::query()->findOrFail($proofItem->proof_attachment_id);
        $this->actingAs($env['staff'])->get(route('lampiran.show', $att))->assertOk();
        $this->actingAs($env['admin'])->get(route('lampiran.show', $att))->assertOk();
        $this->actingAs($env['otherStaff'])->get(route('lampiran.show', $att))->assertForbidden();

        // HR rejects with reason -> status rejected; then HR approves -> completed
        $this->actingAs($env['admin'])->post("/perusahaan/onboarding/item/{$proofItem->id}/verifikasi", [
            'decision' => 'reject',
            'review_note' => 'Halaman tanda tangan kurang jelas.',
        ])->assertRedirect();
        $this->assertSame('rejected', $proofItem->fresh()->status);

        $this->actingAs($env['admin'])->post("/perusahaan/onboarding/item/{$proofItem->id}/verifikasi", [
            'decision' => 'approve',
            'review_note' => 'Dokumen valid.',
        ])->assertRedirect();
        $this->assertTrue($proofItem->fresh()->is_completed);
        $this->assertSame('completed', $proofItem->fresh()->status);

        // Auto profile check reflects missing fields first, then passes once all 5 filled
        $this->actingAs($env['staff'])->get('/perusahaan?tab=onboarding')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('onboardingGroups.0.items.0.verification_mode', 'auto_profile')
                ->where('onboardingGroups.0.items.0.auto_passed', false)
            );

        $env['staffEmp']->update([
            'phone' => '08123456789',
            'address' => 'Jl. Sudirman No. 1',
            'nik_encrypted' => '3171000000000001',
            'npwp_encrypted' => '012345678901234',
            'bank_account_encrypted' => '1234567890',
        ]);

        $this->actingAs($env['staff'])->get('/perusahaan?tab=onboarding')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('onboardingGroups.0.items.0.auto_passed', true)
                ->where('onboardingGroups.0.items.0.is_completed', true)
            );

        // auto_2fa hides personal /settings/security link from admin viewing another employee & enables remind
        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/template', [
            'title' => 'Aktifkan keamanan 2FA',
            'category' => 'it',
            'verification_mode' => 'auto_2fa',
            'sort_order' => 4,
        ])->assertRedirect();
        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/terapkan', [
            'employee_id' => $env['staffEmp']->id,
        ])->assertRedirect();
        $twoFaItem = EmployeeOnboardingItem::query()->where('verification_mode', 'auto_2fa')->firstOrFail();

        $this->actingAs($env['admin'])->get('/perusahaan?tab=onboarding')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('onboardingGroups.0.items.3.action_url', null)
                ->where('onboardingGroups.0.items.3.can_remind', true)
            );
        $this->actingAs($env['staff'])->get('/perusahaan?tab=onboarding')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('onboardingGroups.0.items.3.action_url', '/settings/security')
                ->where('onboardingGroups.0.items.3.can_remind', false)
            );
        $this->actingAs($env['admin'])->post("/perusahaan/onboarding/item/{$twoFaItem->id}/ingatkan")->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['staff']->id,
            'entity_type' => 'EmployeeOnboardingReminder',
            'entity_id' => $twoFaItem->id,
            'link_url' => '/settings/security',
        ]);
    }

    public function test_replacing_onboarding_proof_updates_attachment_and_deletes_old_file(): void
    {
        $env = $this->setupCompanyEnv();

        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/template', [
            'title' => 'Tanda tangan PKWT & NDA',
            'category' => 'admin',
            'verification_mode' => 'require_proof',
            'sort_order' => 1,
        ])->assertRedirect();

        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/terapkan', [
            'employee_id' => $env['staffEmp']->id,
        ])->assertRedirect();

        $proofItem = EmployeeOnboardingItem::query()->where('verification_mode', 'require_proof')->firstOrFail();

        // Upload v1 proof as HR (immediately completed)
        $proofV1 = UploadedFile::fake()->create('pkwt-v1.pdf', 80, 'application/pdf');
        $this->actingAs($env['admin'])->post("/perusahaan/onboarding/item/{$proofItem->id}/kirim", [
            'notes' => 'Versi awal.',
            'proof' => $proofV1,
        ])->assertRedirect();

        $proofItem->refresh();
        $this->assertSame('completed', $proofItem->status);
        $oldAtt = Attachment::query()->findOrFail($proofItem->proof_attachment_id);
        Storage::disk($oldAtt->disk)->assertExists($oldAtt->storage_path);

        // can_replace_proof flag should be exposed to HR and owner
        $this->actingAs($env['admin'])->get('/perusahaan?tab=onboarding')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('onboardingGroups.0.items.0.can_replace_proof', true)
            );

        // Submitting without a new file while completed returns validation error (prevents accidental reset)
        $this->actingAs($env['staff'])->post("/perusahaan/onboarding/item/{$proofItem->id}/kirim", [
            'notes' => 'Hanya ubah catatan.',
        ])->assertSessionHasErrors('proof');
        $this->assertSame('completed', $proofItem->fresh()->status);

        // Replace proof as HR -> stays completed, old attachment DB & file deleted, new exists
        $proofV2 = UploadedFile::fake()->create('pkwt-v2.pdf', 90, 'application/pdf');
        $this->actingAs($env['admin'])->post("/perusahaan/onboarding/item/{$proofItem->id}/kirim", [
            'notes' => 'Versi revisi HR.',
            'proof' => $proofV2,
        ])->assertRedirect();

        $proofItem->refresh();
        $this->assertSame('completed', $proofItem->status);
        $this->assertTrue($proofItem->is_completed);
        $this->assertNotSame($oldAtt->id, $proofItem->proof_attachment_id);
        $this->assertDatabaseMissing('attachments', ['id' => $oldAtt->id]);
        Storage::disk($oldAtt->disk)->assertMissing($oldAtt->storage_path);

        $midAtt = Attachment::query()->findOrFail($proofItem->proof_attachment_id);
        Storage::disk($midAtt->disk)->assertExists($midAtt->storage_path);

        // Replace proof as owner staff -> resets status to submitted for HR review, deletes v2
        $proofV3 = UploadedFile::fake()->create('pkwt-v3.pdf', 95, 'application/pdf');
        $this->actingAs($env['staff'])->post("/perusahaan/onboarding/item/{$proofItem->id}/kirim", [
            'notes' => 'Versi revisi karyawan.',
            'proof' => $proofV3,
        ])->assertRedirect();

        $proofItem->refresh();
        $this->assertSame('submitted', $proofItem->status);
        $this->assertFalse($proofItem->is_completed);
        $this->assertDatabaseMissing('attachments', ['id' => $midAtt->id]);
        Storage::disk($midAtt->disk)->assertMissing($midAtt->storage_path);

        $newAtt = Attachment::query()->findOrFail($proofItem->proof_attachment_id);
        Storage::disk($newAtt->disk)->assertExists($newAtt->storage_path);
        $this->assertSame('pkwt-v3.pdf', $newAtt->original_name);
    }

    public function test_task_stages_edit_and_stage_notifications(): void
    {
        $env = $this->setupCompanyEnv();

        $this->actingAs($env['manager'])->post('/perusahaan/tugas', [
            'title' => 'Audit inventaris Q1',
            'description' => 'Cek seluruh aset cabang Jakarta.',
            'assigned_to_employee_id' => $env['staffEmp']->id,
            'due_date' => now()->subDay()->toDateString(),
            'priority' => 'high',
            'status' => 'todo',
        ])->assertRedirect();

        $task = CompanyTask::query()->where('title', 'Audit inventaris Q1')->firstOrFail();
        $this->assertSame('todo', $task->status);

        // Exposed as overdue & is_mine for assignee
        $this->actingAs($env['staff'])->get('/perusahaan?tab=tugas')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('tasks.0.status', 'todo')
                ->where('tasks.0.is_overdue', true)
                ->where('tasks.0.is_mine', true)
                ->where('tasks.0.can_edit', false)
            );

        // Assignee moves todo -> in_progress -> in_review (notifies creator)
        $this->actingAs($env['staff'])->patch("/perusahaan/tugas/{$task->public_id}/status", ['status' => 'in_progress'])->assertRedirect();
        $this->assertSame('in_progress', $task->fresh()->status);

        $this->actingAs($env['staff'])->patch("/perusahaan/tugas/{$task->public_id}/status", ['status' => 'in_review'])->assertRedirect();
        $this->assertSame('in_review', $task->fresh()->status);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['manager']->id,
            'entity_type' => 'CompanyTask',
            'entity_id' => $task->id,
            'title' => 'Tugas Siap Direview: Audit inventaris Q1',
        ]);

        // Manager returns task from in_review -> in_progress (notifies assignee)
        $this->actingAs($env['manager'])->patch("/perusahaan/tugas/{$task->public_id}/status", ['status' => 'in_progress'])->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $env['staff']->id,
            'entity_type' => 'CompanyTask',
            'entity_id' => $task->id,
            'title' => 'Tugas Perlu Revisi: Audit inventaris Q1',
        ]);

        // Staff cannot edit task details
        $this->actingAs($env['staff'])->patch("/perusahaan/tugas/{$task->public_id}", [
            'title' => 'Diubah staff',
            'assigned_to_employee_id' => $env['staffEmp']->id,
            'priority' => 'low',
            'status' => 'done',
        ])->assertForbidden();

        // Manager edits task & completes it
        $this->actingAs($env['manager'])->patch("/perusahaan/tugas/{$task->public_id}", [
            'title' => 'Audit inventaris Q1 (Final)',
            'description' => 'Diperbarui oleh manajer.',
            'assigned_to_employee_id' => $env['staffEmp']->id,
            'due_date' => now()->addDays(5)->toDateString(),
            'priority' => 'medium',
            'status' => 'done',
        ])->assertRedirect();

        $task->refresh();
        $this->assertSame('Audit inventaris Q1 (Final)', $task->title);
        $this->assertSame('done', $task->status);
        $this->assertNotNull($task->completed_at);
    }
}
