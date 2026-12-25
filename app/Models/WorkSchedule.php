<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['company_id', 'branch_id', 'name', 'work_days', 'start_time', 'end_time', 'break_minutes', 'late_grace_minutes', 'is_default'])]
class WorkSchedule extends Model
{
    protected function casts(): array
    {
        return [
            'break_minutes' => 'integer',
            'late_grace_minutes' => 'integer',
            'is_default' => 'boolean',
        ];
    }

    /** @return BelongsTo<Branch, $this> */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    /**
     * Parses PostgreSQL SMALLINT[] literal like "{1,2,3,4,5}" into ISO weekday ints.
     *
     * @return list<int>
     */
    public function workDaysArray(): array
    {
        $raw = $this->getAttribute('work_days');
        if (is_array($raw)) {
            return array_values(array_map('intval', $raw));
        }

        if (is_string($raw) && trim($raw) !== '') {
            $trimmed = trim($raw, '{} ');
            if ($trimmed !== '') {
                return array_values(array_map('intval', explode(',', $trimmed)));
            }
        }

        return [1, 2, 3, 4, 5];
    }
}
