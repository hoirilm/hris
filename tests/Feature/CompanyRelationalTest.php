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
            'sort_order' => 1,
        ])->assertRedirect();
        $this->actingAs($env['admin'])->post('/perusahaan/onboarding/terapkan', [
            'employee_id' => $env['staffEmp']->id,
        ])->assertRedirect();
        $item = EmployeeOnboardingItem::query()->where('employee_id', $env['staffEmp']->id)->firstOrFail();
        $this->actingAs($env['staff'])->patch("/perusahaan/onboarding/item/{$item->id}/toggle")->assertRedirect();
        $this->assertTrue($item->fresh()->is_completed);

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
}
