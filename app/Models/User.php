<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Laravel\Sanctum\HasApiTokens;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property bool $is_active
 * @property Carbon|null $last_login_at
 * @property int|null $avatar_attachment_id
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['name', 'email', 'password', 'is_active', 'last_login_at', 'avatar_attachment_id'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token'])]
class User extends Authenticatable implements MustVerifyEmail, PasskeyUser
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'last_login_at' => 'datetime',
            'two_factor_confirmed_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Attachment, $this>
     */
    public function avatar(): BelongsTo
    {
        return $this->belongsTo(Attachment::class, 'avatar_attachment_id');
    }

    public function avatarUrl(): ?string
    {
        $avatar = $this->relationLoaded('avatar')
            ? $this->avatar
            : $this->avatar()->select(['id', 'public_id'])->first();

        return $avatar !== null
            ? route('lampiran.show', ['attachment' => $avatar->public_id, 'inline' => 1])
            : null;
    }

    /**
     * @return BelongsToMany<Role, $this>
     */
    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_roles');
    }

    /**
     * @return BelongsToMany<Branch, $this>
     */
    public function branchScopes(): BelongsToMany
    {
        return $this->belongsToMany(Branch::class, 'user_branch_scopes');
    }

    /**
     * @return HasOne<Employee, $this>
     */
    public function employee(): HasOne
    {
        return $this->hasOne(Employee::class);
    }

    /**
     * @param  string|list<string>  $slugs
     */
    public function hasRole(string|array $slugs): bool
    {
        $targets = is_array($slugs) ? $slugs : [$slugs];
        $roleSlugs = $this->relationLoaded('roles')
            ? $this->roles->pluck('slug')->all()
            : $this->roles()->pluck('slug')->all();

        return count(array_intersect($targets, $roleSlugs)) > 0;
    }

    /**
     * @return list<string>
     */
    public function roleSlugs(): array
    {
        /** @var list<string> $slugs */
        $slugs = $this->relationLoaded('roles')
            ? $this->roles->pluck('slug')->values()->all()
            : $this->roles()->pluck('slug')->values()->all();

        return $slugs;
    }

    public function canAccessAllBranches(): bool
    {
        return $this->hasRole(['super_admin', 'hr_admin', 'payroll_finance']);
    }

    /**
     * Returns null when user can access all branches, or list of allowed branch IDs.
     *
     * @return list<int>|null
     */
    public function accessibleBranchIds(): ?array
    {
        if ($this->canAccessAllBranches()) {
            return null;
        }

        if ($this->hasRole('branch_admin')) {
            /** @var list<int> $ids */
            $ids = $this->relationLoaded('branchScopes')
                ? $this->branchScopes->pluck('id')->map(fn ($id) => (int) $id)->values()->all()
                : $this->branchScopes()->pluck('branches.id')->map(fn ($id) => (int) $id)->values()->all();

            return $ids;
        }

        if ($this->employee) {
            return [(int) $this->employee->branch_id];
        }

        return [];
    }

    public function canManageEmployees(): bool
    {
        return $this->hasRole(['super_admin', 'hr_admin', 'branch_admin']);
    }

    public function canViewCompensation(): bool
    {
        return $this->hasRole(['super_admin', 'payroll_finance']);
    }

    public function canApprovePayroll(): bool
    {
        return $this->hasRole(['super_admin', 'hr_admin']);
    }

    public function canManageSettings(): bool
    {
        return $this->hasRole(['super_admin', 'hr_admin']);
    }

    public function canViewAuditLogs(): bool
    {
        return $this->hasRole(['super_admin']);
    }

    public function canManageAttendance(): bool
    {
        return $this->hasRole(['super_admin', 'hr_admin', 'branch_admin']);
    }

    public function canManageHolidays(): bool
    {
        return $this->hasRole(['super_admin', 'hr_admin']);
    }

    public function canManageReimbursements(): bool
    {
        return $this->hasRole(['super_admin', 'payroll_finance']);
    }

    public function canApproveTeam(): bool
    {
        if ($this->canManageAttendance() || $this->hasRole(Role::MANAGER)) {
            return true;
        }

        return $this->employee !== null && $this->employee->subordinates()->exists();
    }

    /**
     * @return list<int>
     */
    public function subordinateEmployeeIds(): array
    {
        if ($this->employee === null) {
            return [];
        }

        /** @var list<int> $ids */
        $ids = $this->employee->subordinates()
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();

        return $ids;
    }
}
