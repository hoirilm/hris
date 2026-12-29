<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $employee_id
 * @property string $loan_type
 * @property int $principal_amount
 * @property int $tenor_months
 * @property int $installment_amount
 * @property int $remaining_amount
 * @property string $start_period
 * @property string $reason
 * @property string $status
 * @property int|null $approved_by
 * @property Carbon|null $approved_at
 */
#[Fillable([
    'employee_id', 'loan_type', 'principal_amount', 'tenor_months',
    'installment_amount', 'remaining_amount', 'start_period',
    'reason', 'status', 'approved_by', 'approved_at',
])]
class EmployeeLoan extends Model
{
    protected $dateFormat = 'Y-m-d H:i:sP';

    protected function casts(): array
    {
        return [
            'principal_amount' => 'integer',
            'tenor_months' => 'integer',
            'installment_amount' => 'integer',
            'remaining_amount' => 'integer',
            'approved_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Employee, $this> */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    /** @return BelongsTo<User, $this> */
    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    /** @return HasMany<LoanInstallment, $this> */
    public function installments(): HasMany
    {
        return $this->hasMany(LoanInstallment::class, 'loan_id')->orderBy('sequence_no');
    }
}
