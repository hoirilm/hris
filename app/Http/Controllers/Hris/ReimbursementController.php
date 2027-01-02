<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Reimbursement;
use App\Models\ReimbursementCategory;
use App\Models\User;
use App\Services\AppNotifier;
use App\Services\AuditLogger;
use App\Services\ReimbursementService;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

class ReimbursementController extends Controller
{
    private const STATUS_LABELS = [
        'pending_manager' => 'Menunggu Atasan',
        'pending_finance' => 'Menunggu Finance',
        'approved' => 'Siap Cair',
        'paid' => 'Sudah Dibayar',
        'rejected' => 'Ditolak',
        'cancelled' => 'Dibatalkan',
    ];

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

        $tz = (string) config('hris.default_timezone', 'Asia/Jakarta');
        $today = Carbon::now($tz)->toDateString();
        $categories = ReimbursementCategory::query()
            ->where('company_id', $companyId)
            ->orderBy('name')
            ->get();

        $mySearch = trim((string) $request->query('my_search', ''));
        $myStatus = (string) $request->query('my_status', '');
        $myUsage = [];
        $myClaims = $this->emptyPaginator();

        // Lightweight badge counts kept accurate across lazy tabs
        $pendingApprovalCount = 0;
        if ($canApprove) {
            $countQ = Reimbursement::query()->whereIn('status', ['pending_manager', 'pending_finance']);
            if (! $isFinance) {
                $countQ->where('status', 'pending_manager')->whereIn('employee_id', $user->subordinateEmployeeIds());
            }
            if (! $user->hasRole('super_admin') && $employee !== null) {
                $countQ->where('employee_id', '!=', $employee->id);
            }
            $pendingApprovalCount = (int) $countQ->count();
        }
        $awaitingPayoutCount = $isFinance
            ? (int) Reimbursement::query()->where('status', 'approved')->count()
            : 0;

        if ($employee !== null && $activeTab === 'klaim') {
            $activeCats = $categories->where('is_active', true)->values();
            $usageMap = $this->service->usageSummariesForCategories($employee, $activeCats, $today);
            foreach ($activeCats as $cat) {
                $myUsage[] = [
                    'category_id' => $cat->id,
                    'code' => $cat->code,
                    'name' => $cat->name,
                    'requires_receipt' => $cat->requires_receipt,
                    'is_taxable' => $cat->is_taxable,
                    ...$usageMap[(int) $cat->id],
                ];
            }

            $myPaginator = Reimbursement::query()
                ->with([
                    'employee.manager:id,full_name',
                    'category:id,code,name,is_taxable',
                    'receipt:id,public_id,original_name,mime_type',
                    'paymentProof:id,public_id,original_name,mime_type',
                    'managerApprover:id,name',
                    'financeApprover:id,name',
                    'paidBy:id,name',
                ])
                ->where('employee_id', $employee->id)
                ->when($myStatus !== '' && array_key_exists($myStatus, self::STATUS_LABELS), fn ($q) => $q->where('status', $myStatus))
                ->when($mySearch !== '', function (Builder $q) use ($mySearch) {
                    $like = '%'.$this->escapeLike(mb_strtolower($mySearch)).'%';
                    $q->where(function (Builder $sub) use ($like) {
                        $sub->whereRaw("LOWER(merchant) LIKE ? ESCAPE '\\'", [$like])
                            ->orWhereRaw("LOWER(description) LIKE ? ESCAPE '\\'", [$like])
                            ->orWhereHas('category', fn (Builder $cq) => $cq->whereRaw("LOWER(name) LIKE ? ESCAPE '\\'", [$like]));
                    });
                })
                ->orderByDesc('id')
                ->paginate(15, ['*'], 'my_page')
                ->withQueryString();

            $myLinked = $this->service->linkedPayrollRunLabelsByIds($myPaginator->getCollection()->pluck('id')->all());
            $myClaims = $this->formatPaginator(
                $myPaginator,
                fn (Reimbursement $c) => $this->serialize($c, false, null, null, $today, $myLinked[$c->id] ?? null),
            );
        }

