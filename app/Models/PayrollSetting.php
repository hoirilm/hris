<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable([
    'company_id', 'branch_id', 'payday_day', 'attendance_cutoff_day',
    'prorate_divisor', 'late_penalty_mode', 'late_penalty_config',
    'absent_deduction_mode', 'jkk_rate', 'overtime_hourly_divisor',
])]
class PayrollSetting extends Model
{
    public const CREATED_AT = null;

    protected function casts(): array
    {
        return [
            'late_penalty_config' => 'array',
            'jkk_rate' => 'float',
            'overtime_hourly_divisor' => 'float',
            'updated_at' => 'datetime',
        ];
    }
}
