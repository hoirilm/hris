<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['company_id', 'code', 'name', 'monthly_limit', 'annual_limit', 'requires_receipt', 'is_taxable', 'is_active'])]
class ReimbursementCategory extends Model
{
    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'monthly_limit' => 'integer',
            'annual_limit' => 'integer',
            'requires_receipt' => 'boolean',
            'is_taxable' => 'boolean',
            'is_active' => 'boolean',
        ];
    }
}
