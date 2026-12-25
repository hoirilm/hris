<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $employee_id
 * @property int $branch_id
 * @property Carbon $work_date
 * @property string $work_mode
 * @property string $status
 * @property Carbon|null $clock_in_at
 * @property string|null $clock_in_source
 * @property float|null $clock_in_lat
 * @property float|null $clock_in_lng
 * @property int|null $clock_in_distance_m
 * @property int|null $clock_in_selfie_id
 * @property Carbon|null $clock_out_at
 * @property string|null $clock_out_source
 * @property float|null $clock_out_lat
 * @property float|null $clock_out_lng
 * @property int|null $clock_out_distance_m
 * @property int|null $clock_out_selfie_id
 * @property int $late_minutes
 * @property int $early_leave_minutes
 * @property int $work_minutes
 * @property bool $needs_review
 * @property string|null $notes
 * @property int|null $reviewed_by
 * @property Carbon|null $reviewed_at
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'employee_id', 'branch_id', 'work_date', 'work_mode', 'status',
    'clock_in_at', 'clock_in_source', 'clock_in_lat', 'clock_in_lng',
    'clock_in_distance_m', 'clock_in_selfie_id',
    'clock_out_at', 'clock_out_source', 'clock_out_lat', 'clock_out_lng',
    'clock_out_distance_m', 'clock_out_selfie_id',
    'late_minutes', 'early_leave_minutes', 'work_minutes',
    'needs_review', 'notes', 'reviewed_by', 'reviewed_at',
])]
class AttendanceRecord extends Model
{
    protected $dateFormat = 'Y-m-d H:i:sP';

    protected function casts(): array
    {
        return [
            'work_date' => 'date',
            'clock_in_at' => 'datetime',
            'clock_in_lat' => 'float',
            'clock_in_lng' => 'float',
            'clock_in_distance_m' => 'integer',
            'clock_out_at' => 'datetime',
            'clock_out_lat' => 'float',
            'clock_out_lng' => 'float',
            'clock_out_distance_m' => 'integer',
            'late_minutes' => 'integer',
            'early_leave_minutes' => 'integer',
            'work_minutes' => 'integer',
            'needs_review' => 'boolean',
            'reviewed_at' => 'datetime',
        ];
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

    /** @return BelongsTo<Attachment, $this> */
    public function clockInSelfie(): BelongsTo
    {
        return $this->belongsTo(Attachment::class, 'clock_in_selfie_id');
    }

    /** @return BelongsTo<Attachment, $this> */
    public function clockOutSelfie(): BelongsTo
    {
        return $this->belongsTo(Attachment::class, 'clock_out_selfie_id');
    }

    /** @return BelongsTo<User, $this> */
    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
