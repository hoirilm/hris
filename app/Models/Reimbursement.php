<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property string $public_id
 * @property int $employee_id
 * @property int $category_id
 * @property Carbon $transaction_date
 * @property string $merchant
 * @property int $amount
 * @property int|null $approved_amount
 * @property string $description
 * @property int|null $receipt_id
 * @property string $status
 * @property string $payout_method
 * @property int|null $manager_approver_id
 * @property int|null $finance_approver_id
 * @property string|null $decision_note
 * @property Carbon|null $paid_at
 * @property string|null $payment_reference
 * @property string|null $payment_note
 * @property int|null $payment_proof_id
 * @property int|null $paid_by_id
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'public_id', 'employee_id', 'category_id', 'transaction_date',
    'merchant', 'amount', 'approved_amount', 'description', 'receipt_id',
    'status', 'payout_method', 'manager_approver_id',
    'finance_approver_id', 'decision_note', 'paid_at',
    'payment_reference', 'payment_note', 'payment_proof_id', 'paid_by_id',
])]
class Reimbursement extends Model
{
    protected $dateFormat = 'Y-m-d H:i:sP';

    protected function casts(): array
    {
        return [
            'transaction_date' => 'date',
            'amount' => 'integer',
            'approved_amount' => 'integer',
            'paid_at' => 'datetime',
        ];
    }

    public function effectiveAmount(): int
    {
        return $this->approved_amount ?? $this->amount;
    }

    protected static function booted(): void
    {
        static::creating(function (Reimbursement $claim): void {
            if (empty($claim->public_id)) {
                $claim->public_id = (string) Str::uuid();
            }
        });
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /** @return BelongsTo<Employee, $this> */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    /** @return BelongsTo<ReimbursementCategory, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(ReimbursementCategory::class, 'category_id');
    }

    /** @return BelongsTo<Attachment, $this> */
    public function receipt(): BelongsTo
    {
        return $this->belongsTo(Attachment::class, 'receipt_id');
    }

    /** @return BelongsTo<User, $this> */
    public function managerApprover(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_approver_id');
    }

    /** @return BelongsTo<User, $this> */
    public function financeApprover(): BelongsTo
    {
        return $this->belongsTo(User::class, 'finance_approver_id');
    }

    /** @return BelongsTo<Attachment, $this> */
    public function paymentProof(): BelongsTo
    {
        return $this->belongsTo(Attachment::class, 'payment_proof_id');
    }

    /** @return BelongsTo<User, $this> */
    public function paidBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'paid_by_id');
    }
}
