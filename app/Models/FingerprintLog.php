<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $import_id
 * @property int $branch_id
 * @property int|null $employee_id
 * @property string $fingerprint_pin
 * @property Carbon $punched_at
 * @property string $punch_type
 * @property string $dedupe_key
 * @property string $match_status
 * @property Carbon|null $created_at
 */
#[Fillable([
    'import_id', 'branch_id', 'employee_id', 'fingerprint_pin',
    'punched_at', 'punch_type', 'dedupe_key', 'match_status',
])]
class FingerprintLog extends Model
{
    public const UPDATED_AT = null;

    protected $dateFormat = 'Y-m-d H:i:sP';

    protected function casts(): array
    {
        return [
            'punched_at' => 'datetime',
            'created_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<AttendanceImport, $this> */
    public function import(): BelongsTo
    {
        return $this->belongsTo(AttendanceImport::class, 'import_id');
    }

    /** @return BelongsTo<Branch, $this> */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    /** @return BelongsTo<Employee, $this> */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }
}
