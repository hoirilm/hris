<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\ReimbursementService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReimbursementController extends Controller
{
    public function __construct(private readonly ReimbursementService $service) {}

    public function index(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();
        $user->loadMissing(['roles', 'employee']);

        $companyId = (int) Company::query()->value('id');
        $employee = $user->employee;
        $isFinance = $user->canManageReimbursements();
        $canApprove = $isFinance || $user->hasRole('manager') || ($employee !== null && $employee->subordinates()->exists());

        $allowedTabs = ['klaim'];
        if ($canApprove) {
            $allowedTabs[] = 'persetujuan';
        }
        if ($isFinance) {
            $allowedTabs[] = 'pencairan';
            $allowedTabs[] = 'kategori';
        }

        $activeTab = (string) $request->query('tab', 'klaim');
        if (! in_array($activeTab, $allowedTabs, true)) {
            $activeTab = 'klaim';
        }

        $today = Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->toDateString();
        $categories = ReimbursementCategory::query()
            ->where('company_id', $companyId)
            ->orderBy('name')
            ->get();

        $myUsage = [];
        $myClaims = [];
        if ($employee !== null) {
            foreach ($categories->where('is_active', true) as $cat) {
                $usage = $this->service->usageSummary($employee, $cat, $today);
                $myUsage[] = [
                    'category_id' => $cat->id,
                    'code' => $cat->code,
                    'name' => $cat->name,
                    'requires_receipt' => $cat->requires_receipt,
                    'is_taxable' => $cat->is_taxable,
                    ...$usage,
                ];
            }

            $myClaims = Reimbursement::query()
                ->with(['employee.manager:id,full_name', 'category:id,code,name', 'receipt:id,public_id,original_name,mime_type', 'managerApprover:id,name', 'financeApprover:id,name'])
                ->where('employee_id', $employee->id)
                ->orderByDesc('id')
                ->limit(50)
                ->get()
                ->map(fn (Reimbursement $c) => $this->serialize($c))
                ->all();
        }

        $pendingQueue = [];
        if ($canApprove) {
            $q = Reimbursement::query()
                ->with(['employee:id,public_id,nip,full_name,branch_id,manager_id', 'employee.branch:id,code,name', 'employee.manager:id,full_name', 'category:id,code,name,monthly_limit,annual_limit', 'receipt:id,public_id,original_name,mime_type', 'managerApprover:id,name', 'financeApprover:id,name'])
                ->whereIn('status', ['pending_manager', 'pending_finance'])
                ->orderBy('transaction_date');

            if (! $isFinance) {
                $subIds = $user->subordinateEmployeeIds();
                $q->where('status', 'pending_manager')->whereIn('employee_id', $subIds);
            }

            if (! $user->hasRole('super_admin') && $employee !== null) {
                $q->where('employee_id', '!=', $employee->id);
            }

            $pendingModels = $q->get();
            $dupMap = $this->detectDuplicates($pendingModels);
            $usageCache = [];

            $pendingQueue = $pendingModels->map(function (Reimbursement $c) use ($dupMap, &$usageCache, $today) {
                $quota = null;
                if ($c->employee !== null && $c->category !== null) {
                    $dt = $c->transaction_date;
                    $cacheKey = "{$c->employee_id}:{$c->category_id}:{$dt->year}-{$dt->month}";
                    if (! array_key_exists($cacheKey, $usageCache)) {
                        $usageCache[$cacheKey] = $this->service->usageSummary($c->employee, $c->category, $dt->toDateString());
                    }
                    $quota = $usageCache[$cacheKey];
                }

                return $this->serialize($c, true, $dupMap[$c->id] ?? null, $quota, $today);
            })->all();
        }

        $financeRecords = [];
        $financeStats = ['awaiting_payout' => 0, 'awaiting_amount' => 0, 'paid_month_count' => 0, 'paid_month_amount' => 0];
        $statusFilter = (string) $request->query('status', '');

        if ($isFinance) {
            $now = Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'));
            $finQ = Reimbursement::query()
                ->with(['employee:id,public_id,nip,full_name,branch_id,manager_id', 'employee.branch:id,code,name', 'employee.manager:id,full_name', 'category:id,code,name', 'receipt:id,public_id,original_name,mime_type', 'managerApprover:id,name', 'financeApprover:id,name'])
                ->when($statusFilter !== '' && in_array($statusFilter, ['approved', 'paid', 'rejected', 'pending_manager', 'pending_finance'], true), fn ($q) => $q->where('status', $statusFilter))
                ->orderByDesc('id')
                ->limit(100);

            $financeModels = $finQ->get();
            $finDupMap = $this->detectDuplicates($financeModels);
            $financeRecords = $financeModels->map(fn (Reimbursement $c) => $this->serialize($c, true, $finDupMap[$c->id] ?? null, null, $today))->all();

            $awaiting = Reimbursement::query()->where('status', 'approved');
            $paidMonth = Reimbursement::query()->where('status', 'paid')->whereYear('paid_at', $now->year)->whereMonth('paid_at', $now->month);

            $financeStats = [
                'awaiting_payout' => (clone $awaiting)->count(),
                'awaiting_amount' => (int) (clone $awaiting)->sum(DB::raw('COALESCE(approved_amount, amount)')),
                'paid_month_count' => (clone $paidMonth)->count(),
                'paid_month_amount' => (int) (clone $paidMonth)->sum(DB::raw('COALESCE(approved_amount, amount)')),
            ];
        }

        return Inertia::render('reimbursement/index', [
            'activeTab' => $activeTab,
            'today' => $today,
            'hasEmployeeProfile' => $employee !== null,
            'canApprove' => $canApprove,
            'isFinance' => $isFinance,
            'categories' => $categories->map(fn (ReimbursementCategory $cat) => [
                'id' => $cat->id,
                'code' => $cat->code,
                'name' => $cat->name,
                'monthly_limit' => $cat->monthly_limit,
                'annual_limit' => $cat->annual_limit,
                'requires_receipt' => $cat->requires_receipt,
                'is_taxable' => $cat->is_taxable,
                'is_active' => $cat->is_active,
            ])->values()->all(),
            'myUsage' => $myUsage,
            'myClaims' => $myClaims,
            'pendingQueue' => $pendingQueue,
            'financeRecords' => $financeRecords,
            'financeStats' => $financeStats,
            'statusFilter' => $statusFilter,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->first();
        abort_unless($employee !== null, 403, 'Akun Anda belum terhubung dengan profil karyawan.');

        $data = $request->validate([
            'category_id' => ['required', 'integer', 'exists:reimbursement_categories,id'],
            'transaction_date' => ['required', 'date'],
            'merchant' => ['required', 'string', 'max:150'],
            'amount' => ['required', 'integer', 'min:1000', 'max:500000000'],
            'description' => ['required', 'string', 'max:500'],
            'payout_method' => ['nullable', Rule::in(['separate', 'payroll'])],
            'receipt' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $this->service->submit($employee, $data, $request->file('receipt'), $user);

        return back()->with('success', 'Klaim reimbursement berhasil diajukan.');
    }

    public function decide(Request $request, Reimbursement $reimbursement): RedirectResponse
    {
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approve', 'reject'])],
            'decision_note' => ['nullable', 'string', 'max:500'],
            'payout_method' => ['nullable', Rule::in(['separate', 'payroll'])],
            'approved_amount' => ['nullable', 'integer', 'min:1000', 'max:500000000'],
        ]);

        $updated = $this->service->decide(
            $reimbursement,
            $request->user(),
            $data['decision'],
            $data['decision_note'] ?? null,
            $data['payout_method'] ?? null,
            isset($data['approved_amount']) ? (int) $data['approved_amount'] : null,
        );

        $msg = match ($updated->status) {
            'pending_finance' => 'Disetujui tahap 1, diteruskan ke Finance untuk verifikasi.',
            'approved' => 'Klaim disetujui & siap dicairkan.',
            'rejected' => 'Klaim ditolak.',
            default => 'Keputusan disimpan.',
        };

        return back()->with('success', $msg);
    }

    public function pay(Request $request, Reimbursement $reimbursement): RedirectResponse
    {
        $data = $request->validate([
            'payout_method' => ['nullable', Rule::in(['separate', 'payroll'])],
        ]);

        $this->service->markPaid($reimbursement, $request->user(), $data['payout_method'] ?? null);

        return back()->with('success', 'Klaim ditandai sudah dibayar.');
    }

    public function cancel(Request $request, Reimbursement $reimbursement): RedirectResponse
    {
        $this->service->cancel($reimbursement, $request->user());

        return back()->with('success', 'Klaim reimbursement dibatalkan.');
    }

    public function export(Request $request): StreamedResponse
    {
        $user = $request->user();
        abort_unless($user->canManageReimbursements(), 403);

        $status = (string) $request->query('status', '');
        $rows = Reimbursement::query()
            ->with(['employee:id,nip,full_name,branch_id', 'employee.branch:id,name', 'category:id,name'])
            ->when($status !== '' && in_array($status, ['approved', 'paid', 'rejected', 'pending_manager', 'pending_finance'], true), fn ($q) => $q->where('status', $status))
            ->orderByDesc('transaction_date')
            ->get();

        AuditLogger::record('reimbursement.exported', null, null, ['count' => $rows->count(), 'status' => $status], null, $user);

        return response()->streamDownload(function () use ($rows): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Tanggal', 'NIP', 'Karyawan', 'Cabang', 'Kategori', 'Merchant', 'Nominal Diajukan (Rp)', 'Nominal Disetujui (Rp)', 'Metode Pencairan', 'Status', 'Keterangan']);
            foreach ($rows as $c) {
                fputcsv($out, [
                    $c->transaction_date->toDateString(),
                    $c->employee?->nip ?? '',
                    $c->employee?->full_name ?? '',
                    $c->employee?->branch?->name ?? '',
                    $c->category?->name ?? '',
                    $c->merchant,
                    $c->amount,
                    $c->effectiveAmount(),
                    $c->payout_method === 'payroll' ? 'Via Payroll' : 'Transfer Terpisah',
                    strtoupper($c->status),
                    $c->description,
                ]);
            }
            fclose($out);
        }, 'reimbursement-'.now()->format('Ymd-His').'.csv', [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function storeCategory(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageReimbursements(), 403);
        $companyId = (int) Company::query()->value('id');

        $data = $request->validate([
            'code' => ['required', 'string', 'max:32', 'alpha_dash', Rule::unique('reimbursement_categories', 'code')->where('company_id', $companyId)],
            'name' => ['required', 'string', 'max:100'],
            'monthly_limit' => ['nullable', 'integer', 'min:0'],
            'annual_limit' => ['nullable', 'integer', 'min:0'],
            'requires_receipt' => ['boolean'],
            'is_taxable' => ['boolean'],
        ]);

        $cat = ReimbursementCategory::query()->create([
            ...$data,
            'code' => strtolower($data['code']),
            'company_id' => $companyId,
            'requires_receipt' => (bool) ($data['requires_receipt'] ?? true),
            'is_taxable' => (bool) ($data['is_taxable'] ?? false),
            'is_active' => true,
        ]);

        AuditLogger::record('reimbursement.category_created', $cat, null, $cat->only(['code', 'name', 'monthly_limit', 'annual_limit']), null, $user);

        return back()->with('success', "Kategori {$cat->name} ditambahkan.");
    }

    public function updateCategory(Request $request, ReimbursementCategory $category): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageReimbursements(), 403);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'monthly_limit' => ['nullable', 'integer', 'min:0'],
            'annual_limit' => ['nullable', 'integer', 'min:0'],
            'requires_receipt' => ['boolean'],
            'is_taxable' => ['boolean'],
            'is_active' => ['boolean'],
        ]);

        $old = $category->only(['name', 'monthly_limit', 'annual_limit', 'requires_receipt', 'is_taxable', 'is_active']);
        $category->update([
            'name' => $data['name'],
            'monthly_limit' => $data['monthly_limit'] ?? null,
            'annual_limit' => $data['annual_limit'] ?? null,
            'requires_receipt' => (bool) ($data['requires_receipt'] ?? true),
            'is_taxable' => (bool) ($data['is_taxable'] ?? false),
            'is_active' => (bool) ($data['is_active'] ?? true),
        ]);

        AuditLogger::record('reimbursement.category_updated', $category, $old, $category->only(['name', 'monthly_limit', 'annual_limit', 'requires_receipt', 'is_taxable', 'is_active']), null, $user);

        return back()->with('success', "Kategori {$category->name} diperbarui.");
    }

    /**
     * Batch-detect possible duplicate claims for the same employee:
     * - same transaction_date + same amount, OR
     * - same merchant (case-insensitive) + same amount within 7 days.
     *
     * @param  Collection<int, Reimbursement>  $claims
     * @return array<int, string>
     */
    private function detectDuplicates($claims): array
    {
        if ($claims->isEmpty()) {
            return [];
        }

        $empIds = $claims->pluck('employee_id')->unique()->values()->all();
        $minDate = $claims->min(fn (Reimbursement $c) => $c->transaction_date->toDateString());
        $maxDate = $claims->max(fn (Reimbursement $c) => $c->transaction_date->toDateString());

        $candidates = Reimbursement::query()
            ->whereIn('employee_id', $empIds)
            ->whereIn('status', ['pending_manager', 'pending_finance', 'approved', 'paid'])
            ->whereBetween('transaction_date', [
                Carbon::parse($minDate)->subDays(7)->toDateString(),
                Carbon::parse($maxDate)->addDays(7)->toDateString(),
            ])
            ->get(['id', 'employee_id', 'transaction_date', 'merchant', 'amount', 'status']);

        $flags = [];
        foreach ($claims as $claim) {
            $merchantKey = mb_strtolower(trim($claim->merchant));
            $claimDate = $claim->transaction_date;

            foreach ($candidates as $other) {
                if ((int) $other->id === (int) $claim->id || (int) $other->employee_id !== (int) $claim->employee_id) {
                    continue;
                }
                if ((int) $other->amount !== (int) $claim->amount) {
                    continue;
                }

                $sameDate = $other->transaction_date->toDateString() === $claimDate->toDateString();
                $sameMerchant = mb_strtolower(trim($other->merchant)) === $merchantKey;
                $dayDiff = abs($other->transaction_date->diffInDays($claimDate, false));

                if ($sameDate) {
                    $flags[$claim->id] = 'Nominal & tanggal sama dengan klaim lain';
                    break;
                }
                if ($sameMerchant && $dayDiff <= 7) {
                    $flags[$claim->id] = 'Merchant & nominal sama dalam 7 hari';
                    break;
                }
            }
        }

        return $flags;
    }

    /**
     * @param  array{monthly_used: int, monthly_limit: int|null, annual_used: int, annual_limit: int|null}|null  $quotaUsage
     * @return array<string, mixed>
     */
    private function serialize(
        Reimbursement $c,
        bool $includeEmployee = false,
        ?string $duplicateHint = null,
        ?array $quotaUsage = null,
        ?string $today = null,
    ): array {
        $ttl = (int) config('hris.signed_url_ttl_minutes', 15);
        $receiptUrl = $c->receipt !== null
            ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $c->receipt->public_id])
            : null;
        $receiptInlineUrl = $c->receipt !== null && str_starts_with((string) $c->receipt->mime_type, 'image/')
            ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $c->receipt->public_id, 'inline' => 1])
            : null;

        $refDate = $today !== null ? Carbon::parse($today) : Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'));
        $ageDays = (int) max(0, $c->transaction_date->diffInDays($refDate, false));

        $payload = [
            'public_id' => $c->public_id,
            'category_name' => $c->category?->name,
            'category_code' => $c->category?->code,
            'transaction_date' => $c->transaction_date->toDateString(),
            'merchant' => $c->merchant,
            'amount' => $c->amount,
            'approved_amount' => $c->approved_amount,
            'effective_amount' => $c->effectiveAmount(),
            'description' => $c->description,
            'status' => $c->status,
            'payout_method' => $c->payout_method,
            'receipt_name' => $c->receipt?->original_name,
            'receipt_url' => $receiptUrl,
            'receipt_inline_url' => $receiptInlineUrl,
            'manager_approver_name' => $c->managerApprover?->name,
            'expected_manager_name' => $c->employee?->manager?->full_name,
            'finance_approver_name' => $c->financeApprover?->name,
            'decision_note' => $c->decision_note,
            'paid_at' => $c->paid_at?->toISOString(),
            'created_at' => $c->created_at?->toISOString(),
            'duplicate_hint' => $duplicateHint,
            'age_days' => $ageDays,
            'is_old_receipt' => $ageDays > 30,
            'quota_usage' => $quotaUsage,
        ];

        if ($includeEmployee && $c->employee !== null) {
            $payload['employee'] = [
                'public_id' => $c->employee->public_id,
                'nip' => $c->employee->nip,
                'full_name' => $c->employee->full_name,
                'branch_code' => $c->employee->branch?->code,
                'branch_name' => $c->employee->branch?->name,
            ];
        }

        return $payload;
    }
}
