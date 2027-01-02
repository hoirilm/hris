<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\EmployeeLoan;
use App\Models\PayrollItem;
use App\Models\User;
use App\Services\AppNotifier;
use App\Services\LoanService;
use App\Services\PayrollCalculatorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PayrollController extends Controller
{
    public function __construct(
        private readonly LoanService $loanService,
        private readonly PayrollCalculatorService $calculator,
    ) {}

    public function payslips(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $items = PayrollItem::query()
            ->with(['payrollRun:id,public_id,period_key,run_type,label,pay_date,status,is_tax_reconcile'])
            ->where('employee_id', $employee->id)
            ->whereHas('payrollRun', fn ($q) => $q->whereIn('status', ['finalized', 'paid']))
            ->orderByDesc('id')
            ->limit(24)
            ->get()
            ->map(fn (PayrollItem $item) => [
                'public_id' => $item->public_id,
                'period_key' => $item->payrollRun?->period_key,
                'run_type' => $item->payrollRun?->run_type,
                'label' => $item->payrollRun?->label,
                'pay_date' => $item->payrollRun?->pay_date?->toDateString(),
                'status' => $item->payrollRun?->status,
                'total_earnings' => $item->total_earnings,
                'total_deductions' => $item->total_deductions,
                'take_home_pay' => $item->take_home_pay,
            ])
            ->values();

        return response()->json(['payslips' => $items]);
    }

    public function showPayslip(Request $request, PayrollItem $payrollItem): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->first();
        $payrollItem->load(['payrollRun', 'lines']);

        // Strictly owner-only on ESS endpoint (even if user knows another UUID)
        abort_unless($employee !== null && (int) $payrollItem->employee_id === (int) $employee->id, 403, 'Anda hanya dapat mengakses slip gaji Anda sendiri.');
        abort_unless(in_array($payrollItem->payrollRun?->status, ['finalized', 'paid'], true), 403, 'Slip gaji belum difinalisasi.');

        return response()->json([
            'payslip' => [
                'public_id' => $payrollItem->public_id,
                'period_key' => $payrollItem->payrollRun?->period_key,
                'run_type' => $payrollItem->payrollRun?->run_type,
                'label' => $payrollItem->payrollRun?->label,
                'pay_date' => $payrollItem->payrollRun?->pay_date?->toDateString(),
                'status' => $payrollItem->payrollRun?->status,
                'is_tax_reconcile' => (bool) $payrollItem->payrollRun?->is_tax_reconcile,
                'ptkp_snapshot' => $payrollItem->ptkp_snapshot,
                'ter_category' => $payrollItem->ter_category,
                'ter_rate' => $payrollItem->ter_rate,
                'present_days' => $payrollItem->present_days,
                'late_days' => $payrollItem->late_days,
                'late_minutes' => $payrollItem->late_minutes,
                'absent_days' => $payrollItem->absent_days,
                'total_earnings' => $payrollItem->total_earnings,
                'gross_taxable' => $payrollItem->gross_taxable,
                'total_deductions' => $payrollItem->total_deductions,
                'take_home_pay' => $payrollItem->take_home_pay,
                'lines' => $payrollItem->lines->map(fn ($l) => [
                    'line_type' => $l->line_type,
                    'component_code' => $l->component_code,
                    'label' => $l->label,
                    'amount' => $l->amount,
                ])->values(),
            ],
        ]);
    }

    public function loans(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $loans = EmployeeLoan::query()
            ->with(['installments', 'approver:id,name'])
            ->where('employee_id', $employee->id)
            ->orderByDesc('id')
            ->get()
            ->map(fn (EmployeeLoan $l) => [
                'id' => $l->id,
                'loan_type' => $l->loan_type,
                'principal_amount' => $l->principal_amount,
                'tenor_months' => $l->tenor_months,
                'installment_amount' => $l->installment_amount,
                'remaining_amount' => $l->remaining_amount,
                'start_period' => $l->start_period,
                'reason' => $l->reason,
                'status' => $l->status,
                'approver_name' => $l->approver?->name,
                'approved_at' => $l->approved_at?->toISOString(),
                'installments' => $l->installments->map(fn ($i) => [
                    'sequence_no' => $i->sequence_no,
                    'period_key' => $i->period_key,
                    'amount' => $i->amount,
                    'status' => $i->status,
                ])->values(),
            ])
            ->values();

        return response()->json(['loans' => $loans]);
    }

    public function storeLoan(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $data = $request->validate([
            'loan_type' => ['required', Rule::in(['kasbon', 'loan'])],
            'principal_amount' => ['required', 'integer', 'min:50000', 'max:200000000'],
            'tenor_months' => ['required', 'integer', 'min:1', 'max:36'],
            'start_period' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'reason' => ['required', 'string', 'max:400'],
        ]);

        $loan = $this->loanService->request($employee, $data, $user);

        $financeIds = User::query()
            ->where('is_active', true)
            ->where('id', '!=', (int) $user->id)
            ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['payroll_finance', 'super_admin']))
            ->pluck('id')
            ->all();

        foreach ($financeIds as $uid) {
            AppNotifier::notifyUser(
                (int) $uid,
                'approval',
                'Pengajuan Kasbon Baru',
                "{$employee->full_name} mengajukan {$data['loan_type']} sebesar Rp".number_format((int) $data['principal_amount'], 0, ',', '.').'.',
                '/payroll?tab=kelola_kasbon',
                'EmployeeLoan',
                (int) $loan->id,
            );
        }

        return response()->json([
            'message' => 'Pengajuan kasbon berhasil dikirim.',
            'data' => [
                'id' => $loan->id,
                'principal_amount' => $loan->principal_amount,
                'installment_amount' => $loan->installment_amount,
                'status' => $loan->status,
            ],
        ], 201);
    }

    public function cancelLoan(Request $request, EmployeeLoan $loan): JsonResponse
    {
        $updated = $this->loanService->cancel($loan, $request->user());

        return response()->json([
            'message' => 'Pengajuan kasbon dibatalkan.',
            'status' => $updated->status,
        ]);
    }

    public function bupot1721A1(Request $request, int $year): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with(['branch', 'department', 'jobPosition'])->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        abort_if($year < 2020 || $year > 2100, 404);

        $company = Company::query()->first(['name', 'legal_name', 'npwp', 'address']);
        $bupot = $this->calculator->buildBupot1721A1($employee, $year);

        return response()->json([
            'company' => $company,
            'employee' => [
                'public_id' => $employee->public_id,
                'nip' => $employee->nip,
                'full_name' => $employee->full_name,
                'npwp_masked' => $employee->npwp_encrypted ? '•••'.substr($employee->npwp_encrypted, -4) : null,
                'nik_masked' => $employee->nik_encrypted ? '•••'.substr($employee->nik_encrypted, -4) : null,
                'branch' => $employee->branch?->name,
                'department' => $employee->department?->name,
                'job_position' => $employee->jobPosition?->name,
                'tax_method' => $employee->tax_method ?? 'gross',
            ],
            'bupot' => $bupot,
        ]);
    }
}
