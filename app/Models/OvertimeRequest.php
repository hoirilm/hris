<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $employee_id
 * @property Carbon $work_date
 * @property string $start_time
 * @property string $end_time
 * @property int $duration_minutes
 * @property int|null $approved_minutes
 * @property string $reason
 * @property int|null $attachment_id
 * @property string $status
 * @property int|null $manager_approver_id
 * @property Carbon|null $manager_decided_at
 * @property int|null $hr_approver_id
 * @property Carbon|null $hr_decided_at
 * @property string|null $decision_note
 * @property int|null $calculated_amount
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'employee_id', 'work_date', 'start_time', 'end_time', 'duration_minutes',
    'approved_minutes', 'reason', 'attachment_id', 'status', 'manager_approver_id',
    'manager_decided_at', 'hr_approver_id', 'hr_decided_at', 'decision_note',
    'calculated_amount',
])]
class OvertimeRequest extends Model
{
    protected function casts(): array
    {
        return [
            'work_date' => 'date',
            'duration_minutes' => 'integer',
            'approved_minutes' => 'integer',
            'manager_decided_at' => 'datetime',
            'hr_decided_at' => 'datetime',
            'calculated_amount' => 'integer',
        ];
    }

    public function effectiveMinutes(): int
    {
        return $this->approved_minutes ?? $this->duration_minutes;
    }

    /** @return BelongsTo<Employee, $this> */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    /** @return BelongsTo<Attachment, $this> */
    public function attachment(): BelongsTo
    {
        return $this->belongsTo(Attachment::class);
    }

    /** @return BelongsTo<User, $this> */
    public function managerApprover(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_approver_id');
    }

    /** @return BelongsTo<User, $this> */
    public function hrApprover(): BelongsTo
    {
        return $this->belongsTo(User::class, 'hr_approver_id');
    }
}
