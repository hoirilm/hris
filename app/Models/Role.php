<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

#[Fillable(['slug', 'name', 'description'])]
class Role extends Model
{
    public const SUPER_ADMIN = 'super_admin';

    public const HR_ADMIN = 'hr_admin';

    public const PAYROLL_FINANCE = 'payroll_finance';

    public const BRANCH_ADMIN = 'branch_admin';

    public const MANAGER = 'manager';

    public const EMPLOYEE = 'employee';

    /**
     * @return BelongsToMany<User, $this>
     */
    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'user_roles');
    }
}
