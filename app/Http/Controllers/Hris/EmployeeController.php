<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Http\Requests\Hris\StoreEmployeeRequest;
use App\Http\Requests\Hris\UpdateEmployeeRequest;
use App\Models\Attachment;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeCompensation;
use App\Models\EmployeeDocument;
use App\Models\JobPosition;
use App\Services\AuditLogger;
use App\Services\SensitiveData;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class EmployeeController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $allowedBranchIds = $user->accessibleBranchIds();
        $canManage = $user->canManageEmployees();

        $search = trim((string) $request->query('q', ''));
        $branchFilter = $request->query('branch_id');
        $statusFilter = $canManage ? $request->query('status') : null;
        $deptFilter = $request->query('department_id');
        $sort = (string) $request->query('sort', 'nip');
        $dir = strtolower((string) $request->query('dir', 'asc')) === 'desc' ? 'desc' : 'asc';

        $allowedSorts = $canManage
            ? ['nip', 'full_name', 'employment_status', 'join_date', 'branch_id']
            : ['nip', 'full_name', 'branch_id'];
        if (! in_array($sort, $allowedSorts, true)) {
            $sort = 'nip';
        }

        $query = $this->filteredQuery($allowedBranchIds, $search, $branchFilter, $deptFilter, $statusFilter, $canManage)
            ->when(! $canManage, fn ($q) => $q->where('is_active', true))
            ->orderBy($sort, $dir);

        $employees = $query->paginate(15)->withQueryString()->through(fn (Employee $emp) => [
            'public_id' => $emp->public_id,
            'nip' => $emp->nip,
            'fingerprint_pin' => $canManage ? $emp->fingerprint_pin : null,
            'full_name' => $emp->full_name,
            'work_email' => $emp->work_email,
            'phone' => $canManage ? $emp->phone : null,
            'branch' => $emp->branch ? ['id' => $emp->branch->id, 'code' => $emp->branch->code, 'name' => $emp->branch->name] : null,
            'department' => $emp->department?->name,
            'job_position' => $emp->jobPosition?->name,
            'employment_status' => $canManage ? $emp->employment_status : null,
            'work_mode' => $emp->work_mode,
            'join_date' => $canManage ? $emp->join_date?->toDateString() : null,
            'is_active' => $emp->is_active,
        ]);

        return Inertia::render('karyawan/index', [
            'employees' => $employees,
            'filters' => [
                'q' => $search,
                'branch_id' => $branchFilter ? (string) $branchFilter : '',
                'department_id' => $deptFilter ? (string) $deptFilter : '',
                'status' => $statusFilter ? (string) $statusFilter : '',
                'sort' => $sort,
                'dir' => $dir,
            ],
            'options' => $this->formOptions($allowedBranchIds),
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user->canManageEmployees(), 403, 'Anda tidak memiliki akses untuk mengekspor data karyawan.');
        $allowedBranchIds = $user->accessibleBranchIds();

        $search = trim((string) $request->query('q', ''));
        $branchFilter = $request->query('branch_id');
        $statusFilter = $request->query('status');
        $deptFilter = $request->query('department_id');

        $rows = $this->filteredQuery($allowedBranchIds, $search, $branchFilter, $deptFilter, $statusFilter, true)
            ->orderBy('nip')
            ->get();

        AuditLogger::record('employee.exported', null, null, [
            'count' => $rows->count(),
            'filters' => compact('search', 'branchFilter', 'deptFilter', 'statusFilter'),
        ], null, $user);

        $filename = 'karyawan-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($rows): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['NIP', 'Nama Lengkap', 'Email Kerja', 'No. HP', 'Cabang', 'Departemen', 'Jabatan', 'Status', 'Mode Kerja', 'PIN Mesin', 'Tanggal Bergabung', 'Aktif']);

            foreach ($rows as $emp) {
                fputcsv($out, [
                    $emp->nip,
                    $emp->full_name,
                    $emp->work_email,
                    $emp->phone ?? '',
                    $emp->branch?->name ?? '',
                    $emp->department?->name ?? '',
                    $emp->jobPosition?->name ?? '',
                    strtoupper($emp->employment_status),
                    strtoupper($emp->work_mode),
                    $emp->fingerprint_pin ?? '',
                    $emp->join_date?->toDateString() ?? '',
                    $emp->is_active ? 'Ya' : 'Tidak',
                ]);
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function bulkAction(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageEmployees(), 403);

        $data = $request->validate([
            'action' => ['required', Rule::in(['activate', 'deactivate'])],
            'public_ids' => ['required', 'array', 'min:1', 'max:100'],
            'public_ids.*' => ['required', 'string'],
        ]);

        $allowedBranchIds = $user->accessibleBranchIds();
        $isActive = $data['action'] === 'activate';

        $updated = DB::transaction(function () use ($data, $allowedBranchIds, $isActive, $user): int {
            $targets = Employee::query()
                ->whereIn('public_id', $data['public_ids'])
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                ->get();

            foreach ($targets as $emp) {
                $emp->update(['is_active' => $isActive]);
            }

            AuditLogger::record('employee.bulk_'.$data['action'], null, null, [
                'count' => $targets->count(),
                'public_ids' => $targets->pluck('public_id')->values()->all(),
            ], null, $user);

            return $targets->count();
        });

        $label = $isActive ? 'diaktifkan' : 'dinonaktifkan';

        return back()->with('success', "{$updated} data karyawan berhasil {$label}.");
    }

    public function orgChart(Request $request): Response
    {
        $user = $request->user();
        $allowedBranchIds = $user->accessibleBranchIds();

        $branchId = $request->query('branch_id');
        $departmentId = $request->query('department_id');

        $employees = Employee::query()
            ->with(['branch:id,code,name', 'department:id,code,name', 'jobPosition:id,name,level_rank,level_name'])
            ->where('is_active', true)
            ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
            ->when($branchId && is_numeric($branchId), fn ($q) => $q->where('branch_id', (int) $branchId))
            ->when($departmentId && is_numeric($departmentId), fn ($q) => $q->where('department_id', (int) $departmentId))
            ->orderBy('nip')
            ->get()
            ->map(fn (Employee $emp) => [
                'id' => $emp->id,
                'public_id' => $emp->public_id,
                'nip' => $emp->nip,
                'full_name' => $emp->full_name,
                'work_email' => $emp->work_email,
                'manager_id' => $emp->manager_id,
                'work_mode' => $emp->work_mode,
                'employment_status' => $emp->employment_status,
                'branch' => $emp->branch ? ['id' => $emp->branch->id, 'code' => $emp->branch->code, 'name' => $emp->branch->name] : null,
                'department' => $emp->department ? ['id' => $emp->department->id, 'code' => $emp->department->code, 'name' => $emp->department->name] : null,
                'job_position' => $emp->jobPosition ? [
                    'name' => $emp->jobPosition->name,
                    'level_rank' => $emp->jobPosition->level_rank,
                    'level_name' => $emp->jobPosition->level_name,
                ] : null,
            ])
            ->values();

        return Inertia::render('karyawan/org-chart', [
            'nodes' => $employees,
            'filters' => [
                'branch_id' => $branchId ? (string) $branchId : '',
                'department_id' => $departmentId ? (string) $departmentId : '',
            ],
            'options' => [
                'branches' => Branch::query()
                    ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('id', $allowedBranchIds))
                    ->where('is_active', true)
                    ->orderByDesc('is_head_office')
                    ->orderBy('name')
                    ->get(['id', 'code', 'name']),
                'departments' => Department::query()
                    ->where('is_active', true)
                    ->orderBy('name')
                    ->get(['id', 'code', 'name']),
            ],
        ]);
    }

    /**
     * @param  list<int>|null  $allowedBranchIds
     * @return Builder<Employee>
     */
    private function filteredQuery(?array $allowedBranchIds, string $search, mixed $branchFilter, mixed $deptFilter, mixed $statusFilter, bool $includePin = true)
    {
        return Employee::query()
            ->with(['branch:id,code,name', 'department:id,name', 'jobPosition:id,name,level_name'])
            ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
            ->when($search !== '', function ($q) use ($search, $includePin): void {
                $like = '%'.mb_strtolower($search).'%';
                $q->where(function ($sub) use ($like, $includePin): void {
                    $sub->whereRaw('LOWER(full_name) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(nip) LIKE ?', [$like])
                        ->orWhereRaw('LOWER(work_email) LIKE ?', [$like]);
                    if ($includePin) {
                        $sub->orWhereRaw("LOWER(COALESCE(fingerprint_pin, '')) LIKE ?", [$like]);
                    }
                });
            })
            ->when($branchFilter && is_numeric($branchFilter), fn ($q) => $q->where('branch_id', (int) $branchFilter))
            ->when($deptFilter && is_numeric($deptFilter), fn ($q) => $q->where('department_id', (int) $deptFilter))
            ->when($statusFilter && in_array($statusFilter, ['pkwtt', 'pkwt', 'probation', 'intern'], true), fn ($q) => $q->where('employment_status', $statusFilter));
    }

    public function create(Request $request): Response
    {
        abort_unless($request->user()->canManageEmployees(), 403);

        return Inertia::render('karyawan/form', [
            'employee' => null,
            'options' => $this->formOptions($request->user()->accessibleBranchIds()),
        ]);
    }

    public function store(StoreEmployeeRequest $request): RedirectResponse
    {
        $user = $request->user();
        $companyId = Company::query()->value('id');
        $data = $request->validated();

        $employee = DB::transaction(function () use ($data, $companyId, $user): Employee {
            $employee = Employee::query()->create([
                'company_id' => $companyId,
                'branch_id' => $data['branch_id'],
                'department_id' => $data['department_id'] ?? null,
                'job_position_id' => $data['job_position_id'] ?? null,
                'manager_id' => $data['manager_id'] ?? null,
                'nip' => $data['nip'],
                'fingerprint_pin' => $data['fingerprint_pin'] ?? null,
                'full_name' => $data['full_name'],
                'work_email' => $data['work_email'],
                'phone' => $data['phone'] ?? null,
                'gender' => $data['gender'] ?? null,
                'birth_date' => $data['birth_date'] ?? null,
                'marital_status' => $data['marital_status'] ?? null,
                'address' => $data['address'] ?? null,
                'nik_encrypted' => $data['nik'] ?? null,
                'npwp_encrypted' => $data['npwp'] ?? null,
                'bank_name' => $data['bank_name'] ?? null,
                'bank_account_holder' => $data['bank_account_holder'] ?? null,
                'bank_account_encrypted' => $data['bank_account_number'] ?? null,
                'employment_status' => $data['employment_status'],
                'work_mode' => $data['work_mode'],
                'join_date' => $data['join_date'],
                'contract_end_date' => $data['contract_end_date'] ?? null,
                'ptkp_status' => $data['ptkp_status'],
                'bpjs_kes_active' => (bool) ($data['bpjs_kes_active'] ?? true),
                'bpjs_kes_number' => $data['bpjs_kes_number'] ?? null,
                'bpjs_tk_active' => (bool) ($data['bpjs_tk_active'] ?? true),
                'bpjs_tk_number' => $data['bpjs_tk_number'] ?? null,
                'is_active' => true,
            ]);

            if ($user->canViewCompensation() && isset($data['base_salary'])) {
                EmployeeCompensation::query()->create([
                    'employee_id' => $employee->id,
                    'effective_from' => $data['join_date'],
                    'base_salary' => (int) $data['base_salary'],
                    'fixed_allowance' => (int) ($data['fixed_allowance'] ?? 0),
                    'daily_meal_allowance' => (int) ($data['daily_meal_allowance'] ?? 0),
                    'daily_transport_allow' => (int) ($data['daily_transport_allow'] ?? 0),
                    'notes' => 'Kompensasi awal saat input karyawan',
                    'created_by' => $user->id,
                ]);
            }

            AuditLogger::record('employee.created', $employee, null, [
                'nip' => $employee->nip,
                'full_name' => $employee->full_name,
                'branch_id' => $employee->branch_id,
                'employment_status' => $employee->employment_status,
            ], actor: $user);

            return $employee;
        });

        return redirect()
            ->route('karyawan.show', $employee)
            ->with('success', "Karyawan {$employee->full_name} berhasil ditambahkan.");
    }

    public function show(Request $request, Employee $employee): Response
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        $isSelf = $user->employee?->id === $employee->id;

        if (! $isSelf && $allowed !== null && ! in_array((int) $employee->branch_id, $allowed, true)) {
            abort(403, 'Anda tidak memiliki akses ke data karyawan cabang ini.');
        }

        $employee->load([
            'branch:id,code,name,city,timezone',
            'department:id,name',
            'jobPosition:id,name,level_name',
            'manager:id,public_id,full_name,nip',
            'documents.attachment:id,public_id,original_name,mime_type,size_bytes,created_at',
        ]);

        $canManage = $user->canManageEmployees() && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true));
        $canViewComp = $user->canViewCompensation() || $isSelf;
        $canEditComp = $user->canViewCompensation();
        $canViewPrivate = $canManage || $isSelf || $canEditComp;

        return Inertia::render('karyawan/show', [
            'employee' => [
                'public_id' => $employee->public_id,
                'nip' => $employee->nip,
                'fingerprint_pin' => $canViewPrivate ? $employee->fingerprint_pin : null,
                'full_name' => $employee->full_name,
                'work_email' => $employee->work_email,
                'phone' => $canViewPrivate ? $employee->phone : null,
                'gender' => $canViewPrivate ? $employee->gender : null,
                'birth_date' => $canViewPrivate ? $employee->birth_date?->toDateString() : null,
                'marital_status' => $canViewPrivate ? $employee->marital_status : null,
                'address' => $canViewPrivate ? $employee->address : null,
                'nik_masked' => $canViewPrivate ? SensitiveData::mask($employee->nik_encrypted, 4, 4) : null,
                'npwp_masked' => $canViewPrivate ? SensitiveData::mask($employee->npwp_encrypted, 4, 3) : null,
                'bank_name' => $canViewPrivate ? $employee->bank_name : null,
                'bank_account_holder' => $canViewPrivate ? $employee->bank_account_holder : null,
                'bank_account_masked' => $canViewPrivate ? SensitiveData::mask($employee->bank_account_encrypted, 3, 4) : null,
                'employment_status' => $canViewPrivate ? $employee->employment_status : null,
                'work_mode' => $employee->work_mode,
                'join_date' => $canViewPrivate ? $employee->join_date?->toDateString() : null,
                'contract_end_date' => $canViewPrivate ? $employee->contract_end_date?->toDateString() : null,
                'resign_date' => $canViewPrivate ? $employee->resign_date?->toDateString() : null,
                'ptkp_status' => $canViewPrivate ? $employee->ptkp_status : null,
                'bpjs_kes_active' => $canViewPrivate ? $employee->bpjs_kes_active : null,
                'bpjs_kes_number' => $canViewPrivate ? $employee->bpjs_kes_number : null,
                'bpjs_tk_active' => $canViewPrivate ? $employee->bpjs_tk_active : null,
                'bpjs_tk_number' => $canViewPrivate ? $employee->bpjs_tk_number : null,
                'is_active' => $employee->is_active,
                'branch' => $employee->branch,
                'department' => $employee->department,
                'job_position' => $employee->jobPosition,
                'manager' => $employee->manager,
            ],
            'compensations' => $canViewComp
                ? $employee->compensations()->get()->map(fn (EmployeeCompensation $c) => [
                    'id' => $c->id,
                    'effective_from' => $c->effective_from?->toDateString(),
                    'effective_to' => $c->effective_to?->toDateString(),
                    'base_salary' => $c->base_salary,
                    'fixed_allowance' => $c->fixed_allowance,
                    'daily_meal_allowance' => $c->daily_meal_allowance,
                    'daily_transport_allow' => $c->daily_transport_allow,
                    'notes' => $c->notes,
                ])->all()
                : [],
            'documents' => ($canManage || $isSelf)
                ? $employee->documents->map(fn (EmployeeDocument $d) => [
                    'id' => $d->id,
                    'doc_type' => $d->doc_type,
                    'title' => $d->title,
                    'expires_at' => $d->expires_at?->toDateString(),
                    'file_name' => $d->attachment?->original_name,
                    'size_bytes' => $d->attachment?->size_bytes,
                    'download_url' => $d->attachment
                        ? URL::temporarySignedRoute(
                            'lampiran.signed',
                            now()->addMinutes((int) config('hris.signed_url_ttl_minutes', 15)),
                            ['attachment' => $d->attachment->public_id],
                        )
                        : null,
                ])->all()
                : [],
            'abilities' => [
                'edit' => $canManage,
                'view_private' => $canViewPrivate,
                'view_compensation' => $canViewComp,
                'edit_compensation' => $canEditComp,
                'upload_document' => $canManage,
            ],
        ]);
    }

    public function edit(Request $request, Employee $employee): Response
    {
        $user = $request->user();
        abort_unless($user->canManageEmployees(), 403);
        $allowed = $user->accessibleBranchIds();
        abort_unless($allowed === null || in_array((int) $employee->branch_id, $allowed, true), 403);

        return Inertia::render('karyawan/form', [
            'employee' => [
                'public_id' => $employee->public_id,
                'branch_id' => $employee->branch_id,
                'department_id' => $employee->department_id,
                'job_position_id' => $employee->job_position_id,
                'manager_id' => $employee->manager_id,
                'nip' => $employee->nip,
                'fingerprint_pin' => $employee->fingerprint_pin,
                'full_name' => $employee->full_name,
                'work_email' => $employee->work_email,
                'phone' => $employee->phone,
                'gender' => $employee->gender,
                'birth_date' => $employee->birth_date?->toDateString(),
                'marital_status' => $employee->marital_status,
                'address' => $employee->address,
                'nik_masked' => SensitiveData::mask($employee->nik_encrypted, 4, 4),
                'npwp_masked' => SensitiveData::mask($employee->npwp_encrypted, 4, 3),
                'bank_name' => $employee->bank_name,
                'bank_account_holder' => $employee->bank_account_holder,
                'bank_account_masked' => SensitiveData::mask($employee->bank_account_encrypted, 3, 4),
                'employment_status' => $employee->employment_status,
                'work_mode' => $employee->work_mode,
                'join_date' => $employee->join_date?->toDateString(),
                'contract_end_date' => $employee->contract_end_date?->toDateString(),
                'resign_date' => $employee->resign_date?->toDateString(),
                'ptkp_status' => $employee->ptkp_status,
                'bpjs_kes_active' => $employee->bpjs_kes_active,
                'bpjs_kes_number' => $employee->bpjs_kes_number,
                'bpjs_tk_active' => $employee->bpjs_tk_active,
                'bpjs_tk_number' => $employee->bpjs_tk_number,
                'is_active' => $employee->is_active,
            ],
            'options' => $this->formOptions($allowed, $employee->id),
        ]);
    }

    public function update(UpdateEmployeeRequest $request, Employee $employee): RedirectResponse
    {
        $data = $request->validated();
        $old = $employee->only(['full_name', 'branch_id', 'department_id', 'employment_status', 'work_mode', 'ptkp_status', 'is_active']);

        $payload = [
            'branch_id' => $data['branch_id'],
            'department_id' => $data['department_id'] ?? null,
            'job_position_id' => $data['job_position_id'] ?? null,
            'manager_id' => $data['manager_id'] ?? null,
            'nip' => $data['nip'],
            'fingerprint_pin' => $data['fingerprint_pin'] ?? null,
            'full_name' => $data['full_name'],
            'work_email' => $data['work_email'],
            'phone' => $data['phone'] ?? null,
            'gender' => $data['gender'] ?? null,
            'birth_date' => $data['birth_date'] ?? null,
            'marital_status' => $data['marital_status'] ?? null,
            'address' => $data['address'] ?? null,
            'bank_name' => $data['bank_name'] ?? null,
            'bank_account_holder' => $data['bank_account_holder'] ?? null,
            'employment_status' => $data['employment_status'],
            'work_mode' => $data['work_mode'],
            'join_date' => $data['join_date'],
            'contract_end_date' => $data['contract_end_date'] ?? null,
            'resign_date' => $data['resign_date'] ?? null,
            'ptkp_status' => $data['ptkp_status'],
            'bpjs_kes_active' => (bool) ($data['bpjs_kes_active'] ?? true),
            'bpjs_kes_number' => $data['bpjs_kes_number'] ?? null,
            'bpjs_tk_active' => (bool) ($data['bpjs_tk_active'] ?? true),
            'bpjs_tk_number' => $data['bpjs_tk_number'] ?? null,
            'is_active' => (bool) ($data['is_active'] ?? true),
        ];

        // Only replace encrypted identifiers when user explicitly enters a new value
        if (! empty($data['nik'])) {
            $payload['nik_encrypted'] = $data['nik'];
        }
        if (! empty($data['npwp'])) {
            $payload['npwp_encrypted'] = $data['npwp'];
        }
        if (! empty($data['bank_account_number'])) {
            $payload['bank_account_encrypted'] = $data['bank_account_number'];
        }

        $employee->update($payload);

        AuditLogger::record('employee.updated', $employee, $old, $employee->only(array_keys($old)));

        return redirect()
            ->route('karyawan.show', $employee)
            ->with('success', "Data {$employee->full_name} berhasil diperbarui.");
    }

    public function storeCompensation(Request $request, Employee $employee): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canViewCompensation(), 403);

        $data = $request->validate([
            'effective_from' => ['required', 'date'],
            'base_salary' => ['required', 'integer', 'min:0'],
            'fixed_allowance' => ['required', 'integer', 'min:0'],
            'daily_meal_allowance' => ['required', 'integer', 'min:0'],
            'daily_transport_allow' => ['required', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        DB::transaction(function () use ($employee, $data, $user): void {
            $prev = $employee->compensations()->whereNull('effective_to')->first();
            $comp = EmployeeCompensation::query()->create([
                'employee_id' => $employee->id,
                'effective_from' => $data['effective_from'],
                'base_salary' => $data['base_salary'],
                'fixed_allowance' => $data['fixed_allowance'],
                'daily_meal_allowance' => $data['daily_meal_allowance'],
                'daily_transport_allow' => $data['daily_transport_allow'],
                'notes' => $data['notes'] ?? null,
                'created_by' => $user->id,
            ]);

            if ($prev && $prev->effective_from->lt($comp->effective_from)) {
                $prev->update(['effective_to' => $comp->effective_from->copy()->subDay()->toDateString()]);
            }

            AuditLogger::record(
                'employee.salary_updated',
                $employee,
                $prev ? ['base_salary' => $prev->base_salary, 'fixed_allowance' => $prev->fixed_allowance] : null,
                ['base_salary' => $comp->base_salary, 'fixed_allowance' => $comp->fixed_allowance, 'effective_from' => $data['effective_from']],
                $data['notes'] ?? null,
                $user,
            );
        });

        return back()->with('success', 'Riwayat kompensasi baru berhasil disimpan dan dicatat ke audit log.');
    }

    public function storeDocument(Request $request, Employee $employee): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageEmployees(), 403);
        $allowed = $user->accessibleBranchIds();
        abort_unless($allowed === null || in_array((int) $employee->branch_id, $allowed, true), 403);

        $data = $request->validate([
            'doc_type' => ['required', 'in:ktp,npwp,pkwt,pkwtt,bpjs,certificate,other'],
            'title' => ['required', 'string', 'max:150'],
            'expires_at' => ['nullable', 'date'],
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:5120'],
        ]);

        $file = $data['file'];
        $disk = (string) config('hris.attachments_disk', 'private');
        $path = $file->store('employees/'.$employee->public_id, $disk);
        $safeOriginal = mb_substr((string) preg_replace('/[^\p{L}\p{N}._\- ]/u', '_', basename($file->getClientOriginalName())), 0, 200);
        $detectedMime = (string) ($file->getMimeType() ?: $file->getClientMimeType());

        DB::transaction(function () use ($employee, $data, $file, $disk, $path, $safeOriginal, $detectedMime, $user): void {
            $attachment = Attachment::query()->create([
                'public_id' => (string) Str::uuid(),
                'disk' => $disk,
                'storage_path' => $path,
                'original_name' => $safeOriginal !== '' ? $safeOriginal : 'document',
                'mime_type' => $detectedMime,
                'size_bytes' => (int) $file->getSize(),
                'sha256' => hash_file('sha256', (string) $file->getRealPath()) ?: null,
                'uploaded_by' => $user->id,
                'category' => 'contract',
            ]);

            $doc = EmployeeDocument::query()->create([
                'employee_id' => $employee->id,
                'attachment_id' => $attachment->id,
                'doc_type' => $data['doc_type'],
                'title' => $data['title'],
                'expires_at' => $data['expires_at'] ?? null,
            ]);

            AuditLogger::record('employee.document_uploaded', $doc, null, [
                'employee_nip' => $employee->nip,
                'doc_type' => $data['doc_type'],
                'title' => $data['title'],
            ], actor: $user);
        });

        return back()->with('success', 'Dokumen tersimpan aman di penyimpanan privat.');
    }

    public function revealPii(Request $request, Employee $employee): JsonResponse
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        $isSelf = $user->employee?->id === $employee->id;
        $canManage = $user->canManageEmployees() && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true));
        $canFinance = $user->canViewCompensation();

        abort_unless($isSelf || $canManage || $canFinance, 403, 'Anda tidak diizinkan membuka data sensitif karyawan ini.');

        $data = $request->validate([
            'field' => ['required', Rule::in(['nik', 'npwp', 'bank_account_number'])],
            'password' => ['required', 'current_password'],
            'reason' => ['nullable', 'string', 'max:200'],
        ]);

        $value = match ($data['field']) {
            'nik' => $employee->nik_encrypted,
            'npwp' => $employee->npwp_encrypted,
            'bank_account_number' => $employee->bank_account_encrypted,
        };

        // Log WHO revealed WHICH field and WHY — never store the plaintext value itself!
        AuditLogger::record(
            'employee.pii_revealed',
            $employee,
            null,
            [
                'employee_nip' => $employee->nip,
                'field' => $data['field'],
            ],
            $data['reason'] ?? 'Verifikasi data oleh pengguna terotorisasi',
            $user,
        );

        return response()
            ->json([
                'field' => $data['field'],
                'value' => $value,
                'auto_hide_seconds' => 20,
            ])
            ->header('Cache-Control', 'no-store, private');
    }

    public function destroy(Request $request, Employee $employee): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageEmployees(), 403);
        $allowed = $user->accessibleBranchIds();
        abort_unless($allowed === null || in_array((int) $employee->branch_id, $allowed, true), 403);

        $employee->update(['is_active' => false]);
        $employee->delete();

        AuditLogger::record('employee.archived', $employee, ['is_active' => true], ['is_active' => false], actor: $user);

        return redirect()->route('karyawan.index')->with('success', "Data {$employee->full_name} telah diarsipkan.");
    }

    /**
     * @param  list<int>|null  $allowedBranchIds
     * @return array<string, mixed>
     */
    private function formOptions(?array $allowedBranchIds, ?int $excludeEmployeeId = null): array
    {
        return [
            'branches' => Branch::query()
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('id', $allowedBranchIds))
                ->orderByDesc('is_head_office')
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'city']),
            'departments' => Department::query()->where('is_active', true)->orderBy('name')->get(['id', 'code', 'name']),
            'positions' => JobPosition::query()->orderByDesc('level_rank')->orderBy('name')->get(['id', 'code', 'name', 'level_name']),
            'managers' => Employee::query()
                ->where('is_active', true)
                ->when($excludeEmployeeId, fn ($q) => $q->where('id', '!=', $excludeEmployeeId))
                ->orderBy('full_name')
                ->get(['id', 'nip', 'full_name']),
        ];
    }
}
