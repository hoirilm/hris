<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\PayrollItemLine;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReimbursementService
{
    public function __construct(private readonly AttendanceService $attendanceService) {}

    /**
     * @return array{monthly_used: int, monthly_limit: int|null, annual_used: int, annual_limit: int|null}
     */
    public function usageSummary(Employee $employee, ReimbursementCategory $category, string $dateStr): array
    {
        $dt = Carbon::parse($dateStr);
        $activeStatuses = ['pending_manager', 'pending_finance', 'approved', 'paid'];

        $monthlyUsed = (int) Reimbursement::query()
            ->where('employee_id', $employee->id)
            ->where('category_id', $category->id)
            ->whereIn('status', $activeStatuses)
            ->whereYear('transaction_date', $dt->year)
            ->whereMonth('transaction_date', $dt->month)
            ->sum(DB::raw('COALESCE(approved_amount, amount)'));

        $annualUsed = (int) Reimbursement::query()
            ->where('employee_id', $employee->id)
            ->where('category_id', $category->id)
            ->whereIn('status', $activeStatuses)
            ->whereYear('transaction_date', $dt->year)
            ->sum(DB::raw('COALESCE(approved_amount, amount)'));

        return [
            'monthly_used' => $monthlyUsed,
            'monthly_limit' => $category->monthly_limit,
            'annual_used' => $annualUsed,
            'annual_limit' => $category->annual_limit,
        ];
    }

    /**
     * Batch-compute monthly & annual usage for all given categories in a single SQL query.
     *
     * @param  Collection<int, ReimbursementCategory>  $categories
     * @return array<int, array{monthly_used: int, monthly_limit: int|null, annual_used: int, annual_limit: int|null}>
     */
    public function usageSummariesForCategories(Employee $employee, Collection $categories, string $dateStr): array
    {
        if ($categories->isEmpty()) {
            return [];
        }

        $dt = Carbon::parse($dateStr);
        $yearStart = $dt->copy()->startOfYear()->toDateString();
        $yearEnd = $dt->copy()->endOfYear()->toDateString();
        $monthStart = $dt->copy()->startOfMonth()->toDateString();
        $monthEnd = $dt->copy()->endOfMonth()->toDateString();
        $activeStatuses = ['pending_manager', 'pending_finance', 'approved', 'paid'];

        $rows = Reimbursement::query()
            ->where('employee_id', $employee->id)
            ->whereIn('category_id', $categories->pluck('id')->all())
            ->whereIn('status', $activeStatuses)
            ->whereBetween('transaction_date', [$yearStart, $yearEnd])
            ->selectRaw(
                'category_id, '
                .'SUM(COALESCE(approved_amount, amount)) as annual_used, '
                .'SUM(CASE WHEN transaction_date BETWEEN ? AND ? THEN COALESCE(approved_amount, amount) ELSE 0 END) as monthly_used',
                [$monthStart, $monthEnd],
            )
            ->groupBy('category_id')
            ->get()
            ->keyBy('category_id');

        $result = [];
        foreach ($categories as $cat) {
            $row = $rows->get($cat->id);
            $result[(int) $cat->id] = [
                'monthly_used' => (int) ($row->monthly_used ?? 0),
                'monthly_limit' => $cat->monthly_limit,
                'annual_used' => (int) ($row->annual_used ?? 0),
                'annual_limit' => $cat->annual_limit,
            ];
        }

        return $result;
    }

    /**
     * @param  array{category_id: int, transaction_date: string, merchant: string, amount: int, description: string, payout_method?: string}  $data
     */
    public function submit(Employee $employee, array $data, ?UploadedFile $receipt, User $actor): Reimbursement
    {
        /** @var ReimbursementCategory $category */
        $category = ReimbursementCategory::query()
            ->where('company_id', $employee->company_id)
            ->where('is_active', true)
            ->findOrFail($data['category_id']);

        if ($category->requires_receipt && $receipt === null) {
            throw ValidationException::withMessages([
                'receipt' => "Kategori \"{$category->name}\" wajib melampirkan bukti struk/nota.",
            ]);
        }

        $amount = (int) $data['amount'];
        $hasManagerUser = $employee->manager_id !== null
            && Employee::query()->whereKey($employee->manager_id)->whereNotNull('user_id')->exists();
        $initialStatus = $hasManagerUser ? 'pending_manager' : 'pending_finance';

        return DB::transaction(function () use ($employee, $category, $data, $amount, $receipt, $initialStatus, $actor): Reimbursement {
            // Serialize concurrent submissions per employee so monthly/annual caps cannot be bypassed
            Employee::query()->lockForUpdate()->findOrFail($employee->id);

            $usage = $this->usageSummary($employee, $category, $data['transaction_date']);

            if ($usage['monthly_limit'] !== null && ($usage['monthly_used'] + $amount) > $usage['monthly_limit']) {
                $sisa = max(0, $usage['monthly_limit'] - $usage['monthly_used']);
                throw ValidationException::withMessages([
                    'amount' => 'Melebihi plafon bulanan kategori ini. Sisa plafon bulan ini: Rp '.number_format($sisa, 0, ',', '.').'.',
                ]);
            }

            if ($usage['annual_limit'] !== null && ($usage['annual_used'] + $amount) > $usage['annual_limit']) {
                $sisa = max(0, $usage['annual_limit'] - $usage['annual_used']);
                throw ValidationException::withMessages([
                    'amount' => 'Melebihi plafon tahunan kategori ini. Sisa plafon tahun ini: Rp '.number_format($sisa, 0, ',', '.').'.',
                ]);
            }

            $receiptId = null;
            if ($receipt !== null) {
                $att = $this->attendanceService->storePrivateAttachment(
                    $receipt,
                    'reimbursements/'.$employee->public_id,
                    'receipt',
                    $actor,
                );
                $receiptId = $att->id;
            }

            $claim = Reimbursement::query()->create([
                'employee_id' => $employee->id,
                'category_id' => $category->id,
                'transaction_date' => $data['transaction_date'],
                'merchant' => $data['merchant'],
                'amount' => $amount,
                'description' => $data['description'],
                'receipt_id' => $receiptId,
                'status' => $initialStatus,
                'payout_method' => $data['payout_method'] ?? 'separate',
            ]);

            AuditLogger::record('reimbursement.submitted', $claim, null, [
                'category' => $category->code,
                'amount' => $amount,
                'merchant' => $data['merchant'],
                'status' => $initialStatus,
            ], null, $actor);

            return $claim;
        });
    }

    public function decide(
        Reimbursement $claim,
        User $actor,
        string $decision,
        ?string $note = null,
        ?string $payoutMethod = null,
        ?int $approvedAmount = null,
    ): Reimbursement {
        return DB::transaction(function () use ($claim, $actor, $decision, $note, $payoutMethod, $approvedAmount): Reimbursement {
            /** @var Reimbursement $locked */
            $locked = Reimbursement::query()->lockForUpdate()->findOrFail($claim->id);

            if (! in_array($locked->status, ['pending_manager', 'pending_finance'], true)) {
                throw ValidationException::withMessages([
                    'decision' => 'Klaim ini sudah tidak menunggu persetujuan.',
                ]);
            }

            /** @var Employee $employee */
            $employee = $locked->employee()->with('manager:id,user_id')->firstOrFail();
            $isDirectManager = $employee->manager !== null && (int) $employee->manager->user_id === (int) $actor->id;
            $isFinance = $actor->canManageReimbursements();

            if ($locked->status === 'pending_manager') {
                abort_unless($isDirectManager || $isFinance, 403, 'Anda tidak berwenang memproses klaim ini.');
            } else {
                abort_unless($isFinance, 403, 'Verifikasi & persetujuan akhir klaim hanya dapat dilakukan Finance/Super Admin.');
            }

            if ($employee->user_id !== null && (int) $employee->user_id === (int) $actor->id && ! $actor->hasRole('super_admin')) {
                abort(403, 'Anda tidak dapat menyetujui klaim reimbursement Anda sendiri.');
            }

            if ($decision === 'approve' && $approvedAmount !== null) {
                if ($approvedAmount < 1000 || $approvedAmount > $locked->amount) {
                    throw ValidationException::withMessages([
                        'approved_amount' => 'Nominal yang disetujui harus antara Rp 1.000 hingga nominal pengajuan (Rp '.number_format($locked->amount, 0, ',', '.').').',
                    ]);
                }
            }

            $oldStatus = $locked->status;

            if ($decision === 'reject') {
                $updates = [
                    'status' => 'rejected',
                    'decision_note' => $note,
                ];
                if ($locked->status === 'pending_manager') {
                    $updates['manager_approver_id'] = $actor->id;
                } else {
                    $updates['finance_approver_id'] = $actor->id;
                }
                $locked->update($updates);
                AuditLogger::record('reimbursement.rejected', $locked, ['status' => $oldStatus], ['status' => 'rejected', 'amount' => $locked->amount], $note, $actor);

                return $locked->refresh();
            }

            // Manager stage 1 approval -> forward to Finance
            if ($locked->status === 'pending_manager' && $isDirectManager && ! $isFinance) {
                $updates = [
                    'status' => 'pending_finance',
                    'manager_approver_id' => $actor->id,
                    'decision_note' => $note ?? $locked->decision_note,
                ];
                if ($approvedAmount !== null) {
                    $updates['approved_amount'] = $approvedAmount;
                }
                $locked->update($updates);
                AuditLogger::record('reimbursement.approved_manager', $locked, ['status' => $oldStatus], [
                    'status' => 'pending_finance',
                    'approved_amount' => $locked->approved_amount,
                ], $note, $actor);

                return $locked->refresh();
            }

            // Final approval by Finance / Super Admin
            $effectiveApproved = $approvedAmount ?? $locked->approved_amount ?? $locked->amount;
            $updates = [
                'status' => 'approved',
                'finance_approver_id' => $actor->id,
                'payout_method' => $payoutMethod ?? $locked->payout_method,
                'decision_note' => $note ?? $locked->decision_note,
                'approved_amount' => $effectiveApproved,
            ];
            if ($locked->manager_approver_id === null) {
                $updates['manager_approver_id'] = $actor->id;
            }
            $locked->update($updates);

            AuditLogger::record('reimbursement.approved', $locked, ['status' => $oldStatus], [
                'status' => 'approved',
                'requested_amount' => $locked->amount,
                'approved_amount' => $effectiveApproved,
                'payout_method' => $locked->payout_method,
            ], $note, $actor);

            return $locked->refresh();
        });
    }

    /**
     * Return the linked Payroll run label if this claim is already attached to any payroll item line.
     */
    public function linkedPayrollRunLabel(Reimbursement $claim): ?string
    {
        $line = PayrollItemLine::query()
            ->with('payrollItem.payrollRun:id,label,period_key,status')
            ->where('reimbursement_id', $claim->id)
            ->first();

        $run = $line?->payrollItem?->payrollRun;
        if ($run === null) {
            return null;
        }

        return "{$run->label} ({$run->period_key})";
    }

    /**
     * Batch-map claim IDs that are currently linked to any payroll run.
     *
     * @param  array<int, int>  $claimIds
     * @return array<int, string>
     */
    public function linkedPayrollRunLabelsByIds(array $claimIds): array
    {
        if (empty($claimIds)) {
            return [];
        }

        $lines = PayrollItemLine::query()
            ->with('payrollItem.payrollRun:id,label,period_key,status')
            ->whereIn('reimbursement_id', $claimIds)
            ->get();

        $map = [];
        foreach ($lines as $line) {
            $run = $line->payrollItem?->payrollRun;
            if ($run !== null && $line->reimbursement_id !== null) {
                $map[(int) $line->reimbursement_id] = "{$run->label} ({$run->period_key})";
            }
        }

        return $map;
    }

    public function markPaid(
        Reimbursement $claim,
        User $actor,
        ?string $payoutMethod = null,
        ?string $paidDate = null,
        ?string $paymentReference = null,
        ?string $paymentNote = null,
        ?UploadedFile $paymentProof = null,
    ): Reimbursement {
        abort_unless($actor->canManageReimbursements(), 403, 'Hanya Finance/Super Admin yang dapat menandai pencairan.');

        return DB::transaction(function () use ($claim, $actor, $payoutMethod, $paidDate, $paymentReference, $paymentNote, $paymentProof): Reimbursement {
            /** @var Reimbursement $locked */
            $locked = Reimbursement::query()->with('employee:id,public_id')->lockForUpdate()->findOrFail($claim->id);

            if ($locked->status !== 'approved') {
                throw ValidationException::withMessages([
                    'status' => 'Hanya klaim berstatus disetujui yang dapat ditandai dibayar.',
                ]);
            }

            $linkedRun = $this->linkedPayrollRunLabel($locked);
            $effectiveMethod = $payoutMethod ?? $locked->payout_method;

            if ($linkedRun !== null) {
                throw ValidationException::withMessages([
                    'status' => "Klaim ini sudah masuk ke payroll \"{$linkedRun}\" sehingga pencairannya mengikuti proses pembayaran payroll.",
                ]);
            }

            if ($effectiveMethod === 'payroll') {
                throw ValidationException::withMessages([
                    'status' => 'Klaim dengan metode "Digabung ke Slip Gaji" tidak dapat ditandai dibayar manual. Ubah metode ke Transfer Terpisah terlebih dahulu jika ingin dicairkan di luar payroll.',
                ]);
            }

            $paidAt = $paidDate !== null && trim($paidDate) !== ''
                ? Carbon::parse($paidDate, (string) config('hris.default_timezone', 'Asia/Jakarta'))->setTimeFrom(now((string) config('hris.default_timezone', 'Asia/Jakarta')))
                : now();

            $proofId = $locked->payment_proof_id;
            if ($paymentProof !== null && $locked->employee !== null) {
                $att = $this->attendanceService->storePrivateAttachment(
                    $paymentProof,
                    'reimbursements/'.$locked->employee->public_id.'/payments',
                    'payment_proof',
                    $actor,
                );
                $proofId = $att->id;
            }

            $locked->update([
                'status' => 'paid',
                'payout_method' => $effectiveMethod,
                'paid_at' => $paidAt,
                'payment_reference' => $paymentReference !== null && trim($paymentReference) !== '' ? trim($paymentReference) : null,
                'payment_note' => $paymentNote !== null && trim($paymentNote) !== '' ? trim($paymentNote) : null,
                'payment_proof_id' => $proofId,
                'paid_by_id' => $actor->id,
            ]);

            AuditLogger::record('reimbursement.paid', $locked, ['status' => 'approved'], [
                'status' => 'paid',
                'amount' => $locked->effectiveAmount(),
                'payout_method' => $locked->payout_method,
                'paid_at' => $paidAt->toDateString(),
                'payment_reference' => $locked->payment_reference,
            ], $paymentNote, $actor);

            return $locked->refresh();
        });
    }

    public function cancel(Reimbursement $claim, User $actor): Reimbursement
    {
        $ownerUserId = $claim->employee()->value('user_id');
        abort_unless((int) $ownerUserId === (int) $actor->id || $actor->hasRole('super_admin'), 403);

        return DB::transaction(function () use ($claim, $actor): Reimbursement {
            /** @var Reimbursement $locked */
            $locked = Reimbursement::query()->lockForUpdate()->findOrFail($claim->id);

            if (! in_array($locked->status, ['pending_manager', 'pending_finance'], true)) {
                throw ValidationException::withMessages([
                    'cancel' => 'Hanya klaim yang masih menunggu persetujuan yang dapat dibatalkan.',
                ]);
            }

            $oldStatus = $locked->status;
            $locked->update(['status' => 'cancelled']);
            AuditLogger::record('reimbursement.cancelled', $locked, ['status' => $oldStatus], ['status' => 'cancelled'], null, $actor);

            return $locked->refresh();
        });
    }
}
