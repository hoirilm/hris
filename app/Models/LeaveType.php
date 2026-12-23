<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable([
    'company_id', 'code', 'name', 'default_quota_days',
    'deducts_annual', 'is_paid', 'requires_attachment', 'max_carry_over_days', 'is_active',
])]
class LeaveType extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'deducts_annual' => 'boolean',
            'is_paid' => 'boolean',
            'requires_attachment' => 'boolean',
            'is_active' => 'boolean',
        ];
    }
}
