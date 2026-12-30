<?php

namespace App\Models;

use App\Services\SensitiveData;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

#[Fillable([
    'public_id', 'company_id', 'branch_id', 'department_id', 'job_position_id',
    'work_schedule_id', 'manager_id', 'user_id',
    'nip', 'fingerprint_pin', 'full_name', 'work_email', 'phone',
    'gender', 'birth_date', 'marital_status', 'address',
    'nik_encrypted', 'nik_hash', 'npwp_encrypted', 'npwp_type', 'bank_account_encrypted',
    'bank_name', 'bank_branch', 'bank_account_holder',
    'employment_status', 'work_mode', 'join_date', 'contract_end_date', 'resign_date',
    'ptkp_status', 'tax_method', 'bpjs_kes_active', 'bpjs_kes_number', 'bpjs_kes_faskes', 'bpjs_kes_family_count',
    'bpjs_tk_active', 'bpjs_tk_number', 'bpjs_tk_npp',
    'bpjs_tk_jht_active', 'bpjs_tk_jp_active', 'bpjs_tk_jkk_active', 'bpjs_tk_jkm_active',
    'is_active',
])]
#[Hidden(['nik_encrypted', 'nik_hash', 'npwp_encrypted', 'bank_account_encrypted'])]
class Employee extends Model
{
    use SoftDeletes;

    protected function casts(): array
    {
        return [
            'birth_date' => 'date',
            'join_date' => 'date',
            'contract_end_date' => 'date',
            'resign_date' => 'date',
            'bpjs_kes_active' => 'boolean',
            'bpjs_kes_family_count' => 'integer',
            'bpjs_tk_active' => 'boolean',
            'bpjs_tk_jht_active' => 'boolean',
            'bpjs_tk_jp_active' => 'boolean',
            'bpjs_tk_jkk_active' => 'boolean',
            'bpjs_tk_jkm_active' => 'boolean',
            'is_active' => 'boolean',
            'nik_encrypted' => 'encrypted',
            'npwp_encrypted' => 'encrypted',
            'bank_account_encrypted' => 'encrypted',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (Employee $employee): void {
            if (empty($employee->public_id)) {
                $employee->public_id = (string) Str::uuid();
            }
        });

        static::saving(function (Employee $employee): void {
            if ($employee->isDirty('nik_encrypted')) {
                $employee->nik_hash = SensitiveData::blindIndex($employee->nik_encrypted);
            }
        });
    }

    public function getRouteKeyName(): string
    {
        return 'public_id';
    }

    /** @return BelongsTo<Company, $this> */
    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    /** @return BelongsTo<Branch, $this> */
    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    /** @return BelongsTo<Department, $this> */
    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    /** @return BelongsTo<JobPosition, $this> */
    public function jobPosition(): BelongsTo
    {
        return $this->belongsTo(JobPosition::class);
    }

    /** @return BelongsTo<WorkSchedule, $this> */
    public function workSchedule(): BelongsTo
    {
        return $this->belongsTo(WorkSchedule::class);
    }

    /** @return BelongsTo<Employee, $this> */
    public function manager(): BelongsTo
    {
        return $this->belongsTo(Employee::class, 'manager_id');
    }

    /** @return HasMany<Employee, $this> */
    public function subordinates(): HasMany
    {
        return $this->hasMany(Employee::class, 'manager_id');
    }

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<EmployeeCompensation, $this> */
    public function compensations(): HasMany
    {
        return $this->hasMany(EmployeeCompensation::class)->orderByDesc('effective_from');
    }

    /** @return HasOne<EmployeeCompensation, $this> */
    public function currentCompensation(): HasOne
    {
        return $this->hasOne(EmployeeCompensation::class)->latestOfMany('effective_from');
    }

    /** @return HasMany<EmployeeDocument, $this> */
    public function documents(): HasMany
    {
        return $this->hasMany(EmployeeDocument::class)->with('attachment')->latest();
    }

    /** @return HasMany<EmployeeFamilyMember, $this> */
    public function familyMembers(): HasMany
    {
        return $this->hasMany(EmployeeFamilyMember::class)->orderBy('relationship')->orderBy('full_name');
    }

    /** @return HasMany<EmployeeEducation, $this> */
    public function educations(): HasMany
    {
        return $this->hasMany(EmployeeEducation::class)->orderByDesc('end_year')->orderByDesc('id');
    }

    /** @return HasMany<EmployeeAsset, $this> */
    public function assets(): HasMany
    {
        return $this->hasMany(EmployeeAsset::class)->orderByRaw("CASE status WHEN 'borrowed' THEN 0 ELSE 1 END")->orderByDesc('assigned_date');
    }

    /** @return HasMany<AttendanceRecord, $this> */
    public function attendanceRecords(): HasMany
    {
        return $this->hasMany(AttendanceRecord::class)->orderByDesc('work_date');
    }

    /** @return HasMany<FingerprintLog, $this> */
    public function fingerprintLogs(): HasMany
    {
        return $this->hasMany(FingerprintLog::class)->orderByDesc('punched_at');
    }

    /** @return HasMany<LeaveBalance, $this> */
    public function leaveBalances(): HasMany
    {
        return $this->hasMany(LeaveBalance::class);
    }

    /** @return HasMany<LeaveRequest, $this> */
    public function leaveRequests(): HasMany
    {
        return $this->hasMany(LeaveRequest::class)->latest();
    }

    /** @return HasMany<OvertimeRequest, $this> */
    public function overtimeRequests(): HasMany
    {
        return $this->hasMany(OvertimeRequest::class)->latest();
    }

    /** @return HasMany<Reimbursement, $this> */
    public function reimbursements(): HasMany
    {
        return $this->hasMany(Reimbursement::class)->latest();
    }

    /** @return HasMany<EmployeeLoan, $this> */
    public function loans(): HasMany
    {
        return $this->hasMany(EmployeeLoan::class)->latest();
    }

    /** @return HasMany<PayrollItem, $this> */
    public function payrollItems(): HasMany
    {
        return $this->hasMany(PayrollItem::class)->latest();
    }
}
