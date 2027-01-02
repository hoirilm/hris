<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeAsset;
use App\Models\JobPosition;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use App\Models\UserNotification;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * Repeatable cross-menu security & regression suite covering all 6 primary modules:
 * Beranda, Karyawan, Kehadiran, Payroll, Reimbursement, and Perusahaan,
 * plus Global Search, Audit Log, and Notification link sanitization.
 *
 * Run anytime with: composer test:audit
 */
class FullMenuSecurityAuditTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Branch $jkt;

    private Branch $bdg;

    private Department $eng;

    private Department $hrDept;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $this->company = Company::query()->create(['name' => 'PT Audit Nusantara']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => true,
            'is_active' => true,
        ]);
        $this->bdg = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'BDG',
            'name' => 'Bandung',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => false,
            'is_active' => true,
        ]);
        $this->eng = Department::query()->create([
            'company_id' => $this->company->id,
            'code' => 'ENG',
            'name' => 'Engineering',
            'is_active' => true,
        ]);
        $this->hrDept = Department::query()->create([
            'company_id' => $this->company->id,
            'code' => 'HR',
            'name' => 'People',
            'is_active' => true,
        ]);
        JobPosition::query()->create([
            'company_id' => $this->company->id,
            'code' => 'STF',
            'name' => 'Staff',
            'level_rank' => 1,
            'level_name' => 'Staff',
        ]);
    }

    /**
     * @return array{0: User, 1: Employee}
     */
    private function makeEmp(string $roleSlug, string $nip, Branch $branch, Department $dept): array
    {
        $user = User::factory()->create(['is_active' => true, 'email_verified_at' => now()]);
        $user->roles()->attach(Role::query()->where('slug', $roleSlug)->value('id'));

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $branch->id,
            'department_id' => $dept->id,
            'user_id' => $user->id,
            'nip' => $nip,
            'full_name' => "Pegawai {$nip}",
            'work_email' => strtolower($nip).'@audit.test',
            'employment_status' => 'pkwtt',
            'work_mode' => 'hybrid',
            'join_date' => '2025-01-10',
            'ptkp_status' => 'TK/0',
            'is_active' => true,
        ]);

        return [$user, $emp];
    }

    public function test_all_six_primary_menus_and_key_submenus_render_cleanly(): void
    {
        [$admin] = $this->makeEmp(Role::SUPER_ADMIN, 'ADM-01', $this->jkt, $this->eng);
        [$staff] = $this->makeEmp(Role::EMPLOYEE, 'STF-01', $this->jkt, $this->eng);

        // Staff access across all 6 main menus
        $this->actingAs($staff)->get('/beranda')->assertOk();
        $this->actingAs($staff)->get('/karyawan')->assertOk();
        $this->actingAs($staff)->get('/karyawan/bagan')->assertOk();
        $this->actingAs($staff)->get('/kehadiran?tab=absen')->assertOk();
        $this->actingAs($staff)->get('/kehadiran?tab=cuti')->assertOk();
        $this->actingAs($staff)->get('/kehadiran?tab=lembur')->assertOk();
        $this->actingAs($staff)->get('/payroll?tab=slip')->assertOk();
        $this->actingAs($staff)->get('/payroll?tab=kasbon')->assertOk();
        $this->actingAs($staff)->get('/reimbursement?tab=klaim')->assertOk();
        $this->actingAs($staff)->get('/perusahaan?tab=pengumuman')->assertOk();
        $this->actingAs($staff)->get('/perusahaan?tab=dokumen')->assertOk();
        $this->actingAs($staff)->get('/perusahaan?tab=polling')->assertOk();
        $this->actingAs($staff)->get('/perusahaan?tab=tugas')->assertOk();
        $this->actingAs($staff)->get('/perusahaan?tab=onboarding')->assertOk();
        $this->actingAs($staff)->get('/perusahaan?tab=aset')->assertOk();
        $this->actingAs($staff)->get('/perusahaan?tab=sp')->assertOk();
        $this->actingAs($staff)->get('/notifikasi')->assertOk();
        $this->actingAs($staff)->get('/settings/profile')->assertOk();
        $this->actingAs($staff)->get('/settings/security')->assertRedirect('/user/confirm-password');
        $this->actingAs($staff)->withSession(['auth.password_confirmed_at' => time()])->get('/settings/security')->assertOk();

        // Admin-only routes blocked for staff
        $this->actingAs($staff)->get('/karyawan/export')->assertForbidden();
        $this->actingAs($staff)->get('/reimbursement/export')->assertForbidden();
        $this->actingAs($staff)->get('/pengaturan/audit-log')->assertForbidden();
        $this->actingAs($staff)->get('/pengaturan/audit-log/export')->assertForbidden();

        // Admin accesses all management sub-menus
        $this->actingAs($admin)->get('/kehadiran?tab=persetujuan')->assertOk();
        $this->actingAs($admin)->get('/kehadiran?tab=rekap')->assertOk();
        $this->actingAs($admin)->get('/kehadiran?tab=fingerprint')->assertOk();
        $this->actingAs($admin)->get('/payroll?tab=proses')->assertOk();
        $this->actingAs($admin)->get('/payroll?tab=kelola_kasbon')->assertOk();
        $this->actingAs($admin)->get('/payroll?tab=laporan')->assertOk();
        $this->actingAs($admin)->get('/payroll?tab=pengaturan')->assertOk();
        $this->actingAs($admin)->get('/reimbursement?tab=persetujuan')->assertOk();
        $this->actingAs($admin)->get('/reimbursement?tab=pencairan')->assertOk();
        $this->actingAs($admin)->get('/reimbursement?tab=kategori')->assertOk();
        $this->actingAs($admin)->get('/pengaturan/organisasi')->assertOk();
        $this->actingAs($admin)->get('/pengaturan/cabang')->assertOk();
        $this->actingAs($admin)->get('/pengaturan/audit-log')->assertOk();
    }

    public function test_bell_notifications_sanitize_unsafe_link_urls(): void
    {
        [$staff] = $this->makeEmp(Role::EMPLOYEE, 'STF-URL', $this->jkt, $this->eng);

        UserNotification::query()->create([
            'user_id' => $staff->id,
            'type' => 'system',
            'title' => 'Unsafe Link',
            'body' => 'Harus disanitasi',
            'link_url' => 'javascript:alert(1)',
        ]);
        UserNotification::query()->create([
            'user_id' => $staff->id,
            'type' => 'system',
            'title' => 'External Link',
            'body' => 'Harus disanitasi',
            'link_url' => 'https://evil.example/phish',
        ]);

        $this->actingAs($staff)
            ->get('/beranda')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('bellNotifications.items.0.link_url', null)
                ->where('bellNotifications.items.1.link_url', null)
            );
    }

    public function test_global_search_and_attendance_recap_escape_wildcards_and_scope_or_clauses(): void
    {
        Carbon::setTestNow('2026-12-20');
        [$admin] = $this->makeEmp(Role::SUPER_ADMIN, 'ADM-SRC', $this->jkt, $this->eng);
        [, $empA] = $this->makeEmp(Role::EMPLOYEE, 'ENG-001', $this->jkt, $this->eng);
        [, $empB] = $this->makeEmp(Role::EMPLOYEE, 'HR-002', $this->bdg, $this->hrDept);

        AttendanceRecord::query()->create([
            'employee_id' => $empA->id,
            'branch_id' => $this->jkt->id,
            'work_date' => '2026-12-20',
            'work_mode' => 'wfo',
            'status' => 'present',
        ]);
        AttendanceRecord::query()->create([
            'employee_id' => $empB->id,
            'branch_id' => $this->bdg->id,
            'work_date' => '2026-12-20',
            'work_mode' => 'wfa',
            'status' => 'wfa',
        ]);

        // Global search treats % literally
        $this->actingAs($admin)
            ->getJson('/cari?q=%25%25')
            ->assertOk()
            ->assertJsonCount(0, 'employees');

        // Rekap search by NIP must NOT leak other employees (OR precedence inside whereHas)
        $this->actingAs($admin)
            ->get('/kehadiran?tab=rekap&date=2026-12-20&search=ENG-001')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('recapRecords', 1)
                ->where('recapRecords.0.employee.nip', 'ENG-001')
            );

        // Rekap search treats % literally
        $this->actingAs($admin)
            ->get('/kehadiran?tab=rekap&date=2026-12-20&search=%25')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('recapRecords', 0)
            );

        Carbon::setTestNow();
    }

    public function test_company_asset_handover_and_reimbursement_export_safety(): void
    {
        [$admin] = $this->makeEmp(Role::SUPER_ADMIN, 'ADM-AST', $this->jkt, $this->eng);
        [, $emp] = $this->makeEmp(Role::EMPLOYEE, 'EMP-AST', $this->jkt, $this->eng);

        $asset = EmployeeAsset::query()->create([
            'company_id' => $this->company->id,
            'asset_name' => 'Monitor 27',
            'category' => 'monitor',
            'status' => 'available',
            'condition' => 'good',
            'assigned_date' => '2026-12-01',
            'created_by' => $admin->id,
        ]);

        $this->actingAs($admin)->post("/perusahaan/aset/{$asset->id}/serah-terima", [
            'action' => 'assign',
            'employee_id' => $emp->id,
            'condition' => 'good',
        ])->assertRedirect();
        $this->assertSame('borrowed', $asset->fresh()->status);
        $this->assertSame($emp->id, $asset->fresh()->employee_id);

        $this->actingAs($admin)->post("/perusahaan/aset/{$asset->id}/serah-terima", [
            'action' => 'return',
            'condition' => 'good',
        ])->assertRedirect();
        $this->assertSame('available', $asset->fresh()->status);
        $this->assertNull($asset->fresh()->employee_id);

        // Out-of-order transaction_date vs id on reimbursement CSV export must not drop rows
        $cat = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'net',
            'name' => 'Internet',
            'requires_receipt' => false,
            'is_active' => true,
        ]);
        Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $cat->id,
            'transaction_date' => '2026-12-30',
            'merchant' => '=EVIL_OLD',
            'amount' => 10000,
            'description' => 'Older ID newer date',
            'payout_method' => 'separate',
            'status' => 'approved',
        ]);
        Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $cat->id,
            'transaction_date' => '2026-01-05',
            'merchant' => 'Safe Merchant',
            'amount' => 20000,
            'description' => 'Newer ID older date',
            'payout_method' => 'separate',
            'status' => 'approved',
        ]);

        $csv = $this->actingAs($admin)->get('/reimbursement/export')->streamedContent();
        $this->assertStringContainsString("'=EVIL_OLD", $csv);
        $this->assertStringContainsString('Safe Merchant', $csv);
    }
}
