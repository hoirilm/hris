<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Department;
use App\Models\Employee;
use App\Models\JobPosition;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class OrganizationController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless($request->user()->canManageSettings(), 403);

        $company = Company::query()->first();
        $companyId = (int) ($company?->id ?? 0);

        $departments = Department::query()
            ->with([
                'head:id,nip,full_name',
                'employees' => fn ($q) => $q
                    ->where('is_active', true)
                    ->with(['branch:id,code', 'jobPosition:id,name'])
                    ->orderBy('nip')
                    ->select(['id', 'public_id', 'nip', 'full_name', 'branch_id', 'department_id', 'job_position_id']),
            ])
            ->withCount([
                'employees as active_employees_count' => fn ($q) => $q->where('is_active', true),
                'employees as total_employees_count',
            ])
            ->where('company_id', $companyId)
            ->orderByDesc('is_active')
            ->orderBy('name')
            ->get()
            ->map(fn (Department $d) => [
                'id' => $d->id,
                'code' => $d->code,
                'name' => $d->name,
                'is_active' => (bool) $d->is_active,
                'head_employee_id' => $d->head_employee_id,
                'head_name' => $d->head?->full_name,
                'head_nip' => $d->head?->nip,
                'active_employees_count' => $d->active_employees_count,
                'total_employees_count' => $d->total_employees_count,
                'members' => $d->employees->map(fn (Employee $e) => [
                    'public_id' => $e->public_id,
                    'nip' => $e->nip,
                    'full_name' => $e->full_name,
                    'branch_code' => $e->branch?->code,
                    'secondary' => $e->jobPosition?->name,
                ])->values(),
            ])
            ->values();

        $positions = JobPosition::query()
            ->with([
                'employees' => fn ($q) => $q
                    ->where('is_active', true)
                    ->with(['branch:id,code', 'department:id,name'])
                    ->orderBy('nip')
                    ->select(['id', 'public_id', 'nip', 'full_name', 'branch_id', 'department_id', 'job_position_id']),
            ])
            ->withCount([
                'employees as active_employees_count' => fn ($q) => $q->where('is_active', true),
                'employees as total_employees_count',
            ])
            ->where('company_id', $companyId)
            ->orderByDesc('level_rank')
            ->orderBy('name')
            ->get()
            ->map(fn (JobPosition $p) => [
                'id' => $p->id,
                'code' => $p->code,
                'name' => $p->name,
                'level_rank' => (int) $p->level_rank,
                'level_name' => $p->level_name,
                'active_employees_count' => $p->active_employees_count,
                'total_employees_count' => $p->total_employees_count,
                'members' => $p->employees->map(fn (Employee $e) => [
                    'public_id' => $e->public_id,
                    'nip' => $e->nip,
                    'full_name' => $e->full_name,
                    'branch_code' => $e->branch?->code,
                    'secondary' => $e->department?->name,
                ])->values(),
            ])
            ->values();

        $headOptions = Employee::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->orderBy('full_name')
            ->get(['id', 'nip', 'full_name']);

        $activeEmployeesCount = Employee::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->count();

        return Inertia::render('pengaturan/organisasi', [
            'company' => $company !== null ? $company->only([
                'id', 'name', 'legal_name', 'npwp', 'bpjs_tk_code', 'bpjs_kes_code', 'address', 'phone', 'email',
            ]) : null,
            'departments' => $departments,
            'positions' => $positions,
            'headOptions' => $headOptions,
            'stats' => [
                'active_departments' => $departments->where('is_active', true)->count(),
                'total_departments' => $departments->count(),
                'departments_without_head' => $departments->where('is_active', true)->whereNull('head_employee_id')->count(),
                'total_positions' => $positions->count(),
                'active_employees' => $activeEmployeesCount,
            ],
        ]);
    }

    public function updateCompany(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        /** @var Company $company */
        $company = Company::query()->firstOrFail();

        $data = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'legal_name' => ['nullable', 'string', 'max:180'],
            'npwp' => ['nullable', 'string', 'max:40'],
            'bpjs_tk_code' => ['nullable', 'string', 'max:40'],
            'bpjs_kes_code' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:500'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
        ]);

        $fields = ['name', 'legal_name', 'npwp', 'bpjs_tk_code', 'bpjs_kes_code', 'address', 'phone', 'email'];
        $old = $company->only($fields);
        $company->update($data);

        AuditLogger::record('company.updated', $company, $old, $company->only($fields), null, $user);

        return back()->with('success', 'Profil perusahaan berhasil diperbarui.');
    }

    public function storeDepartment(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);
        $companyId = (int) Company::query()->value('id');

        $request->merge(['code' => strtoupper(trim((string) $request->input('code', '')))]);

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:24',
                'alpha_dash',
                Rule::unique('departments', 'code')->where(fn ($q) => $q->where('company_id', $companyId)),
            ],
            'name' => ['required', 'string', 'max:120'],
            'head_employee_id' => [
                'nullable',
                'integer',
                Rule::exists('employees', 'id')->where(fn ($q) => $q->where('company_id', $companyId)),
            ],
        ], [
            'code.alpha_dash' => 'Kode departemen hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah.',
            'code.unique' => 'Kode departemen sudah digunakan.',
        ]);

        $dept = Department::query()->create([
            'company_id' => $companyId,
            'code' => $data['code'],
            'name' => trim($data['name']),
            'head_employee_id' => $data['head_employee_id'] ?? null,
            'is_active' => true,
        ]);

        AuditLogger::record('department.created', $dept, null, $dept->only(['code', 'name', 'head_employee_id', 'is_active']), null, $user);

        return back()->with('success', "Departemen {$dept->name} ditambahkan.");
    }

    public function updateDepartment(Request $request, Department $department): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);
        $companyId = (int) Company::query()->value('id');
        abort_unless((int) $department->company_id === $companyId, 404);

        $request->merge(['code' => strtoupper(trim((string) $request->input('code', '')))]);

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:24',
                'alpha_dash',
                Rule::unique('departments', 'code')
                    ->ignore($department->id)
                    ->where(fn ($q) => $q->where('company_id', $companyId)),
            ],
            'name' => ['required', 'string', 'max:120'],
            'head_employee_id' => [
                'nullable',
                'integer',
                Rule::exists('employees', 'id')->where(fn ($q) => $q->where('company_id', $companyId)),
            ],
            'is_active' => ['boolean'],
        ], [
            'code.alpha_dash' => 'Kode departemen hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah.',
            'code.unique' => 'Kode departemen sudah digunakan.',
        ]);

        $fields = ['code', 'name', 'head_employee_id', 'is_active'];
        $old = $department->only($fields);
        $department->update([
            'code' => $data['code'],
            'name' => trim($data['name']),
            'head_employee_id' => $data['head_employee_id'] ?? null,
            'is_active' => (bool) ($data['is_active'] ?? true),
        ]);

        AuditLogger::record('department.updated', $department, $old, $department->only($fields), null, $user);

        return back()->with('success', "Departemen {$department->name} diperbarui.");
    }

    public function destroyDepartment(Request $request, Department $department): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);
        $companyId = (int) Company::query()->value('id');
        abort_unless((int) $department->company_id === $companyId, 404);

        if ($department->employees()->exists()) {
            throw ValidationException::withMessages([
                'department' => 'Departemen tidak dapat dihapus karena masih memiliki data karyawan. Nonaktifkan departemen atau pindahkan karyawan terlebih dahulu.',
            ]);
        }

        $old = $department->only(['code', 'name', 'head_employee_id']);
        $department->delete();
        AuditLogger::record('department.deleted', null, $old, null, null, $user);

        return back()->with('success', "Departemen {$old['name']} dihapus.");
    }

    public function storePosition(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);
        $companyId = (int) Company::query()->value('id');

        $request->merge(['code' => strtoupper(trim((string) $request->input('code', '')))]);

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:32',
                'alpha_dash',
                Rule::unique('job_positions', 'code')->where(fn ($q) => $q->where('company_id', $companyId)),
            ],
            'name' => ['required', 'string', 'max:120'],
            'level_rank' => ['required', 'integer', 'between:1,6'],
            'level_name' => ['required', 'string', 'max:40'],
        ], [
            'code.alpha_dash' => 'Kode jabatan hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah.',
            'code.unique' => 'Kode jabatan sudah digunakan.',
        ]);

        $pos = JobPosition::query()->create([
            'company_id' => $companyId,
            'code' => $data['code'],
            'name' => trim($data['name']),
            'level_rank' => (int) $data['level_rank'],
            'level_name' => trim($data['level_name']),
        ]);

        AuditLogger::record('position.created', $pos, null, $pos->only(['code', 'name', 'level_rank', 'level_name']), null, $user);

        return back()->with('success', "Jabatan {$pos->name} ditambahkan.");
    }

    public function updatePosition(Request $request, JobPosition $position): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);
        $companyId = (int) Company::query()->value('id');
        abort_unless((int) $position->company_id === $companyId, 404);

        $request->merge(['code' => strtoupper(trim((string) $request->input('code', '')))]);

        $data = $request->validate([
            'code' => [
                'required',
                'string',
                'max:32',
                'alpha_dash',
                Rule::unique('job_positions', 'code')
                    ->ignore($position->id)
                    ->where(fn ($q) => $q->where('company_id', $companyId)),
            ],
            'name' => ['required', 'string', 'max:120'],
            'level_rank' => ['required', 'integer', 'between:1,6'],
            'level_name' => ['required', 'string', 'max:40'],
        ], [
            'code.alpha_dash' => 'Kode jabatan hanya boleh berisi huruf, angka, tanda hubung, atau garis bawah.',
            'code.unique' => 'Kode jabatan sudah digunakan.',
        ]);

        $fields = ['code', 'name', 'level_rank', 'level_name'];
        $old = $position->only($fields);
        $position->update([
            'code' => $data['code'],
            'name' => trim($data['name']),
            'level_rank' => (int) $data['level_rank'],
            'level_name' => trim($data['level_name']),
        ]);

        AuditLogger::record('position.updated', $position, $old, $position->only($fields), null, $user);

        return back()->with('success', "Jabatan {$position->name} diperbarui.");
    }

    public function destroyPosition(Request $request, JobPosition $position): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);
        $companyId = (int) Company::query()->value('id');
        abort_unless((int) $position->company_id === $companyId, 404);

        if ($position->employees()->exists()) {
            throw ValidationException::withMessages([
                'position' => 'Jabatan tidak dapat dihapus karena masih digunakan oleh data karyawan. Pindahkan jabatan karyawan terlebih dahulu.',
            ]);
        }

        $old = $position->only(['code', 'name', 'level_rank', 'level_name']);
        $position->delete();
        AuditLogger::record('position.deleted', null, $old, null, null, $user);

        return back()->with('success', "Jabatan {$old['name']} dihapus.");
    }
}
