<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property string $public_id
 * @property int $company_id
 * @property string $period_key
 * @property string $run_type
 * @property string $label
 * @property Carbon|null $cutoff_start_date
 * @property Carbon|null $cutoff_end_date
 * @property Carbon $pay_date
 * @property string $status
 * @property bool $is_tax_reconcile
 * @property int|null $finalized_by
 * @property Carbon|null $finalized_at
 * @property Carbon|null $paid_at
 * @property int|null $created_by
 * @property int|null $submitted_by
 * @property Carbon|null $submitted_at
 * @property int|null $approved_by
 * @property Carbon|null $approved_at
 * @property string|null $rejection_reason
 * @property string|null $payment_reference
 * @property string|null $payment_notes
 */
#[Fillable([
    'public_id', 'company_id', 'period_key', 'run_type', 'label',
    'cutoff_start_date', 'cutoff_end_date', 'pay_date', 'status',
    'is_tax_reconcile', 'finalized_by', 'finalized_at', 'paid_at', 'created_by',
    'submitted_by', 'submitted_at', 'approved_by', 'approved_at', 'rejection_reason',
    'payment_reference', 'payment_notes',
])]
class PayrollRun extends Model
{
    protected $dateFormat = 'Y-m-d H:i:sP';

    protected function casts(): array
    {
        return [
            'cutoff_start_date' => 'date',
            'cutoff_end_date' => 'date',
            'pay_date' => 'date',
            'is_tax_reconcile' => 'boolean',
            'finalized_at' => 'datetime',
            'paid_at' => 'datetime',
            'submitted_at' => 'datetime',
            'approved_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (PayrollRun $run): void {
            if (empty($run->public_id)) {
                $run->public_id = (string) Str::uuid();
            }
        });
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /** @return BelongsTo<Company, $this> */
    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    /** @return HasMany<PayrollItem, $this> */
    public function items(): HasMany
    {
        return $this->hasMany(PayrollItem::class);
    }

    /** @return BelongsTo<User, $this> */
    public function finalizer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'finalized_by');
    }

    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @return BelongsTo<User, $this> */
    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    /** @return BelongsTo<User, $this> */
    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }
}