        $pendingQueue = [];
        if ($canApprove && $activeTab === 'persetujuan') {
            $q = Reimbursement::query()
                ->with([
                    'employee:id,public_id,nip,full_name,branch_id,manager_id',
                    'employee.branch:id,code,name',
                    'employee.manager:id,full_name',
                    'category:id,code,name,monthly_limit,annual_limit,is_taxable',
                    'receipt:id,public_id,original_name,mime_type',
                    'paymentProof:id,public_id,original_name,mime_type',
                    'managerApprover:id,name',
                    'financeApprover:id,name',
                    'paidBy:id,name',
                ])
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

        $financeRecords = $this->emptyPaginator();
        $financeStats = [
            'awaiting_payout' => $awaitingPayoutCount,
            'awaiting_amount' => 0,
            'awaiting_separate_count' => 0,
            'awaiting_payroll_count' => 0,
            'pending_approval_count' => $pendingApprovalCount,
            'pending_approval_amount' => 0,
            'paid_month_count' => 0,
            'paid_month_amount' => 0,
            'paid_year_count' => 0,
            'paid_year_amount' => 0,
        ];

        $financeFilters = [
            'status' => (string) $request->query('status', ''),
            'search' => trim((string) $request->query('search', '')),
            'category_id' => (string) $request->query('category_id', ''),
            'payout_method' => (string) $request->query('payout_method', ''),
            'month' => (string) $request->query('month', ''),
        ];

        if ($isFinance && $activeTab === 'pencairan') {
            $now = Carbon::now($tz);
            $finQuery = Reimbursement::query()
                ->with([
                    'employee:id,public_id,nip,full_name,branch_id,manager_id,bank_name,bank_account_holder,bank_account_encrypted',
                    'employee.branch:id,code,name',
                    'employee.manager:id,full_name',
                    'category:id,code,name,is_taxable',
                    'receipt:id,public_id,original_name,mime_type',
                    'paymentProof:id,public_id,original_name,mime_type',
                    'managerApprover:id,name',
                    'financeApprover:id,name',
                    'paidBy:id,name',
                ])
                ->orderByDesc('id');

            $this->applyFinanceFilters($finQuery, $financeFilters);

            $finPaginator = $finQuery->paginate(20, ['*'], 'fin_page')->withQueryString();
            $finModels = $finPaginator->getCollection();
            $finDupMap = $this->detectDuplicates($finModels);
            $finLinked = $this->service->linkedPayrollRunLabelsByIds($finModels->pluck('id')->all());

            $financeRecords = $this->formatPaginator(
                $finPaginator,
                fn (Reimbursement $c) => $this->serialize($c, true, $finDupMap[$c->id] ?? null, null, $today, $finLinked[$c->id] ?? null, true),
            );

            $monthStart = $now->copy()->startOfMonth();
            $monthEnd = $now->copy()->endOfMonth();
            $yearStart = $now->copy()->startOfYear();
            $yearEnd = $now->copy()->endOfYear();

            $agg = Reimbursement::query()
                ->selectRaw(
                    "SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as awaiting_payout, "
                    ."SUM(CASE WHEN status = 'approved' THEN COALESCE(approved_amount, amount) ELSE 0 END) as awaiting_amount, "
                    ."SUM(CASE WHEN status = 'approved' AND payout_method = 'separate' THEN 1 ELSE 0 END) as awaiting_separate_count, "
                    ."SUM(CASE WHEN status = 'approved' AND payout_method = 'payroll' THEN 1 ELSE 0 END) as awaiting_payroll_count, "
                    ."SUM(CASE WHEN status IN ('pending_manager', 'pending_finance') THEN 1 ELSE 0 END) as pending_approval_count, "
                    ."SUM(CASE WHEN status IN ('pending_manager', 'pending_finance') THEN COALESCE(approved_amount, amount) ELSE 0 END) as pending_approval_amount, "
                    ."SUM(CASE WHEN status = 'paid' AND paid_at BETWEEN ? AND ? THEN 1 ELSE 0 END) as paid_month_count, "
                    ."SUM(CASE WHEN status = 'paid' AND paid_at BETWEEN ? AND ? THEN COALESCE(approved_amount, amount) ELSE 0 END) as paid_month_amount, "
                    ."SUM(CASE WHEN status = 'paid' AND paid_at BETWEEN ? AND ? THEN 1 ELSE 0 END) as paid_year_count, "
                    ."SUM(CASE WHEN status = 'paid' AND paid_at BETWEEN ? AND ? THEN COALESCE(approved_amount, amount) ELSE 0 END) as paid_year_amount",
                    [$monthStart, $monthEnd, $monthStart, $monthEnd, $yearStart, $yearEnd, $yearStart, $yearEnd],
                )
                ->first();

            $financeStats = [
                'awaiting_payout' => (int) ($agg->awaiting_payout ?? 0),
                'awaiting_amount' => (int) ($agg->awaiting_amount ?? 0),
                'awaiting_separate_count' => (int) ($agg->awaiting_separate_count ?? 0),
                'awaiting_payroll_count' => (int) ($agg->awaiting_payroll_count ?? 0),
                'pending_approval_count' => (int) ($agg->pending_approval_count ?? 0),
                'pending_approval_amount' => (int) ($agg->pending_approval_amount ?? 0),
                'paid_month_count' => (int) ($agg->paid_month_count ?? 0),
                'paid_month_amount' => (int) ($agg->paid_month_amount ?? 0),
                'paid_year_count' => (int) ($agg->paid_year_count ?? 0),
                'paid_year_amount' => (int) ($agg->paid_year_amount ?? 0),
            ];
        }

        $availableMonths = [];
        if ($isFinance && $activeTab === 'pencairan') {
            $now = Carbon::now($tz);
            $monthKeys = collect();
            for ($i = 0; $i < 12; $i++) {
                $monthKeys->push($now->copy()->startOfMonth()->subMonths($i)->format('Y-m'));
            }
            $dbMonths = Reimbursement::query()
                ->select('transaction_date')
                ->distinct()
                ->orderByDesc('transaction_date')
                ->limit(200)
                ->pluck('transaction_date')
                ->map(fn ($d) => Carbon::parse($d)->format('Y-m'));
            $availableMonths = $monthKeys
                ->merge($dbMonths)
                ->unique()
                ->sortDesc()
                ->values()
                ->map(fn (string $ym) => [
                    'value' => $ym,
                    'label' => Carbon::createFromFormat('Y-m', $ym)->locale('id')->translatedFormat('F Y'),
                ])
                ->all();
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
            'myFilters' => [
                'search' => $mySearch,
                'status' => $myStatus,
            ],
            'pendingQueue' => $pendingQueue,
            'pendingApprovalCount' => $pendingApprovalCount,
            'financeRecords' => $financeRecords,
            'financeStats' => $financeStats,
            'financeFilters' => $financeFilters,
            'availableMonths' => $availableMonths,
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $employee = $user->employee()->first();
        abort_unless($employee !== null, 403, 'Akun Anda belum terhubung dengan profil karyawan.');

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

        // Employee web submissions default to separate; Finance determines payroll merge during approval.
        $data['payout_method'] = $data['payout_method'] ?? 'separate';

        $claim = $this->service->submit($employee, $data, $request->file('receipt'), $user);
        $this->notifyNewClaim($claim, $employee, $user);

        return back()->with('success', 'Klaim reimbursement berhasil diajukan.');
    }

    public function decide(Request $request, Reimbursement $reimbursement): RedirectResponse
    {
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approve', 'reject'])],
            'decision_note' => ['nullable', 'required_if:decision,reject', 'string', 'max:500'],
            'payout_method' => ['nullable', Rule::in(['separate', 'payroll'])],
            'approved_amount' => ['nullable', 'integer', 'min:1000', 'max:500000000'],
        ], [
            'decision_note.required_if' => 'Alasan penolakan wajib diisi saat menolak klaim.',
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

        $claimEmp = $updated->employee()->first(['id', 'user_id', 'full_name']);
        if ($claimEmp !== null) {
            AppNotifier::notifyEmployee($claimEmp, 'approval', 'Status Reimbursement Diperbarui', $msg, '/reimbursement', 'Reimbursement', (int) $updated->id);
        }
        if ($updated->status === 'pending_finance') {
            $this->notifyFinanceStage($updated, $claimEmp, $request->user());
        }

        return back()->with('success', $msg);
    }

    public function bulkDecide(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'public_ids' => ['required', 'array', 'min:1', 'max:50'],
            'public_ids.*' => ['required', 'uuid'],
            'decision' => ['required', Rule::in(['approve', 'reject'])],
            'decision_note' => ['nullable', 'required_if:decision,reject', 'string', 'max:500'],
            'payout_method' => ['nullable', Rule::in(['separate', 'payroll'])],
        ], [
            'decision_note.required_if' => 'Alasan penolakan wajib diisi saat menolak klaim.',
        ]);

