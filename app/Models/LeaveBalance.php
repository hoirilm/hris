<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $employee_id
 * @property int $leave_type_id
 * @property int $year
 * @property string $quota_days
 * @property string $carry_over
 * @property string $used_days
 * @property Carbon|null $updated_at
 */
#[Fillable(['employee_id', 'leave_type_id', 'year', 'quota_days', 'carry_over', 'used_days'])]
class LeaveBalance extends Model
{
    public const CREATED_AT = null;

    protected function casts(): array
    {
        return [
            'year' => 'integer',
            'quota_days' => 'decimal:2',
            'carry_over' => 'decimal:2',
            'used_days' => 'decimal:2',
            'updated_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Employee, $this> */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    /** @return BelongsTo<LeaveType, $this> */
    public function leaveType(): BelongsTo
    {
        return $this->belongsTo(LeaveType::class);
    }

    public function remainingDays(): float
    {
        return round((float) $this->quota_days + (float) $this->carry_over - (float) $this->used_days, 2);
    }
}
