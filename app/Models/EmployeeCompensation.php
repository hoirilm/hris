<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'employee_id', 'effective_from', 'effective_to',
    'base_salary', 'fixed_allowance', 'daily_meal_allowance', 'daily_transport_allow',
    'notes', 'created_by',
])]
class EmployeeCompensation extends Model
{
    public const UPDATED_AT = null;

    protected $table = 'employee_compensations';

    protected function casts(): array
    {
        return [
            'effective_from' => 'date',
            'effective_to' => 'date',
            'base_salary' => 'integer',
            'fixed_allowance' => 'integer',
            'daily_meal_allowance' => 'integer',
            'daily_transport_allow' => 'integer',
            'created_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Employee, $this> */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    /** @return BelongsTo<User, $this> */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
