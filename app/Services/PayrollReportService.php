<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Department;
use App\Models\PayrollItem;
use App\Models\PayrollItemLine;
use App\Models\PayrollRun;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PayrollReportService
{
    private const COMPONENT_LABELS = [
        'base_salary' => 'Gaji Pokok',
        'fixed_allowance' => 'Tunjangan Tetap',
        'meal' => 'Uang Makan',
        'transport' => 'Uang Transport',
        'overtime' => 'Uang Lembur',
        'thr' => 'THR',
        'bonus' => 'Bonus / Insentif',
        'reimbursement' => 'Reimbursement via Payroll',
        'bpjs_kes' => 'BPJS Kesehatan (Karyawan)',
        'bpjs_jht' => 'BPJS JHT (Karyawan)',
        'bpjs_jp' => 'BPJS JP (Karyawan)',
        'pph21' => 'PPh 21',
        'loan' => 'Cicilan Kasbon / Pinjaman',
        'late_penalty' => 'Denda Keterlambatan',
        'absent' => 'Potongan Alpa',
    ];

    /**
     * @return array<string, mixed>
     */
    public function build(
        int $companyId,
        string $year,
        string $runPublicId = '',
        string $branchId = '',
        string $departmentId = '',
        string $statusFilter = 'all',
    ): array {
        $normalizedStatus = in_array($statusFilter, ['all', 'finalized_paid'], true) ? $statusFilter : 'all';

        $availableYears = PayrollRun::query()
            ->where('company_id', $companyId)
            ->pluck('period_key')
            ->map(fn (string $p) => substr($p, 0, 4))
            ->unique()
            ->sortDesc()
            ->values()
            ->all();

        if ($availableYears === []) {
            $availableYears = [now()->format('Y')];
        }
        $selectedYear = in_array($year, $availableYears, true) ? $year : $availableYears[0];

        $yearRuns = PayrollRun::query()
            ->where('company_id', $companyId)
            ->where('period_key', 'like', $selectedYear.'-%')
            ->when($normalizedStatus === 'finalized_paid', fn (Builder $q) => $q->whereIn('status', ['finalized', 'paid']))
            ->orderByDesc('period_key')
            ->orderBy('run_type')
            ->get(['id', 'public_id', 'period_key', 'run_type', 'label', 'status']);

        $selectedRun = $runPublicId !== '' ? $yearRuns->firstWhere('public_id', $runPublicId) : null;

        $items = $this->filteredItemsQuery(
            $companyId,
            $selectedYear,
            $selectedRun?->id,
            $branchId,
            $departmentId,
            $normalizedStatus,
        )->get();

        $itemIds = $items->pluck('id');
        $lines = $itemIds->isNotEmpty()
            ? PayrollItemLine::query()
                ->whereIn('payroll_item_id', $itemIds)
                ->get(['line_type', 'component_code', 'label', 'amount'])
            : collect();

        $totalEarnings = (int) $items->sum('total_earnings');
        $totalDeductions = (int) $items->sum('total_deductions');
        $totalThp = (int) $items->sum('take_home_pay');
        $totalCompanyCost = (int) $items->sum('total_company_cost');
        $totalPph21 = (int) $items->sum('pph21_amount');
        $bpjsKesEmp = (int) $items->sum('bpjs_kes_employee');
        $bpjsKesComp = (int) $items->sum('bpjs_kes_company');
        $bpjsJhtEmp = (int) $items->sum('bpjs_jht_employee');
        $bpjsJhtComp = (int) $items->sum('bpjs_jht_company');
        $bpjsJpEmp = (int) $items->sum('bpjs_jp_employee');
        $bpjsJpComp = (int) $items->sum('bpjs_jp_company');
        $bpjsJkkComp = (int) $items->sum('bpjs_jkk_company');
        $bpjsJkmComp = (int) $items->sum('bpjs_jkm_company');

        $totalBpjsEmployee = $bpjsKesEmp + $bpjsJhtEmp + $bpjsJpEmp;
        $totalBpjsCompany = $bpjsKesComp + $bpjsJhtComp + $bpjsJpComp + $bpjsJkkComp + $bpjsJkmComp;

        // Reuse $items directly when viewing the full year to avoid a duplicate DB query
        $trendItems = $selectedRun === null
            ? $items
            : $this->filteredItemsQuery($companyId, $selectedYear, null, $branchId, $departmentId, $normalizedStatus)
                ->get();
        $monthlyTrend = $trendItems
            ->groupBy(fn (PayrollItem $i) => $i->payrollRun?->period_key ?? '')
            ->filter(fn ($_, string $k) => $k !== '')
            ->sortKeys()
            ->map(function (Collection $group, string $periodKey): array {
                $bpjsComp = (int) $group->sum(fn (PayrollItem $i) => $i->bpjs_kes_company + $i->bpjs_jht_company + $i->bpjs_jp_company + $i->bpjs_jkk_company + $i->bpjs_jkm_company);

                return [
                    'period_key' => $periodKey,
                    'slips_count' => $group->count(),
                    'total_thp' => (int) $group->sum('take_home_pay'),
                    'total_pph21' => (int) $group->sum('pph21_amount'),
                    'total_bpjs_company' => $bpjsComp,
                    'total_company_cost' => (int) $group->sum('total_company_cost'),
                ];
            })
            ->values()
            ->all();

        $byBranch = $items
            ->groupBy(fn (PayrollItem $i) => $i->branch?->name ?? 'Tanpa Cabang')
            ->map(fn (Collection $group, string $name) => [
                'name' => $name,
                'code' => $group->first()?->branch?->code ?? '-',
                'employees_count' => $group->pluck('employee_id')->unique()->count(),
                'total_thp' => (int) $group->sum('take_home_pay'),
                'total_company_cost' => (int) $group->sum('total_company_cost'),
                'share_pct' => $totalCompanyCost > 0
                    ? round(((int) $group->sum('total_company_cost') / $totalCompanyCost) * 100, 1)
                    : 0.0,
            ])
            ->sortByDesc('total_company_cost')
            ->values()
            ->all();

        $byDepartment = $items
            ->groupBy(fn (PayrollItem $i) => $i->employee?->department?->name ?? 'Tanpa Departemen')
            ->map(fn (Collection $group, string $name) => [
                'name' => $name,
                'code' => '-',
                'employees_count' => $group->pluck('employee_id')->unique()->count(),
                'total_thp' => (int) $group->sum('take_home_pay'),
                'total_company_cost' => (int) $group->sum('total_company_cost'),
                'share_pct' => $totalCompanyCost > 0
                    ? round(((int) $group->sum('total_company_cost') / $totalCompanyCost) * 100, 1)
                    : 0.0,
            ])
            ->sortByDesc('total_company_cost')
            ->values()
            ->all();

        $earningComponents = $this->aggregateComponents($lines, 'earning');
        $deductionComponents = $this->aggregateComponents($lines, 'deduction');

        $rows = $items
            ->groupBy('employee_id')
            ->map(function (Collection $group): array {
                /** @var PayrollItem $first */
                $first = $group->first();
                $bpjsEmp = (int) $group->sum(fn (PayrollItem $i) => $i->bpjs_kes_employee + $i->bpjs_jht_employee + $i->bpjs_jp_employee);
                $bpjsComp = (int) $group->sum(fn (PayrollItem $i) => $i->bpjs_kes_company + $i->bpjs_jht_company + $i->bpjs_jp_company + $i->bpjs_jkk_company + $i->bpjs_jkm_company);

                return [
                    'employee_id' => $first->employee_id,
                    'slip_public_id' => $group->count() === 1 ? $first->public_id : null,
                    'nip' => $first->employee?->nip ?? '-',
                    'full_name' => $first->employee?->full_name ?? '-',
                    'branch_code' => $first->branch?->code ?? '-',
                    'department_name' => $first->employee?->department?->name ?? '-',
                    'slips_count' => $group->count(),
                    'total_earnings' => (int) $group->sum('total_earnings'),
                    'bpjs_employee' => $bpjsEmp,
                    'pph21_amount' => (int) $group->sum('pph21_amount'),
                    'total_deductions' => (int) $group->sum('total_deductions'),
                    'take_home_pay' => (int) $group->sum('take_home_pay'),
                    'bpjs_company' => $bpjsComp,
                    'total_company_cost' => (int) $group->sum('total_company_cost'),
                ];
            })
            ->sortBy('nip')
            ->values()
            ->all();

        return [
            'filters' => [
                'year' => $selectedYear,
                'run' => $selectedRun?->public_id ?? '',
                'branch_id' => $branchId,
                'department_id' => $departmentId,
                'status' => $normalizedStatus,
            ],
            'options' => [
                'years' => $availableYears,
                'runs' => $yearRuns->map(fn (PayrollRun $r) => [
                    'public_id' => $r->public_id,
                    'period_key' => $r->period_key,
                    'label' => $r->label,
                    'status' => $r->status,
                ])->all(),
                'branches' => Branch::query()
                    ->where('company_id', $companyId)
                    ->orderByDesc('is_head_office')
                    ->orderBy('name')
                    ->get(['id', 'code', 'name'])
                    ->all(),
                'departments' => Department::query()
                    ->where('company_id', $companyId)
                    ->orderBy('name')
                    ->get(['id', 'name'])
                    ->all(),
            ],
            'summary' => [
                'employees_count' => $items->pluck('employee_id')->unique()->count(),
                'slips_count' => $items->count(),
                'total_earnings' => $totalEarnings,
                'total_deductions' => $totalDeductions,
                'total_thp' => $totalThp,
                'total_company_cost' => $totalCompanyCost,
                'total_pph21' => $totalPph21,
                'total_bpjs_employee' => $totalBpjsEmployee,
                'total_bpjs_company' => $totalBpjsCompany,
            ],
            'statutory' => [
                'pph21' => $totalPph21,
                'bpjs_kes_employee' => $bpjsKesEmp,
                'bpjs_kes_company' => $bpjsKesComp,
                'bpjs_jht_employee' => $bpjsJhtEmp,
                'bpjs_jht_company' => $bpjsJhtComp,
                'bpjs_jp_employee' => $bpjsJpEmp,
                'bpjs_jp_company' => $bpjsJpComp,
                'bpjs_jkk_company' => $bpjsJkkComp,
                'bpjs_jkm_company' => $bpjsJkmComp,
            ],
            'monthly_trend' => $monthlyTrend,
            'by_branch' => $byBranch,
            'by_department' => $byDepartment,
            'earning_components' => $earningComponents,
            'deduction_components' => $deductionComponents,
            'rows' => $rows,
        ];
    }

    public function exportCsv(
        int $companyId,
        string $year,
        string $runPublicId,
        string $branchId,
        string $departmentId,
        User $actor,
        string $statusFilter = 'all',
    ): StreamedResponse {
        $report = $this->build($companyId, $year, $runPublicId, $branchId, $departmentId, $statusFilter);

        AuditLogger::record('payroll.report_exported', null, null, [
            'year' => $report['filters']['year'],
            'run' => $report['filters']['run'] ?: 'all',
            'status' => $report['filters']['status'],
            'employees_count' => $report['summary']['employees_count'],
            'total_thp' => $report['summary']['total_thp'],
        ], null, $actor);

        $suffix = $report['filters']['run'] !== ''
            ? 'run-'.substr($report['filters']['run'], 0, 8)
            : $report['filters']['year'];

        return response()->streamDownload(function () use ($report): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'NIP', 'Nama Karyawan', 'Cabang', 'Departemen', 'Jumlah Slip',
                'Penghasilan Bruto (Rp)', 'BPJS Karyawan (Rp)', 'PPh 21 (Rp)',
                'Total Potongan (Rp)', 'Take Home Pay (Rp)', 'BPJS Perusahaan (Rp)',
                'Total Biaya Perusahaan (Rp)',
            ]);
            foreach ($report['rows'] as $row) {
                fputcsv($out, [
                    $this->safeCsvCell($row['nip']),
                    $this->safeCsvCell($row['full_name']),
                    $this->safeCsvCell($row['branch_code']),
                    $this->safeCsvCell($row['department_name']),
                    $row['slips_count'],
                    $row['total_earnings'],
                    $row['bpjs_employee'],
                    $row['pph21_amount'],
                    $row['total_deductions'],
                    $row['take_home_pay'],
                    $row['bpjs_company'],
                    $row['total_company_cost'],
                ]);
            }
            fclose($out);
        }, "laporan-payroll-{$suffix}.csv", [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store, max-age=0',
        ]);
    }

    /**
     * @return Builder<PayrollItem>
     */
    private function filteredItemsQuery(
        int $companyId,
        string $year,
        ?int $runId,
        string $branchId,
        string $departmentId,
        string $statusFilter = 'all',
    ): Builder {
        return PayrollItem::query()
            ->with([
                'payrollRun:id,public_id,period_key,run_type,label,status',
                'employee:id,nip,full_name,department_id',
                'employee.department:id,name',
                'branch:id,code,name',
            ])
            ->whereHas('payrollRun', function (Builder $q) use ($companyId, $year, $runId, $statusFilter): void {
                $q->where('company_id', $companyId)
                    ->where('period_key', 'like', $year.'-%');
                if ($runId !== null) {
                    $q->where('id', $runId);
                } elseif ($statusFilter === 'finalized_paid') {
                    $q->whereIn('status', ['finalized', 'paid']);
                }
            })
            ->when($branchId !== '' && is_numeric($branchId), fn (Builder $q) => $q->where('branch_id', (int) $branchId))
            ->when($departmentId !== '' && is_numeric($departmentId), function (Builder $q) use ($departmentId): void {
                $q->whereHas('employee', fn (Builder $eq) => $eq->where('department_id', (int) $departmentId));
            });
    }

    /**
     * @param  Collection<int, PayrollItemLine>  $lines
     * @return list<array{code: string, label: string, amount: int}>
     */
    private function aggregateComponents(Collection $lines, string $lineType): array
    {
        return $lines
            ->where('line_type', $lineType)
            ->groupBy('component_code')
            ->map(fn (Collection $group, string $code) => [
                'code' => $code,
                'label' => self::COMPONENT_LABELS[$code] ?? (string) ($group->first()?->label ?? $code),
                'amount' => (int) $group->sum('amount'),
            ])
            ->sortByDesc('amount')
            ->values()
            ->all();
    }

    private function safeCsvCell(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }
}
