<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ReimbursementVerificationTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private Branch $jkt;

    private ReimbursementCategory $internet;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class]);

        $this->company = Company::query()->create(['name' => 'PT Reimb Uji']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => true,
        ]);
        $this->internet = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'internet',
            'name' => 'Internet & Pulsa',
            'monthly_limit' => 500000,
            'annual_limit' => 3000000,
            'requires_receipt' => false,
            'is_taxable' => false,
            'is_active' => true,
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
            'work_email' => strtolower($nip).'@reimb.test',
            'employment_status' => 'pkwtt',
            'work_mode' => 'wfo',
            'join_date' => '2025-01-01',
            'ptkp_status' => 'TK/0',
            'is_active' => true,
        ]);

        return [$user, $emp];
    }

    public function test_duplicate_detection_old_receipt_warning_and_approved_amount_adjustment(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-30 10:00:00', 'Asia/Jakarta'));

        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-V');
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-V');

        // Earlier paid claim (old + same merchant/amount/date -> triggers duplicate & age warning)
        Reimbursement::query()->create([
            'company_id' => $this->company->id,
            'employee_id' => $emp->id,
            'category_id' => $this->internet->id,
            'transaction_date' => '2026-11-15',
            'merchant' => 'XL Axiata',
            'amount' => 200000,
            'description' => 'Paket data Nov',
            'payout_method' => 'separate',
            'status' => 'paid',
            'paid_at' => now()->subDays(40),
        ]);

        // Pending duplicate old claim
        $claim = Reimbursement::query()->create([
            'company_id' => $this->company->id,
            'employee_id' => $emp->id,
            'category_id' => $this->internet->id,
            'transaction_date' => '2026-11-15',
            'merchant' => 'xl axiata',
            'amount' => 200000,
            'description' => 'Klaim kedua',
            'payout_method' => 'separate',
            'status' => 'pending_finance',
        ]);

        $this->actingAs($finUser)->get('/reimbursement?tab=persetujuan')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('pendingQueue.0.duplicate_hint', 'Nominal & tanggal sama dengan klaim lain')
                ->where('pendingQueue.0.is_old_receipt', true)
                ->where('pendingQueue.0.quota_usage.monthly_used', 400000)
                ->where('pendingQueue.0.quota_usage.monthly_limit', 500000)
        );

        // Cannot approve higher than requested amount
        $this->actingAs($finUser)->post("/reimbursement/{$claim->public_id}/keputusan", [
            'decision' => 'approve',
            'approved_amount' => 250000,
        ])->assertSessionHasErrors('approved_amount');

        // Adjust approved_amount down to 150000
        $this->actingAs($finUser)->post("/reimbursement/{$claim->public_id}/keputusan", [
            'decision' => 'approve',
            'approved_amount' => 150000,
            'decision_note' => 'Item pribadi dipotong Rp 50.000',
        ])->assertRedirect();

        $claim->refresh();
        $this->assertSame('approved', $claim->status);
        $this->assertSame(200000, $claim->amount);
        $this->assertSame(150000, $claim->approved_amount);
        $this->assertSame(150000, $claim->effectiveAmount());

        // Finance stats reflect effective approved_amount (150000, not 200000)
        $this->actingAs($finUser)->get('/reimbursement?tab=pencairan')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('financeStats.awaiting_payout', 1)
                ->where('financeStats.awaiting_amount', 150000)
        );

        Carbon::setTestNow();
    }
}
