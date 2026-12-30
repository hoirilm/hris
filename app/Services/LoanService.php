<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\EmployeeLoan;
use App\Models\LoanInstallment;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LoanService
{
    /**
     * @param  array{loan_type: string, principal_amount: int, tenor_months: int, start_period: string, reason: string}  $data
     */
    public function request(Employee $employee, array $data, User $actor): EmployeeLoan
    {
        $principal = (int) $data['principal_amount'];
        $tenor = (int) $data['tenor_months'];
        $installment = (int) ceil($principal / $tenor);

        return DB::transaction(function () use ($employee, $data, $principal, $tenor, $installment, $actor): EmployeeLoan {
            $loan = EmployeeLoan::query()->create([
                'employee_id' => $employee->id,
                'loan_type' => $data['loan_type'],
                'principal_amount' => $principal,
                'tenor_months' => $tenor,
                'installment_amount' => $installment,
                'remaining_amount' => $principal,
                'start_period' => $data['start_period'],
                'reason' => $data['reason'],
                'status' => 'pending',
            ]);

            AuditLogger::record('loan.requested', $loan, null, [
                'loan_type' => $data['loan_type'],
                'principal_amount' => $principal,
                'tenor_months' => $tenor,
                'start_period' => $data['start_period'],
            ], null, $actor);

            return $loan;
        });
    }

    public function approve(EmployeeLoan $loan, User $actor): EmployeeLoan
    {
        abort_unless($actor->canViewCompensation(), 403, 'Hanya Finance/Super Admin yang dapat menyetujui kasbon.');

        if ($loan->status !== 'pending') {
            throw ValidationException::withMessages(['status' => 'Hanya pengajuan pending yang dapat disetujui.']);
        }

        return DB::transaction(function () use ($loan, $actor): EmployeeLoan {
            /** @var EmployeeLoan $locked */
            $locked = EmployeeLoan::query()->lockForUpdate()->findOrFail($loan->id);

            $locked->update([
                'status' => 'active',
                'approved_by' => $actor->id,
                'approved_at' => now(),
            ]);

            // Build monthly installment schedule; final installment absorbs rounding remainder
            $start = Carbon::createFromFormat('Y-m-d', $locked->start_period.'-01')->startOfMonth();
            $remaining = $locked->principal_amount;

            for ($seq = 1; $seq <= $locked->tenor_months; $seq++) {
                $amount = $seq === $locked->tenor_months
                    ? $remaining
                    : min($locked->installment_amount, $remaining);
                $remaining -= $amount;

                if ($amount <= 0) {
                    break;
                }

                LoanInstallment::query()->create([
                    'loan_id' => $locked->id,
                    'sequence_no' => $seq,
                    'period_key' => $start->copy()->addMonths($seq - 1)->format('Y-m'),
                    'amount' => $amount,
                    'status' => 'scheduled',
                ]);
            }

            AuditLogger::record('loan.approved', $locked, ['status' => 'pending'], [
                'status' => 'active',
                'principal_amount' => $locked->principal_amount,
                'tenor_months' => $locked->tenor_months,
            ], null, $actor);

            return $locked->refresh();
        });
    }

    public function reject(EmployeeLoan $loan, User $actor): EmployeeLoan
    {
        abort_unless($actor->canViewCompensation(), 403);

        if ($loan->status !== 'pending') {
            throw ValidationException::withMessages(['status' => 'Hanya pengajuan pending yang dapat ditolak.']);
        }

        $loan->update(['status' => 'rejected', 'approved_by' => $actor->id, 'approved_at' => now()]);
        AuditLogger::record('loan.rejected', $loan, ['status' => 'pending'], ['status' => 'rejected'], null, $actor);

        return $loan->refresh();
    }

    public function cancel(EmployeeLoan $loan, User $actor): EmployeeLoan
    {
        $ownerUserId = $loan->employee()->value('user_id');
        abort_unless((int) $ownerUserId === (int) $actor->id || $actor->hasRole('super_admin'), 403);

        if ($loan->status !== 'pending') {
            throw ValidationException::withMessages(['cancel' => 'Hanya pengajuan pending yang dapat dibatalkan.']);
        }

        $loan->update(['status' => 'cancelled']);
        AuditLogger::record('loan.cancelled', $loan, ['status' => 'pending'], ['status' => 'cancelled'], null, $actor);

        return $loan->refresh();
    }

    /**
     * Skip a scheduled monthly installment and append a replacement installment
     * after the last period so the employee's remaining balance stays accurate.
     */
    public function skipInstallment(LoanInstallment $installment, User $actor, string $reason): LoanInstallment
    {
        abort_unless($actor->canViewCompensation(), 403, 'Hanya Finance/Super Admin yang dapat menunda cicilan kasbon.');

        if ($installment->status !== 'scheduled') {
            throw ValidationException::withMessages(['status' => 'Hanya cicilan berstatus Terjadwal yang dapat ditunda.']);
        }

        return DB::transaction(function () use ($installment, $actor, $reason): LoanInstallment {
            /** @var LoanInstallment $locked */
            $locked = LoanInstallment::query()->lockForUpdate()->findOrFail($installment->id);
            /** @var EmployeeLoan $loan */
            $loan = EmployeeLoan::query()->lockForUpdate()->findOrFail($locked->loan_id);

            $locked->update(['status' => 'skipped']);

            /** @var LoanInstallment|null $lastInst */
            $lastInst = LoanInstallment::query()
                ->where('loan_id', $loan->id)
                ->orderByDesc('sequence_no')
                ->first();
            $nextSeq = ($lastInst?->sequence_no ?? 0) + 1;
            $nextPeriod = Carbon::createFromFormat('Y-m-d', ($lastInst?->period_key ?? $locked->period_key).'-01')
                ->startOfMonth()
                ->addMonth()
                ->format('Y-m');

            LoanInstallment::query()->create([
                'loan_id' => $loan->id,
                'sequence_no' => $nextSeq,
                'period_key' => $nextPeriod,
                'amount' => $locked->amount,
                'status' => 'scheduled',
            ]);

            AuditLogger::record('loan.installment_skipped', $locked, ['status' => 'scheduled'], [
                'status' => 'skipped',
                'loan_id' => $loan->id,
                'period_key' => $locked->period_key,
                'rescheduled_to' => $nextPeriod,
                'amount' => $locked->amount,
            ], $reason, $actor);

            return $locked->refresh();
        });
    }

    /**
     * Mark an active loan as paid off early (outside payroll) and close all remaining scheduled installments.
     */
    public function earlyPayoff(EmployeeLoan $loan, User $actor, string $note): EmployeeLoan
    {
        abort_unless($actor->canViewCompensation(), 403, 'Hanya Finance/Super Admin yang dapat mencatat pelunasan dini kasbon.');

        if ($loan->status !== 'active') {
            throw ValidationException::withMessages(['status' => 'Hanya kasbon berstatus Aktif yang dapat dilunasi lebih awal.']);
        }

        return DB::transaction(function () use ($loan, $actor, $note): EmployeeLoan {
            /** @var EmployeeLoan $locked */
            $locked = EmployeeLoan::query()->lockForUpdate()->findOrFail($loan->id);
            $prevRemaining = $locked->remaining_amount;

            $locked->installments()
                ->whereIn('status', ['scheduled', 'deducted'])
                ->update(['status' => 'paid', 'paid_at' => now()]);

            $locked->update([
                'remaining_amount' => 0,
                'status' => 'paid_off',
            ]);

            AuditLogger::record('loan.early_payoff', $locked, [
                'status' => 'active',
                'remaining_amount' => $prevRemaining,
            ], [
                'status' => 'paid_off',
                'remaining_amount' => 0,
            ], $note, $actor);

            return $locked->refresh();
        });
    }
}
