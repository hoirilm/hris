<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'employee_id', 'full_name', 'relationship', 'birth_date',
    'nik_encrypted', 'phone', 'is_emergency_contact', 'is_bpjs_dependent', 'notes',
])]
#[Hidden(['nik_encrypted'])]
class EmployeeFamilyMember extends Model
{
    protected $table = 'employee_family_members';

    protected function casts(): array
    {
        return [
            'birth_date' => 'date',
            'nik_encrypted' => 'encrypted',
            'is_emergency_contact' => 'boolean',
            'is_bpjs_dependent' => 'boolean',
        ];
    }

    /** @return BelongsTo<Employee, $this> */
    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }
}
