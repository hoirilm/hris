<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'asset_id', 'from_employee_id', 'to_employee_id', 'event_type',
    'condition', 'notes', 'acted_by',
])]
class AssetHandoverLog extends Model
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'created_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<EmployeeAsset, $this> */
    public function asset(): BelongsTo
    {
        return $this->belongsTo(EmployeeAsset::class, 'asset_id');
    }

    /** @return BelongsTo<Employee, $this> */
    public function fromEmployee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'from_employee_id');
    }

    /** @return BelongsTo<Employee, $this> */
    public function toEmployee(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'to_employee_id');
    }

    /** @return BelongsTo<User, $this> */
    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'acted_by');
    }
}
