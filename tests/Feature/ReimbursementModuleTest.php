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
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ReimbursementModuleTest extends TestCase
{
    use RefreshDatabase;

    protected Company $company;

    protected Branch $jkt;

    protected ReimbursementCategory $medical;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);

        $this->company = Company::query()->create(['name' => 'PT Klaim Nusantara']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => true,
        ]);
        $this->medical = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'medical',
            'name' => 'Kesehatan',
            'monthly_limit' => 500000,
            'annual_limit' => 1000000,
            'requires_receipt' => true,
            'is_taxable' => false,
            'is_active' => true,
        ]);
    }

    private function makeEmpUser(string $roleSlug, string $nip, ?Employee $manager = null): array
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('slug', $roleSlug)->firstOrFail();
        $user->roles()->attach($role->id);

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $this->jkt->id,
            'manager_id' => $manager?->id,
            'user_id' => $user->id,
            'nip' => $nip,
            'full_name' => "User {$nip}",
            'work_email' => strtolower($nip).'@claim.test',
            'employment_status' => 'pkwtt',
            'work_mode' => 'hybrid',
            'join_date' => '2026-01-01',
            'ptkp_status' => 'TK/0',
        ]);

        return [$user, $emp];
    }

    public function test_receipt_is_required_and_monthly_limit_is_enforced(): void
    {
        Storage::fake('private');
        [$empUser] = $this->makeEmpUser(Role::EMPLOYEE, 'CLM-01');

        // Missing receipt rejected
        $this->actingAs($empUser)->post('/reimbursement', [
            'category_id' => $this->medical->id,
            'transaction_date' => '2026-12-10',
            'merchant' => 'Apotek Sehat',
            'amount' => 300000,
            'description' => 'Obat flu',
        ])->assertSessionHasErrors('receipt');

        // Exceeds monthly limit (500k)
        $this->actingAs($empUser)->post('/reimbursement', [
            'category_id' => $this->medical->id,
            'transaction_date' => '2026-12-10',
            'merchant' => 'Klinik Mahal',
            'amount' => 600000,
            'description' => 'Medical checkup',
            'receipt' => UploadedFile::fake()->image('struk.jpg', 300, 300),
        ])->assertSessionHasErrors('amount');
    }

    public function test_full_workflow_manager_finance_paid_and_receipt_protection(): void
    {
        Storage::fake('private');
        [$mgrUser, $mgrEmp] = $this->makeEmpUser(Role::MANAGER, 'MGR-01');
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-01', $mgrEmp);
        [$otherEmp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-02');
        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-01');

        $this->actingAs($empUser)->post('/reimbursement', [
            'category_id' => $this->medical->id,
            'transaction_date' => '2026-12-12',
            'merchant' => 'Apotek K24',
            'amount' => 250000,
            'description' => 'Vitamin & obat',
            'receipt' => UploadedFile::fake()->image('k24.jpg', 300, 300),
        ])->assertRedirect();

        $claim = Reimbursement::query()->with('receipt')->where('employee_id', $emp->id)->firstOrFail();
        $this->assertSame('pending_manager', $claim->status);
        Storage::disk('private')->assertExists($claim->receipt->storage_path);

        // Unrelated employee cannot access receipt file
        $this->actingAs($otherEmp)->get(route('lampiran.show', $claim->receipt->public_id))->assertForbidden();
        // Owner, manager, and finance can access receipt file
        $this->actingAs($empUser)->get(route('lampiran.show', $claim->receipt->public_id))->assertOk();
        $this->actingAs($mgrUser)->get(route('lampiran.show', $claim->receipt->public_id))->assertOk();
        $this->actingAs($finUser)->get(route('lampiran.show', $claim->receipt->public_id))->assertOk();

        // Manager approves -> pending_finance
        $this->actingAs($mgrUser)->post("/reimbursement/{$claim->public_id}/keputusan", [
            'decision' => 'approve',
            'decision_note' => 'Sesuai nota',
        ])->assertRedirect();
        $this->assertSame('pending_finance', $claim->refresh()->status);

        // Regular manager cannot mark paid
        $this->actingAs($mgrUser)->post("/reimbursement/{$claim->public_id}/bayar")->assertForbidden();

        // Finance approves -> approved, then marks paid -> paid
        $this->actingAs($finUser)->post("/reimbursement/{$claim->public_id}/keputusan", [
            'decision' => 'approve',
            'payout_method' => 'separate',
        ])->assertRedirect();
        $this->assertSame('approved', $claim->refresh()->status);

        $this->actingAs($finUser)->post("/reimbursement/{$claim->public_id}/bayar")->assertRedirect();
        $this->assertSame('paid', $claim->refresh()->status);
        $this->assertNotNull($claim->paid_at);

        // Finance CSV export includes paid claim
        $csv = $this->actingAs($finUser)->get('/reimbursement/export');
        $csv->assertOk();
        $this->assertStringContainsString('Apotek K24', $csv->streamedContent());
    }
}
