<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeAsset;
use App\Models\EmployeeEducation;
use App\Models\EmployeeLoan;
use App\Models\Holiday;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class EmployeePrivilegeAndDashboardTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Branch $jkt;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class]);

        $this->company = Company::query()->create(['name' => 'PT Privasi Aman']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => true,
        ]);
        LeaveType::query()->create([
            'company_id' => $this->company->id,
            'code' => 'annual',
            'name' => 'Cuti Tahunan',
            'default_quota_days' => 12,
            'deducts_annual' => true,
            'is_paid' => true,
            'is_active' => true,
        ]);
    }

    /**
     * @return array{0: User, 1: Employee}
     */
    private function makeEmpUser(string $roleSlug, string $nip, string $pin, ?string $nik = null): array
    {
        $user = User::factory()->create(['is_active' => true]);
        $roleId = Role::query()->where('slug', $roleSlug)->value('id');
        $user->roles()->attach($roleId);

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'user_id' => $user->id,
            'branch_id' => $this->jkt->id,
            'nip' => $nip,
            'fingerprint_pin' => $pin,
            'full_name' => 'Karyawan '.$nip,
            'work_email' => strtolower($nip).'@privasi.test',
            'phone' => '081234567890',
            'address' => 'Jl. Rahasia No. 99',
            'birth_date' => '1995-05-20',
            'marital_status' => 'married',
            'nik_encrypted' => $nik,
            'employment_status' => 'pkwt',
            'work_mode' => 'hybrid',
            'join_date' => '2025-01-10',
            'contract_end_date' => now()->addDays(20)->toDateString(),
            'ptkp_status' => 'K/1',
            'is_active' => true,
        ]);

        return [$user, $emp];
    }

    public function test_regular_employee_cannot_export_csv_or_see_colleague_private_fields(): void
    {
        [$empUser] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-A', '1001');
        [, $colleague] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-B', '9988', '3171010101900011');
        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-01', '7777');

        // Export blocked for regular employee, allowed for HR
        $this->actingAs($empUser)->get('/karyawan/export')->assertForbidden();
        $this->actingAs($hrUser)->get('/karyawan/export')->assertOk();

        // Directory hides private columns from regular employee
        $this->actingAs($empUser)->get('/karyawan')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('employees.data.0.fingerprint_pin', null)
                ->where('employees.data.0.phone', null)
                ->where('employees.data.0.employment_status', null)
                ->where('employees.data.0.join_date', null)
        );

        // Viewing colleague profile hides private HR/PII fields
        $this->actingAs($empUser)->get(route('karyawan.show', $colleague))->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('abilities.view_private', false)
                ->where('employee.address', null)
                ->where('employee.birth_date', null)
                ->where('employee.marital_status', null)
                ->where('employee.phone', null)
                ->where('employee.fingerprint_pin', null)
                ->where('employee.ptkp_status', null)
                ->where('employee.contract_end_date', null)
                ->where('employee.employment_status', null)
                ->where('employee.nik_masked', null)
        );

        // Global search does not leak fingerprint PIN to regular employee
        $this->actingAs($empUser)->getJson('/cari?q=9988')
            ->assertOk()
            ->assertJsonCount(0, 'employees');

        $this->actingAs($hrUser)->getJson('/cari?q=9988')
            ->assertOk()
            ->assertJsonCount(1, 'employees');
    }

    public function test_dashboard_scopes_analytics_strictly_by_role(): void
    {
        Holiday::query()->create([
            'company_id' => $this->company->id,
            'holiday_date' => now()->addDays(5)->toDateString(),
            'name' => 'Hari Libur Uji',
            'is_joint_leave' => false,
        ]);

        [$empUser] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-ESS', '2001');
        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-ADM', '2002');
        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-ADM', '2003');
        [$superUser] = $this->makeEmpUser(Role::SUPER_ADMIN, 'SUP-ADM', '2004');

        // Regular employee gets ESS data and ZERO HR / Finance / Audit analytics
        $this->actingAs($empUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('hrAnalytics', null)
                ->where('financeAnalytics', null)
                ->where('statutoryCaps', null)
                ->where('recentLogs', null)
                ->where('managerSummary', null)
                ->has('ess.annual_leave_remaining')
                ->has('ess.upcoming_holidays', 1)
        );

        // HR Admin gets ESS + HR analytics + statutory caps (NO Finance / Audit)
        $this->actingAs($hrUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->has('ess.annual_leave_remaining')
                ->has('hrAnalytics.stats.total_employees')
                ->has('hrAnalytics.byBranch')
                ->has('hrAnalytics.byDepartment')
                ->where('financeAnalytics', null)
                ->has('statutoryCaps')
                ->where('recentLogs', null)
                ->has('managerSummary')
        );

        // Finance gets ESS + Finance analytics + statutory caps (NO HR / Audit)
        $this->actingAs($finUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->has('ess.annual_leave_remaining')
                ->where('hrAnalytics', null)
                ->has('financeAnalytics.reimbursement_pending_count')
                ->has('financeAnalytics.reimbursement_approved_count')
                ->has('financeAnalytics.loans_pending_count')
                ->has('statutoryCaps')
                ->where('recentLogs', null)
                ->has('managerSummary')
        );

        // Super Admin gets ALL blocks including audit logs
        $this->actingAs($superUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->has('ess.annual_leave_remaining')
                ->has('hrAnalytics.stats.total_employees')
                ->has('financeAnalytics.loans_pending_count')
                ->has('statutoryCaps')
                ->has('recentLogs')
        );
    }

    public function test_dashboard_queue_breakdown_latest_run_payslip_order_and_hr_filters(): void
    {
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-Q1', '3001');
        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-Q1', '3002');
        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-Q1', '3003');
        [$superUser] = $this->makeEmpUser(Role::SUPER_ADMIN, 'SUP-Q1', '3004');
        [, $noPinEmp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-NP', '3005');
        $noPinEmp->update(['fingerprint_pin' => null]);

        // Newer pay_date created FIRST (lower ID)
        $novRun = PayrollRun::query()->create([
            'company_id' => $this->company->id,
            'period_key' => '2026-11',
            'run_type' => 'regular',
            'label' => 'Gaji November 2026',
            'pay_date' => '2026-11-25',
            'status' => 'paid',
        ]);
        PayrollItem::query()->create([
            'payroll_run_id' => $novRun->id,
            'employee_id' => $emp->id,
            'branch_id' => $this->jkt->id,
            'ptkp_snapshot' => 'TK/0',
            'take_home_pay' => 8000000,
        ]);

        // Older pay_date created LATER (higher ID) -> must NOT win latest_payslip!
        $octRun = PayrollRun::query()->create([
            'company_id' => $this->company->id,
            'period_key' => '2026-10',
            'run_type' => 'regular',
            'label' => 'Gaji Oktober 2026',
            'pay_date' => '2026-10-25',
            'status' => 'paid',
        ]);
        PayrollItem::query()->create([
            'payroll_run_id' => $octRun->id,
            'employee_id' => $emp->id,
            'branch_id' => $this->jkt->id,
            'ptkp_snapshot' => 'TK/0',
            'take_home_pay' => 7500000,
        ]);

        // December regular run in 'review' + December bonus draft (higher ID)
        PayrollRun::query()->create([
            'company_id' => $this->company->id,
            'period_key' => '2026-12',
            'run_type' => 'regular',
            'label' => 'Gaji Desember 2026',
            'pay_date' => '2026-12-25',
            'status' => 'review',
        ]);
        PayrollRun::query()->create([
            'company_id' => $this->company->id,
            'period_key' => '2026-12',
            'run_type' => 'bonus',
            'label' => 'Bonus Akhir Tahun',
            'pay_date' => '2026-12-30',
            'status' => 'draft',
        ]);

        // Pending kasbon for Finance
        EmployeeLoan::query()->create([
            'employee_id' => $emp->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 1000000,
            'tenor_months' => 1,
            'installment_amount' => 1000000,
            'remaining_amount' => 1000000,
            'start_period' => '2027-01',
            'reason' => 'Uji dashboard',
            'status' => 'pending',
        ]);

        // Employee sees chronologically newest payslip (2026-11), not 2026-10
        $this->actingAs($empUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('ess.latest_payslip.period_key', '2026-11')
                ->where('managerSummary', null)
        );

        // HR Head sees payroll review in managerSummary breakdown
        $this->actingAs($hrUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('managerSummary.breakdown.0.key', 'payroll')
                ->where('managerSummary.breakdown.0.count', 1)
                ->has('statutoryCaps.effective_year')
        );

        // Finance sees regular December run (not Bonus draft) + kasbon in breakdown
        $this->actingAs($finUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('financeAnalytics.latest_run.label', 'Gaji Desember 2026')
                ->where('managerSummary.breakdown.0.key', 'loan')
                ->where('managerSummary.breakdown.0.count', 1)
        );

        // Super Admin sees both loan & payroll in breakdown
        $this->actingAs($superUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('managerSummary.pending_approvals', 2)
                ->has('managerSummary.breakdown', 2)
        );

        // HR filters match KPI links
        $this->actingAs($hrUser)->get('/karyawan?missing_pin=1')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->has('employees.data', 1)
                ->where('employees.data.0.nip', 'EMP-NP')
        );
        $this->actingAs($hrUser)->get('/karyawan?expiring=60')->assertOk()->assertInertia(
            fn (Assert $page) => $page->has('employees.data', 5)
        );
    }

    public function test_dashboard_p1_daily_feeds_tenure_demographics_expiring_list_and_privacy(): void
    {
        $bdg = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'BDG',
            'name' => 'Bandung',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
        ]);
        $leaveType = LeaveType::query()->where('code', 'annual')->firstOrFail();

        Holiday::query()->create([
            'company_id' => $this->company->id,
            'holiday_date' => now()->addDays(3)->toDateString(),
            'name' => 'Libur Uji P1',
            'is_joint_leave' => false,
        ]);

        // Pure admin WITHOUT employee profile
        $pureAdmin = User::factory()->create(['is_active' => true]);
        $pureAdmin->roles()->attach(Role::query()->where('slug', Role::SUPER_ADMIN)->value('id'));

        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-P1A', '4001');
        $emp->update([
            'gender' => 'male',
            'birth_date' => now()->subYears(28)->toDateString(),
            'join_date' => now()->subYears(2)->toDateString(),
            'employment_status' => 'pkwt',
            'contract_end_date' => now()->addDays(10)->toDateString(),
        ]);
        EmployeeEducation::query()->create([
            'employee_id' => $emp->id,
            'degree' => 's1',
            'institution' => 'UI',
        ]);

        [, $probEmp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-P1B', '4002');
        $probEmp->update([
            'gender' => 'female',
            'birth_date' => now()->subYears(23)->addMonths(2)->toDateString(),
            'join_date' => now()->subMonths(2)->toDateString(),
            'employment_status' => 'probation',
            'contract_end_date' => now()->addDays(25)->toDateString(),
        ]);

        // Employee in another branch (must NOT leak to branch_admin JKT or employee JKT)
        $bdgEmp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $bdg->id,
            'nip' => 'EMP-BDG',
            'full_name' => 'Rekan Bandung',
            'work_email' => 'bdg@privasi.test',
            'gender' => 'female',
            'birth_date' => now()->subYears(31)->toDateString(),
            'join_date' => now()->subYears(4)->toDateString(),
            'employment_status' => 'pkwtt',
            'work_mode' => 'wfo',
            'ptkp_status' => 'TK/0',
            'is_active' => true,
        ]);

        // Approved leave today with sensitive medical reason (reason MUST NOT be sent!)
        LeaveRequest::query()->create([
            'employee_id' => $emp->id,
            'leave_type_id' => $leaveType->id,
            'start_date' => now()->subDay()->toDateString(),
            'end_date' => now()->addDay()->toDateString(),
            'days_count' => 3,
            'reason' => 'Alasan medis rahasia pribadi',
            'status' => 'approved',
        ]);
        LeaveRequest::query()->create([
            'employee_id' => $bdgEmp->id,
            'leave_type_id' => $leaveType->id,
            'start_date' => now()->toDateString(),
            'end_date' => now()->toDateString(),
            'days_count' => 1,
            'reason' => 'Rahasia Bandung',
            'status' => 'approved',
        ]);

        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-P1', '4003');
        $hrUser->employee->update([
            'employment_status' => 'pkwtt',
            'contract_end_date' => null,
            'birth_date' => now()->subYears(36)->addMonths(4)->toDateString(),
            'join_date' => now()->subYears(6)->addMonths(2)->toDateString(),
        ]);

        [$branchAdmin] = $this->makeEmpUser(Role::BRANCH_ADMIN, 'BA-P1', '4004');
        $branchAdmin->branchScopes()->attach($this->jkt->id);
        $branchAdmin->employee->update([
            'employment_status' => 'pkwtt',
            'contract_end_date' => null,
            'birth_date' => now()->subYears(30)->addMonths(5)->toDateString(),
            'join_date' => now()->subYears(3)->addMonths(2)->toDateString(),
        ]);

        // 1. Pure admin WITHOUT employee profile still sees company holidays & all branches' daily feeds
        $this->actingAs($pureAdmin)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('greeting', fn ($g) => in_array($g, ['Selamat pagi', 'Selamat siang', 'Selamat sore', 'Selamat malam'], true))
                ->where('ess', null)
                ->has('upcomingHolidays', 1)
                ->where('dailyFeeds.off_today_total', 2)
                ->has('hrAnalytics.byTenure', 4)
                ->has('hrAnalytics.byGender', 3)
                ->has('hrAnalytics.byAge', 5)
                ->has('hrAnalytics.byEducation')
                ->where('hrAnalytics.stats.pkwt_expiring_count', 1)
                ->where('hrAnalytics.stats.probation_expiring_count', 1)
                ->has('hrAnalytics.expiring_list', 2)
        );

        // 2. Regular employee sees ONLY own-branch off_today & birthdays, with NO reason, NO birth_date/age, NO hrAnalytics
        $this->actingAs($empUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('hrAnalytics', null)
                ->where('dailyFeeds.off_today_total', 1)
                ->where('dailyFeeds.off_today.0.full_name', $emp->full_name)
                ->missing('dailyFeeds.off_today.0.reason')
                ->has('dailyFeeds.birthdays', 1)
                ->missing('dailyFeeds.birthdays.0.birth_date')
                ->missing('dailyFeeds.birthdays.0.age')
                ->missing('dailyFeeds.birthdays.0.year')
                ->has('dailyFeeds.anniversaries', 1)
                ->where('dailyFeeds.anniversaries.0.years', 2)
        );

        // 3. Branch Admin JKT does NOT see Bandung leave/birthday in dailyFeeds or hrAnalytics
        $this->actingAs($branchAdmin)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('dailyFeeds.off_today_total', 1)
                ->where('hrAnalytics.stats.total_employees', 4)
        );

        // 4. HR Admin sees separated PKWT vs Probation expiring counts + all branches
        $this->actingAs($hrUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('dailyFeeds.off_today_total', 2)
                ->where('hrAnalytics.stats.pkwt_expiring_count', 1)
                ->where('hrAnalytics.stats.probation_expiring_count', 1)
                ->where('hrAnalytics.expiring_list.0.employment_status', 'pkwt')
                ->where('hrAnalytics.expiring_list.1.employment_status', 'probation')
        );
    }

    public function test_contract_actions_and_deactivation_sync_user_account_and_revoke_tokens(): void
    {
        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-CA1', '5001');
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-CA1', '5002');
        [$otherEmpUser] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-CA2', '5003');

        // Issue a real Sanctum token for target employee
        $empUser->createToken('Mobile App');
        $this->assertSame(1, $empUser->tokens()->count());

        // Add borrowed asset & active loan so offboarding checklist detects them
        EmployeeAsset::query()->create([
            'employee_id' => $emp->id,
            'category' => 'laptop',
            'asset_name' => 'MacBook Air M3',
            'assigned_date' => now()->subMonths(6)->toDateString(),
            'condition' => 'good',
            'status' => 'borrowed',
        ]);
        EmployeeLoan::query()->create([
            'employee_id' => $emp->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 2000000,
            'tenor_months' => 2,
            'installment_amount' => 1000000,
            'remaining_amount' => 1000000,
            'start_period' => '2027-01',
            'reason' => 'Uji offboarding',
            'status' => 'active',
        ]);

        // Regular employee cannot trigger contract action
        $this->actingAs($otherEmpUser)
            ->post("/karyawan/{$emp->public_id}/aksi-kontrak", [
                'action' => 'convert_pkwtt',
            ])
            ->assertForbidden();

        // HR sees offboardingChecklist on show page
        $this->actingAs($hrUser)->get(route('karyawan.show', $emp))->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('offboardingChecklist.unreturned_assets', 1)
                ->where('offboardingChecklist.active_loans', 1)
                ->where('offboardingChecklist.active_loans_remaining', 1000000)
        );

        // Regular employee does NOT receive offboardingChecklist
        $this->actingAs($otherEmpUser)->get(route('karyawan.show', $emp))->assertOk()->assertInertia(
            fn (Assert $page) => $page->where('offboardingChecklist', null)
        );

        // 1. Extend contract
        $newEnd = now()->addMonths(6)->toDateString();
        $this->actingAs($hrUser)
            ->post("/karyawan/{$emp->public_id}/aksi-kontrak", [
                'action' => 'extend',
                'new_contract_end_date' => $newEnd,
                'note' => 'Perpanjangan tahap 2',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');
        $this->assertSame($newEnd, $emp->refresh()->contract_end_date?->toDateString());
        $this->assertDatabaseHas('audit_logs', ['action' => 'employee.contract_extended']);

        // 2. Promote to PKWTT
        $this->actingAs($hrUser)
            ->post("/karyawan/{$emp->public_id}/aksi-kontrak", [
                'action' => 'convert_pkwtt',
                'note' => 'SK Pengangkatan',
            ])
            ->assertRedirect()
            ->assertSessionHas('success');
        $emp->refresh();
        $this->assertSame('pkwtt', $emp->employment_status);
        $this->assertNull($emp->contract_end_date);
        $this->assertDatabaseHas('audit_logs', ['action' => 'employee.promoted_pkwtt']);

        // 3. Cannot offboard self
        $this->actingAs($hrUser)
            ->post("/karyawan/{$hrUser->employee->public_id}/aksi-kontrak", [
                'action' => 'end_contract',
                'resign_date' => now()->toDateString(),
            ])
            ->assertSessionHasErrors('action');

        // 4. End contract / offboard -> deactivates employee, linked user, revokes Sanctum token, flashes warning!
        $resignDate = now()->toDateString();
        $this->actingAs($hrUser)
            ->post("/karyawan/{$emp->public_id}/aksi-kontrak", [
                'action' => 'end_contract',
                'resign_date' => $resignDate,
                'note' => 'Resign sukarela',
            ])
            ->assertRedirect()
            ->assertSessionHas('success')
            ->assertSessionHas('warning');

        $this->assertFalse($emp->refresh()->is_active);
        $this->assertSame($resignDate, $emp->resign_date?->toDateString());
        $this->assertFalse($empUser->refresh()->is_active);
        $this->assertSame(0, $empUser->tokens()->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'employee.contract_ended']);

        // 5. Reactivating via EmployeeController::update re-enables linked user
        $this->actingAs($hrUser)
            ->put("/karyawan/{$emp->public_id}", [
                'branch_id' => $emp->branch_id,
                'nip' => $emp->nip,
                'full_name' => $emp->full_name,
                'work_email' => $emp->work_email,
                'employment_status' => 'pkwtt',
                'work_mode' => $emp->work_mode,
                'join_date' => $emp->join_date->toDateString(),
                'ptkp_status' => $emp->ptkp_status,
                'is_active' => true,
            ])
            ->assertRedirect(route('karyawan.show', $emp));

        $this->assertTrue($emp->refresh()->is_active);
        $this->assertTrue($empUser->refresh()->is_active);

        // 6. Deactivating via EmployeeController::update disables linked user + revokes tokens + warns
        $empUser->createToken('Mobile App 2');
        $this->actingAs($hrUser)
            ->put("/karyawan/{$emp->public_id}", [
                'branch_id' => $emp->branch_id,
                'nip' => $emp->nip,
                'full_name' => $emp->full_name,
                'work_email' => $emp->work_email,
                'employment_status' => 'pkwtt',
                'work_mode' => $emp->work_mode,
                'join_date' => $emp->join_date->toDateString(),
                'ptkp_status' => $emp->ptkp_status,
                'is_active' => false,
            ])
            ->assertRedirect(route('karyawan.show', $emp))
            ->assertSessionHas('warning');

        $this->assertFalse($emp->refresh()->is_active);
        $this->assertFalse($empUser->refresh()->is_active);
        $this->assertSame(0, $empUser->tokens()->count());
    }
}