        $claims = Reimbursement::query()->whereIn('public_id', $data['public_ids'])->get();
        $succeeded = 0;
        $skipped = 0;

        foreach ($claims as $claim) {
            try {
                $updated = $this->service->decide(
                    $claim,
                    $request->user(),
                    $data['decision'],
                    $data['decision_note'] ?? null,
                    $data['payout_method'] ?? null,
                );
                $emp = $updated->employee()->first(['id', 'user_id', 'full_name']);
                if ($emp !== null) {
                    $label = match ($updated->status) {
                        'pending_finance' => 'disetujui tahap 1 & diteruskan ke Finance',
                        'approved' => 'disetujui & siap dicairkan',
                        'rejected' => 'ditolak',
                        default => 'diperbarui',
                    };
                    AppNotifier::notifyEmployee($emp, 'approval', 'Status Reimbursement Diperbarui', "Klaim {$updated->merchant} {$label}.", '/reimbursement', 'Reimbursement', (int) $updated->id);
                }
                if ($updated->status === 'pending_finance') {
                    $this->notifyFinanceStage($updated, $emp, $request->user());
                }
                $succeeded++;
            } catch (ValidationException|HttpExceptionInterface) {
                $skipped++;
            }
        }

        if ($succeeded === 0) {
            return back()->with('error', 'Tidak ada klaim yang dapat diproses dari pilihan tersebut.');
        }

