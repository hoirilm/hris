<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeCompensation;
use App\Models\PayrollItemLine;
use App\Models\PayrollRun;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use App\Services\PayrollCalculatorService;
use Database\Seeders\RoleSeeder;
use Database\Seeders\StatutoryRateSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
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

    public function test_future_date_and_empty_reject_note_are_blocked(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-30 10:00:00', 'Asia/Jakarta'));
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-F');
        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-F');

        $this->actingAs($empUser)->post('/reimbursement', [
            'category_id' => $this->internet->id,
            'transaction_date' => '2027-01-05',
            'merchant' => 'Telkomsel',
            'amount' => 100000,
            'description' => 'Tagihan masa depan',
        ])->assertSessionHasErrors('transaction_date');

        $claim = Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $this->internet->id,
            'transaction_date' => '2026-12-20',
            'merchant' => 'Indihome',
            'amount' => 150000,
            'description' => 'Internet rumah',
            'payout_method' => 'separate',
            'status' => 'pending_finance',
        ]);

        $this->actingAs($finUser)->post("/reimbursement/{$claim->public_id}/keputusan", [
            'decision' => 'reject',
            'decision_note' => '',
        ])->assertSessionHasErrors('decision_note');

        $this->assertSame('pending_finance', $claim->refresh()->status);
        Carbon::setTestNow();
    }

    public function test_payroll_claim_blocks_manual_pay_and_category_taxability_flows_into_payroll(): void
    {
        $this->seed(StatutoryRateSeeder::class);
        Carbon::setTestNow(Carbon::parse('2026-12-30 10:00:00', 'Asia/Jakarta'));

        $taxableCat = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'wellness_tax',
            'name' => 'Tunjangan Olahraga',
            'monthly_limit' => 2000000,
            'requires_receipt' => false,
            'is_taxable' => true,
            'is_active' => true,
        ]);

        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-P');
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-P');

        EmployeeCompensation::query()->create([
            'employee_id' => $emp->id,
            'effective_from' => '2026-01-01',
            'base_salary' => 10000000,
            'fixed_allowance' => 0,
            'daily_meal_allowance' => 0,
            'daily_transport_allow' => 0,
        ]);

        $claim = Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $taxableCat->id,
            'transaction_date' => '2026-12-15',
            'merchant' => 'Gym Nusantara',
            'amount' => 500000,
            'approved_amount' => 500000,
            'description' => 'Membership gym',
            'payout_method' => 'payroll',
            'status' => 'approved',
        ]);

        // Manual pay blocked for payroll payout_method without switching
        $this->actingAs($finUser)->post("/reimbursement/{$claim->public_id}/bayar")
            ->assertSessionHasErrors('status');

        $nonTaxClaim = Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $this->internet->id,
            'transaction_date' => '2026-12-16',
            'merchant' => 'Telkomsel NonTax',
            'amount' => 200000,
            'approved_amount' => 200000,
            'description' => 'Internet non pajak',
            'payout_method' => 'payroll',
            'status' => 'approved',
        ]);

        $run = PayrollRun::query()->create([
            'company_id' => $this->company->id,
            'period_key' => '2026-12',
            'run_type' => 'regular',
            'label' => 'Gaji Des 2026',
            'cutoff_start_date' => '2026-12-01',
            'cutoff_end_date' => '2026-12-31',
            'pay_date' => '2026-12-25',
            'status' => 'draft',
            'created_by' => $finUser->id,
        ]);

        app(PayrollCalculatorService::class)->generateRun($run, $finUser);

        $line = PayrollItemLine::query()->where('reimbursement_id', $claim->id)->firstOrFail();
        $nonTaxLine = PayrollItemLine::query()->where('reimbursement_id', $nonTaxClaim->id)->firstOrFail();
        $this->assertTrue($line->is_taxable);
        $this->assertSame(500000, $line->amount);
        $this->assertFalse($nonTaxLine->is_taxable);
        $this->assertSame(200000, $nonTaxLine->amount);

        // Both increase total_earnings (10M + 500k + 200k = 10.7M), but only taxable claim adds to gross_taxable (+500k over base + BPJS company)
        $item = $line->payrollItem;
        $this->assertSame(10700000, $item->total_earnings);
        $this->assertSame(10500000 + $item->bpjs_kes_company + $item->bpjs_jkk_company + $item->bpjs_jkm_company, $item->gross_taxable);

        // Even switching payout_method to separate is blocked once linked to a payroll run
        $this->actingAs($finUser)->post("/reimbursement/{$claim->public_id}/bayar", [
            'payout_method' => 'separate',
        ])->assertSessionHasErrors('status');

        Carbon::setTestNow();
    }

    public function test_csv_formula_injection_neutralized_payment_proof_protected_and_bulk_actions(): void
    {
        Storage::fake('private');
        Carbon::setTestNow(Carbon::parse('2026-12-30 10:00:00', 'Asia/Jakarta'));

        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-B');
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-B');
        [$otherUser] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-O');

        $emp->update([
            'bank_name' => 'BCA',
            'bank_account_holder' => 'User EMP-B',
            'bank_account_encrypted' => '1234567890',
        ]);

        $c1 = Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $this->internet->id,
            'transaction_date' => '2026-12-10',
            'merchant' => '=cmd|calc',
            'amount' => 100000,
            'description' => '+SUM(A1:A2)',
            'payout_method' => 'separate',
            'status' => 'pending_finance',
        ]);

        $c2 = Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $this->internet->id,
            'transaction_date' => '2026-12-11',
            'merchant' => 'Telkom',
            'amount' => 120000,
            'description' => 'Kuota tim',
            'payout_method' => 'separate',
            'status' => 'pending_finance',
        ]);

        // Bulk approve
        $this->actingAs($finUser)->post('/reimbursement/bulk-keputusan', [
            'public_ids' => [$c1->public_id, $c2->public_id],
            'decision' => 'approve',
            'payout_method' => 'separate',
        ])->assertRedirect();

        $this->assertSame('approved', $c1->refresh()->status);
        $this->assertSame('approved', $c2->refresh()->status);

        // Pay c1 with reference & PDF proof
        $pdf = UploadedFile::fake()->create('bukti.pdf', 100, 'application/pdf');
        $this->actingAs($finUser)->post("/reimbursement/{$c1->public_id}/bayar", [
            'paid_date' => '2026-12-28',
            'payment_reference' => 'TRF-001',
            'payment_note' => 'Via KlikBCA',
            'payment_proof' => $pdf,
        ])->assertRedirect();

        $c1->refresh()->load('paymentProof');
        $this->assertSame('paid', $c1->status);
        $this->assertSame('TRF-001', $c1->payment_reference);
        $this->assertSame($finUser->id, $c1->paid_by_id);
        $this->assertNotNull($c1->paymentProof);

        // Payment proof authorized for owner & finance, blocked for unrelated employee
        $this->actingAs($otherUser)->get(route('lampiran.show', $c1->paymentProof->public_id))->assertForbidden();
        $this->actingAs($empUser)->get(route('lampiran.show', $c1->paymentProof->public_id))->assertOk();
        $this->actingAs($finUser)->get(route('lampiran.show', ['attachment' => $c1->paymentProof->public_id, 'inline' => 1]))
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertHeader('X-Frame-Options', 'SAMEORIGIN')
            ->assertHeader('Content-Security-Policy', "frame-ancestors 'self'");

        // Regular HTML pages remain strictly protected against framing
        $this->actingAs($finUser)->get('/reimbursement')
            ->assertOk()
            ->assertHeader('X-Frame-Options', 'DENY');

        // Export CSV neutralizes formula injection & uses Indonesian label
        $report = $this->actingAs($finUser)->get('/reimbursement/export?search=Telkom');
        $report->assertOk();
        $this->assertStringContainsString('Siap Cair', $report->streamedContent());
        $this->assertStringNotContainsString('=cmd|calc', $report->streamedContent());

        $allReport = $this->actingAs($finUser)->get('/reimbursement/export');
        $content = $allReport->streamedContent();
        $this->assertStringContainsString("'=cmd|calc", $content);
        $this->assertStringContainsString("'+SUM(A1:A2)", $content);

        // Bank transfer CSV export does not log plaintext account number in audit log
        $bankCsv = $this->actingAs($finUser)->get('/reimbursement/export?format=bank');
        $bankCsv->assertOk();
        $this->assertStringContainsString('1234567890', $bankCsv->streamedContent());
        $exportLogs = AuditLog::query()->where('action', 'reimbursement.exported')->get();
        foreach ($exportLogs as $log) {
            $this->assertStringNotContainsString('1234567890', json_encode($log->new_values));
        }

        // Bulk pay remaining separate approved claim (c2)
        $this->actingAs($finUser)->post('/reimbursement/bulk-bayar', [
            'public_ids' => [$c1->public_id, $c2->public_id],
            'paid_date' => '2026-12-29',
            'payment_reference' => 'BATCH-01',
        ])->assertRedirect();
        $this->assertSame('paid', $c2->refresh()->status);
        $this->assertSame('BATCH-01', $c2->payment_reference);

        Carbon::setTestNow();
    }

    public function test_duplicate_detection_avoids_false_positive_for_different_merchant_and_category(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-30 10:00:00', 'Asia/Jakarta'));

        $parking = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'parking',
            'name' => 'Parkir',
            'monthly_limit' => 500000,
            'requires_receipt' => false,
            'is_taxable' => false,
            'is_active' => true,
        ]);

        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-D');
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-D');

        Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $this->internet->id,
            'transaction_date' => '2026-12-20',
            'merchant' => 'Telkomsel',
            'amount' => 50000,
            'description' => 'Pulsa',
            'payout_method' => 'separate',
            'status' => 'paid',
            'paid_at' => now(),
        ]);

        Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $parking->id,
            'transaction_date' => '2026-12-20',
            'merchant' => 'Secure Parking',
            'amount' => 50000,
            'description' => 'Parkir kantor',
            'payout_method' => 'separate',
            'status' => 'pending_finance',
        ]);

        $this->actingAs($finUser)->get('/reimbursement?tab=persetujuan')->assertOk()->assertInertia(
            fn (Assert $page) => $page
                ->where('pendingQueue.0.duplicate_hint', null)
        );

        Carbon::setTestNow();
    }

    public function test_reimbursement_audit_hardening_lazy_tabs_notifications_and_wildcard_escape(): void
    {
        Carbon::setTestNow('2026-12-28');
        [$finUser] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-RA', null);
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-RA', null);

        // Submit claim -> notifies Finance since employee has no manager
        $this->actingAs($empUser)->post('/reimbursement', [
            'category_id' => $this->internet->id,
            'transaction_date' => '2026-12-20',
            'merchant' => 'Biznet Home',
            'amount' => 150000,
            'description' => 'Tagihan internet',
            'receipt' => UploadedFile::fake()->image('struk.jpg'),
        ])->assertRedirect();

        $claim = Reimbursement::query()->where('employee_id', $emp->id)->firstOrFail();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $finUser->id,
            'entity_type' => 'Reimbursement',
            'entity_id' => $claim->id,
        ]);

        // Lazy tab loading on klaim keeps management queues empty while keeping accurate badge count
        $this->actingAs($finUser)->get('/reimbursement?tab=klaim')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('pendingQueue', [])
                ->where('pendingApprovalCount', 1)
                ->where('financeRecords.data', [])
                ->where('availableMonths', [])
            );

        // Wildcard % in search is escaped & invalid month 2026-13 does not crash
        $this->actingAs($finUser)->get('/reimbursement?tab=pencairan&search=%25&month=2026-13')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('financeRecords.total', 0)
            );

        // Searching by NIP must NOT leak other employees' claims (OR precedence inside whereHas)
        Reimbursement::query()->create([
            'employee_id' => $finUser->employee->id,
            'category_id' => $this->internet->id,
            'transaction_date' => '2026-12-25',
            'merchant' => 'IndiHome',
            'amount' => 100000,
            'description' => 'Internet finance',
            'payout_method' => 'separate',
            'status' => 'pending_finance',
        ]);
        $this->actingAs($finUser)->get('/reimbursement?tab=pencairan&search=EMP-RA')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('financeRecords.total', 1)
                ->where('financeRecords.data.0.merchant', 'Biznet Home')
            );

        // Decide & Pay attach entity_type / entity_id to employee notifications
        $this->actingAs($finUser)->post("/reimbursement/{$claim->public_id}/keputusan", [
            'decision' => 'approve',
        ])->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $empUser->id,
            'title' => 'Status Reimbursement Diperbarui',
            'entity_type' => 'Reimbursement',
            'entity_id' => $claim->id,
        ]);

        $this->actingAs($finUser)->post("/reimbursement/{$claim->public_id}/bayar", [
            'paid_date' => '2026-12-28',
        ])->assertRedirect();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $empUser->id,
            'title' => 'Reimbursement Telah Dicairkan',
            'entity_type' => 'Reimbursement',
            'entity_id' => $claim->id,
        ]);

        Carbon::setTestNow();
    }
}
