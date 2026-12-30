<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Employee;
use App\Models\LeaveRequest;
use App\Models\LeaveType;
use App\Models\User;
use App\Services\LeaveService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;

class LeaveController extends Controller
{
    public function __construct(private readonly LeaveService $leaveService) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with('manager:id,full_name')->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }
        $expectedManagerName = $employee->manager?->full_name;

        $companyId = (int) Company::query()->value('id');
        $year = (int) Carbon::now()->year;
        $ttl = (int) config('hris.signed_url_ttl_minutes', 15);

        $types = LeaveType::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->orderBy('id')
            ->get(['id', 'code', 'name', 'default_quota_days', 'deducts_annual', 'is_paid', 'requires_attachment']);

        $annualType = $types->firstWhere('code', 'annual');
        $balance = null;
        if ($annualType !== null) {
            $bal = $this->leaveService->ensureBalance($employee, $annualType, $year);
            $balance = [
                'leave_type' => $annualType->name,
                'year' => $bal->year,
                'quota_days' => (float) $bal->quota_days,
                'carry_over' => (float) $bal->carry_over,
                'used_days' => (float) $bal->used_days,
                'remaining_days' => $bal->remainingDays(),
            ];
        }

        $delegates = Employee::query()
            ->where('company_id', $companyId)
            ->where('branch_id', $employee->branch_id)
            ->where('is_active', true)
            ->where('id', '!=', $employee->id)
            ->orderBy('full_name')
            ->get(['id', 'nip', 'full_name']);

        $requests = LeaveRequest::query()
            ->with(['leaveType:id,code,name,is_paid', 'delegateEmployee:id,full_name', 'attachment:id,public_id,mime_type,original_name', 'managerApprover:id,name', 'hrApprover:id,name'])
            ->where('employee_id', $employee->id)
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (LeaveRequest $lr) => [
                'id' => $lr->id,
                'leave_type_name' => $lr->leaveType?->name,
                'start_date' => $lr->start_date->toDateString(),
                'end_date' => $lr->end_date->toDateString(),
                'days_count' => (float) $lr->days_count,
                'reason' => $lr->reason,
                'delegate_name' => $lr->delegateEmployee?->full_name,
                'attachment_id' => $lr->attachment?->public_id,
                'attachment_mime' => $lr->attachment?->mime_type,
                'attachment_name' => $lr->attachment?->original_name,
                'attachment_url' => $lr->attachment !== null
                    ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $lr->attachment->public_id])
                    : null,
                'status' => $lr->status,
                'manager_approver_name' => $lr->managerApprover?->name,
                'expected_manager_name' => $expectedManagerName,
                'hr_approver_name' => $lr->hrApprover?->name,
                'decision_note' => $lr->decision_note,
            ])
            ->values();

        return response()->json([
            'balance' => $balance,
            'leave_types' => $types,
            'delegates' => $delegates,
            'requests' => $requests,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with(['branch', 'workSchedule'])->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $data = $request->validate([
            'leave_type_id' => ['required', 'integer', 'exists:leave_types,id'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'reason' => ['required', 'string', 'max:500'],
            'delegate_employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $leave = $this->leaveService->submit($employee, $data, $request->file('attachment'), $user);

        return response()->json([
            'message' => 'Pengajuan cuti/izin berhasil dikirim.',
            'data' => [
                'id' => $leave->id,
                'start_date' => $leave->start_date->toDateString(),
                'end_date' => $leave->end_date->toDateString(),
                'days_count' => (float) $leave->days_count,
                'status' => $leave->status,
            ],
        ], 201);
    }

    public function cancel(Request $request, LeaveRequest $leaveRequest): JsonResponse
    {
        $updated = $this->leaveService->cancel($leaveRequest, $request->user());

        return response()->json([
            'message' => 'Pengajuan cuti/izin dibatalkan.',
            'status' => $updated->status,
        ]);
    }
}
