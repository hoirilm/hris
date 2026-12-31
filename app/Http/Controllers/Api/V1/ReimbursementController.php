<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\User;
use App\Services\ReimbursementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;

class ReimbursementController extends Controller
{
    public function __construct(private readonly ReimbursementService $service) {}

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
        $today = Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->toDateString();
        $ttl = (int) config('hris.signed_url_ttl_minutes', 15);

        $categories = ReimbursementCategory::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->orderBy('name')
            ->get()
            ->map(function (ReimbursementCategory $cat) use ($employee, $today): array {
                return [
                    'id' => $cat->id,
                    'code' => $cat->code,
                    'name' => $cat->name,
                    'requires_receipt' => $cat->requires_receipt,
                    'is_taxable' => $cat->is_taxable,
                    ...$this->service->usageSummary($employee, $cat, $today),
                ];
            })
            ->values();

        $claims = Reimbursement::query()
            ->with(['category:id,code,name', 'receipt:id,public_id,original_name,mime_type', 'managerApprover:id,name', 'financeApprover:id,name'])
            ->where('employee_id', $employee->id)
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (Reimbursement $c) => [
                'public_id' => $c->public_id,
                'category_name' => $c->category?->name,
                'transaction_date' => $c->transaction_date->toDateString(),
                'merchant' => $c->merchant,
                'amount' => $c->amount,
                'approved_amount' => $c->approved_amount,
                'effective_amount' => $c->effectiveAmount(),
                'description' => $c->description,
                'payout_method' => $c->payout_method,
                'status' => $c->status,
                'receipt_id' => $c->receipt?->public_id,
                'receipt_mime' => $c->receipt?->mime_type,
                'receipt_name' => $c->receipt?->original_name,
                'receipt_url' => $c->receipt !== null
                    ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $c->receipt->public_id])
                    : null,
                'manager_approver_name' => $c->managerApprover?->name,
                'expected_manager_name' => $expectedManagerName,
                'finance_approver_name' => $c->financeApprover?->name,
                'decision_note' => $c->decision_note,
                'paid_at' => $c->paid_at?->toISOString(),
            ])
            ->values();

        return response()->json([
            'categories' => $categories,
            'claims' => $claims,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->first();
        if ($employee === null) {
            return response()->json(['message' => 'Akun belum terhubung dengan profil karyawan.'], 403);
        }

        $today = Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->toDateString();

        $data = $request->validate([
            'category_id' => ['required', 'integer', 'exists:reimbursement_categories,id'],
            'transaction_date' => ['required', 'date', "before_or_equal:{$today}"],
            'merchant' => ['required', 'string', 'max:150'],
            'amount' => ['required', 'integer', 'min:1000', 'max:500000000'],
            'description' => ['required', 'string', 'max:500'],
            'payout_method' => ['nullable', Rule::in(['separate', 'payroll'])],
            'receipt' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
        ], [
            'transaction_date.before_or_equal' => 'Tanggal transaksi tidak boleh melebihi hari ini.',
        ]);

        $claim = $this->service->submit($employee, $data, $request->file('receipt'), $user);

        return response()->json([
            'message' => 'Klaim reimbursement berhasil diajukan.',
            'data' => [
                'public_id' => $claim->public_id,
                'amount' => $claim->amount,
                'status' => $claim->status,
            ],
        ], 201);
    }

    public function cancel(Request $request, Reimbursement $reimbursement): JsonResponse
    {
        $updated = $this->service->cancel($reimbursement, $request->user());

        return response()->json([
            'message' => 'Klaim reimbursement dibatalkan.',
            'status' => $updated->status,
        ]);
    }
}
