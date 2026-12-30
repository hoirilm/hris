<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeCompensation;
use App\Models\EmployeeLoan;
use App\Models\LoanInstallment;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\StatutoryRateSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PayrollModuleTest extends TestCase
{
    use RefreshDatabase;

    protected Company $company;

    protected Branch $jkt;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, StatutoryRateSeeder::class]);

        $this->company = Company::query()->create(['name' => 'PT Gaji Nusantara']);
        $this->jkt = Branch::query()->create([
            'company_id' => $this->company->id,
            'code' => 'JKT',
            'name' => 'Jakarta',
            'timezone' => 'Asia/Jakarta',
            'geofence_radius_m' => 150,
            'is_head_office' => true,
        ]);
    }

    private function makeEmpUser(string $roleSlug, string $nip, int $baseSalary, int $fixedAllowance = 0, string $ptkp = 'TK/0'): array
    {
        $user = User::factory()->create(['is_active' => true]);
        $role = Role::query()->where('slug', $roleSlug)->firstOrFail();
        $user->roles()->attach($role->id);

        $emp = Employee::query()->create([
            'company_id' => $this->company->id,
            'branch_id' => $this->jkt->id,
            'user_id' => $user->id,
            'nip' => $nip,
            'full_name' => "Pegawai {$nip}",
            'work_email' => strtolower($nip).'@gaji.test',
            'employment_status' => 'pkwtt',
            'work_mode' => 'wfo',
            'join_date' => '2025-01-01',
            'ptkp_status' => $ptkp,
            'bank_name' => 'BCA',
            'bank_account_holder' => "Pegawai {$nip}",
            'bank_account_encrypted' => '5270999888',
            'bpjs_kes_active' => true,
            'bpjs_tk_active' => true,
        ]);

        EmployeeCompensation::query()->create([
            'employee_id' => $emp->id,
            'effective_from' => '2026-01-01',
            'base_salary' => $baseSalary,
            'fixed_allowance' => $fixedAllowance,
            'daily_meal_allowance' => 35000,
            'daily_transport_allow' => 25000,
        ]);

        return [$user, $emp];
    }

    public function test_regular_payroll_applies_bpjs_2026_caps_ter_kasbon_and_finalize(): void
    {
        [$admin] = $this->makeEmpUser(Role::SUPER_ADMIN, 'ADM-01', 15000000, 0, 'K/0');
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-01', 15000000, 0, 'TK/0');
        [$otherUser] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-02', 6000000, 0, 'TK/0');

        // 2 present days, 10 late minutes
        AttendanceRecord::query()->create([
            'employee_id' => $emp->id,
            'branch_id' => $this->jkt->id,
            'work_date' => '2026-04-01',
            'work_mode' => 'wfo',
            'status' => 'present',
            'late_minutes' => 0,
        ]);
        AttendanceRecord::query()->create([
            'employee_id' => $emp->id,
            'branch_id' => $this->jkt->id,
            'work_date' => '2026-04-02',
            'work_mode' => 'wfo',
            'status' => 'late',
            'late_minutes' => 10,
        ]);

        // Approved kasbon starting 2026-04 (2 x 500k)
        $this->actingAs($empUser)->post('/payroll/kasbon', [
            'loan_type' => 'kasbon',
            'principal_amount' => 1000000,
            'tenor_months' => 2,
            'start_period' => '2026-04',
            'reason' => 'Biaya servis',
        ])->assertRedirect();

        $loan = EmployeeLoan::query()->where('employee_id', $emp->id)->firstOrFail();
        $this->actingAs($admin)->post("/payroll/kasbon/{$loan->id}/setujui")->assertRedirect();
        $this->assertSame(2, LoanInstallment::query()->where('loan_id', $loan->id)->count());

        // Approved payroll-settled reimbursement
        $cat = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'transport',
            'name' => 'Transport',
            'requires_receipt' => false,
            'is_active' => true,
        ]);
        $claim = Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $cat->id,
            'transaction_date' => '2026-04-05',
            'merchant' => 'Bluebird',
            'amount' => 100000,
            'description' => 'Dinas',
            'status' => 'approved',
            'payout_method' => 'payroll',
        ]);

        // Create & calculate 2026-04 regular payroll
        $this->actingAs($admin)->post('/payroll/run', [
            'period_key' => '2026-04',
            'run_type' => 'regular',
            'label' => 'Gaji April 2026',
            'pay_date' => '2026-04-25',
        ])->assertRedirect();

        $run = PayrollRun::query()->where('period_key', '2026-04')->firstOrFail();
        $item = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $emp->id)->firstOrFail();

        // BPJS Kes capped at 12jt => employee 120k, company 480k
        $this->assertSame(120000, $item->bpjs_kes_employee);
        $this->assertSame(480000, $item->bpjs_kes_company);
        // BPJS JP capped at 11.086.300 (1 Mar 2026!) => employee 110.863
        $this->assertSame(110863, $item->bpjs_jp_employee);
        // JHT uncapped => 2% of 15jt = 300k
        $this->assertSame(300000, $item->bpjs_jht_employee);
        // Earnings = 15jt + 2*(35k+25k) + 100k reimburse = 15.220.000
        $this->assertSame(15220000, $item->total_earnings);
        // PPh 21 TER A positive
        $this->assertSame('A', $item->ter_category);
        $this->assertGreaterThan(0, $item->pph21_amount);

        // Multi-stage approval: submit for review before finalizing
        $this->actingAs($admin)->post("/payroll/run/{$run->public_id}/ajukan-review")->assertRedirect();
        $this->assertSame('review', $run->refresh()->status);

        // Finalize locks run, pays installment, reduces loan balance & pays reimbursement
        $this->actingAs($admin)->post("/payroll/run/{$run->public_id}/finalisasi")->assertRedirect();
        $this->assertSame('finalized', $run->refresh()->status);
        $this->assertSame(500000, $loan->refresh()->remaining_amount);
        $this->assertSame('paid', $claim->refresh()->status);

        // Owner sees slip; unrelated employee blocked
        $this->actingAs($empUser)->get(route('payroll.slip.show', $item->public_id))->assertOk();
        $this->actingAs($otherUser)->get(route('payroll.slip.show', $item->public_id))->assertForbidden();

        // Bank CSV export succeeds and audit log NEVER contains plaintext account number
        $csv = $this->actingAs($admin)->get(route('payroll.run.export-bank', $run->public_id));
        $csv->assertOk();
        $this->assertStringContainsString('5270999888', $csv->streamedContent());
        $log = AuditLog::query()->where('action', 'payroll.bank_exported')->latest('id')->first();
        $this->assertNotNull($log);
        $this->assertStringNotContainsString('5270999888', json_encode($log->toArray()));

        // Reopen by super_admin restores loan balance
        $this->actingAs($admin)->post("/payroll/run/{$run->public_id}/buka-kembali", [
            'reason' => 'Uji koreksi absensi',
        ])->assertRedirect();
        $this->assertSame('draft', $run->refresh()->status);
        $this->assertSame(1000000, $loan->refresh()->remaining_amount);
    }

    public function test_thr_run_and_december_article_17_reconciliation(): void
    {
        [$admin] = $this->makeEmpUser(Role::SUPER_ADMIN, 'ADM-T', 10000000, 2000000, 'K/1');

        // THR for employee joined 2025-01-01 (>12 months) => full 12jt
        $this->actingAs($admin)->post('/payroll/run', [
            'period_key' => '2026-03',
            'run_type' => 'thr',
            'label' => 'THR 2026',
            'pay_date' => '2026-03-15',
        ])->assertRedirect();

        $thrRun = PayrollRun::query()->where('run_type', 'thr')->firstOrFail();
        $thrItem = PayrollItem::query()->where('payroll_run_id', $thrRun->id)->firstOrFail();
        $this->assertSame(12000000, $thrItem->total_earnings);

        // December regular run triggers Pasal 17 reconciliation
        $this->actingAs($admin)->post('/payroll/run', [
            'period_key' => '2026-12',
            'run_type' => 'regular',
            'label' => 'Gaji Des 2026',
            'pay_date' => '2026-12-25',
            'is_tax_reconcile' => true,
        ])->assertRedirect();

        $decRun = PayrollRun::query()->where('period_key', '2026-12')->firstOrFail();
        $this->assertTrue($decRun->is_tax_reconcile);
        $decItem = PayrollItem::query()->where('payroll_run_id', $decRun->id)->firstOrFail();
        $this->assertNull($decItem->ter_category);
    }

    public function test_kelola_kasbon_provides_detailed_stats_and_risk_checks_for_finance_only(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-01', 12000000);
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-K1', 5000000);
        $emp->update(['employment_status' => 'pkwt', 'contract_end_date' => '2027-02-28']);

        // Existing active loan
        $activeLoan = EmployeeLoan::query()->create([
            'employee_id' => $emp->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 1000000,
            'tenor_months' => 2,
            'installment_amount' => 500000,
            'remaining_amount' => 500000,
            'start_period' => '2026-12',
            'reason' => 'Pinjaman lama',
            'status' => 'active',
            'approved_by' => $finance->id,
            'approved_at' => now(),
        ]);
        LoanInstallment::query()->create([
            'loan_id' => $activeLoan->id,
            'sequence_no' => 1,
            'period_key' => '2026-12',
            'amount' => 500000,
            'status' => 'deducted',
            'paid_at' => now(),
        ]);

        // New pending loan: 1.500.000/bln + 500.000 active = 2.000.000 (40% of 5jt salary > 30%) & ends 2027-04 (> 2027-02-28)
        $pendingLoan = EmployeeLoan::query()->create([
            'employee_id' => $emp->id,
            'loan_type' => 'loan',
            'principal_amount' => 6000000,
            'tenor_months' => 4,
            'installment_amount' => 1500000,
            'remaining_amount' => 6000000,
            'start_period' => '2027-01',
            'reason' => 'Renovasi rumah',
            'status' => 'pending',
        ]);

        $this->actingAs($finance)
            ->get('/payroll?tab=kelola_kasbon')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('loanStats.pending_count', 1)
                ->where('loanStats.pending_amount', 6000000)
                ->where('loanStats.active_count', 1)
                ->where('loanStats.active_remaining', 500000)
                ->where('allLoans.0.id', $pendingLoan->id)
                ->where('allLoans.0.finance_check.other_active_loans_count', 1)
                ->where('allLoans.0.finance_check.is_high_ratio', true)
                ->where('allLoans.0.finance_check.exceeds_contract', true)
                ->where('allLoans.0.finance_check.installment_ratio_pct', 40)
            );

        // Regular employee never sees allLoans or loanStats
        $this->actingAs($empUser)
            ->get('/payroll?tab=kelola_kasbon')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('activeTab', 'slip')
                ->where('allLoans', [])
                ->where('loanStats', null)
            );
    }

    public function test_payroll_approval_workflow_and_bank_statutory_csv_exports(): void
    {
        [$admin] = $this->makeEmpUser(Role::SUPER_ADMIN, 'ADM-WF', 10000000);
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-WF', 10000000);
        [$hr] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-WF', 10000000);

        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-06',
            'run_type' => 'regular',
            'label' => 'Gaji Juni 2026',
            'pay_date' => '2026-06-25',
        ])->assertRedirect();

        $run = PayrollRun::query()->where('period_key', '2026-06')->firstOrFail();

        // Finance cannot finalize directly or export bank CSV before approval
        $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/finalisasi")->assertForbidden();
        $this->actingAs($finance)->get(route('payroll.run.export-bank', ['payrollRun' => $run->public_id, 'format' => 'bca']))->assertForbidden();

        // Finance submits for review
        $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/ajukan-review")->assertRedirect();
        $this->assertSame('review', $run->refresh()->status);

        // HR Head can reject review back to draft with reason
        $this->actingAs($hr)->post("/payroll/run/{$run->public_id}/tolak-review", [
            'reason' => 'Perlu cek lembur',
        ])->assertRedirect();
        $this->assertSame('draft', $run->refresh()->status);
        $this->assertSame('Perlu cek lembur', $run->rejection_reason);

        // Resubmit and approve by HR Head
        $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/ajukan-review")->assertRedirect();
        $this->actingAs($hr)->post("/payroll/run/{$run->public_id}/finalisasi")->assertRedirect();
        $this->assertSame('finalized', $run->refresh()->status);
        $this->assertSame($hr->id, $run->approved_by);

        // Bank CSV templates (BCA, Mandiri, BNI, BRI)
        $bca = $this->actingAs($finance)->get(route('payroll.run.export-bank', ['payrollRun' => $run->public_id, 'format' => 'bca']));
        $bca->assertOk();
        $this->assertStringContainsString('No. Rekening', $bca->streamedContent());

        $mandiri = $this->actingAs($finance)->get(route('payroll.run.export-bank', ['payrollRun' => $run->public_id, 'format' => 'mandiri']));
        $mandiri->assertOk();
        $this->assertStringContainsString('Account No', $mandiri->streamedContent());

        $bni = $this->actingAs($finance)->get(route('payroll.run.export-bank', ['payrollRun' => $run->public_id, 'format' => 'bni']));
        $bni->assertOk();
        $this->assertStringContainsString('Record Type', $bni->streamedContent());

        $bri = $this->actingAs($finance)->get(route('payroll.run.export-bank', ['payrollRun' => $run->public_id, 'format' => 'bri']));
        $bri->assertOk();
        $this->assertStringContainsString('NO_REKENING', $bri->streamedContent());

        // Statutory CSV exports (Coretax e-Bupot 21, SIPP BPJS TK, Edabu BPJS Kes)
        $coretax = $this->actingAs($finance)->get(route('payroll.run.export-statutory', ['payrollRun' => $run->public_id, 'type' => 'coretax']));
        $coretax->assertOk();
        $this->assertStringContainsString('Masa Pajak', $coretax->streamedContent());

        $bpjsTk = $this->actingAs($finance)->get(route('payroll.run.export-statutory', ['payrollRun' => $run->public_id, 'type' => 'bpjs_tk']));
        $bpjsTk->assertOk();
        $this->assertStringContainsString('No. KPJ', $bpjsTk->streamedContent());

        $bpjsKes = $this->actingAs($finance)->get(route('payroll.run.export-statutory', ['payrollRun' => $run->public_id, 'type' => 'bpjs_kes']));
        $bpjsKes->assertOk();
        $this->assertStringContainsString('Faskes Tingkat 1', $bpjsKes->streamedContent());

        // Audit logs NEVER contain plaintext account/NIK/NPWP numbers
        $logs = AuditLog::query()->whereIn('action', ['payroll.bank_exported', 'payroll.statutory_exported'])->get();
        $this->assertStringNotContainsString('5270999888', json_encode($logs->toArray()));
        $this->assertNotNull($admin);
    }

    public function test_payroll_report_and_csv_export_are_scoped_to_finance(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-RP', 10000000);
        [$empUser] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-RP', 6000000);

        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-07',
            'run_type' => 'regular',
            'label' => 'Gaji Juli 2026',
            'pay_date' => '2026-07-25',
        ])->assertRedirect();

        $this->actingAs($finance)
            ->get('/payroll?tab=laporan&year=2026')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('activeTab', 'laporan')
                ->where('report.summary.employees_count', 2)
                ->where('report.monthly_trend.0.period_key', '2026-07')
                ->has('report.earning_components')
                ->has('report.deduction_components')
                ->has('report.by_branch')
            );

        $csv = $this->actingAs($finance)->get('/payroll/laporan/export?year=2026');
        $csv->assertOk();
        $this->assertStringContainsString('Total Biaya Perusahaan (Rp)', $csv->streamedContent());

        // Non-finance employee cannot access report export
        $this->actingAs($empUser)->get('/payroll/laporan/export?year=2026')->assertForbidden();
        $this->actingAs($empUser)->get('/payroll?tab=laporan')->assertOk()->assertInertia(
            fn ($page) => $page->where('activeTab', 'slip')->where('report', null)
        );
    }

    public function test_paid_payroll_reopen_and_recalculate_cycle_is_idempotent(): void
    {
        [$admin] = $this->makeEmpUser(Role::SUPER_ADMIN, 'ADM-IDP', 10000000);
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-IDP', 10000000);
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-IDP', 8000000);

        // Active 1x kasbon (500.000) due 2026-08
        $loan = EmployeeLoan::query()->create([
            'employee_id' => $emp->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 500000,
            'tenor_months' => 1,
            'installment_amount' => 500000,
            'remaining_amount' => 500000,
            'start_period' => '2026-08',
            'reason' => 'Uji idempotensi',
            'status' => 'active',
        ]);
        $inst = LoanInstallment::query()->create([
            'loan_id' => $loan->id,
            'sequence_no' => 1,
            'period_key' => '2026-08',
            'amount' => 500000,
            'status' => 'scheduled',
        ]);

        // Approved payroll-settled reimbursement (250.000)
        $cat = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'ops-idp',
            'name' => 'Operasional',
            'requires_receipt' => false,
            'is_active' => true,
        ]);
        $claim = Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $cat->id,
            'transaction_date' => '2026-08-05',
            'merchant' => 'Grab',
            'amount' => 250000,
            'description' => 'Klien',
            'status' => 'approved',
            'payout_method' => 'payroll',
        ]);

        // Create run -> must stay in 'draft' until explicitly submitted
        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-08',
            'run_type' => 'regular',
            'label' => 'Gaji Agustus 2026',
            'pay_date' => '2026-08-25',
        ])->assertRedirect();

        $run = PayrollRun::query()->where('period_key', '2026-08')->firstOrFail();
        $this->assertSame('draft', $run->status);

        $baselineItem = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $emp->id)->firstOrFail();
        $baselineThp = $baselineItem->take_home_pay;
        $baselineEarnings = $baselineItem->total_earnings;
        $baselineDeductions = $baselineItem->total_deductions;

        // Repeat full cycle 3 times: submit -> finalize -> paid -> reopen -> recalculate
        for ($cycle = 1; $cycle <= 3; $cycle++) {
            $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/ajukan-review")->assertRedirect();
            $this->assertSame('review', $run->refresh()->status);
            $this->assertSame($finance->id, $run->submitted_by);

            $this->actingAs($admin)->post("/payroll/run/{$run->public_id}/finalisasi")->assertRedirect();
            $this->assertSame('finalized', $run->refresh()->status);
            $this->assertSame(0, $loan->refresh()->remaining_amount);
            $this->assertSame('paid_off', $loan->status);
            $this->assertSame('paid', $inst->refresh()->status);
            $this->assertSame('paid', $claim->refresh()->status);

            $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/bayar")->assertRedirect();
            $this->assertSame('paid', $run->refresh()->status);

            // Reopen paid run
            $this->actingAs($admin)->post("/payroll/run/{$run->public_id}/buka-kembali", [
                'reason' => "Uji reopen siklus #{$cycle}",
            ])->assertRedirect();
            $this->assertSame('draft', $run->refresh()->status);
            $this->assertSame(500000, $loan->refresh()->remaining_amount);
            $this->assertSame('active', $loan->status);
            $this->assertSame('approved', $claim->refresh()->status);
            $this->assertNull($claim->paid_at);

            // Recalculate -> must stay 'draft' and yield IDENTICAL figures every single cycle!
            $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/hitung")->assertRedirect();
            $this->assertSame('draft', $run->refresh()->status);

            $recalcItem = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $emp->id)->firstOrFail();
            $this->assertSame($baselineEarnings, $recalcItem->total_earnings, "Earnings drift on cycle {$cycle}");
            $this->assertSame($baselineDeductions, $recalcItem->total_deductions, "Deductions drift on cycle {$cycle}");
            $this->assertSame($baselineThp, $recalcItem->take_home_pay, "THP drift on cycle {$cycle}");
        }
    }
}
