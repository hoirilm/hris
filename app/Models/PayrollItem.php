<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/**
 * @property int $id
 * @property string $public_id
 * @property int $payroll_run_id
 * @property int $employee_id
 * @property int $branch_id
 * @property string $ptkp_snapshot
 * @property string $tax_method_snapshot
 * @property string|null $ter_category
 * @property float|null $ter_rate
 * @property int $present_days
 * @property int $late_days
 * @property int $late_minutes
 * @property int $absent_days
 * @property int $total_earnings
 * @property int $gross_taxable
 * @property int $bpjs_basis
 * @property int $bpjs_kes_company
 * @property int $bpjs_kes_employee
 * @property int $bpjs_jht_company
 * @property int $bpjs_jht_employee
 * @property int $bpjs_jp_company
 * @property int $bpjs_jp_employee
 * @property int $bpjs_jkk_company
 * @property int $bpjs_jkm_company
 * @property int $pph21_amount
 * @property int $pph21_allowance
 * @property int $total_deductions
 * @property int $take_home_pay
 * @property int $total_company_cost
 */
#[Fillable([
    'public_id', 'payroll_run_id', 'employee_id', 'branch_id',
    'ptkp_snapshot', 'tax_method_snapshot', 'ter_category', 'ter_rate',
    'present_days', 'late_days', 'late_minutes', 'absent_days',
    'total_earnings', 'gross_taxable', 'bpjs_basis',
    'bpjs_kes_company', 'bpjs_kes_employee',
    'bpjs_jht_company', 'bpjs_jht_employee',
    'bpjs_jp_company', 'bpjs_jp_employee',
    'bpjs_jkk_company', 'bpjs_jkm_company',
    'pph21_amount', 'pph21_allowance', 'total_deductions', 'take_home_pay', 'total_company_cost',
])]
class PayrollItem extends Model
{
    protected $dateFormat = 'Y-m-d H:i:sP';

    protected function casts(): array
    {
        return [
            'ter_rate' => 'float',
            'present_days' => 'integer',
            'late_days' => 'integer',
            'late_minutes' => 'integer',
            'absent_days' => 'integer',
            'total_earnings' => 'integer',
            'gross_taxable' => 'integer',
            'bpjs_basis' => 'integer',
            'bpjs_kes_company' => 'integer',
            'bpjs_kes_employee' => 'integer',
            'bpjs_jht_company' => 'integer',
            'bpjs_jht_employee' => 'integer',
            'bpjs_jp_company' => 'integer',
            'bpjs_jp_employee' => 'integer',
            'bpjs_jkk_company' => 'integer',
            'bpjs_jkm_company' => 'integer',
            'pph21_amount' => 'integer',
            'pph21_allowance' => 'integer',
            'total_deductions' => 'integer',
            'take_home_pay' => 'integer',
            'total_company_cost' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (PayrollItem $item): void {
            if (empty($item->public_id)) {
                $item->public_id = (string) Str::uuid();
            }
        });
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /** @return BelongsTo<PayrollRun, $this> */
    public function payrollRun(): BelongsTo
    {
        return $this->belongsTo(PayrollRun::class);
    }

    /** @return BelongsTo<Employee, $this> */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    /** @return BelongsTo<Branch, $this> */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    /** @return HasMany<PayrollItemLine, $this> */
    public function lines(): HasMany
    {
        return $this->hasMany(PayrollItemLine::class)->orderBy('id');
    }
}