        $verb = $data['decision'] === 'approve' ? 'disetujui' : 'ditolak';
        $msg = "{$succeeded} klaim berhasil {$verb}.";
        if ($skipped > 0) {
            $msg .= " {$skipped} klaim dilewati (bukan wewenang atau sudah diproses).";
        }

        return back()->with('success', $msg);
    }

    public function pay(Request $request, Reimbursement $reimbursement): RedirectResponse
    {
        $today = Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->toDateString();

        $data = $request->validate([
            'payout_method' => ['nullable', Rule::in(['separate', 'payroll'])],
            'paid_date' => ['nullable', 'date', "before_or_equal:{$today}"],
            'payment_reference' => ['nullable', 'string', 'max:100'],
            'payment_note' => ['nullable', 'string', 'max:500'],
            'payment_proof' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
        ], [
            'paid_date.before_or_equal' => 'Tanggal transfer tidak boleh melebihi hari ini.',
        ]);

        $this->service->markPaid(
            $reimbursement,
            $request->user(),
            $data['payout_method'] ?? null,
            $data['paid_date'] ?? null,
            $data['payment_reference'] ?? null,
            $data['payment_note'] ?? null,
            $request->file('payment_proof'),
        );

        $paidEmp = $reimbursement->employee()->first(['id', 'user_id']);
        if ($paidEmp !== null) {
            AppNotifier::notifyEmployee($paidEmp, 'approval', 'Reimbursement Telah Dicairkan', $reimbursement->merchant.' telah ditandai dibayar.', '/reimbursement', 'Reimbursement', (int) $reimbursement->id);
        }

        return back()->with('success', 'Klaim ditandai sudah dibayar.');
    }

    public function bulkPay(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageReimbursements(), 403, 'Hanya Finance/Super Admin yang dapat menandai pencairan massal.');

        $today = Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'))->toDateString();

        $data = $request->validate([
            'public_ids' => ['required', 'array', 'min:1', 'max:50'],
            'public_ids.*' => ['required', 'uuid'],
            'paid_date' => ['nullable', 'date', "before_or_equal:{$today}"],
            'payment_reference' => ['nullable', 'string', 'max:100'],
            'payment_note' => ['nullable', 'string', 'max:500'],
        ], [
            'paid_date.before_or_equal' => 'Tanggal transfer tidak boleh melebihi hari ini.',
        ]);

        $claims = Reimbursement::query()->whereIn('public_id', $data['public_ids'])->get();
        $paid = 0;
        $skipped = 0;

        foreach ($claims as $claim) {
            try {
                $this->service->markPaid(
                    $claim,
                    $user,
                    null,
                    $data['paid_date'] ?? null,
                    $data['payment_reference'] ?? null,
                    $data['payment_note'] ?? null,
                );
                $emp = $claim->employee()->first(['id', 'user_id']);
                if ($emp !== null) {
                    AppNotifier::notifyEmployee($emp, 'approval', 'Reimbursement Telah Dicairkan', $claim->merchant.' telah ditandai dibayar.', '/reimbursement', 'Reimbursement', (int) $claim->id);
                }
                $paid++;
            } catch (ValidationException) {
                $skipped++;
            }
        }

        if ($paid === 0) {
            return back()->with('error', 'Tidak ada klaim yang dapat ditandai dibayar (pastikan berstatus Siap Cair & Transfer Terpisah).');
        }

        $msg = "{$paid} klaim berhasil ditandai sudah dibayar.";
        if ($skipped > 0) {
            $msg .= " {$skipped} klaim dilewati (via payroll atau sudah dibayar).";
        }

        return back()->with('success', $msg);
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

        $format = (string) $request->query('format', 'report');
        $filters = [
            'status' => (string) $request->query('status', ''),
            'search' => trim((string) $request->query('search', '')),
            'category_id' => (string) $request->query('category_id', ''),
            'payout_method' => (string) $request->query('payout_method', ''),
            'month' => (string) $request->query('month', ''),
        ];

        $query = Reimbursement::query()
            ->with([
                'employee:id,nip,full_name,branch_id,work_email,bank_name,bank_branch,bank_account_holder,bank_account_encrypted',
                'employee.branch:id,name',
                'category:id,name,is_taxable',
            ]);

        $this->applyFinanceFilters($query, $filters);

        if ($format === 'bank' && $filters['status'] === '') {
            $query->where('status', 'approved')->where('payout_method', 'separate');
        }

        $filename = $format === 'bank'
            ? 'transfer-reimbursement-'.now()->format('Ymd-His').'.csv'
            : 'reimbursement-'.now()->format('Ymd-His').'.csv';

        $written = 0;

        AuditLogger::record('reimbursement.exported', null, null, [
            'format' => $format === 'bank' ? 'bank' : 'report',
            'max_rows' => 5000,
            'filters' => array_filter($filters, fn ($v) => $v !== ''),
        ], null, $user);

        return response()->streamDownload(function () use ($query, $format, &$written): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");

            if ($format === 'bank') {
                fputcsv($out, [
                    'NIP', 'Nama Karyawan', 'Bank', 'Cabang Bank', 'Atas Nama',
                    'No. Rekening', 'Nominal Transfer (Rp)', 'Merchant', 'Berita / Keterangan', 'Email',
                ]);
            } else {
                fputcsv($out, [
                    'Tanggal', 'NIP', 'Karyawan', 'Cabang', 'Kategori', 'Kena PPh 21',
                    'Merchant', 'Nominal Diajukan (Rp)', 'Nominal Disetujui (Rp)',
                    'Metode Pencairan', 'Status', 'Tanggal Bayar', 'Ref. Transfer', 'Keterangan',
                ]);
            }

            $query->chunkByIdDesc(250, function (Collection $rows) use ($out, $format, &$written): bool {
                foreach ($rows as $c) {
                    if ($written >= 5000) {
                        return false;
                    }

                    if ($format === 'bank') {
                        $emp = $c->employee;
                        fputcsv($out, [
                            $this->safeCsvCell($emp?->nip ?? ''),
                            $this->safeCsvCell($emp?->full_name ?? ''),
                            $this->safeCsvCell($emp?->bank_name ?? ''),
                            $this->safeCsvCell($emp?->bank_branch ?? ''),
                            $this->safeCsvCell($emp?->bank_account_holder ?? $emp?->full_name ?? ''),
                            $this->safeCsvCell($emp?->bank_account_encrypted ?? ''),
                            $c->effectiveAmount(),
                            $this->safeCsvCell($c->merchant),
                            $this->safeCsvCell("Reimb {$c->transaction_date->toDateString()} - {$c->category?->name}"),
                            $this->safeCsvCell($emp?->work_email ?? ''),
                        ]);
                    } else {
                        fputcsv($out, [
                            $c->transaction_date->toDateString(),
                            $this->safeCsvCell($c->employee?->nip ?? ''),
                            $this->safeCsvCell($c->employee?->full_name ?? ''),
                            $this->safeCsvCell($c->employee?->branch?->name ?? ''),
                            $this->safeCsvCell($c->category?->name ?? ''),
                            $c->category?->is_taxable ? 'Ya' : 'Tidak',
                            $this->safeCsvCell($c->merchant),
                            $c->amount,
                            $c->effectiveAmount(),
                            $c->payout_method === 'payroll' ? 'Via Payroll' : 'Transfer Terpisah',
                            self::STATUS_LABELS[$c->status] ?? $c->status,
                            $c->paid_at?->toDateString() ?? '',
                            $this->safeCsvCell($c->payment_reference ?? ''),
                            $this->safeCsvCell($c->description),
                        ]);
                    }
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

        AuditLogger::record('reimbursement.category_created', $cat, null, $cat->only(['code', 'name', 'monthly_limit', 'annual_limit', 'is_taxable']), null, $user);

        return back()->with('success', "Kategori {$cat->name} ditambahkan.");
    }

    public function updateCategory(Request $request, ReimbursementCategory $category): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageReimbursements(), 403);
        $companyId = (int) Company::query()->value('id');
        abort_unless((int) $category->company_id === $companyId, 404);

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
     * @param  Builder<Reimbursement>  $query
     * @param  array{status: string, search: string, category_id: string, payout_method: string, month: string}  $filters
     */
    private function applyFinanceFilters(Builder $query, array $filters): void
    {
        if ($filters['status'] !== '' && array_key_exists($filters['status'], self::STATUS_LABELS)) {
            $query->where('status', $filters['status']);
        }

        if ($filters['category_id'] !== '' && ctype_digit($filters['category_id'])) {
            $query->where('category_id', (int) $filters['category_id']);
        }

        if (in_array($filters['payout_method'], ['separate', 'payroll'], true)) {
            $query->where('payout_method', $filters['payout_method']);
        }

        if (preg_match('/^\d{4}-(0[1-9]|1[0-2])$/', $filters['month']) === 1) {
            [$year, $month] = explode('-', $filters['month']);
            $query->whereYear('transaction_date', (int) $year)->whereMonth('transaction_date', (int) $month);
        }

        if ($filters['search'] !== '') {
            $like = '%'.$this->escapeLike(mb_strtolower($filters['search'])).'%';
            $query->where(function (Builder $sub) use ($like) {
                $sub->whereRaw("LOWER(merchant) LIKE ? ESCAPE '\\'", [$like])
                    ->orWhereRaw("LOWER(description) LIKE ? ESCAPE '\\'", [$like])
                    ->orWhereRaw("LOWER(COALESCE(payment_reference, '')) LIKE ? ESCAPE '\\'", [$like])
                    ->orWhereHas('employee', fn (Builder $eq) => $eq->where(function (Builder $empSub) use ($like) {
                        $empSub->whereRaw("LOWER(full_name) LIKE ? ESCAPE '\\'", [$like])
                            ->orWhereRaw("LOWER(nip) LIKE ? ESCAPE '\\'", [$like]);
                    }));
            });
        }
    }

    private function notifyNewClaim(Reimbursement $claim, Employee $employee, User $actor): void
    {
        $title = 'Klaim Reimbursement Baru';
        $body = "{$employee->full_name} mengajukan klaim {$claim->merchant} sebesar Rp".number_format((int) $claim->amount, 0, ',', '.').'.';

        if ($claim->status === 'pending_manager' && $employee->manager_id !== null) {
            $managerUserId = $employee->manager()->value('user_id');
            if ($managerUserId !== null && (int) $managerUserId !== (int) $actor->id) {
                AppNotifier::notifyUser((int) $managerUserId, 'approval', $title, $body, '/reimbursement?tab=persetujuan', 'Reimbursement', (int) $claim->id);
            }

            return;
        }

        $financeIds = User::query()
            ->where('is_active', true)
            ->where('id', '!=', (int) $actor->id)
            ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['payroll_finance', 'super_admin']))
            ->pluck('id')
            ->all();

        foreach ($financeIds as $uid) {
            AppNotifier::notifyUser((int) $uid, 'approval', $title, $body, '/reimbursement?tab=persetujuan', 'Reimbursement', (int) $claim->id);
        }
    }

    private function notifyFinanceStage(Reimbursement $claim, ?Employee $employee, User $actor): void
    {
        $empName = $employee?->full_name ?? 'Karyawan';
        $title = 'Klaim Menunggu Verifikasi Finance';
        $body = "Klaim {$claim->merchant} dari {$empName} (Rp".number_format((int) $claim->amount, 0, ',', '.').') telah disetujui manajer dan menunggu verifikasi Finance.';

        $financeIds = User::query()
            ->where('is_active', true)
            ->where('id', '!=', (int) $actor->id)
            ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['payroll_finance', 'super_admin']))
            ->pluck('id')
            ->all();

        foreach ($financeIds as $uid) {
            AppNotifier::notifyUser((int) $uid, 'approval', $title, $body, '/reimbursement?tab=persetujuan', 'Reimbursement', (int) $claim->id);
        }
    }

    private function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }

    /**
     * Batch-detect possible duplicate claims for the same employee:
     * - same transaction_date + same amount + (same merchant OR same category), OR
     * - same merchant (case-insensitive) + same amount within 7 days.
     *
     * @param  Collection<int, Reimbursement>  $claims
     * @return array<int, string>
     */
    private function detectDuplicates(Collection $claims): array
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
            ->get(['id', 'employee_id', 'category_id', 'transaction_date', 'merchant', 'amount', 'status']);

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
                $sameCategory = (int) $other->category_id === (int) $claim->category_id;
                $dayDiff = abs($other->transaction_date->diffInDays($claimDate, false));

                if ($sameDate && ($sameMerchant || $sameCategory)) {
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
        ?string $linkedPayrollRun = null,
        bool $includeBankPreview = false,
    ): array {
        $ttl = (int) config('hris.signed_url_ttl_minutes', 15);
        $receiptMime = $c->receipt?->mime_type;
        $canInlineReceipt = $receiptMime !== null && (str_starts_with($receiptMime, 'image/') || $receiptMime === 'application/pdf');
        $receiptUrl = $c->receipt !== null
            ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $c->receipt->public_id])
            : null;
        $receiptInlineUrl = $c->receipt !== null && $canInlineReceipt
            ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $c->receipt->public_id, 'inline' => 1])
            : null;

        $proofMime = $c->paymentProof?->mime_type;
        $canInlineProof = $proofMime !== null && (str_starts_with($proofMime, 'image/') || $proofMime === 'application/pdf');
        $proofUrl = $c->paymentProof !== null
            ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $c->paymentProof->public_id])
            : null;
        $proofInlineUrl = $c->paymentProof !== null && $canInlineProof
            ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes($ttl), ['attachment' => $c->paymentProof->public_id, 'inline' => 1])
            : null;

        $refDate = $today !== null ? Carbon::parse($today) : Carbon::now((string) config('hris.default_timezone', 'Asia/Jakarta'));
        $ageDays = (int) max(0, $c->transaction_date->diffInDays($refDate, false));

        $payload = [
            'public_id' => $c->public_id,
            'category_name' => $c->category?->name,
            'category_code' => $c->category?->code,
            'is_taxable' => (bool) ($c->category?->is_taxable ?? false),
            'transaction_date' => $c->transaction_date->toDateString(),
            'merchant' => $c->merchant,
            'amount' => $c->amount,
            'approved_amount' => $c->approved_amount,
            'effective_amount' => $c->effectiveAmount(),
            'description' => $c->description,
            'status' => $c->status,
            'payout_method' => $c->payout_method,
            'linked_payroll_run' => $linkedPayrollRun,
            'receipt_name' => $c->receipt?->original_name,
            'receipt_mime' => $receiptMime,
            'receipt_url' => $receiptUrl,
            'receipt_inline_url' => $receiptInlineUrl,
            'payment_reference' => $c->payment_reference,
            'payment_note' => $c->payment_note,
            'paid_by_name' => $c->paidBy?->name,
            'payment_proof_name' => $c->paymentProof?->original_name,
            'payment_proof_mime' => $proofMime,
            'payment_proof_url' => $proofUrl,
            'payment_proof_inline_url' => $proofInlineUrl,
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
            $empData = [
                'public_id' => $c->employee->public_id,
                'nip' => $c->employee->nip,
                'full_name' => $c->employee->full_name,
                'branch_code' => $c->employee->branch?->code,
                'branch_name' => $c->employee->branch?->name,
            ];

            if ($includeBankPreview) {
                $rawAcc = (string) ($c->employee->bank_account_encrypted ?? '');
                $empData['bank_name'] = $c->employee->bank_name;
                $empData['bank_account_holder'] = $c->employee->bank_account_holder;
                $empData['bank_account_masked'] = $rawAcc !== ''
                    ? '•••• '.mb_substr(preg_replace('/\s+/', '', $rawAcc) ?? $rawAcc, -4)
                    : null;
            }

            $payload['employee'] = $empData;
        }

        return $payload;
    }

    /**
     * @return array{data: array<int, mixed>, current_page: int, last_page: int, total: int, per_page: int, from: int|null, to: int|null}
     */
    private function emptyPaginator(): array
    {
        return [
            'data' => [],
            'current_page' => 1,
            'last_page' => 1,
            'total' => 0,
            'per_page' => 20,
            'from' => null,
            'to' => null,
        ];
    }

    /**
     * @param  LengthAwarePaginator<int, Reimbursement>  $paginator
     * @param  callable(Reimbursement): array<string, mixed>  $mapper
     * @return array{data: array<int, array<string, mixed>>, current_page: int, last_page: int, total: int, per_page: int, from: int|null, to: int|null}
     */
    private function formatPaginator(LengthAwarePaginator $paginator, callable $mapper): array
    {
        return [
            'data' => $paginator->getCollection()->map($mapper)->values()->all(),
            'current_page' => $paginator->currentPage(),
            'last_page' => $paginator->lastPage(),
            'total' => $paginator->total(),
            'per_page' => $paginator->perPage(),
            'from' => $paginator->firstItem(),
            'to' => $paginator->lastItem(),
        ];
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
