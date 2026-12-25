<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * @property int $id
 * @property int $branch_id
 * @property int|null $attachment_id
 * @property int|null $uploaded_by
 * @property string $source_device
 * @property int $total_rows
 * @property int $matched_rows
 * @property int $duplicate_rows
 * @property int $unmatched_rows
 * @property string $status
 * @property array<string, mixed>|null $error_summary
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable([
    'branch_id', 'attachment_id', 'uploaded_by', 'source_device',
    'total_rows', 'matched_rows', 'duplicate_rows', 'unmatched_rows',
    'status', 'error_summary',
])]
class AttendanceImport extends Model
{
    protected function casts(): array
    {
        return [
            'total_rows' => 'integer',
            'matched_rows' => 'integer',
            'duplicate_rows' => 'integer',
            'unmatched_rows' => 'integer',
            'error_summary' => 'array',
        ];
    }

    /** @return BelongsTo<Branch, $this> */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    /** @return BelongsTo<Attachment, $this> */
    public function attachment(): BelongsTo
    {
        return $this->belongsTo(Attachment::class);
    }

    /** @return BelongsTo<User, $this> */
    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    /** @return HasMany<FingerprintLog, $this> */
    public function logs(): HasMany
    {
        return $this->hasMany(FingerprintLog::class, 'import_id');
    }
}
