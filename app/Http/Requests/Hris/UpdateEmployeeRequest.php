<?php

namespace App\Http\Requests\Hris;

use App\Models\Company;
use App\Models\Employee;
use App\Services\SensitiveData;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateEmployeeRequest extends FormRequest
{
    public function authorize(): bool
    {
        $user = $this->user();
        /** @var Employee|null $employee */
        $employee = $this->route('employee');
        if (! $user || ! $employee || ! $user->canManageEmployees()) {
            return false;
        }
        $allowed = $user->accessibleBranchIds();

        return $allowed === null || in_array((int) $employee->branch_id, $allowed, true);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = Company::query()->value('id');
        /** @var Employee $employee */
        $employee = $this->route('employee');
        $allowedBranches = $this->user()?->accessibleBranchIds();

        return [
            'branch_id' => [
                'required',
                'integer',
                Rule::exists('branches', 'id')->where(fn ($q) => $q->where('company_id', $companyId)),
                $allowedBranches !== null ? Rule::in($allowedBranches) : 'nullable',
            ],
            'department_id' => ['nullable', 'integer', Rule::exists('departments', 'id')->where(fn ($q) => $q->where('company_id', $companyId))],
            'job_position_id' => ['nullable', 'integer', Rule::exists('job_positions', 'id')->where(fn ($q) => $q->where('company_id', $companyId))],
            'manager_id' => ['nullable', 'integer', Rule::exists('employees', 'id')->where(fn ($q) => $q->where('company_id', $companyId)->whereNull('deleted_at')), Rule::notIn([$employee->id])],
            'nip' => ['required', 'string', 'max:40', Rule::unique('employees', 'nip')->ignore($employee->id)->where(fn ($q) => $q->where('company_id', $companyId))],
            'fingerprint_pin' => ['nullable', 'string', 'max:40'],
            'full_name' => ['required', 'string', 'max:160'],
            'work_email' => ['required', 'email', 'max:150', Rule::unique('employees', 'work_email')->ignore($employee->id)->where(fn ($q) => $q->where('company_id', $companyId))],
            'phone' => ['nullable', 'string', 'max:40'],
            'gender' => ['nullable', Rule::in(['male', 'female'])],
            'birth_date' => ['nullable', 'date'],
            'marital_status' => ['nullable', Rule::in(['single', 'married', 'divorced', 'widowed'])],
            'address' => ['nullable', 'string', 'max:1000'],
            'nik' => ['nullable', 'string', 'regex:/^\d{16}$/'],
            'npwp' => ['nullable', 'string', 'max:32'],
            'npwp_type' => ['nullable', Rule::in(['personal', 'joint', 'none'])],
            'bank_name' => ['nullable', 'string', 'max:60'],
            'bank_branch' => ['nullable', 'string', 'max:120'],
            'bank_account_holder' => ['nullable', 'string', 'max:160'],
            'bank_account_number' => ['nullable', 'string', 'max:40'],
            'employment_status' => ['required', Rule::in(['pkwtt', 'pkwt', 'probation', 'intern'])],
            'work_mode' => ['required', Rule::in(['wfo', 'hybrid', 'wfa'])],
            'join_date' => ['required', 'date'],
            'contract_end_date' => ['nullable', 'date', 'after_or_equal:join_date'],
            'resign_date' => ['nullable', 'date', 'after_or_equal:join_date'],
            'ptkp_status' => ['required', Rule::in(['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'])],
            'bpjs_kes_active' => ['boolean'],
            'bpjs_kes_number' => ['nullable', 'string', 'max:40'],
            'bpjs_kes_faskes' => ['nullable', 'string', 'max:120'],
            'bpjs_kes_family_count' => ['nullable', 'integer', 'min:0', 'max:10'],
            'bpjs_tk_active' => ['boolean'],
            'bpjs_tk_number' => ['nullable', 'string', 'max:40'],
            'bpjs_tk_npp' => ['nullable', 'string', 'max:60'],
            'bpjs_tk_jht_active' => ['boolean'],
            'bpjs_tk_jp_active' => ['boolean'],
            'bpjs_tk_jkk_active' => ['boolean'],
            'bpjs_tk_jkm_active' => ['boolean'],
            'is_active' => ['boolean'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator): void {
                $companyId = Company::query()->value('id');
                /** @var Employee $employee */
                $employee = $this->route('employee');

                if ($this->filled('nik')) {
                    $hash = SensitiveData::blindIndex((string) $this->input('nik'));
                    $exists = Employee::query()
                        ->where('company_id', $companyId)
                        ->where('nik_hash', $hash)
                        ->where('id', '!=', $employee->id)
                        ->exists();
                    if ($exists) {
                        $validator->errors()->add('nik', 'NIK ini sudah terdaftar pada karyawan lain.');
                    }
                }
                if ($this->filled('fingerprint_pin') && $this->filled('branch_id')) {
                    $pinExists = Employee::query()
                        ->where('branch_id', (int) $this->input('branch_id'))
                        ->where('fingerprint_pin', (string) $this->input('fingerprint_pin'))
                        ->where('id', '!=', $employee->id)
                        ->exists();
                    if ($pinExists) {
                        $validator->errors()->add('fingerprint_pin', 'PIN fingerprint sudah dipakai karyawan lain di cabang ini.');
                    }
                }
                if ($this->filled('manager_id')) {
                    $cursorId = (int) $this->input('manager_id');
                    $visited = [$employee->id => true];
                    $depth = 0;
                    while ($cursorId > 0 && $depth < 50) {
                        if (isset($visited[$cursorId])) {
                            $validator->errors()->add('manager_id', 'Atasan langsung tidak boleh membentuk struktur pelaporan melingkar.');
                            break;
                        }
                        $visited[$cursorId] = true;
                        $nextId = Employee::query()->whereKey($cursorId)->value('manager_id');
                        $cursorId = $nextId !== null ? (int) $nextId : 0;
                        $depth++;
                    }
                }
            },
        ];
    }
}
