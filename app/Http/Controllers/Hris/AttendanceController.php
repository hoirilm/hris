<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\AttendanceImport;
use App\Models\AttendanceRecord;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\FingerprintLog;
use App\Models\Holiday;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\OvertimeRequest;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use App\Services\FingerprintImportService;
use App\Services\LeaveService;
use App\Services\OvertimeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AttendanceController extends Controller
{
    public function __construct(
        private readonly AttendanceService $attendanceService,
        private readonly FingerprintImportService $fingerprintService,
        private readonly LeaveService $leaveService,
        private readonly OvertimeService $overtimeService,
    ) {}

    public function index(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();
        $user->loadMissing(['roles', 'branchScopes', 'employee.branch', 'employee.workSchedule', 'employee.manager:id,full_name']);

        $companyId = (int) Company::query()->value('id');
        $employee = $user->employee;
        $canManageAttendance = $user->canManageAttendance();
        $canApproveTeam = $user->canApproveTeam();
        $allowedBranchIds = $user->accessibleBranchIds();

        $allowedTabs = ['absen', 'cuti', 'lembur'];
        if ($canApproveTeam) {
            $allowedTabs[] = 'persetujuan';
        }
        if ($canManageAttendance) {
            $allowedTabs[] = 'rekap';
            $allowedTabs[] = 'fingerprint';
        }

        $activeTab = (string) $request->query('tab', 'absen');
        if (! in_array($activeTab, $allowedTabs, true)) {
            $activeTab = 'absen';
        }

        $branchTz = $employee?->branch?->timezone ?? (string) config('hris.default_timezone', 'Asia/Jakarta');
        $today = Carbon::now($branchTz)->toDateString();
        $currentYear = (int) Carbon::now($branchTz)->year;
        $monthParam = (string) $request->query('month', Carbon::now($branchTz)->format('Y-m'));
        if (preg_match('/^\d{4}-\d{2}$/', $monthParam) !== 1) {
            $monthParam = Carbon::now($branchTz)->format('Y-m');
        }
        $monthStart = Carbon::createFromFormat('Y-m-d', $monthParam.'-01', $branchTz)->startOfMonth();
        $monthEnd = $monthStart->copy()->endOfMonth();

        // --- Personal attendance ---
        $schedule = $employee !== null ? $this->attendanceService->resolveSchedule($employee) : null;
        $todayRecord = null;
        $myHistory = [];
        $myLeaveBalances = [];
        $myLeaveRequests = [];
        $myOvertimeRequests = [];

        if ($employee !== null) {
            $rec = AttendanceRecord::query()
                ->with(['clockInSelfie:id,public_id,original_name', 'clockOutSelfie:id,public_id,original_name'])
                ->where('employee_id', $employee->id)
                ->whereDate('work_date', $today)
                ->first();

            $todayRecord = $rec !== null ? $this->serializeAttendance($rec, $branchTz) : null;

            $myHistory = AttendanceRecord::query()
                ->with(['clockInSelfie:id,public_id,original_name', 'clockOutSelfie:id,public_id,original_name'])
                ->where('employee_id', $employee->id)
                ->whereBetween('work_date', [$monthStart->toDateString(), $monthEnd->toDateString()])
                ->orderByDesc('work_date')
                ->get()
                ->map(fn (AttendanceRecord $r) => $this->serializeAttendance($r, $branchTz))
                ->all();

            $annualType = LeaveType::query()
                ->where('company_id', $companyId)
                ->where('code', 'annual')
                ->first();

            if ($annualType !== null) {
                $balance = $this->leaveService->ensureBalance($employee, $annualType, $currentYear);
                $myLeaveBalances[] = [
                    'leave_type' => $annualType->name,
                    'year' => $balance->year,
                    'quota_days' => (float) $balance->quota_days,
                    'carry_over' => (float) $balance->carry_over,
                    'used_days' => (float) $balance->used_days,
                    'remaining_days' => $balance->remainingDays(),
                ];
            }

            $myLeaveRequests = LeaveRequest::query()
                ->with(['employee.manager:id,full_name', 'leaveType:id,code,name,is_paid', 'delegateEmployee:id,full_name', 'attachment:id,public_id,original_name,mime_type', 'managerApprover:id,name', 'hrApprover:id,name'])
                ->where('employee_id', $employee->id)
                ->orderByDesc('id')
                ->limit(30)
                ->get()
                ->map(fn (LeaveRequest $lr) => $this->serializeLeaveRequest($lr))
                ->all();

            $myOvertimeRequests = OvertimeRequest::query()
                ->with(['employee.manager:id,full_name', 'attachment:id,public_id,original_name,mime_type', 'managerApprover:id,name', 'hrApprover:id,name'])
                ->where('employee_id', $employee->id)
                ->orderByDesc('id')
                ->limit(30)
                ->get()
                ->map(fn (OvertimeRequest $ot) => $this->serializeOvertimeRequest($ot))
                ->all();
        }

        // --- Leave types & delegate options ---
        $leaveTypes = LeaveType::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->orderBy('id')
            ->get(['id', 'code', 'name', 'default_quota_days', 'deducts_annual', 'is_paid', 'requires_attachment']);

        $delegateOptions = $employee !== null
            ? Employee::query()
                ->where('company_id', $companyId)
                ->where('is_active', true)
                ->where('id', '!=', $employee->id)
                ->where('branch_id', $employee->branch_id)
                ->orderBy('full_name')
                ->get(['id', 'nip', 'full_name'])
            : collect();

        // --- Approval queues ---
        $pendingLeaves = [];
        $pendingOvertimes = [];
        if ($canApproveTeam) {
            $subIds = $user->subordinateEmployeeIds();

            $pendingLeaveQuery = LeaveRequest::query()
                ->with(['employee:id,public_id,nip,full_name,branch_id,manager_id', 'employee.branch:id,code,name', 'employee.manager:id,full_name', 'leaveType:id,code,name,is_paid', 'delegateEmployee:id,full_name', 'attachment:id,public_id,original_name,mime_type', 'managerApprover:id,name', 'hrApprover:id,name'])
                ->whereIn('status', ['pending_manager', 'pending_hr'])
                ->orderBy('start_date');

            $pendingOvertimeQuery = OvertimeRequest::query()
                ->with(['employee:id,public_id,nip,full_name,branch_id,manager_id', 'employee.branch:id,code,name,timezone', 'employee.manager:id,full_name', 'attachment:id,public_id,original_name,mime_type', 'managerApprover:id,name', 'hrApprover:id,name'])
                ->whereIn('status', ['pending_manager', 'pending_hr'])
                ->orderBy('work_date');

            if ($canManageAttendance) {
                if ($allowedBranchIds !== null) {
                    $pendingLeaveQuery->whereHas('employee', fn ($q) => $q->whereIn('branch_id', $allowedBranchIds));
                    $pendingOvertimeQuery->whereHas('employee', fn ($q) => $q->whereIn('branch_id', $allowedBranchIds));
                }
            } else {
                $pendingLeaveQuery->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
                $pendingOvertimeQuery->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
            }

            if (! $user->hasRole('super_admin') && $employee !== null) {
                $pendingLeaveQuery->where('employee_id', '!=', $employee->id);
                $pendingOvertimeQuery->where('employee_id', '!=', $employee->id);
            }

            $pendingLeaves = $pendingLeaveQuery->get()->map(fn (LeaveRequest $lr) => $this->serializeLeaveRequest($lr, true))->all();
            $pendingOvertimeModels = $pendingOvertimeQuery->get();

            // Batch-load attendance records for pending overtimes (zero N+1)
            $attMap = [];
            if ($pendingOvertimeModels->isNotEmpty()) {
                $empIds = $pendingOvertimeModels->pluck('employee_id')->unique()->values()->all();
                $dates = $pendingOvertimeModels->map(fn (OvertimeRequest $ot) => $ot->work_date->toDateString())->unique()->values()->all();
                $matchedRecords = AttendanceRecord::query()
                    ->with(['clockInSelfie:id,public_id,mime_type', 'clockOutSelfie:id,public_id,mime_type'])
                    ->whereIn('employee_id', $empIds)
                    ->whereIn('work_date', $dates)
                    ->get();
                foreach ($matchedRecords as $mr) {
                    $attMap[$mr->employee_id.':'.$mr->work_date->toDateString()] = $mr;
                }
            }

            $pendingOvertimes = $pendingOvertimeModels
                ->map(fn (OvertimeRequest $ot) => $this->serializeOvertimeRequest(
                    $ot,
                    true,
                    $attMap[$ot->employee_id.':'.$ot->work_date->toDateString()] ?? null,
                    true,
                ))
                ->all();
        }

        // --- HR Recap & Fingerprint Import ---
        $recapDate = (string) $request->query('date', $today);
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $recapDate) !== 1) {
            $recapDate = $today;
        }
        $recapBranchId = $request->query('branch_id');
        $reviewOnly = $request->boolean('needs_review');

        $branches = [];
        $recapRecords = [];
        $recapSummary = ['total_active' => 0, 'present' => 0, 'late' => 0, 'wfa' => 0, 'leave_sick' => 0, 'needs_review' => 0];
        $branchEmployees = [];
        $holidays = [];
        $imports = [];

        if ($canManageAttendance) {
            $branches = Branch::query()
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('id', $allowedBranchIds))
                ->where('is_active', true)
                ->orderByDesc('is_head_office')
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'timezone', 'geofence_radius_m']);

            $recapQuery = AttendanceRecord::query()
                ->with([
                    'employee:id,public_id,nip,full_name,fingerprint_pin,department_id',
                    'employee.department:id,name',
                    'branch:id,code,name,timezone',
                    'clockInSelfie:id,public_id,original_name',
                    'clockOutSelfie:id,public_id,original_name',
                    'reviewer:id,name',
                ])
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                ->when($recapBranchId && is_numeric($recapBranchId), fn ($q) => $q->where('branch_id', (int) $recapBranchId))
                ->whereDate('work_date', $recapDate)
                ->when($reviewOnly, fn ($q) => $q->where('needs_review', true))
                ->orderBy('branch_id')
                ->orderBy('employee_id');

            $recapModels = $recapQuery->get();
            $recapRecords = $recapModels->map(fn (AttendanceRecord $r) => $this->serializeAttendance(
                $r,
                $r->branch?->timezone ?? $branchTz,
                true,
            ))->all();

            $activeEmpQuery = Employee::query()
                ->where('is_active', true)
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                ->when($recapBranchId && is_numeric($recapBranchId), fn ($q) => $q->where('branch_id', (int) $recapBranchId));

            $allDayQuery = AttendanceRecord::query()
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                ->when($recapBranchId && is_numeric($recapBranchId), fn ($q) => $q->where('branch_id', (int) $recapBranchId))
                ->whereDate('work_date', $recapDate);

            $recapSummary = [
                'total_active' => (clone $activeEmpQuery)->count(),
                'present' => (clone $allDayQuery)->where('status', 'present')->count(),
                'late' => (clone $allDayQuery)->where('status', 'late')->count(),
                'wfa' => (clone $allDayQuery)->where('status', 'wfa')->count(),
                'leave_sick' => (clone $allDayQuery)->whereIn('status', ['leave', 'sick'])->count(),
                'needs_review' => (clone $allDayQuery)->where('needs_review', true)->count(),
            ];

            $branchEmployees = (clone $activeEmpQuery)
                ->orderBy('full_name')
                ->get(['id', 'nip', 'full_name', 'branch_id', 'work_mode']);

            $holidays = Holiday::query()
                ->with('branch:id,code,name')
                ->where('company_id', $companyId)
                ->whereYear('holiday_date', Carbon::parse($recapDate)->year)
                ->orderBy('holiday_date')
                ->get()
                ->map(fn (Holiday $h) => [
                    'id' => $h->id,
                    'holiday_date' => $h->holiday_date->toDateString(),
                    'name' => $h->name,
                    'is_joint_leave' => $h->is_joint_leave,
                    'branch_id' => $h->branch_id,
                    'branch_name' => $h->branch?->name ?? 'Nasional (Semua Cabang)',
                ])
                ->all();

            $imports = AttendanceImport::query()
                ->with(['branch:id,code,name', 'uploader:id,name', 'attachment:id,public_id,original_name'])
                ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
                ->orderByDesc('id')
                ->limit(20)
                ->get()
                ->map(fn (AttendanceImport $imp) => [
                    'id' => $imp->id,
                    'branch_name' => $imp->branch?->name,
                    'branch_code' => $imp->branch?->code,
                    'source_device' => $imp->source_device,
                    'file_name' => $imp->attachment?->original_name,
                    'attachment_public_id' => $imp->attachment?->public_id,
                    'uploader_name' => $imp->uploader?->name ?? 'Sistem',
                    'total_rows' => $imp->total_rows,
                    'matched_rows' => $imp->matched_rows,
                    'duplicate_rows' => $imp->duplicate_rows,
                    'unmatched_rows' => $imp->unmatched_rows,
                    'status' => $imp->status,
                    'error_summary' => $imp->error_summary,
                    'created_at' => $imp->created_at?->toISOString(),
                ])
                ->all();
        }

        return Inertia::render('kehadiran/index', [
            'activeTab' => $activeTab,
            'today' => $today,
            'serverNow' => Carbon::now($branchTz)->toISOString(),
            'month' => $monthParam,
            'employeeProfile' => $employee !== null ? [
                'public_id' => $employee->public_id,
                'nip' => $employee->nip,
                'full_name' => $employee->full_name,
                'work_mode' => $employee->work_mode,
                'branch' => $employee->branch !== null ? [
                    'id' => $employee->branch->id,
                    'code' => $employee->branch->code,
                    'name' => $employee->branch->name,
                    'timezone' => $employee->branch->timezone,
                    'latitude' => $employee->branch->latitude,
                    'longitude' => $employee->branch->longitude,
                    'geofence_radius_m' => $employee->branch->geofence_radius_m,
                    'require_selfie_wfo' => $employee->branch->require_selfie_wfo,
                    'require_selfie_wfa' => $employee->branch->require_selfie_wfa,
                ] : null,
                'schedule' => $schedule !== null ? [
                    'name' => $schedule->name,
                    'start_time' => substr((string) $schedule->start_time, 0, 5),
                    'end_time' => substr((string) $schedule->end_time, 0, 5),
                    'break_minutes' => $schedule->break_minutes,
                    'late_grace_minutes' => $schedule->late_grace_minutes,
                    'work_days' => $schedule->workDaysArray(),
                ] : null,
            ] : null,
            'todayRecord' => $todayRecord,
            'myHistory' => $myHistory,
            'myLeaveBalances' => $myLeaveBalances,
            'myLeaveRequests' => $myLeaveRequests,
            'myOvertimeRequests' => $myOvertimeRequests,
            'leaveTypes' => $leaveTypes,
            'delegateOptions' => $delegateOptions,
            'pendingLeaves' => $pendingLeaves,
            'pendingOvertimes' => $pendingOvertimes,
            'recapFilters' => [
                'date' => $recapDate,
                'branch_id' => $recapBranchId ? (string) $recapBranchId : '',
                'needs_review' => $reviewOnly,
            ],
            'recapSummary' => $recapSummary,
            'recapRecords' => $recapRecords,
            'branches' => $branches,
            'branchEmployees' => $branchEmployees,
            'holidays' => $holidays,
            'imports' => $imports,
        ]);
    }

    public function clockIn(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with(['branch', 'workSchedule'])->first();
        abort_unless($employee !== null, 403, 'Akun Anda belum terhubung dengan profil karyawan.');

        $data = $request->validate([
            'work_mode' => ['required', Rule::in(['wfo', 'wfa'])],
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'notes' => ['nullable', 'string', 'max:500'],
            'selfie' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $record = $this->attendanceService->clockIn(
            $employee,
            $data,
            $request->file('selfie'),
            $user,
            'web',
        );

        $msg = $record->needs_review
            ? 'Clock-In tercatat, namun ditandai perlu tinjauan HR (lokasi di luar radius atau konflik jadwal).'
            : 'Clock-In berhasil dicatat ('.strtoupper($record->work_mode).').';

        return back()->with('success', $msg);
    }

    public function clockOut(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with(['branch', 'workSchedule'])->first();
        abort_unless($employee !== null, 403, 'Akun Anda belum terhubung dengan profil karyawan.');

        $data = $request->validate([
            'lat' => ['nullable', 'numeric', 'between:-90,90'],
            'lng' => ['nullable', 'numeric', 'between:-180,180'],
            'notes' => ['nullable', 'string', 'max:500'],
            'selfie' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $this->attendanceService->clockOut(
            $employee,
            $data,
            $request->file('selfie'),
            $user,
            'web',
        );

        return back()->with('success', 'Clock-Out berhasil dicatat.');
    }

    public function storeManual(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->canManageAttendance(), 403);

        $data = $request->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'work_date' => ['required', 'date'],
            'work_mode' => ['required', Rule::in(['wfo', 'wfa'])],
            'status' => ['required', Rule::in(['auto', 'present', 'late', 'wfa', 'leave', 'sick', 'holiday', 'absent', 'incomplete'])],
            'clock_in_time' => ['nullable', 'date_format:H:i'],
            'clock_out_time' => ['nullable', 'date_format:H:i'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        /** @var Employee $employee */
        $employee = Employee::query()->with(['branch', 'workSchedule'])->findOrFail((int) $data['employee_id']);
        $allowed = $user->accessibleBranchIds();
        abort_unless($allowed === null || in_array((int) $employee->branch_id, $allowed, true), 403);

        $this->attendanceService->upsertManual($employee, $user, $data);

        return back()->with('success', 'Data kehadiran manual berhasil disimpan.');
    }

    public function reviewRecord(Request $request, AttendanceRecord $record): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->canManageAttendance(), 403);
        $allowed = $user->accessibleBranchIds();
        abort_unless($allowed === null || in_array((int) $record->branch_id, $allowed, true), 403);

        $data = $request->validate([
            'work_mode' => ['required', Rule::in(['wfo', 'wfa'])],
            'status' => ['required', Rule::in(['auto', 'present', 'late', 'wfa', 'leave', 'sick', 'holiday', 'absent', 'incomplete'])],
            'clock_in_time' => ['nullable', 'date_format:H:i'],
            'clock_out_time' => ['nullable', 'date_format:H:i'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $this->attendanceService->reviewRecord($record, $user, $data);

        return back()->with('success', 'Rekap kehadiran telah ditinjau & diperbarui.');
    }

    public function storeLeave(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with(['branch', 'workSchedule'])->first();
        abort_unless($employee !== null, 403, 'Akun Anda belum terhubung dengan profil karyawan.');

        $data = $request->validate([
            'leave_type_id' => ['required', 'integer', 'exists:leave_types,id'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'reason' => ['required', 'string', 'max:500'],
            'delegate_employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $this->leaveService->submit($employee, $data, $request->file('attachment'), $user);

        return back()->with('success', 'Pengajuan cuti/izin berhasil dikirim.');
    }

    public function decideLeave(Request $request, LeaveRequest $leaveRequest): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approve', 'reject'])],
            'decision_note' => ['nullable', 'string', 'max:500'],
        ]);

        $result = $this->leaveService->decide($leaveRequest, $user, $data['decision'], $data['decision_note'] ?? null);

        $msg = match ($result->status) {
            'approved' => 'Pengajuan cuti/izin disetujui & tercatat di rekap kehadiran.',
            'pending_hr' => 'Persetujuan tahap 1 berhasil, diteruskan ke HR.',
            'rejected' => 'Pengajuan cuti/izin ditolak.',
            default => 'Keputusan berhasil disimpan.',
        };

        return back()->with('success', $msg);
    }

    public function cancelLeave(Request $request, LeaveRequest $leaveRequest): RedirectResponse
    {
        $this->leaveService->cancel($leaveRequest, $request->user());

        return back()->with('success', 'Pengajuan cuti/izin dibatalkan.');
    }

    public function storeOvertime(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->first();
        abort_unless($employee !== null, 403, 'Akun Anda belum terhubung dengan profil karyawan.');

        $data = $request->validate([
            'work_date' => ['required', 'date'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i'],
            'reason' => ['required', 'string', 'max:500'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $this->overtimeService->submit($employee, $data, $user, $request->file('attachment'));

        return back()->with('success', 'Pengajuan lembur berhasil dikirim.');
    }

    public function decideOvertime(Request $request, OvertimeRequest $overtimeRequest): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approve', 'reject'])],
            'decision_note' => ['nullable', 'string', 'max:500'],
            'approved_minutes' => ['nullable', 'integer', 'min:1', 'max:720'],
        ]);

        $result = $this->overtimeService->decide(
            $overtimeRequest,
            $user,
            $data['decision'],
            $data['decision_note'] ?? null,
            isset($data['approved_minutes']) ? (int) $data['approved_minutes'] : null,
        );

        $msg = match ($result->status) {
            'approved' => 'Pengajuan lembur disetujui penuh.',
            'pending_hr' => 'Persetujuan lembur tahap 1 berhasil, diteruskan ke HR.',
            'rejected' => 'Pengajuan lembur ditolak.',
            default => 'Keputusan lembur disimpan.',
        };

        return back()->with('success', $msg);
    }

    public function cancelOvertime(Request $request, OvertimeRequest $overtimeRequest): RedirectResponse
    {
        $this->overtimeService->cancel($overtimeRequest, $request->user());

        return back()->with('success', 'Pengajuan lembur dibatalkan.');
    }

    public function previewFingerprint(Request $request): JsonResponse
    {
        abort_unless($request->user()->canManageAttendance(), 403);

        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:10240'],
        ]);

        return response()->json($this->fingerprintService->preview($request->file('file')));
    }

    public function importFingerprint(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->canManageAttendance(), 403);

        $data = $request->validate([
            'branch_id' => ['required', 'integer', 'exists:branches,id'],
            'source_device' => ['required', Rule::in(['zkteco', 'fingerspot', 'solution', 'generic_csv'])],
            'pin_column' => ['required', 'integer', 'min:0'],
            'timestamp_column' => ['required', 'integer', 'min:0'],
            'punch_type_column' => ['nullable', 'integer', 'min:0'],
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:10240'],
        ]);

        /** @var Branch $branch */
        $branch = Branch::query()->findOrFail((int) $data['branch_id']);
        $allowed = $user->accessibleBranchIds();
        abort_unless($allowed === null || in_array((int) $branch->id, $allowed, true), 403);

        $import = $this->fingerprintService->import(
            $branch,
            $request->file('file'),
            [
                'pin_column' => (int) $data['pin_column'],
                'timestamp_column' => (int) $data['timestamp_column'],
                'punch_type_column' => isset($data['punch_type_column']) && $data['punch_type_column'] !== '' ? (int) $data['punch_type_column'] : null,
            ],
            $data['source_device'],
            $user,
        );

        $conflicts = (int) ($import->error_summary['conflicts'] ?? 0);

        return back()->with(
            'success',
            "Impor selesai: {$import->matched_rows} cocok, {$import->duplicate_rows} duplikat diabaikan, {$import->unmatched_rows} PIN belum dikenal"
            .($conflicts > 0 ? ", {$conflicts} konflik perlu tinjauan." : '.'),
        );
    }

    public function showImportLogs(Request $request, AttendanceImport $import): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->canManageAttendance(), 403);
        $allowed = $user->accessibleBranchIds();
        abort_unless($allowed === null || in_array((int) $import->branch_id, $allowed, true), 403);

        $logs = FingerprintLog::query()
            ->with(['employee:id,nip,full_name', 'branch:id,timezone'])
            ->where('import_id', $import->id)
            ->orderByDesc('punched_at')
            ->limit(200)
            ->get()
            ->map(function (FingerprintLog $l) {
                $tz = $l->branch?->timezone ?? 'Asia/Jakarta';

                return [
                    'id' => $l->id,
                    'fingerprint_pin' => $l->fingerprint_pin,
                    'employee_name' => $l->employee?->full_name,
                    'employee_nip' => $l->employee?->nip,
                    'punched_at' => $l->punched_at->copy()->setTimezone($tz)->format('Y-m-d H:i:s'),
                    'punch_type' => $l->punch_type,
                    'match_status' => $l->match_status,
                ];
            });

        return response()->json(['logs' => $logs]);
    }

    public function storeHoliday(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->canManageHolidays(), 403);

        $data = $request->validate([
            'holiday_date' => ['required', 'date'],
            'name' => ['required', 'string', 'max:150'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'is_joint_leave' => ['boolean'],
        ]);

        $companyId = (int) Company::query()->value('id');
        $holiday = Holiday::query()->updateOrCreate(
            [
                'company_id' => $companyId,
                'branch_id' => $data['branch_id'] ?? null,
                'holiday_date' => $data['holiday_date'],
            ],
            [
                'name' => $data['name'],
                'is_joint_leave' => (bool) ($data['is_joint_leave'] ?? false),
            ],
        );

        AuditLogger::record('holiday.saved', $holiday, null, [
            'holiday_date' => $data['holiday_date'],
            'name' => $data['name'],
            'branch_id' => $data['branch_id'] ?? null,
        ], null, $user);

        return back()->with('success', 'Hari libur berhasil disimpan.');
    }

    public function destroyHoliday(Request $request, Holiday $holiday): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless($user->canManageHolidays(), 403);

        $old = ['holiday_date' => $holiday->holiday_date->toDateString(), 'name' => $holiday->name];
        $holiday->delete();
        AuditLogger::record('holiday.deleted', null, $old, null, null, $user);

        return back()->with('success', 'Hari libur dihapus.');
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeAttendance(AttendanceRecord $record, string $timezone, bool $includeEmployee = false): array
    {
        $payload = [
            'id' => $record->id,
            'work_date' => $record->work_date->toDateString(),
            'work_mode' => $record->work_mode,
            'status' => $record->status,
            'clock_in_at' => $record->clock_in_at?->copy()->setTimezone($timezone)->format('H:i'),
            'clock_in_iso' => $record->clock_in_at?->toISOString(),
            'clock_in_source' => $record->clock_in_source,
            'clock_in_distance_m' => $record->clock_in_distance_m,
            'clock_in_selfie_public_id' => $record->clockInSelfie?->public_id,
            'clock_out_at' => $record->clock_out_at?->copy()->setTimezone($timezone)->format('H:i'),
            'clock_out_iso' => $record->clock_out_at?->toISOString(),
            'clock_out_source' => $record->clock_out_source,
            'clock_out_distance_m' => $record->clock_out_distance_m,
            'clock_out_selfie_public_id' => $record->clockOutSelfie?->public_id,
            'late_minutes' => $record->late_minutes,
            'early_leave_minutes' => $record->early_leave_minutes,
            'work_minutes' => $record->work_minutes,
            'needs_review' => $record->needs_review,
            'notes' => $record->notes,
            'timezone' => $timezone,
            'reviewed_by_name' => $record->reviewer?->name,
        ];

        if ($includeEmployee && $record->employee !== null) {
            $payload['employee'] = [
                'id' => $record->employee->id,
                'public_id' => $record->employee->public_id,
                'nip' => $record->employee->nip,
                'full_name' => $record->employee->full_name,
                'department' => $record->employee->department?->name,
                'branch_code' => $record->branch?->code,
                'branch_name' => $record->branch?->name,
            ];
        }

        return $payload;
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeLeaveRequest(LeaveRequest $lr, bool $includeEmployee = false): array
    {
        $payload = [
            'id' => $lr->id,
            'leave_type_name' => $lr->leaveType?->name,
            'leave_type_code' => $lr->leaveType?->code,
            'is_paid' => (bool) ($lr->leaveType?->is_paid ?? true),
            'start_date' => $lr->start_date->toDateString(),
            'end_date' => $lr->end_date->toDateString(),
            'days_count' => (float) $lr->days_count,
            'reason' => $lr->reason,
            'delegate_name' => $lr->delegateEmployee?->full_name,
            'attachment_public_id' => $lr->attachment?->public_id,
            'attachment_name' => $lr->attachment?->original_name,
            'status' => $lr->status,
            'manager_approver_name' => $lr->managerApprover?->name,
            'expected_manager_name' => $lr->employee?->manager?->full_name,
            'hr_approver_name' => $lr->hrApprover?->name,
            'decision_note' => $lr->decision_note,
            'created_at' => $lr->created_at?->toISOString(),
        ];

        if ($includeEmployee && $lr->employee !== null) {
            $payload['employee'] = [
                'id' => $lr->employee->id,
                'nip' => $lr->employee->nip,
                'full_name' => $lr->employee->full_name,
                'branch_code' => $lr->employee->branch?->code,
                'branch_name' => $lr->employee->branch?->name,
            ];
        }

        return $payload;
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeOvertimeRequest(
        OvertimeRequest $ot,
        bool $includeEmployee = false,
        ?AttendanceRecord $attendance = null,
        bool $includeCheck = false,
    ): array {
        $ttl = (int) config('hris.signed_url_ttl_minutes', 15);
        $attachmentUrl = $ot->attachment !== null
            ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $ot->attachment->public_id])
            : null;
        $attachmentInlineUrl = $ot->attachment !== null && str_starts_with((string) $ot->attachment->mime_type, 'image/')
            ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $ot->attachment->public_id, 'inline' => 1])
            : null;

        $payload = [
            'id' => $ot->id,
            'work_date' => $ot->work_date->toDateString(),
            'start_time' => substr((string) $ot->start_time, 0, 5),
            'end_time' => substr((string) $ot->end_time, 0, 5),
            'duration_minutes' => $ot->duration_minutes,
            'approved_minutes' => $ot->approved_minutes,
            'reason' => $ot->reason,
            'attachment_public_id' => $ot->attachment?->public_id,
            'attachment_name' => $ot->attachment?->original_name,
            'attachment_url' => $attachmentUrl,
            'attachment_inline_url' => $attachmentInlineUrl,
            'status' => $ot->status,
            'manager_approver_name' => $ot->managerApprover?->name,
            'expected_manager_name' => $ot->employee?->manager?->full_name,
            'hr_approver_name' => $ot->hrApprover?->name,
            'decision_note' => $ot->decision_note,
            'created_at' => $ot->created_at?->toISOString(),
        ];

        if ($includeCheck) {
            $payload['attendance_check'] = $this->buildOvertimeAttendanceCheck($ot, $attendance);
        }

        if ($includeEmployee && $ot->employee !== null) {
            $payload['employee'] = [
                'id' => $ot->employee->id,
                'nip' => $ot->employee->nip,
                'full_name' => $ot->employee->full_name,
                'branch_code' => $ot->employee->branch?->code,
                'branch_name' => $ot->employee->branch?->name,
            ];
        }

        return $payload;
    }

    /**
     * @return array<string, mixed>
     */
    private function buildOvertimeAttendanceCheck(OvertimeRequest $ot, ?AttendanceRecord $rec): array
    {
        $tz = $ot->employee?->branch?->timezone ?? (string) config('hris.default_timezone', 'Asia/Jakarta');
        $today = Carbon::now($tz)->toDateString();
        $workDate = $ot->work_date->toDateString();
        $ttl = (int) config('hris.signed_url_ttl_minutes', 15);

        if ($rec === null) {
            return $workDate > $today
                ? [
                    'status' => 'upcoming',
                    'label' => 'Pengajuan di muka',
                    'clock_in_at' => null,
                    'clock_out_at' => null,
                    'work_mode' => null,
                    'source' => null,
                    'needs_review' => false,
                    'suggested_minutes' => null,
                    'clock_in_selfie_url' => null,
                    'clock_out_selfie_url' => null,
                ]
                : [
                    'status' => 'missing',
                    'label' => 'Belum ada absensi',
                    'clock_in_at' => null,
                    'clock_out_at' => null,
                    'work_mode' => null,
                    'source' => null,
                    'needs_review' => false,
                    'suggested_minutes' => null,
                    'clock_in_selfie_url' => null,
                    'clock_out_selfie_url' => null,
                ];
        }

        $inTime = $rec->clock_in_at?->copy()->setTimezone($tz);
        $outTime = $rec->clock_out_at?->copy()->setTimezone($tz);
        $otStart = Carbon::parse($workDate.' '.substr((string) $ot->start_time, 0, 5), $tz);
        $otEnd = Carbon::parse($workDate.' '.substr((string) $ot->end_time, 0, 5), $tz);

        $status = 'missing';
        $label = 'Belum clock-out';
        $suggestedMinutes = null;

        if ($rec->needs_review) {
            $status = 'review';
            $label = 'Absen perlu ditinjau';
        } elseif ($outTime !== null) {
            if ($outTime->greaterThanOrEqualTo($otEnd)) {
                $status = 'match';
                $label = 'Sesuai absen';
            } elseif ($outTime->greaterThan($otStart)) {
                $status = 'partial';
                $suggestedMinutes = (int) floor($otStart->diffInSeconds($outTime, false) / 60);
                $label = "Sebagian (pulang {$outTime->format('H:i')})";
            } else {
                $status = 'mismatch';
                $label = "Pulang sebelum lembur ({$outTime->format('H:i')})";
            }
        } elseif ($workDate > $today) {
            $status = 'upcoming';
            $label = 'Pengajuan di muka';
        }

        return [
            'status' => $status,
            'label' => $label,
            'clock_in_at' => $inTime?->format('H:i'),
            'clock_out_at' => $outTime?->format('H:i'),
            'work_mode' => $rec->work_mode,
            'source' => $rec->clock_out_source ?? $rec->clock_in_source,
            'needs_review' => (bool) $rec->needs_review,
            'suggested_minutes' => $suggestedMinutes,
            'clock_in_selfie_url' => $rec->clockInSelfie !== null
                ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $rec->clockInSelfie->public_id, 'inline' => 1])
                : null,
            'clock_out_selfie_url' => $rec->clockOutSelfie !== null
                ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $rec->clockOutSelfie->public_id, 'inline' => 1])
                : null,
        ];
    }
}
