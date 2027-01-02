<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Http\Requests\Hris\StoreEmployeeRequest;
use App\Http\Requests\Hris\UpdateEmployeeRequest;
use App\Models\Attachment;
use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeAsset;
use App\Models\EmployeeCompensation;
use App\Models\EmployeeDocument;
use App\Models\EmployeeEducation;
use App\Models\EmployeeFamilyMember;
use App\Models\EmployeeLoan;
use App\Models\JobPosition;
use App\Models\LeaveRequest;
use App\Models\Reimbursement;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\SensitiveData;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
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
        $positionFilter = $request->query('job_position_id');
        $expiringFilter = $canManage && $request->query('expiring') === '60';
        $missingPinFilter = $canManage && $request->boolean('missing_pin');
        $sort = (string) $request->query('sort', 'nip');
        $dir = strtolower((string) $request->query('dir', 'asc')) === 'desc' ? 'desc' : 'asc';

        $allowedSorts = $canManage
            ? ['nip', 'full_name', 'employment_status', 'join_date', 'branch_id']
            : ['nip', 'full_name', 'branch_id'];
        if (! in_array($sort, $allowedSorts, true)) {
            $sort = 'nip';
        }

        $query = $this->filteredQuery($allowedBranchIds, $search, $branchFilter, $deptFilter, $statusFilter, $canManage, $positionFilter)
            ->when(! $canManage, fn ($q) => $q->where('is_active', true))
            ->when($expiringFilter, function ($q): void {
                $today = now((string) config('hris.default_timezone', 'Asia/Jakarta'))->toDateString();
                $end = now((string) config('hris.default_timezone', 'Asia/Jakarta'))->addDays(60)->toDateString();
                $q->where('is_active', true)
                    ->whereNotNull('contract_end_date')
                    ->whereBetween('contract_end_date', [$today, $end]);
            })
            ->when($missingPinFilter, fn ($q) => $q->where('is_active', true)->whereNull('fingerprint_pin'))
            ->orderBy($sort, $dir);

        $tz = (string) config('hris.default_timezone', 'Asia/Jakarta');
        $today = now($tz)->toDateString();

        $paginator = $query->paginate(15)->withQueryString();
        $pageEmployeeIds = $paginator->getCollection()->pluck('id')->all();

        $onLeaveIds = [];
        $presentModes = [];
        if ($pageEmployeeIds !== []) {
            $onLeaveIds = LeaveRequest::query()
                ->whereIn('employee_id', $pageEmployeeIds)
                ->where('status', 'approved')
                ->whereDate('start_date', '<=', $today)
                ->whereDate('end_date', '>=', $today)
                ->pluck('employee_id')
                ->map(fn ($id) => (int) $id)
                ->all();

            $presentModes = AttendanceRecord::query()
                ->whereIn('employee_id', $pageEmployeeIds)
                ->whereDate('work_date', $today)
                ->whereNotNull('clock_in_at')
                ->whereIn('status', ['present', 'late', 'wfa'])
                ->get(['employee_id', 'work_mode', 'status'])
                ->mapWithKeys(fn (AttendanceRecord $r) => [
                    (int) $r->employee_id => ($r->status === 'wfa' || $r->work_mode === 'wfa') ? 'wfa' : 'hadir',
                ])
                ->all();
        }

        $now = now($tz);
        $employees = $paginator->through(function (Employee $emp) use ($canManage, $onLeaveIds, $presentModes, $now) {
            $todayStatus = null;
            if (in_array((int) $emp->id, $onLeaveIds, true)) {
                $todayStatus = 'cuti';
            } elseif (isset($presentModes[(int) $emp->id])) {
                $todayStatus = $presentModes[(int) $emp->id];
            }

            $tenureLabel = null;
            if ($emp->join_date !== null) {
                $months = (int) floor($emp->join_date->diffInMonths($now));
                if ($months >= 12) {
                    $years = intdiv($months, 12);
                    $tenureLabel = "{$years} thn";
                } elseif ($months >= 1) {
                    $tenureLabel = "{$months} bln";
                } else {
                    $tenureLabel = 'Baru';
                }
            }

            return [
                'public_id' => $emp->public_id,
                'nip' => $emp->nip,
                'fingerprint_pin' => $canManage ? $emp->fingerprint_pin : null,
                'full_name' => $emp->full_name,
                'work_email' => $emp->work_email,
                'avatar_url' => $emp->user?->avatarUrl(),
                'phone' => $canManage ? $emp->phone : null,
                'branch' => $emp->branch ? ['id' => $emp->branch->id, 'code' => $emp->branch->code, 'name' => $emp->branch->name] : null,
                'department' => $emp->department?->name,
                'job_position' => $emp->jobPosition?->name,
                'job_position_level' => $emp->jobPosition?->level_name,
                'manager' => $emp->manager ? ['public_id' => $emp->manager->public_id, 'full_name' => $emp->manager->full_name] : null,
                'employment_status' => $canManage ? $emp->employment_status : null,
                'work_mode' => $emp->work_mode,
                'today_status' => $todayStatus,
                'tenure_label' => $tenureLabel,
                'join_date' => $canManage ? $emp->join_date?->toDateString() : null,
                'is_active' => $emp->is_active,
            ];
        });

        return Inertia::render('karyawan/index', [
            'employees' => $employees,
            'filters' => [
                'q' => $search,
                'branch_id' => $branchFilter ? (string) $branchFilter : '',
                'department_id' => $deptFilter ? (string) $deptFilter : '',
                'job_position_id' => $positionFilter ? (string) $positionFilter : '',
                'status' => $statusFilter ? (string) $statusFilter : '',
                'expiring' => $expiringFilter ? '60' : '',
                'missing_pin' => $missingPinFilter ? '1' : '',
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
        $positionFilter = $request->query('job_position_id');

        $query = $this->filteredQuery($allowedBranchIds, $search, $branchFilter, $deptFilter, $statusFilter, true, $positionFilter);
        $count = (clone $query)->count();

        AuditLogger::record('employee.exported', null, null, [
            'count' => min($count, 5000),
            'filters' => compact('search', 'branchFilter', 'deptFilter', 'statusFilter'),
        ], null, $user);

        $filename = 'karyawan-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($query): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['NIP', 'Nama Lengkap', 'Email Kerja', 'No. HP', 'Cabang', 'Departemen', 'Jabatan', 'Status', 'Mode Kerja', 'PIN Mesin', 'Tanggal Bergabung', 'Aktif']);

            $written = 0;
            $query->chunkById(250, function ($rows) use ($out, &$written): bool {
                foreach ($rows as $emp) {
                    if ($written >= 5000) {
                        return false;
                    }

                    fputcsv($out, [
                        $this->safeCsvCell($emp->nip),
                        $this->safeCsvCell($emp->full_name),
                        $this->safeCsvCell($emp->work_email),
                        $this->safeCsvCell($emp->phone ?? ''),
                        $this->safeCsvCell($emp->branch?->name ?? ''),
                        $this->safeCsvCell($emp->department?->name ?? ''),
                        $this->safeCsvCell($emp->jobPosition?->name ?? ''),
                        $this->safeCsvCell(strtoupper($emp->employment_status)),
                        $this->safeCsvCell(strtoupper($emp->work_mode)),
                        $this->safeCsvCell($emp->fingerprint_pin ?? ''),
                        $emp->join_date?->toDateString() ?? '',
                        $emp->is_active ? 'Ya' : 'Tidak',
                    ]);
                    $written++;
                }

                return $written < 5000;
            });
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store, max-age=0',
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
        $skippedSelf = false;
        $revokedTotal = 0;
        $affectedIds = [];

        $updated = DB::transaction(function () use ($data, $allowedBranchIds, $isActive, $user, &$skippedSelf, &$revokedTotal, &$affectedIds): int {
            $targets = Employee::query()
                ->whereIn('public_id', $data['public_ids'])
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                ->lockForUpdate()
                ->get();

            $count = 0;
            foreach ($targets as $emp) {
                if (! $isActive && $emp->user_id !== null && (int) $emp->user_id === (int) $user->id) {
                    $skippedSelf = true;

                    continue;
                }

                $wasActive = (bool) $emp->is_active;
                $emp->update(['is_active' => $isActive]);
                if ($wasActive !== $isActive) {
                    $revokedTotal += $this->syncLinkedUserActiveState($emp, $isActive, $user);
                }
                $affectedIds[] = $emp->public_id;
                $count++;
            }

            AuditLogger::record('employee.bulk_'.$data['action'], null, null, [
                'count' => $count,
                'public_ids' => $affectedIds,
                'revoked_tokens_count' => $revokedTotal,
                'skipped_self' => $skippedSelf,
            ], null, $user);

            return $count;
        });

        $label = $isActive ? 'diaktifkan' : 'dinonaktifkan';
        $msg = "{$updated} data karyawan berhasil {$label}.";
        if (! $isActive && $revokedTotal > 0) {
            $msg .= " {$revokedTotal} token API dicabut.";
        }

        $redirect = back()->with('success', $msg);
        if ($skippedSelf) {
            $redirect->with('warning', 'Akun Anda sendiri dilewati karena tidak dapat dinonaktifkan mandiri.');
        }

        return $redirect;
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
    private function filteredQuery(?array $allowedBranchIds, string $search, mixed $branchFilter, mixed $deptFilter, mixed $statusFilter, bool $includePin = true, mixed $positionFilter = null)
    {
        return Employee::query()
            ->with(['branch:id,code,name', 'department:id,name', 'jobPosition:id,name,level_name', 'manager:id,public_id,full_name', 'user:id,avatar_attachment_id', 'user.avatar:id,public_id'])
            ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
            ->when($search !== '', function ($q) use ($search, $includePin): void {
                $like = '%'.$this->escapeLike(mb_strtolower($search)).'%';
                $q->where(function ($sub) use ($like, $includePin): void {
                    $sub->whereRaw("LOWER(full_name) LIKE ? ESCAPE '\\'", [$like])
                        ->orWhereRaw("LOWER(nip) LIKE ? ESCAPE '\\'", [$like])
                        ->orWhereRaw("LOWER(work_email) LIKE ? ESCAPE '\\'", [$like]);
                    if ($includePin) {
                        $sub->orWhereRaw("LOWER(COALESCE(fingerprint_pin, '')) LIKE ? ESCAPE '\\'", [$like]);
                    }
                });
            })
            ->when($branchFilter && is_numeric($branchFilter), fn ($q) => $q->where('branch_id', (int) $branchFilter))
            ->when($deptFilter && is_numeric($deptFilter), fn ($q) => $q->where('department_id', (int) $deptFilter))
            ->when($positionFilter && is_numeric($positionFilter), fn ($q) => $q->where('job_position_id', (int) $positionFilter))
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
                'npwp_type' => $data['npwp_type'] ?? null,
                'bank_name' => $data['bank_name'] ?? null,
                'bank_branch' => $data['bank_branch'] ?? null,
                'bank_account_holder' => $data['bank_account_holder'] ?? null,
                'bank_account_encrypted' => $data['bank_account_number'] ?? null,
                'employment_status' => $data['employment_status'],
                'work_mode' => $data['work_mode'],
                'join_date' => $data['join_date'],
                'contract_end_date' => $data['contract_end_date'] ?? null,
                'ptkp_status' => $data['ptkp_status'],
                'bpjs_kes_active' => (bool) ($data['bpjs_kes_active'] ?? true),
                'bpjs_kes_number' => $data['bpjs_kes_number'] ?? null,
                'bpjs_kes_faskes' => $data['bpjs_kes_faskes'] ?? null,
                'bpjs_kes_family_count' => (int) ($data['bpjs_kes_family_count'] ?? 0),
                'bpjs_tk_active' => (bool) ($data['bpjs_tk_active'] ?? true),
                'bpjs_tk_number' => $data['bpjs_tk_number'] ?? null,
                'bpjs_tk_npp' => $data['bpjs_tk_npp'] ?? null,
                'bpjs_tk_jht_active' => (bool) ($data['bpjs_tk_jht_active'] ?? true),
                'bpjs_tk_jp_active' => (bool) ($data['bpjs_tk_jp_active'] ?? true),
                'bpjs_tk_jkk_active' => (bool) ($data['bpjs_tk_jkk_active'] ?? true),
                'bpjs_tk_jkm_active' => (bool) ($data['bpjs_tk_jkm_active'] ?? true),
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
            'user:id,avatar_attachment_id',
            'user.avatar:id,public_id',
            'documents.attachment:id,public_id,original_name,mime_type,size_bytes,created_at',
        ]);

        $canManage = $user->canManageEmployees() && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true));
        $canViewComp = $user->canViewCompensation() || $isSelf;
        $canEditComp = $user->canViewCompensation();
        $canViewPrivate = $canManage || $isSelf || $canEditComp;
        $canEditPayrollInfo = $canManage || $canEditComp;

        $tz = (string) ($employee->branch?->timezone ?? config('hris.default_timezone', 'Asia/Jakarta'));
        $nowTz = Carbon::now($tz);
        $today = $nowTz->toDateString();
        $currentYear = $nowTz->year;
        $monthStart = $nowTz->copy()->startOfMonth()->toDateString();
        $monthEnd = $nowTz->copy()->endOfMonth()->toDateString();

        // Safe collaboration metadata for directory & colleague views (UU PDP compliant)
        $isOnLeaveToday = LeaveRequest::query()
            ->where('employee_id', $employee->id)
            ->where('status', 'approved')
            ->whereDate('start_date', '<=', $today)
            ->whereDate('end_date', '>=', $today)
            ->exists();

        $todayStatus = null;
        if ($isOnLeaveToday) {
            $todayStatus = 'cuti';
        } else {
            $todayAtt = AttendanceRecord::query()
                ->where('employee_id', $employee->id)
                ->whereDate('work_date', $today)
                ->whereNotNull('clock_in_at')
                ->whereIn('status', ['present', 'late', 'wfa'])
                ->first(['status', 'work_mode']);
            if ($todayAtt !== null) {
                $todayStatus = ($todayAtt->status === 'wfa' || $todayAtt->work_mode === 'wfa') ? 'wfa' : 'hadir';
            }
        }

        $tenureLabel = null;
        if ($employee->join_date !== null) {
            $totalMonths = (int) floor($employee->join_date->diffInMonths($nowTz));
            if ($totalMonths >= 12) {
                $years = intdiv($totalMonths, 12);
                $remMonths = $totalMonths % 12;
                $tenureLabel = $remMonths > 0 ? "{$years} thn {$remMonths} bln" : "{$years} thn";
            } elseif ($totalMonths >= 1) {
                $tenureLabel = "{$totalMonths} bln";
            } else {
                $tenureLabel = 'Baru';
            }
        }

        $subordinatesQuery = Employee::query()
            ->where('manager_id', $employee->id)
            ->where('is_active', true)
            ->when($allowed !== null, fn ($q) => $q->whereIn('branch_id', $allowed));
        $subordinatesTotal = (clone $subordinatesQuery)->count();
        $subordinates = $subordinatesQuery
            ->with(['jobPosition:id,name', 'department:id,name', 'user:id,avatar_attachment_id', 'user.avatar:id,public_id'])
            ->orderBy('full_name')
            ->limit(24)
            ->get()
            ->map(fn (Employee $sub) => [
                'public_id' => $sub->public_id,
                'full_name' => $sub->full_name,
                'nip' => $sub->nip,
                'avatar_url' => $sub->user?->avatarUrl(),
                'job_position' => $sub->jobPosition?->name,
                'department' => $sub->department?->name,
                'work_mode' => $sub->work_mode,
            ])
            ->values()
            ->all();

        $familyMembers = [];
        $educations = [];
        $assets = [];
        $timeManagement = null;
        $financeSummary = null;

        if ($canViewPrivate) {
            $familyMembers = $employee->familyMembers()
                ->get()
                ->map(fn (EmployeeFamilyMember $f) => [
                    'id' => $f->id,
                    'full_name' => $f->full_name,
                    'relationship' => $f->relationship,
                    'birth_date' => $f->birth_date?->toDateString(),
                    'nik_masked' => SensitiveData::mask($f->nik_encrypted, 4, 4),
                    'phone' => $f->phone,
                    'is_emergency_contact' => $f->is_emergency_contact,
                    'is_bpjs_dependent' => $f->is_bpjs_dependent,
                    'notes' => $f->notes,
                ])->all();

            $educations = $employee->educations()
                ->get()
                ->map(fn (EmployeeEducation $e) => [
                    'id' => $e->id,
                    'degree' => $e->degree,
                    'institution' => $e->institution,
                    'major' => $e->major,
                    'start_year' => $e->start_year,
                    'end_year' => $e->end_year,
                    'gpa' => $e->gpa,
                    'notes' => $e->notes,
                ])->all();

            $assets = $employee->assets()
                ->get()
                ->map(fn (EmployeeAsset $a) => [
                    'id' => $a->id,
                    'asset_name' => $a->asset_name,
                    'category' => $a->category,
                    'asset_code' => $a->asset_code,
                    'assigned_date' => $a->assigned_date->toDateString(),
                    'returned_date' => $a->returned_date?->toDateString(),
                    'condition' => $a->condition,
                    'status' => $a->status,
                    'notes' => $a->notes,
                ])->all();

            $monthAttendance = $employee->attendanceRecords()
                ->whereBetween('work_date', [$monthStart, $monthEnd])
                ->get(['status', 'late_minutes', 'work_minutes']);

            $attendanceRecords = $employee->attendanceRecords()
                ->limit(30)
                ->get()
                ->map(fn ($rec) => [
                    'id' => $rec->id,
                    'work_date' => $rec->work_date->toDateString(),
                    'work_mode' => $rec->work_mode,
                    'status' => $rec->status,
                    'clock_in_at' => $rec->clock_in_at?->setTimezone($tz)->format('H:i'),
                    'clock_out_at' => $rec->clock_out_at?->setTimezone($tz)->format('H:i'),
                    'late_minutes' => $rec->late_minutes,
                    'work_minutes' => $rec->work_minutes,
                    'needs_review' => $rec->needs_review,
                    'notes' => $rec->notes,
                ])->all();

            $overtimeRequests = $employee->overtimeRequests()
                ->with(['managerApprover:id,name', 'hrApprover:id,name'])
                ->limit(20)
                ->get()
                ->map(fn ($ot) => [
                    'id' => $ot->id,
                    'work_date' => $ot->work_date->toDateString(),
                    'start_time' => $ot->start_time,
                    'end_time' => $ot->end_time,
                    'duration_minutes' => $ot->duration_minutes,
                    'approved_minutes' => $ot->approved_minutes,
                    'effective_minutes' => $ot->effectiveMinutes(),
                    'reason' => $ot->reason,
                    'status' => $ot->status,
                    'approver_name' => $ot->hrApprover?->name ?? $ot->managerApprover?->name,
                ])->all();

            $approvedOtMinutesMonth = (int) $employee->overtimeRequests()
                ->where('status', 'approved')
                ->whereBetween('work_date', [$monthStart, $monthEnd])
                ->get()
                ->sum(fn ($ot) => $ot->effectiveMinutes());

            $leaveBalances = $employee->leaveBalances()
                ->with('leaveType:id,code,name')
                ->where('year', $currentYear)
                ->get()
                ->map(fn ($lb) => [
                    'id' => $lb->id,
                    'leave_type_name' => $lb->leaveType?->name ?? '-',
                    'quota_days' => (float) $lb->quota_days,
                    'carry_over' => (float) $lb->carry_over,
                    'used_days' => (float) $lb->used_days,
                    'remaining_days' => $lb->remainingDays(),
                ])->all();

            $leaveRequests = $employee->leaveRequests()
                ->with(['leaveType:id,code,name', 'managerApprover:id,name', 'hrApprover:id,name'])
                ->limit(20)
                ->get()
                ->map(fn ($lr) => [
                    'id' => $lr->id,
                    'leave_type_name' => $lr->leaveType?->name ?? '-',
                    'start_date' => $lr->start_date->toDateString(),
                    'end_date' => $lr->end_date->toDateString(),
                    'days_count' => (float) $lr->days_count,
                    'reason' => $lr->reason,
                    'status' => $lr->status,
                    'approver_name' => $lr->hrApprover?->name ?? $lr->managerApprover?->name,
                ])->all();

            $timeManagement = [
                'month_label' => $nowTz->translatedFormat('F Y'),
                'year' => $currentYear,
                'summary' => [
                    'present_days' => $monthAttendance->whereIn('status', ['present', 'late', 'wfa'])->count(),
                    'late_days' => $monthAttendance->where('status', 'late')->count(),
                    'late_minutes' => (int) $monthAttendance->sum('late_minutes'),
                    'absent_days' => $monthAttendance->where('status', 'absent')->count(),
                    'approved_overtime_minutes' => $approvedOtMinutesMonth,
                    'total_leave_remaining' => (float) collect($leaveBalances)->sum('remaining_days'),
                ],
                'attendance_records' => $attendanceRecords,
                'overtime_requests' => $overtimeRequests,
                'leave_balances' => $leaveBalances,
                'leave_requests' => $leaveRequests,
            ];
        }

        if ($canViewComp) {
            $loans = $employee->loans()
                ->with(['approver:id,name', 'installments'])
                ->orderByRaw("CASE status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 WHEN 'paid_off' THEN 2 ELSE 3 END")
                ->orderByDesc('id')
                ->limit(30)
                ->get()
                ->map(fn (EmployeeLoan $l) => [
                    'id' => $l->id,
                    'loan_type' => $l->loan_type,
                    'principal_amount' => $l->principal_amount,
                    'remaining_amount' => $l->remaining_amount,
                    'tenor_months' => $l->tenor_months,
                    'installment_amount' => $l->installment_amount,
                    'start_period' => $l->start_period,
                    'reason' => $l->reason,
                    'status' => $l->status,
                    'approver_name' => $l->approver?->name,
                    'paid_installments_count' => $l->installments->whereIn('status', ['deducted', 'paid'])->count(),
                    'created_at' => $l->created_at?->toISOString(),
                ])->all();

            $reimbursements = $employee->reimbursements()
                ->with(['category:id,name,code', 'financeApprover:id,name', 'managerApprover:id,name'])
                ->orderByDesc('transaction_date')
                ->orderByDesc('id')
                ->limit(30)
                ->get()
                ->map(fn (Reimbursement $r) => [
                    'public_id' => $r->public_id,
                    'category_name' => $r->category?->name ?? '-',
                    'transaction_date' => $r->transaction_date->toDateString(),
                    'merchant' => $r->merchant,
                    'amount' => $r->amount,
                    'approved_amount' => $r->approved_amount,
                    'effective_amount' => $r->effectiveAmount(),
                    'payout_method' => $r->payout_method,
                    'status' => $r->status,
                    'approver_name' => $r->financeApprover?->name ?? $r->managerApprover?->name,
                    'paid_at' => $r->paid_at?->toISOString(),
                ])->all();

            $allEmpLoans = EmployeeLoan::query()->where('employee_id', $employee->id);
            $allEmpReimb = Reimbursement::query()->where('employee_id', $employee->id);

            $financeSummary = [
                'summary' => [
                    'active_loan_count' => (int) (clone $allEmpLoans)->where('status', 'active')->count(),
                    'active_loan_remaining' => (int) (clone $allEmpLoans)->where('status', 'active')->sum('remaining_amount'),
                    'paid_off_loan_count' => (int) (clone $allEmpLoans)->where('status', 'paid_off')->count(),
                    'paid_off_loan_amount' => (int) (clone $allEmpLoans)->where('status', 'paid_off')->sum('principal_amount'),
                    'pending_reimb_count' => (int) (clone $allEmpReimb)->whereIn('status', ['pending_manager', 'pending_finance', 'approved'])->count(),
                    'paid_reimb_amount' => (int) (clone $allEmpReimb)->where('status', 'paid')->get(['amount', 'approved_amount'])->sum(fn ($r) => $r->effectiveAmount()),
                ],
                'loans' => $loans,
                'reimbursements' => $reimbursements,
            ];
        }

        return Inertia::render('karyawan/show', [
            'employee' => [
                'public_id' => $employee->public_id,
                'nip' => $employee->nip,
                'fingerprint_pin' => $canViewPrivate ? $employee->fingerprint_pin : null,
                'full_name' => $employee->full_name,
                'work_email' => $employee->work_email,
                'avatar_url' => $employee->user?->avatarUrl(),
                'phone' => $canViewPrivate ? $employee->phone : null,
                'gender' => $canViewPrivate ? $employee->gender : null,
                'birth_date' => $canViewPrivate ? $employee->birth_date?->toDateString() : null,
                'marital_status' => $canViewPrivate ? $employee->marital_status : null,
                'address' => $canViewPrivate ? $employee->address : null,
                'nik_masked' => $canViewPrivate ? SensitiveData::mask($employee->nik_encrypted, 4, 4) : null,
                'npwp_masked' => $canViewPrivate ? SensitiveData::mask($employee->npwp_encrypted, 4, 3) : null,
                'npwp_type' => $canViewPrivate ? $employee->npwp_type : null,
                'bank_name' => $canViewPrivate ? $employee->bank_name : null,
                'bank_branch' => $canViewPrivate ? $employee->bank_branch : null,
                'bank_account_holder' => $canViewPrivate ? $employee->bank_account_holder : null,
                'bank_account_masked' => $canViewPrivate ? SensitiveData::mask($employee->bank_account_encrypted, 3, 4) : null,
                'employment_status' => $canViewPrivate ? $employee->employment_status : null,
                'work_mode' => $employee->work_mode,
                'join_date' => $canViewPrivate ? $employee->join_date?->toDateString() : null,
                'contract_end_date' => $canViewPrivate ? $employee->contract_end_date?->toDateString() : null,
                'resign_date' => $canViewPrivate ? $employee->resign_date?->toDateString() : null,
                'ptkp_status' => $canViewPrivate ? $employee->ptkp_status : null,
                'tax_method' => $canViewPrivate ? ($employee->tax_method ?? 'gross') : null,
                'bpjs_kes_active' => $canViewPrivate ? $employee->bpjs_kes_active : null,
                'bpjs_kes_number' => $canViewPrivate ? $employee->bpjs_kes_number : null,
                'bpjs_kes_faskes' => $canViewPrivate ? $employee->bpjs_kes_faskes : null,
                'bpjs_kes_family_count' => $canViewPrivate ? $employee->bpjs_kes_family_count : null,
                'bpjs_tk_active' => $canViewPrivate ? $employee->bpjs_tk_active : null,
                'bpjs_tk_number' => $canViewPrivate ? $employee->bpjs_tk_number : null,
                'bpjs_tk_npp' => $canViewPrivate ? $employee->bpjs_tk_npp : null,
                'bpjs_tk_jht_active' => $canViewPrivate ? $employee->bpjs_tk_jht_active : null,
                'bpjs_tk_jp_active' => $canViewPrivate ? $employee->bpjs_tk_jp_active : null,
                'bpjs_tk_jkk_active' => $canViewPrivate ? $employee->bpjs_tk_jkk_active : null,
                'bpjs_tk_jkm_active' => $canViewPrivate ? $employee->bpjs_tk_jkm_active : null,
                'is_active' => $employee->is_active,
                'branch' => $employee->branch,
                'department' => $employee->department,
                'job_position' => $employee->jobPosition,
                'manager' => $employee->manager,
                'today_status' => $todayStatus,
                'tenure_label' => $tenureLabel,
            ],
            'subordinates' => $subordinates,
            'subordinatesTotal' => $subordinatesTotal,
            'familyMembers' => $familyMembers,
            'educations' => $educations,
            'assets' => $assets,
            'timeManagement' => $timeManagement,
            'financeSummary' => $financeSummary,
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
                'edit_personal' => $canManage || $isSelf,
                'view_private' => $canViewPrivate,
                'view_compensation' => $canViewComp,
                'edit_compensation' => $canEditComp,
                'edit_payroll_info' => $canEditPayrollInfo,
                'upload_document' => $canManage,
                'manage_assets' => $canManage,
            ],
            'offboardingChecklist' => $canManage ? $this->buildOffboardingChecklist($employee) : null,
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
                'npwp_type' => $employee->npwp_type,
                'bank_name' => $employee->bank_name,
                'bank_branch' => $employee->bank_branch,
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
                'bpjs_kes_faskes' => $employee->bpjs_kes_faskes,
                'bpjs_kes_family_count' => $employee->bpjs_kes_family_count,
                'bpjs_tk_active' => $employee->bpjs_tk_active,
                'bpjs_tk_number' => $employee->bpjs_tk_number,
                'bpjs_tk_npp' => $employee->bpjs_tk_npp,
                'bpjs_tk_jht_active' => $employee->bpjs_tk_jht_active,
                'bpjs_tk_jp_active' => $employee->bpjs_tk_jp_active,
                'bpjs_tk_jkk_active' => $employee->bpjs_tk_jkk_active,
                'bpjs_tk_jkm_active' => $employee->bpjs_tk_jkm_active,
                'is_active' => $employee->is_active,
            ],
            'options' => $this->formOptions($allowed, $employee->id),
        ]);
    }

    public function update(UpdateEmployeeRequest $request, Employee $employee): RedirectResponse
    {
        $data = $request->validated();
        $actor = $request->user();
        $old = $employee->only(['full_name', 'branch_id', 'department_id', 'employment_status', 'work_mode', 'ptkp_status', 'contract_end_date', 'resign_date', 'is_active']);
        $nextActive = (bool) ($data['is_active'] ?? true);

        if (! $nextActive && $employee->user_id !== null && (int) $employee->user_id === (int) $actor->id) {
            return back()->withErrors([
                'is_active' => 'Anda tidak dapat menonaktifkan akun Anda sendiri.',
            ]);
        }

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
            'npwp_type' => $data['npwp_type'] ?? null,
            'bank_name' => $data['bank_name'] ?? null,
            'bank_branch' => $data['bank_branch'] ?? null,
            'bank_account_holder' => $data['bank_account_holder'] ?? null,
            'employment_status' => $data['employment_status'],
            'work_mode' => $data['work_mode'],
            'join_date' => $data['join_date'],
            'contract_end_date' => $data['contract_end_date'] ?? null,
            'resign_date' => $data['resign_date'] ?? null,
            'ptkp_status' => $data['ptkp_status'],
            'bpjs_kes_active' => (bool) ($data['bpjs_kes_active'] ?? true),
            'bpjs_kes_number' => $data['bpjs_kes_number'] ?? null,
            'bpjs_kes_faskes' => $data['bpjs_kes_faskes'] ?? null,
            'bpjs_kes_family_count' => (int) ($data['bpjs_kes_family_count'] ?? 0),
            'bpjs_tk_active' => (bool) ($data['bpjs_tk_active'] ?? true),
            'bpjs_tk_number' => $data['bpjs_tk_number'] ?? null,
            'bpjs_tk_npp' => $data['bpjs_tk_npp'] ?? null,
            'bpjs_tk_jht_active' => (bool) ($data['bpjs_tk_jht_active'] ?? true),
            'bpjs_tk_jp_active' => (bool) ($data['bpjs_tk_jp_active'] ?? true),
            'bpjs_tk_jkk_active' => (bool) ($data['bpjs_tk_jkk_active'] ?? true),
            'bpjs_tk_jkm_active' => (bool) ($data['bpjs_tk_jkm_active'] ?? true),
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

        $wasActive = (bool) $employee->is_active;
        $revokedTokens = 0;

        DB::transaction(function () use ($employee, $payload, $wasActive, $nextActive, $actor, &$revokedTokens): void {
            $employee->update($payload);

            if ($wasActive !== $nextActive) {
                $revokedTokens = $this->syncLinkedUserActiveState($employee, $nextActive, $actor);
            }
        });

        $after = $employee->only(array_keys($old));
        if ($wasActive && ! $nextActive) {
            $after['user_account_deactivated'] = $employee->user_id !== null;
            $after['revoked_tokens_count'] = $revokedTokens;
        }

        AuditLogger::record('employee.updated', $employee, $old, $after, actor: $actor, request: $request);

        $redirect = redirect()
            ->route('karyawan.show', $employee)
            ->with('success', "Data {$employee->full_name} berhasil diperbarui.");

        if ($wasActive && ! $nextActive) {
            $warning = $this->formatOffboardingWarning($this->buildOffboardingChecklist($employee));
            if ($warning !== null) {
                $redirect->with('warning', $warning);
            }
        }

        return $redirect;
    }

    public function contractAction(Request $request, Employee $employee): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageEmployees(), 403);
        $allowed = $user->accessibleBranchIds();
        abort_unless($allowed === null || in_array((int) $employee->branch_id, $allowed, true), 403);

        $data = $request->validate([
            'action' => ['required', Rule::in(['extend', 'convert_pkwtt', 'end_contract'])],
            'new_contract_end_date' => ['nullable', 'required_if:action,extend', 'date'],
            'resign_date' => ['nullable', 'required_if:action,end_contract', 'date'],
            'note' => ['nullable', 'string', 'max:500'],
        ], [
            'new_contract_end_date.required_if' => 'Tanggal akhir kontrak baru wajib diisi.',
            'resign_date.required_if' => 'Tanggal efektif berakhir / resign wajib diisi.',
        ]);

        if (! $employee->is_active) {
            return back()->withErrors([
                'action' => 'Aksi kontrak hanya dapat dilakukan untuk karyawan aktif.',
            ]);
        }

        $action = $data['action'];
        $note = trim((string) ($data['note'] ?? ''));

        if ($action === 'extend') {
            return DB::transaction(function () use ($employee, $data, $note, $user, $request): RedirectResponse {
                /** @var Employee $locked */
                $locked = Employee::query()->lockForUpdate()->findOrFail($employee->id);
                if (! $locked->is_active || $locked->employment_status === 'pkwtt') {
                    return back()->withErrors([
                        'action' => 'Perpanjangan hanya berlaku untuk karyawan aktif non-PKWTT.',
                    ]);
                }

                if ($locked->join_date !== null && Carbon::parse($data['new_contract_end_date'])->lessThan($locked->join_date)) {
                    return back()->withErrors([
                        'new_contract_end_date' => 'Tanggal akhir kontrak baru tidak boleh sebelum tanggal bergabung.',
                    ]);
                }

                $old = $locked->only(['employment_status', 'contract_end_date']);
                $locked->update([
                    'contract_end_date' => $data['new_contract_end_date'],
                ]);

                AuditLogger::record(
                    'employee.contract_extended',
                    $locked,
                    $old,
                    $locked->only(['employment_status', 'contract_end_date']),
                    $note !== '' ? $note : 'Perpanjangan masa kontrak / evaluasi',
                    $user,
                    $request,
                );

                return back()->with(
                    'success',
                    "Kontrak {$locked->full_name} diperpanjang hingga ".Carbon::parse($data['new_contract_end_date'])->locale('id')->translatedFormat('j F Y').'.',
                );
            });
        }

        if ($action === 'convert_pkwtt') {
            return DB::transaction(function () use ($employee, $note, $user, $request): RedirectResponse {
                /** @var Employee $locked */
                $locked = Employee::query()->lockForUpdate()->findOrFail($employee->id);
                if (! $locked->is_active || $locked->employment_status === 'pkwtt') {
                    return back()->withErrors([
                        'action' => 'Karyawan tidak aktif atau sudah berstatus tetap (PKWTT).',
                    ]);
                }

                $old = $locked->only(['employment_status', 'contract_end_date']);
                $locked->update([
                    'employment_status' => 'pkwtt',
                    'contract_end_date' => null,
                ]);

                AuditLogger::record(
                    'employee.promoted_pkwtt',
                    $locked,
                    $old,
                    $locked->only(['employment_status', 'contract_end_date']),
                    $note !== '' ? $note : 'Pengangkatan karyawan tetap (PKWTT)',
                    $user,
                    $request,
                );

                return back()->with('success', "{$locked->full_name} berhasil diangkat menjadi karyawan tetap (PKWTT).");
            });
        }

        // end_contract / offboarding
        if ($employee->user_id !== null && (int) $employee->user_id === (int) $user->id) {
            return back()->withErrors([
                'action' => 'Anda tidak dapat mengakhiri kontrak akun Anda sendiri.',
            ]);
        }

        if ($employee->join_date !== null && Carbon::parse($data['resign_date'])->lessThan($employee->join_date)) {
            return back()->withErrors([
                'resign_date' => 'Tanggal berakhir tidak boleh sebelum tanggal bergabung.',
            ]);
        }

        $old = $employee->only(['employment_status', 'contract_end_date', 'resign_date', 'is_active']);
        $revokedTokens = 0;

        DB::transaction(function () use ($employee, $data, $user, &$revokedTokens): void {
            $employee->update([
                'is_active' => false,
                'resign_date' => $data['resign_date'],
            ]);
            $revokedTokens = $this->syncLinkedUserActiveState($employee, false, $user);
        });

        AuditLogger::record(
            'employee.contract_ended',
            $employee,
            $old,
            array_merge(
                $employee->only(['employment_status', 'contract_end_date', 'resign_date', 'is_active']),
                [
                    'user_account_deactivated' => $employee->user_id !== null,
                    'revoked_tokens_count' => $revokedTokens,
                ],
            ),
            $note !== '' ? $note : 'Pengakhiran kontrak / offboarding',
            $user,
            $request,
        );

        $redirect = back()->with(
            'success',
            "Kontrak {$employee->full_name} diakhiri & akun login dinonaktifkan".($revokedTokens > 0 ? " ({$revokedTokens} token API dicabut)." : '.'),
        );

        $warning = $this->formatOffboardingWarning($this->buildOffboardingChecklist($employee));
        if ($warning !== null) {
            $redirect->with('warning', $warning);
        }

        return $redirect;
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
            Employee::query()->lockForUpdate()->findOrFail($employee->id);

            $prev = $employee->compensations()->whereNull('effective_to')->orderByDesc('effective_from')->first();
            $newEffective = Carbon::parse($data['effective_from'])->startOfDay();

            if ($prev && $newEffective->lessThanOrEqualTo($prev->effective_from)) {
                throw ValidationException::withMessages([
                    'effective_from' => 'Tanggal berlaku harus setelah kompensasi aktif saat ini ('.$prev->effective_from->toDateString().').',
                ]);
            }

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

            if ($prev) {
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
            'doc_type' => ['required', 'in:ktp,kk,npwp,ijazah,pkwt,pkwtt,sk,bpjs,sim,certificate,other'],
            'title' => ['required', 'string', 'max:150'],
            'expires_at' => ['nullable', 'date'],
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:5120'],
        ]);

        $file = $data['file'];
        $disk = (string) config('hris.attachments_disk', 'private');
        $path = $file->store('employees/'.$employee->public_id, $disk);
        $safeOriginal = mb_substr((string) preg_replace('/[^\p{L}\p{N}._\- ]/u', '_', basename($file->getClientOriginalName())), 0, 200);
        $detectedMime = (string) ($file->getMimeType() ?: $file->getClientMimeType());

        try {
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
        } catch (\Throwable $e) {
            if (is_string($path) && $path !== '') {
                Storage::disk($disk)->delete($path);
            }

            throw $e;
        }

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

        if ($employee->user_id !== null && (int) $employee->user_id === (int) $user->id) {
            return back()->with('error', 'Anda tidak dapat mengarsipkan akun Anda sendiri.');
        }

        $revokedTokens = 0;
        DB::transaction(function () use ($employee, $user, &$revokedTokens): void {
            $employee->update(['is_active' => false]);
            $revokedTokens = $this->syncLinkedUserActiveState($employee, false, $user);
            $employee->delete();
        });

        AuditLogger::record(
            'employee.archived',
            $employee,
            ['is_active' => true],
            [
                'is_active' => false,
                'user_account_deactivated' => $employee->user_id !== null,
                'revoked_tokens_count' => $revokedTokens,
            ],
            actor: $user,
            request: $request,
        );

        $redirect = redirect()->route('karyawan.index')->with('success', "Data {$employee->full_name} telah diarsipkan.");
        $warnings = [];
        $offboardingWarning = $this->formatOffboardingWarning($this->buildOffboardingChecklist($employee));
        if ($offboardingWarning !== null) {
            $warnings[] = $offboardingWarning;
        }
        $activeSubordinates = $employee->subordinates()->where('is_active', true)->count();
        $headedDepts = Department::query()->where('head_employee_id', $employee->id)->count();
        if ($activeSubordinates > 0) {
            $warnings[] = "{$activeSubordinates} bawahan aktif masih mengarah ke karyawan ini.";
        }
        if ($headedDepts > 0) {
            $warnings[] = "Masih tercatat sebagai kepala {$headedDepts} departemen.";
        }
        if ($warnings !== []) {
            $redirect->with('warning', implode(' ', $warnings));
        }

        return $redirect;
    }

    private function syncLinkedUserActiveState(Employee $employee, bool $isActive, User $actor): int
    {
        if ($employee->user_id === null) {
            return 0;
        }

        /** @var User|null $linkedUser */
        $linkedUser = User::query()->find($employee->user_id);
        if ($linkedUser === null || (int) $linkedUser->id === (int) $actor->id) {
            return 0;
        }

        if (! $isActive) {
            $revokedCount = $linkedUser->tokens()->count();
            $linkedUser->tokens()->delete();
            $linkedUser->forceFill(['is_active' => false])->saveQuietly();

            return $revokedCount;
        }

        $linkedUser->forceFill(['is_active' => true])->saveQuietly();

        return 0;
    }

    /**
     * @return array{
     *     unreturned_assets: int,
     *     active_loans: int,
     *     active_loans_remaining: int,
     *     pending_leaves: int,
     *     pending_overtimes: int,
     *     pending_reimbursements: int,
     * }
     */
    private function buildOffboardingChecklist(Employee $employee): array
    {
        return [
            'unreturned_assets' => $employee->assets()->where('status', 'borrowed')->count(),
            'active_loans' => $employee->loans()->whereIn('status', ['active', 'pending'])->count(),
            'active_loans_remaining' => (int) $employee->loans()->where('status', 'active')->sum('remaining_amount'),
            'pending_leaves' => $employee->leaveRequests()->whereIn('status', ['pending_manager', 'pending_hr'])->count(),
            'pending_overtimes' => $employee->overtimeRequests()->whereIn('status', ['pending_manager', 'pending_hr'])->count(),
            'pending_reimbursements' => $employee->reimbursements()->whereIn('status', ['pending_manager', 'pending_finance'])->count(),
        ];
    }

    /**
     * @param  array{
     *     unreturned_assets: int,
     *     active_loans: int,
     *     active_loans_remaining: int,
     *     pending_leaves: int,
     *     pending_overtimes: int,
     *     pending_reimbursements: int,
     * }  $checklist
     */
    private function formatOffboardingWarning(array $checklist): ?string
    {
        $items = [];
        if ($checklist['unreturned_assets'] > 0) {
            $items[] = "{$checklist['unreturned_assets']} aset belum dikembalikan";
        }
        if ($checklist['active_loans'] > 0) {
            $items[] = "{$checklist['active_loans']} kasbon aktif/pending";
        }
        $pendingReq = $checklist['pending_leaves'] + $checklist['pending_overtimes'] + $checklist['pending_reimbursements'];
        if ($pendingReq > 0) {
            $items[] = "{$pendingReq} pengajuan masih pending";
        }

        if ($items === []) {
            return null;
        }

        return 'Perhatian offboarding: masih terdapat '.implode(', ', $items).'. Segera tindak lanjuti di tab terkait.';
    }

    public function updatePayrollInfo(Request $request, Employee $employee): RedirectResponse
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        $canManage = $user->canManageEmployees() && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true));
        abort_unless($canManage || $user->canViewCompensation(), 403);

        $data = $request->validate([
            'ptkp_status' => ['required', Rule::in(['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'])],
            'tax_method' => ['nullable', Rule::in(['gross', 'gross_up', 'nett'])],
            'npwp_type' => ['nullable', Rule::in(['personal', 'joint', 'none'])],
            'npwp' => ['nullable', 'string', 'max:40'],
            'bank_name' => ['nullable', 'string', 'max:60'],
            'bank_branch' => ['nullable', 'string', 'max:120'],
            'bank_account_holder' => ['nullable', 'string', 'max:160'],
            'bank_account_number' => ['nullable', 'string', 'max:60'],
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
        ]);

        $payload = [
            'ptkp_status' => $data['ptkp_status'],
            'tax_method' => $data['tax_method'] ?? 'gross',
            'npwp_type' => $data['npwp_type'] ?? null,
            'bank_name' => $data['bank_name'] ?? null,
            'bank_branch' => $data['bank_branch'] ?? null,
            'bank_account_holder' => $data['bank_account_holder'] ?? null,
            'bpjs_kes_active' => (bool) ($data['bpjs_kes_active'] ?? false),
            'bpjs_kes_number' => $data['bpjs_kes_number'] ?? null,
            'bpjs_kes_faskes' => $data['bpjs_kes_faskes'] ?? null,
            'bpjs_kes_family_count' => (int) ($data['bpjs_kes_family_count'] ?? 0),
            'bpjs_tk_active' => (bool) ($data['bpjs_tk_active'] ?? false),
            'bpjs_tk_number' => $data['bpjs_tk_number'] ?? null,
            'bpjs_tk_npp' => $data['bpjs_tk_npp'] ?? null,
            'bpjs_tk_jht_active' => (bool) ($data['bpjs_tk_jht_active'] ?? false),
            'bpjs_tk_jp_active' => (bool) ($data['bpjs_tk_jp_active'] ?? false),
            'bpjs_tk_jkk_active' => (bool) ($data['bpjs_tk_jkk_active'] ?? false),
            'bpjs_tk_jkm_active' => (bool) ($data['bpjs_tk_jkm_active'] ?? false),
        ];

        if (! empty($data['npwp'])) {
            $payload['npwp_encrypted'] = $data['npwp'];
        }
        if (! empty($data['bank_account_number'])) {
            $payload['bank_account_encrypted'] = $data['bank_account_number'];
        }

        $employee->update($payload);

        AuditLogger::record('employee.payroll_info_updated', $employee, null, [
            'ptkp_status' => $employee->ptkp_status,
            'bpjs_kes_active' => $employee->bpjs_kes_active,
            'bpjs_tk_active' => $employee->bpjs_tk_active,
            'bank_name' => $employee->bank_name,
        ], actor: $user);

        return back()->with('success', 'Detail BPJS, NPWP, dan rekening bank berhasil diperbarui.');
    }

    public function storeFamily(Request $request, Employee $employee): RedirectResponse
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        $isSelf = $user->employee?->id === $employee->id;
        $canManage = $user->canManageEmployees() && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true));
        abort_unless($canManage || $isSelf, 403);

        $data = $request->validate([
            'full_name' => ['required', 'string', 'max:160'],
            'relationship' => ['required', Rule::in(['spouse', 'child', 'parent', 'sibling', 'other'])],
            'birth_date' => ['nullable', 'date'],
            'nik' => ['nullable', 'string', 'max:32'],
            'phone' => ['nullable', 'string', 'max:40'],
            'is_emergency_contact' => ['boolean'],
            'is_bpjs_dependent' => ['boolean'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $member = $employee->familyMembers()->create([
            'full_name' => $data['full_name'],
            'relationship' => $data['relationship'],
            'birth_date' => $data['birth_date'] ?? null,
            'nik_encrypted' => ! empty($data['nik']) ? $data['nik'] : null,
            'phone' => $data['phone'] ?? null,
            'is_emergency_contact' => (bool) ($data['is_emergency_contact'] ?? false),
            'is_bpjs_dependent' => (bool) ($data['is_bpjs_dependent'] ?? false),
            'notes' => $data['notes'] ?? null,
        ]);

        AuditLogger::record('employee.family_added', $member, null, [
            'employee_nip' => $employee->nip,
            'relationship' => $member->relationship,
        ], actor: $user);

        return back()->with('success', 'Data anggota keluarga berhasil ditambahkan.');
    }

    public function destroyFamily(Request $request, Employee $employee, EmployeeFamilyMember $family): RedirectResponse
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        $isSelf = $user->employee?->id === $employee->id;
        $canManage = $user->canManageEmployees() && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true));
        abort_unless(($canManage || $isSelf) && (int) $family->employee_id === (int) $employee->id, 403);

        $family->delete();

        AuditLogger::record('employee.family_removed', $employee, null, [
            'family_id' => $family->id,
        ], actor: $user);

        return back()->with('success', 'Data anggota keluarga dihapus.');
    }

    public function storeEducation(Request $request, Employee $employee): RedirectResponse
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        $isSelf = $user->employee?->id === $employee->id;
        $canManage = $user->canManageEmployees() && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true));
        abort_unless($canManage || $isSelf, 403);

        $data = $request->validate([
            'degree' => ['required', Rule::in(['sd', 'smp', 'sma', 'd1', 'd2', 'd3', 'd4', 's1', 's2', 's3', 'other'])],
            'institution' => ['required', 'string', 'max:160'],
            'major' => ['nullable', 'string', 'max:120'],
            'start_year' => ['nullable', 'integer', 'min:1950', 'max:2100'],
            'end_year' => ['nullable', 'integer', 'min:1950', 'max:2100'],
            'gpa' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string', 'max:255'],
        ]);

        $edu = $employee->educations()->create($data);

        AuditLogger::record('employee.education_added', $edu, null, [
            'employee_nip' => $employee->nip,
            'degree' => $edu->degree,
            'institution' => $edu->institution,
        ], actor: $user);

        return back()->with('success', 'Riwayat pendidikan berhasil ditambahkan.');
    }

    public function destroyEducation(Request $request, Employee $employee, EmployeeEducation $education): RedirectResponse
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        $isSelf = $user->employee?->id === $employee->id;
        $canManage = $user->canManageEmployees() && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true));
        abort_unless(($canManage || $isSelf) && (int) $education->employee_id === (int) $employee->id, 403);

        $education->delete();

        AuditLogger::record('employee.education_removed', $employee, null, [
            'education_id' => $education->id,
        ], actor: $user);

        return back()->with('success', 'Riwayat pendidikan dihapus.');
    }

    public function storeAsset(Request $request, Employee $employee): RedirectResponse
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        abort_unless($user->canManageEmployees() && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true)), 403);

        $data = $request->validate([
            'asset_name' => ['required', 'string', 'max:160'],
            'category' => ['required', Rule::in(['laptop', 'phone', 'monitor', 'peripheral', 'vehicle', 'access_card', 'uniform', 'other'])],
            'asset_code' => ['nullable', 'string', 'max:60'],
            'assigned_date' => ['required', 'date'],
            'condition' => ['required', Rule::in(['good', 'fair', 'damaged', 'lost'])],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $asset = $employee->assets()->create([
            ...$data,
            'status' => 'borrowed',
            'created_by' => $user->id,
        ]);

        AuditLogger::record('employee.asset_assigned', $asset, null, [
            'employee_nip' => $employee->nip,
            'asset_name' => $asset->asset_name,
            'asset_code' => $asset->asset_code,
        ], actor: $user);

        return back()->with('success', 'Aset kantor berhasil dicatat pada karyawan.');
    }

    public function updateAsset(Request $request, Employee $employee, EmployeeAsset $asset): RedirectResponse
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        abort_unless(
            $user->canManageEmployees()
                && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true))
                && (int) $asset->employee_id === (int) $employee->id,
            403
        );

        $data = $request->validate([
            'status' => ['required', Rule::in(['borrowed', 'returned', 'damaged', 'lost'])],
            'condition' => ['required', Rule::in(['good', 'fair', 'damaged', 'lost'])],
            'returned_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $returnedDate = $data['status'] === 'returned'
            ? ($data['returned_date'] ?? now()->toDateString())
            : ($data['status'] === 'borrowed' ? null : ($data['returned_date'] ?? null));

        $asset->update([
            'status' => $data['status'],
            'condition' => $data['condition'],
            'returned_date' => $returnedDate,
            'notes' => $data['notes'] ?? $asset->notes,
        ]);

        AuditLogger::record('employee.asset_updated', $asset, null, [
            'employee_nip' => $employee->nip,
            'status' => $asset->status,
            'condition' => $asset->condition,
        ], actor: $user);

        return back()->with('success', 'Status aset berhasil diperbarui.');
    }

    public function destroyAsset(Request $request, Employee $employee, EmployeeAsset $asset): RedirectResponse
    {
        $user = $request->user();
        $allowed = $user->accessibleBranchIds();
        abort_unless(
            $user->canManageEmployees()
                && ($allowed === null || in_array((int) $employee->branch_id, $allowed, true))
                && (int) $asset->employee_id === (int) $employee->id,
            403
        );

        $asset->delete();

        AuditLogger::record('employee.asset_removed', $employee, null, [
            'asset_id' => $asset->id,
            'asset_name' => $asset->asset_name,
        ], actor: $user);

        return back()->with('success', 'Data aset berhasil dihapus.');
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

    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }

    /**
     * Neutralize CSV formula injection in Excel/Sheets (leading =, +, -, @, tab, CR).
     */
    private function safeCsvCell(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }
}
