<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $payroll_item_id
 * @property string $line_type
 * @property string $component_code
 * @property string $label
 * @property int $amount
 * @property bool $is_taxable
 * @property int|null $loan_installment_id
 * @property int|null $reimbursement_id
 * @property array<string, mixed>|null $meta
 */
#[Fillable([
    'payroll_item_id', 'line_type', 'component_code', 'label',
    'amount', 'is_taxable', 'loan_installment_id', 'reimbursement_id', 'meta',
])]
class PayrollItemLine extends Model
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'amount' => 'integer',
            'is_taxable' => 'boolean',
            'meta' => 'array',
        ];
    }

    /** @return BelongsTo<PayrollItem, $this> */
    public function payrollItem(): BelongsTo
    {
        return $this->belongsTo(PayrollItem::class);
    }

    /** @return BelongsTo<LoanInstallment, $this> */
    public function loanInstallment(): BelongsTo
    {
        return $this->belongsTo(LoanInstallment::class);
    }

    /** @return BelongsTo<Reimbursement, $this> */
    public function reimbursement(): BelongsTo
    {
        return $this->belongsTo(Reimbursement::class);
    }
}
