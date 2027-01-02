<?php

namespace Tests\Feature;

use App\Mail\PayslipReleasedMail;
use App\Models\AttendanceRecord;
use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeCompensation;
use App\Models\EmployeeLoan;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\LoanInstallment;
use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\PayrollSetting;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\Role;
use App\Models\StatutoryRate;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\StatutoryRateSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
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

    public function test_payroll_policy_settings_control_approver_mode_and_loan_ratio(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-CFG', 10000000);
        [$hr] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-CFG', 10000000);
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-CFG', 10000000);

        $this->actingAs($finance)->put('/payroll/pengaturan', [
            'payday_day' => 25,
            'attendance_cutoff_day' => 20,
            'prorate_divisor' => 21,
            'late_penalty_mode' => 'flat_per_day',
            'rate_per_minute' => 2000,
            'flat_per_day' => 50000,
            'absent_deduction_mode' => 'fixed',
            'absent_fixed_amount' => 150000,
            'jkk_rate' => 0.0024,
            'overtime_hourly_divisor' => 173,
            'max_loan_ratio_pct' => 20,
            'default_bank_format' => 'bca',
            'payroll_approver_mode' => 'director_only',
        ])->assertRedirect();

        // Loan with 25% installment ratio (2.5jt / 10jt) should now be flagged high (> 20%)
        EmployeeLoan::query()->create([
            'employee_id' => $emp->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 2500000,
            'tenor_months' => 1,
            'installment_amount' => 2500000,
            'remaining_amount' => 2500000,
            'start_period' => '2026-09',
            'reason' => 'Tes rasio',
            'status' => 'pending',
        ]);

        $this->actingAs($finance)
            ->get('/payroll?tab=kelola_kasbon')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('defaultBankFormat', 'bca')
                ->where('allLoans.0.finance_check.max_ratio_pct', 20)
                ->where('allLoans.0.finance_check.is_high_ratio', true)
            );

        // With director_only policy, HR Head cannot finalize payroll
        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-09',
            'run_type' => 'regular',
            'label' => 'Gaji September 2026',
            'pay_date' => '2026-09-25',
        ])->assertRedirect();
        $run = PayrollRun::query()->where('period_key', '2026-09')->firstOrFail();
        $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/ajukan-review")->assertRedirect();
        $this->actingAs($hr)->post("/payroll/run/{$run->public_id}/finalisasi")->assertForbidden();
    }

    public function test_individual_bpjs_tk_program_flags_control_calculation(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-BPJS', 10000000);
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-BPJS', 10000000);

        // Disable JP & JKM individually while keeping JHT & JKK active
        $emp->update([
            'bpjs_tk_active' => true,
            'bpjs_tk_jht_active' => true,
            'bpjs_tk_jp_active' => false,
            'bpjs_tk_jkk_active' => true,
            'bpjs_tk_jkm_active' => false,
        ]);

        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-10',
            'run_type' => 'regular',
            'label' => 'Gaji Okt 2026',
            'pay_date' => '2026-10-25',
        ])->assertRedirect();

        $run = PayrollRun::query()->where('period_key', '2026-10')->firstOrFail();
        $item = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $emp->id)->firstOrFail();

        $this->assertGreaterThan(0, $item->bpjs_jht_employee);
        $this->assertGreaterThan(0, $item->bpjs_jkk_company);
        $this->assertSame(0, $item->bpjs_jp_employee);
        $this->assertSame(0, $item->bpjs_jp_company);
        $this->assertSame(0, $item->bpjs_jkm_company);
    }

    public function test_manual_adjustment_updates_pph21_and_survives_recalculation(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-ADJ', 10000000);
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-ADJ', 8000000);

        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-11',
            'run_type' => 'regular',
            'label' => 'Gaji Nov 2026',
            'pay_date' => '2026-11-25',
        ])->assertRedirect();

        $run = PayrollRun::query()->where('period_key', '2026-11')->firstOrFail();
        $item = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $emp->id)->firstOrFail();

        $beforeEarnings = $item->total_earnings;
        $beforePph = $item->pph21_amount;

        // Add taxable bonus Rp 2.000.000
        $this->actingAs($finance)->post("/payroll/item/{$item->public_id}/penyesuaian", [
            'line_type' => 'earning',
            'label' => 'Bonus Proyek',
            'amount' => 2000000,
            'is_taxable' => true,
        ])->assertRedirect();

        $item->refresh();
        $this->assertSame($beforeEarnings + 2000000, $item->total_earnings);
        $this->assertGreaterThan($beforePph, $item->pph21_amount);

        // Recalculate run -> manual line must survive!
        $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/hitung")->assertRedirect();
        $recalcItem = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $emp->id)->firstOrFail();
        $this->assertSame($beforeEarnings + 2000000, $recalcItem->total_earnings);
        $this->assertDatabaseHas('payroll_item_lines', [
            'payroll_item_id' => $recalcItem->id,
            'label' => 'Bonus Proyek',
            'amount' => 2000000,
        ]);

        // Delete manual adjustment -> totals return to baseline
        $line = $recalcItem->lines()->where('label', 'Bonus Proyek')->firstOrFail();
        $this->actingAs($finance)->delete("/payroll/item/{$recalcItem->public_id}/baris/{$line->id}")->assertRedirect();
        $this->assertSame($beforeEarnings, $recalcItem->refresh()->total_earnings);
    }

    public function test_delete_draft_resets_loan_installment_and_non_december_guard_works(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-DEL', 10000000);
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-DEL', 8000000);

        // Non-December reconcile without confirmation is blocked
        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-05',
            'run_type' => 'regular',
            'label' => 'Gaji Mei 2026',
            'pay_date' => '2026-05-25',
            'is_tax_reconcile' => true,
        ])->assertSessionHas('error');
        $this->assertDatabaseMissing('payroll_runs', ['period_key' => '2026-05']);

        // Active loan installment due 2026-05
        $loan = EmployeeLoan::query()->create([
            'employee_id' => $emp->id,
            'loan_type' => 'kasbon',
            'principal_amount' => 500000,
            'tenor_months' => 1,
            'installment_amount' => 500000,
            'remaining_amount' => 500000,
            'start_period' => '2026-05',
            'reason' => 'Tes hapus draft',
            'status' => 'active',
        ]);
        $inst = LoanInstallment::query()->create([
            'loan_id' => $loan->id,
            'sequence_no' => 1,
            'period_key' => '2026-05',
            'amount' => 500000,
            'status' => 'scheduled',
        ]);

        // With confirmation, run is created and installment becomes 'deducted'
        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-05',
            'run_type' => 'regular',
            'label' => 'Gaji Mei 2026',
            'pay_date' => '2026-05-25',
            'is_tax_reconcile' => true,
            'confirm_non_december_reconcile' => true,
        ])->assertRedirect();

        $run = PayrollRun::query()->where('period_key', '2026-05')->firstOrFail();
        $this->assertSame('deducted', $inst->refresh()->status);

        // Deleting draft restores installment back to 'scheduled'
        $this->actingAs($finance)->delete("/payroll/run/{$run->public_id}")->assertRedirect();
        $this->assertDatabaseMissing('payroll_runs', ['id' => $run->id]);
        $this->assertSame('scheduled', $inst->refresh()->status);
    }

    public function test_preflight_checks_variance_comparison_and_payment_reference(): void
    {
        [$admin] = $this->makeEmpUser(Role::SUPER_ADMIN, 'ADM-PF', 12000000);
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-PF', 10000000);

        // Baseline run: 2026-01
        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-01',
            'run_type' => 'regular',
            'label' => 'Gaji Jan 2026',
            'pay_date' => '2026-01-25',
        ])->assertRedirect();

        // Add new employee without bank info for 2026-02
        [, $newEmp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-NEW', 7000000);
        $newEmp->update(['bank_name' => null, 'bank_account_encrypted' => null]);

        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-02',
            'run_type' => 'regular',
            'label' => 'Gaji Feb 2026',
            'pay_date' => '2026-02-25',
        ])->assertRedirect();

        $febRun = PayrollRun::query()->where('period_key', '2026-02')->firstOrFail();

        $this->actingAs($finance)
            ->get("/payroll?tab=proses&run={$febRun->public_id}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('varianceComparison.prev_period_key', '2026-01')
                ->where('varianceComparison.new_employees.0', 'Pegawai EMP-NEW')
                ->where('preflightChecks.0.code', 'missing_bank')
            );

        // Submit -> finalize -> mark paid with payment reference & notes
        $this->actingAs($finance)->post("/payroll/run/{$febRun->public_id}/ajukan-review")->assertRedirect();
        $this->actingAs($admin)->post("/payroll/run/{$febRun->public_id}/finalisasi")->assertRedirect();
        $this->actingAs($finance)->post("/payroll/run/{$febRun->public_id}/bayar", [
            'paid_at' => '2026-02-25',
            'payment_reference' => 'BCA-BATCH-202602-01',
            'payment_notes' => 'Transfer sukses via KlikBCA Bisnis',
        ])->assertRedirect();

        $febRun->refresh();
        $this->assertSame('paid', $febRun->status);
        $this->assertSame('BCA-BATCH-202602-01', $febRun->payment_reference);
        $this->assertSame('Transfer sukses via KlikBCA Bisnis', $febRun->payment_notes);
    }

    public function test_loan_installment_skip_and_early_payoff(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-LN', 10000000);
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-LN', 8000000);

        $loan = EmployeeLoan::query()->create([
            'employee_id' => $emp->id,
            'loan_type' => 'loan',
            'principal_amount' => 1000000,
            'tenor_months' => 2,
            'installment_amount' => 500000,
            'remaining_amount' => 1000000,
            'start_period' => '2026-03',
            'reason' => 'Pinjaman uji',
            'status' => 'active',
        ]);
        $inst1 = LoanInstallment::query()->create([
            'loan_id' => $loan->id,
            'sequence_no' => 1,
            'period_key' => '2026-03',
            'amount' => 500000,
            'status' => 'scheduled',
        ]);
        LoanInstallment::query()->create([
            'loan_id' => $loan->id,
            'sequence_no' => 2,
            'period_key' => '2026-04',
            'amount' => 500000,
            'status' => 'scheduled',
        ]);

        // Skip installment #1 -> marked skipped & replacement added at 2026-05 (#3)
        $this->actingAs($finance)->post("/payroll/cicilan/{$inst1->id}/tunda", [
            'reason' => 'Cuti tidak dibayar',
        ])->assertRedirect();

        $this->assertSame('skipped', $inst1->refresh()->status);
        $this->assertDatabaseHas('loan_installments', [
            'loan_id' => $loan->id,
            'sequence_no' => 3,
            'period_key' => '2026-05',
            'amount' => 500000,
            'status' => 'scheduled',
        ]);

        // Early payoff closes loan to paid_off / remaining 0
        $this->actingAs($finance)->post("/payroll/kasbon/{$loan->id}/lunas-dini", [
            'note' => 'Transfer manual BCA',
        ])->assertRedirect();

        $loan->refresh();
        $this->assertSame('paid_off', $loan->status);
        $this->assertSame(0, $loan->remaining_amount);
        $this->assertSame(
            0,
            LoanInstallment::query()->where('loan_id', $loan->id)->where('status', 'scheduled')->count(),
        );
    }

    public function test_proration_unpaid_leave_reimb_cutoff_and_bpjs_basis_export(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-PR', 10000000);
        // Employee joined mid-month (16 April 2026) -> prorated salary
        [, $newHire] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-PR1', 10000000);
        $newHire->update(['join_date' => '2026-04-16']);

        // Regular employee with approved unpaid leave (2 weekdays) & future reimbursement
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-PR2', 10000000);
        $unpaidType = LeaveType::query()->create([
            'company_id' => $this->company->id,
            'code' => 'unpaid-test',
            'name' => 'Cuti Tanpa Gaji',
            'default_quota_days' => 12,
            'deducts_annual' => false,
            'is_paid' => false,
            'requires_attachment' => false,
            'is_active' => true,
        ]);
        LeaveRequest::query()->create([
            'employee_id' => $emp->id,
            'leave_type_id' => $unpaidType->id,
            'start_date' => '2026-04-06', // Mon
            'end_date' => '2026-04-07',   // Tue
            'days_count' => 2,
            'reason' => 'Urusan pribadi',
            'status' => 'approved',
        ]);
        $cat = ReimbursementCategory::query()->create([
            'company_id' => $this->company->id,
            'code' => 'reimb-cut',
            'name' => 'Klaim',
            'requires_receipt' => false,
            'is_active' => true,
        ]);
        Reimbursement::query()->create([
            'employee_id' => $emp->id,
            'category_id' => $cat->id,
            'transaction_date' => '2026-05-05', // After 2026-04-30 cut-off -> must NOT be pulled!
            'merchant' => 'Future Claim',
            'amount' => 300000,
            'description' => 'Bulan depan',
            'status' => 'approved',
            'payout_method' => 'payroll',
        ]);

        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-04',
            'run_type' => 'regular',
            'label' => 'Gaji April Prorata',
            'cutoff_start_date' => '2026-04-01',
            'cutoff_end_date' => '2026-04-30',
            'pay_date' => '2026-04-25',
        ])->assertRedirect();

        $run = PayrollRun::query()->where('period_key', '2026-04')->firstOrFail();

        // Mid-month hire receives prorated salary (< 10jt) & bpjs_basis stays 10jt
        $newHireItem = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $newHire->id)->firstOrFail();
        $this->assertLessThan(10000000, $newHireItem->total_earnings);
        $this->assertGreaterThan(0, $newHireItem->total_earnings);
        $this->assertSame(10000000, $newHireItem->bpjs_basis);

        // Unpaid leave deducted & future reimbursement excluded
        $empItem = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $emp->id)->firstOrFail();
        $this->assertDatabaseHas('payroll_item_lines', [
            'payroll_item_id' => $empItem->id,
            'component_code' => 'unpaid_leave',
        ]);
        $this->assertDatabaseMissing('payroll_item_lines', [
            'payroll_item_id' => $empItem->id,
            'component_code' => 'reimburse',
        ]);

        // BPJS TK export reports bpjs_basis (10000000), not gross_taxable
        $csv = $this->actingAs($finance)->get(route('payroll.run.export-statutory', ['payrollRun' => $run->public_id, 'type' => 'bpjs_tk']));
        $csv->assertOk();
        $this->assertStringContainsString('10000000', $csv->streamedContent());
    }

    public function test_tax_methods_gross_up_and_nett(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-TM', 10000000);
        [, $guEmp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-GU', 10000000);
        [, $nettEmp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-NT', 10000000);

        $guEmp->update(['tax_method' => 'gross_up']);
        $nettEmp->update(['tax_method' => 'nett']);

        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-07',
            'run_type' => 'regular',
            'label' => 'Gaji Skema Pajak',
            'pay_date' => '2026-07-25',
        ])->assertRedirect();

        $run = PayrollRun::query()->where('period_key', '2026-07')->firstOrFail();
        $guItem = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $guEmp->id)->firstOrFail();
        $nettItem = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $nettEmp->id)->firstOrFail();

        // Gross-up adds Tunjangan PPh 21 equal to PPh 21 amount
        $this->assertSame('gross_up', $guItem->tax_method_snapshot);
        $this->assertGreaterThan(0, $guItem->pph21_allowance);
        $this->assertSame($guItem->pph21_amount, $guItem->pph21_allowance);

        // Nett puts PPh 21 as company benefit (not deducted from employee)
        $this->assertSame('nett', $nettItem->tax_method_snapshot);
        $this->assertGreaterThan(0, $nettItem->pph21_amount);
        $this->assertSame(
            $nettItem->bpjs_kes_employee + $nettItem->bpjs_jht_employee + $nettItem->bpjs_jp_employee,
            $nettItem->total_deductions,
        );
    }

    public function test_prevent_self_approval_branch_override_statutory_rate_correction_and_1721a1(): void
    {
        [$admin] = $this->makeEmpUser(Role::SUPER_ADMIN, 'ADM-ENT', 12000000);
        [$hr] = $this->makeEmpUser(Role::HR_ADMIN, 'HR-ENT', 10000000);
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-ENT', 9000000);

        // Enable prevent_self_approval
        $this->actingAs($admin)->put('/payroll/pengaturan', [
            'payday_day' => 25,
            'attendance_cutoff_day' => 20,
            'prorate_divisor' => 21,
            'late_penalty_mode' => 'per_minute',
            'rate_per_minute' => 2000,
            'flat_per_day' => 25000,
            'absent_deduction_mode' => 'prorate_daily',
            'absent_fixed_amount' => 0,
            'jkk_rate' => 0.0024,
            'overtime_hourly_divisor' => 173,
            'max_loan_ratio_pct' => 30,
            'default_bank_format' => 'generic',
            'payroll_approver_mode' => 'hr_or_director',
            'prevent_self_approval' => true,
        ])->assertRedirect();

        // Create branch override for JKT
        $this->actingAs($admin)->put('/payroll/pengaturan', [
            'branch_id' => $this->jkt->id,
            'payday_day' => 28,
            'attendance_cutoff_day' => 25,
            'prorate_divisor' => 22,
            'late_penalty_mode' => 'none',
            'rate_per_minute' => 0,
            'flat_per_day' => 0,
            'absent_deduction_mode' => 'none',
            'absent_fixed_amount' => 0,
            'jkk_rate' => 0.0054,
            'overtime_hourly_divisor' => 173,
            'max_loan_ratio_pct' => 30,
            'default_bank_format' => 'generic',
            'payroll_approver_mode' => 'hr_or_director',
        ])->assertRedirect();
        $branchSetting = PayrollSetting::query()->where('branch_id', $this->jkt->id)->firstOrFail();
        $this->assertSame(28, $branchSetting->payday_day);

        // Super Admin can edit statutory rate wage_cap
        $kesRate = StatutoryRate::query()->where('rate_type', 'bpjs_kes_cap')->firstOrFail();
        $this->actingAs($admin)->put("/payroll/tarif/{$kesRate->id}", [
            'effective_from' => $kesRate->effective_from->toDateString(),
            'reference_doc' => 'Perpres Uji 2026',
            'wage_cap' => 12500000,
        ])->assertRedirect();
        $this->assertSame(12500000, $kesRate->refresh()->payload['wage_cap']);

        // Off-cycle correction run created by admin
        $this->actingAs($admin)->post('/payroll/run', [
            'period_key' => '2026-10',
            'run_type' => 'correction',
            'label' => 'Koreksi Okt 2026',
            'pay_date' => '2026-10-30',
        ])->assertRedirect();

        $corrRun = PayrollRun::query()->where('run_type', 'correction')->firstOrFail();
        $this->actingAs($admin)->post("/payroll/run/{$corrRun->public_id}/ajukan-review")->assertRedirect();

        // Self-approval blocked!
        $this->actingAs($admin)->post("/payroll/run/{$corrRun->public_id}/finalisasi")->assertForbidden();

        // Different approver (HR Head) succeeds!
        $this->actingAs($hr)->post("/payroll/run/{$corrRun->public_id}/finalisasi")->assertRedirect();
        $this->assertSame('finalized', $corrRun->refresh()->status);

        // Mark paid with email notification
        Mail::fake();
        $this->actingAs($admin)->post("/payroll/run/{$corrRun->public_id}/bayar", [
            'send_emails' => true,
        ])->assertRedirect();
        Mail::assertQueued(PayslipReleasedMail::class);

        // Employee can open their own 1721-A1 page
        $this->actingAs($empUser)->get('/payroll/bupot-1721a1/2026')->assertOk();
        $this->actingAs($empUser)->get("/payroll/bupot-1721a1/2026?employee={$admin->employee->public_id}")->assertForbidden();

        // Reset branch override
        $this->actingAs($admin)->delete("/payroll/pengaturan/{$branchSetting->id}")->assertRedirect();
        $this->assertDatabaseMissing('payroll_settings', ['id' => $branchSetting->id]);
    }

    public function test_bulk_bonus_fixed_and_percentage_recalculates_tax(): void
    {
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-BB', 10000000);
        [, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-BB', 6000000, 2000000);

        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-12',
            'run_type' => 'bonus',
            'label' => 'Bonus Akhir Tahun',
            'pay_date' => '2026-12-20',
        ])->assertRedirect();

        $run = PayrollRun::query()->where('run_type', 'bonus')->firstOrFail();

        // Initially Rp 0
        $empItem = PayrollItem::query()->where('payroll_run_id', $run->id)->where('employee_id', $emp->id)->firstOrFail();
        $this->assertSame(0, $empItem->total_earnings);

        // Apply fixed bulk bonus Rp 2.000.000
        $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/bonus-massal", [
            'mode' => 'fixed',
            'amount' => 2000000,
            'label' => 'Bonus Tahap 1',
            'is_taxable' => true,
            'replace_existing' => true,
        ])->assertRedirect();

        $empItem->refresh();
        $this->assertSame(2000000, $empItem->total_earnings);

        // Re-apply as 50% of fixed wage (6jt + 2jt = 8jt -> 4jt) replacing previous
        $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/bonus-massal", [
            'mode' => 'pct_fixed_wage',
            'percentage' => 50,
            'label' => 'Bonus 50% Upah Tetap',
            'is_taxable' => true,
            'replace_existing' => true,
        ])->assertRedirect();

        $empItem->refresh();
        $this->assertSame(4000000, $empItem->total_earnings);
        $this->assertSame(1, $empItem->lines()->where('component_code', 'bonus')->count());

        // Non-bonus regular run rejects bulk bonus
        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2026-11',
            'run_type' => 'regular',
            'label' => 'Gaji Nov',
            'pay_date' => '2026-11-25',
        ])->assertRedirect();
        $regRun = PayrollRun::query()->where('period_key', '2026-11')->where('run_type', 'regular')->firstOrFail();
        $this->actingAs($finance)->post("/payroll/run/{$regRun->public_id}/bonus-massal", [
            'mode' => 'fixed',
            'amount' => 1000000,
            'label' => 'Harus gagal',
        ])->assertSessionHasErrors('run_type');
    }

    public function test_multiple_correction_runs_dynamic_bpjs_label_brackets_and_mobile_1721a1_api(): void
    {
        [$admin] = $this->makeEmpUser(Role::SUPER_ADMIN, 'ADM-M5', 10000000);
        [$empUser] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-M5', 8000000);

        // Multiple correction runs in the SAME period are allowed
        $this->actingAs($admin)->post('/payroll/run', [
            'period_key' => '2026-08',
            'run_type' => 'correction',
            'label' => 'Koreksi #1',
            'pay_date' => '2026-08-28',
        ])->assertRedirect();
        $this->actingAs($admin)->post('/payroll/run', [
            'period_key' => '2026-08',
            'run_type' => 'correction',
            'label' => 'Koreksi #2',
            'pay_date' => '2026-08-30',
        ])->assertRedirect();
        $this->assertSame(
            2,
            PayrollRun::query()->where('period_key', '2026-08')->where('run_type', 'correction')->count(),
        );

        // Dynamic BPJS percentage label reflects edited StatutoryRate
        $kesRate = StatutoryRate::query()->where('rate_type', 'bpjs_kes_cap')->firstOrFail();
        $this->actingAs($admin)->put("/payroll/tarif/{$kesRate->id}", [
            'effective_from' => $kesRate->effective_from->toDateString(),
            'reference_doc' => 'Uji label dinamis',
            'wage_cap' => 12000000,
            'company_rate' => 0.045,
            'employee_rate' => 0.015,
        ])->assertRedirect();

        $this->actingAs($admin)->post('/payroll/run', [
            'period_key' => '2026-09',
            'run_type' => 'regular',
            'label' => 'Gaji Sep Dinamis',
            'pay_date' => '2026-09-25',
        ])->assertRedirect();
        $sepRun = PayrollRun::query()->where('period_key', '2026-09')->where('run_type', 'regular')->firstOrFail();
        $this->assertDatabaseHas('payroll_item_lines', [
            'label' => 'BPJS Kesehatan (Perusahaan 4,5%)',
        ]);
        $this->assertDatabaseHas('payroll_item_lines', [
            'label' => 'BPJS Kesehatan (Karyawan 1,5%)',
        ]);

        // Super Admin can update TER brackets via validated JSON
        $terA = StatutoryRate::query()->where('rate_type', 'pph21_ter_a')->firstOrFail();
        $this->actingAs($admin)->put("/payroll/tarif/{$terA->id}", [
            'effective_from' => $terA->effective_from->toDateString(),
            'reference_doc' => 'TER Uji',
            'brackets_json' => json_encode([
                ['max' => 5400000, 'rate' => 0],
                ['max' => null, 'rate' => 0.05],
            ]),
        ])->assertRedirect();
        $this->assertCount(2, $terA->refresh()->payload['brackets']);

        // Payroll page exposes auto_lines on selectedRunItems
        $this->actingAs($admin)
            ->get("/payroll?tab=proses&run={$sepRun->public_id}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page->has('selectedRunItems.0.auto_lines'));

        // Mobile API v1 exposes owner-only 1721-A1 endpoint
        Sanctum::actingAs($empUser);
        $this->getJson('/api/v1/bupot-1721a1/2026')
            ->assertOk()
            ->assertJsonPath('bupot.year', 2026)
            ->assertJsonPath('employee.nip', 'EMP-M5');
    }

    public function test_payroll_audit_hardening_validation_lazy_tabs_status_filter_and_early_payoff_guard(): void
    {
        [$admin] = $this->makeEmpUser(Role::SUPER_ADMIN, 'ADM-AUD', 15000000);
        [$finance] = $this->makeEmpUser(Role::PAYROLL_FINANCE, 'FIN-AUD', 10000000);
        [$empUser, $emp] = $this->makeEmpUser(Role::EMPLOYEE, 'EMP-AUD', 8000000);

        // 1. Strict YYYY-MM rejects month 13 and 00
        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2027-13',
            'run_type' => 'regular',
            'label' => 'Invalid Run',
            'pay_date' => '2027-12-25',
        ])->assertSessionHasErrors('period_key');

        $this->actingAs($empUser)->post('/payroll/kasbon', [
            'loan_type' => 'kasbon',
            'principal_amount' => 1000000,
            'tenor_months' => 2,
            'start_period' => '2027-00',
            'reason' => 'Test bulan tidak valid',
        ])->assertSessionHasErrors('start_period');

        // 2. Valid loan submission sends notification to finance/admin & reject supports optional reason
        $this->actingAs($empUser)->post('/payroll/kasbon', [
            'loan_type' => 'kasbon',
            'principal_amount' => 1000000,
            'tenor_months' => 2,
            'start_period' => '2027-01',
            'reason' => 'Kebutuhan medis',
        ])->assertRedirect();

        $loan = EmployeeLoan::query()->where('employee_id', $emp->id)->firstOrFail();
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $finance->id,
            'entity_type' => 'EmployeeLoan',
            'entity_id' => $loan->id,
        ]);

        // 3. Approve, finalize run with installment, mark paid, early payoff, then reopen must NOT resurrect paid_off loan
        $this->actingAs($finance)->post("/payroll/kasbon/{$loan->id}/setujui")->assertRedirect();
        $this->actingAs($finance)->post('/payroll/run', [
            'period_key' => '2027-01',
            'run_type' => 'regular',
            'label' => 'Gaji Jan 2027',
            'pay_date' => '2027-01-25',
        ])->assertRedirect();
        $run = PayrollRun::query()->where('period_key', '2027-01')->firstOrFail();

        // Draft statutory CSV export signals draft status
        $draftCsv = $this->actingAs($finance)->get(route('payroll.run.export-statutory', ['payrollRun' => $run->public_id, 'type' => 'coretax']));
        $draftCsv->assertOk();
        $draftCsv->assertHeader('X-Payroll-Status', 'draft');
        $this->assertStringContainsString('draft-coretax-ebupot21-2027-01.csv', (string) $draftCsv->headers->get('Content-Disposition'));

        // Lazy tab loading on slip keeps finance collections empty while keeping accurate badge counts
        $this->actingAs($admin)->get('/payroll?tab=slip')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('runs', [])
                ->where('allLoans', [])
                ->where('setting', null)
                ->where('statutorySummary', [])
            );

        // Draft run is excluded when report status=finalized_paid
        $this->actingAs($finance)->get('/payroll?tab=laporan&year=2027&status=finalized_paid')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('report.filters.status', 'finalized_paid')
                ->where('report.summary.slips_count', 0)
            );

        // Submit -> finalize -> pay -> early payoff -> reopen
        $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/ajukan-review")->assertRedirect();
        $this->actingAs($admin)->post("/payroll/run/{$run->public_id}/finalisasi")->assertRedirect();
        $this->actingAs($finance)->post("/payroll/run/{$run->public_id}/bayar", [
            'payment_reference' => 'TRX-2027-01',
            'payment_notes' => 'Transfer batch',
            'send_emails' => false,
        ])->assertRedirect();

        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $finance->id,
            'title' => 'Payroll Disetujui & Dikunci',
            'entity_id' => $run->id,
        ]);

        $this->actingAs($finance)->post("/payroll/kasbon/{$loan->id}/lunas-dini", [
            'note' => 'Dibayar tunai ke kas',
        ])->assertRedirect();
        $this->assertSame('paid_off', $loan->fresh()->status);
        $this->assertSame(0, $loan->fresh()->remaining_amount);

        $this->actingAs($admin)->post("/payroll/run/{$run->public_id}/buka-kembali", [
            'reason' => 'Koreksi absensi tambahan',
        ])->assertRedirect();

        // Loan stays paid_off with remaining 0, and payment metadata cleared on reopened run
        $this->assertSame('paid_off', $loan->fresh()->status);
        $this->assertSame(0, $loan->fresh()->remaining_amount);
        $this->assertNull($run->fresh()->payment_reference);
        $this->assertNull($run->fresh()->payment_notes);
        $this->assertDatabaseHas('user_notifications', [
            'user_id' => $finance->id,
            'title' => 'Payroll Dibuka Kembali ke Draft',
            'entity_id' => $run->id,
        ]);

        // Reject loan with optional reason records reason in audit log and notification
        $this->actingAs($empUser)->post('/payroll/kasbon', [
            'loan_type' => 'kasbon',
            'principal_amount' => 500000,
            'tenor_months' => 1,
            'start_period' => '2027-02',
            'reason' => 'Kebutuhan tambahan',
        ])->assertRedirect();
        $loan2 = EmployeeLoan::query()->where('employee_id', $emp->id)->where('status', 'pending')->latest('id')->firstOrFail();
        $this->actingAs($finance)->post("/payroll/kasbon/{$loan2->id}/tolak", [
            'reason' => 'Melebihi batas bulanan',
        ])->assertRedirect();
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'loan.rejected',
            'entity_id' => $loan2->id,
            'reason' => 'Melebihi batas bulanan',
        ]);

        // BuPot for a year strictly before employee join_date reports 0 worked months and 0 max biaya jabatan
        $emp->update(['join_date' => '2027-06-01']);
        $this->actingAs($empUser)->get('/payroll/bupot-1721a1/2026')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('bupot.worked_months', 0)
                ->where('bupot.max_biaya_jabatan', 0)
            );
    }
}
