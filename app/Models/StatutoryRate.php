<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['rate_type', 'effective_from', 'effective_to', 'payload', 'reference_doc'])]
class StatutoryRate extends Model
{
    public const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'effective_from' => 'date',
            'effective_to' => 'date',
            'payload' => 'array',
            'created_at' => 'datetime',
        ];
    }
}
