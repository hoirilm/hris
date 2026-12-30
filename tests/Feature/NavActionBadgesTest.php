<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeLoan;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\OvertimeRequest;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use App\Models\WorkSchedule;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class NavActionBadgesTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Branch $jkt;

    private Branch $bdg;

    private LeaveType $annualLeave;

    private ReimbursementCategory $medical;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class]);

        $this->company = Company::query()->create(['name' => 'PT Badge Nusantara']);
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
        $this->bdg = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'BDG',
            'name' => 'Bandung',
            'timezone' => 'Asia/Jakarta',
            'latitude' => -6.917464,
            'longitude' => 107.619123,
            'geofence_radius_m' => 150,
            'is_head_office' => false,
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
            'is_active' => true,
        ]);
        $this->medical = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'medical',
            'name' => 'Kesehatan',
            'monthly_limit' => 500000,
            'annual_limit' => 5000000,
            'requires_receipt' => false,
            'is_taxable' => false,
            'is_active' => true,
        ]);
    }

    /**
     * @return array{0: User, 1: Employee}
     */
    private function makeEmpUser(string $roleSlug, string $nip, Branch $branch, ?Employee $manager = null): array
    {
        $user = User::factory()->create();
        $roleId = Role::query()->where('slug', $roleSlug)->value('id');
        $user->roles()->attach($roleId);

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'user_id' => $user->id,
            'branch_id' => $branch->id,
            'manager_id' => $manager?->id,
            'nip' => $nip,
            'full_name' => 'Emp '.$nip,
            'work_email' => $user->email,
            'join_date' => '2025-01-01',
            'employment_status' => 'pkwtt',
            'work_mode' => 'hybrid',
            'is_active' => true,
        ]);

        return [$user, $emp];
    }

    public function test_nav_badges_are_scoped_per_role(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-30 09:00:00', 'Asia/Jakarta'));

        [$hrUser] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-01', $this->jkt);
        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-01', $this->jkt);
        [$mgrUser, $mgrEmp] = $this->makeEmpUser(Role::MANAGER, 'MGR-01', $this->jkt);
        [$subUser, $subEmp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-01', $this->jkt, $mgrEmp);
        [, $otherEmp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-02', $this->bdg);

        // Subordinate pending items (manager + HR/Finance)
        LeaveRequest::query()->create([
            'employee_id' => $subEmp->id,
            'leave_type_id' => $this->annualLeave->id,
            'start_date' => '2026-12-31',
            'end_date' => '2026-12-31',
            'days_count' => 1,
            'reason' => 'Urusan keluarga',
            'status' => 'pending_manager',
        ]);
        OvertimeRequest::query()->create([
            'employee_id' => $subEmp->id,
            'work_date' => '2026-12-30',
            'start_time' => '18:00:00',
            'end_time' => '20:00:00',
            'duration_minutes' => 120,
            'reason' => 'Rilis',
            'status' => 'pending_manager',
        ]);
        Reimbursement::query()->create([
            'company_id' => $this->company->id,
            'employee_id' => $subEmp->id,
            'category_id' => $this->medical->id,
            'transaction_date' => '2026-12-30',
            'merchant' => 'Apotek',
            'amount' => 100000,
            'description' => 'Obat',
            'payout_method' => 'separate',
            'status' => 'pending_manager',
        ]);

        // Unrelated branch employee items (HR & Finance see, manager must NOT)
        LeaveRequest::query()->create([
            'employee_id' => $otherEmp->id,
            'leave_type_id' => $this->annualLeave->id,
            'start_date' => '2026-12-31',
            'end_date' => '2026-12-31',
            'days_count' => 1,
            'reason' => 'Cuti lain',
            'status' => 'pending_hr',
        ]);
        AttendanceRecord::query()->create([
            'employee_id' => $otherEmp->id,
            'branch_id' => $this->bdg->id,
            'work_date' => '2026-12-30',
            'work_mode' => 'wfo',
            'status' => 'present',
            'needs_review' => true,
        ]);
        Reimbursement::query()->create([
            'company_id' => $this->company->id,
            'employee_id' => $otherEmp->id,
            'category_id' => $this->medical->id,
            'transaction_date' => '2026-12-30',
            'merchant' => 'Klinik',
            'amount' => 250000,
            'description' => 'Periksa',
            'payout_method' => 'separate',
            'status' => 'approved',
        ]);
        EmployeeLoan::query()->create([
            'company_id' => $this->company->id,
            'employee_id' => $otherEmp->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 500000,
            'tenor_months' => 1,
            'installment_amount' => 500000,
            'remaining_amount' => 500000,
            'start_period' => '2027-01',
            'reason' => 'Darurat',
            'status' => 'pending',
        ]);

        // Regular employee sees 0 everywhere
        $this->actingAs($subUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('navBadges.kehadiran', 0)
                ->where('navBadges.reimbursement', 0)
                ->where('navBadges.payroll', 0)
        );

        // Manager sees only subordinate pending_manager items (1 leave + 1 OT = 2, 1 reimburse = 1, 0 payroll)
        $this->actingAs($mgrUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('navBadges.kehadiran', 2)
                ->where('navBadges.reimbursement', 1)
                ->where('navBadges.payroll', 0)
        );

        // HR Admin sees all pending leaves/OT (2 leaves + 1 OT) + 1 needs_review = 4
        $this->actingAs($hrUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('navBadges.kehadiran', 4)
                ->where('navBadges.reimbursement', 0)
                ->where('navBadges.payroll', 0)
        );

        // Finance sees 1 pending_manager + 1 approved reimbursement = 2, 1 pending loan = 1
        $this->actingAs($finUser)->get('/beranda')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('navBadges.kehadiran', 0)
                ->where('navBadges.reimbursement', 2)
                ->where('navBadges.payroll', 1)
        );

        Carbon::setTestNow();
    }
}
