<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\OvertimeRequest;
use App\Models\User;
use App\Services\OvertimeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OvertimeController extends Controller
{
    public function __construct(private readonly OvertimeService $overtimeService) {}

    public function index(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->with('manager:id,full_name')->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }
        $expectedManagerName = $employee->manager?->full_name;

        $items = OvertimeRequest::query()
            ->with(['attachment:id,public_id,mime_type,original_name', 'managerApprover:id,name', 'hrApprover:id,name'])
            ->where('employee_id', $employee->id)
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (OvertimeRequest $ot) => [
                'id' => $ot->id,
                'work_date' => $ot->work_date->toDateString(),
                'start_time' => substr((string) $ot->start_time, 0, 5),
                'end_time' => substr((string) $ot->end_time, 0, 5),
                'duration_minutes' => $ot->duration_minutes,
                'approved_minutes' => $ot->approved_minutes,
                'effective_minutes' => $ot->effectiveMinutes(),
                'reason' => $ot->reason,
                'attachment_id' => $ot->attachment?->public_id,
                'attachment_mime' => $ot->attachment?->mime_type,
                'attachment_name' => $ot->attachment?->original_name,
                'status' => $ot->status,
                'manager_approver_name' => $ot->managerApprover?->name,
                'expected_manager_name' => $expectedManagerName,
                'hr_approver_name' => $ot->hrApprover?->name,
                'decision_note' => $ot->decision_note,
            ])
            ->values();

        return response()->json(['requests' => $items]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $data = $request->validate([
            'work_date' => ['required', 'date'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i'],
            'reason' => ['required', 'string', 'max:500'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $ot = $this->overtimeService->submit($employee, $data, $user, $request->file('attachment'));

        return response()->json([
            'message' => 'Pengajuan lembur berhasil dikirim.',
            'data' => [
                'id' => $ot->id,
                'work_date' => $ot->work_date->toDateString(),
                'duration_minutes' => $ot->duration_minutes,
                'status' => $ot->status,
            ],
        ], 201);
    }

    public function cancel(Request $request, OvertimeRequest $overtimeRequest): JsonResponse
    {
        $updated = $this->overtimeService->cancel($overtimeRequest, $request->user());

        return response()->json([
            'message' => 'Pengajuan lembur dibatalkan.',
            'status' => $updated->status,
        ]);
    }
}
