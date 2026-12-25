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
 * @property Carbon $start_date
 * @property Carbon $end_date
 * @property string $days_count
 * @property string $reason
 * @property int|null $delegate_employee_id
 * @property int|null $attachment_id
 * @property string $status
 * @property int|null $manager_approver_id
 * @property Carbon|null $manager_decided_at
 * @property int|null $hr_approver_id
 * @property Carbon|null $hr_decided_at
 * @property string|null $decision_note
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'employee_id', 'leave_type_id', 'start_date', 'end_date', 'days_count',
    'reason', 'delegate_employee_id', 'attachment_id', 'status',
    'manager_approver_id', 'manager_decided_at',
    'hr_approver_id', 'hr_decided_at', 'decision_note',
])]
class LeaveRequest extends Model
{
    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'days_count' => 'decimal:2',
            'manager_decided_at' => 'datetime',
            'hr_decided_at' => 'datetime',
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

    /** @return BelongsTo<Employee, $this> */
    public function delegateEmployee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'delegate_employee_id');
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
