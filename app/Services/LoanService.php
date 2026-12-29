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
}
