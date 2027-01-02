<?php

namespace App\Services;

use App\Models\PayrollItem;
use App\Models\PayrollRun;
use App\Models\User;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PayrollExportService
{
    public const BANK_FORMATS = ['generic', 'bca', 'mandiri', 'bni', 'bri'];

    public const STATUTORY_TYPES = ['coretax', 'bpjs_tk', 'bpjs_kes'];

    /**
     * Stream a bank disbursement CSV using the requested corporate banking template.
     */
    public function exportBankCsv(PayrollRun $payrollRun, string $format, User $actor): StreamedResponse
    {
        $fmt = in_array($format, self::BANK_FORMATS, true) ? $format : 'generic';

        $items = PayrollItem::query()
            ->with(['employee'])
            ->where('payroll_run_id', $payrollRun->id)
            ->orderBy('branch_id')
            ->orderBy('employee_id')
            ->get();

        // NEVER log plaintext bank account numbers!
        AuditLogger::record('payroll.bank_exported', $payrollRun, null, [
            'format' => $fmt,
            'period_key' => $payrollRun->period_key,
            'count' => $items->count(),
            'total_thp' => (int) $items->sum('take_home_pay'),
        ], null, $actor);

        $filename = match ($fmt) {
            'bca' => "klikbca-payroll-{$payrollRun->period_key}-{$payrollRun->run_type}.csv",
            'mandiri' => "mandiri-mcm-{$payrollRun->period_key}-{$payrollRun->run_type}.csv",
            'bni' => "bni-direct-{$payrollRun->period_key}-{$payrollRun->run_type}.csv",
            'bri' => "bri-cms-{$payrollRun->period_key}-{$payrollRun->run_type}.csv",
            default => "transfer-bank-{$payrollRun->period_key}-{$payrollRun->run_type}.csv",
        };

        return $this->streamCsv($filename, function ($out) use ($items, $payrollRun, $fmt): void {
            $this->writeBankRows($out, $items, $payrollRun, $fmt);
        });
    }

    /**
     * Stream statutory tax/BPJS report CSV (Coretax e-Bupot 21, SIPP BPJS TK, Edabu BPJS Kes).
     */
    public function exportStatutoryCsv(PayrollRun $payrollRun, string $type, User $actor): StreamedResponse
    {
        $reportType = in_array($type, self::STATUTORY_TYPES, true) ? $type : 'coretax';

        $items = PayrollItem::query()
            ->with(['employee'])
            ->where('payroll_run_id', $payrollRun->id)
            ->orderBy('branch_id')
            ->orderBy('employee_id')
            ->get();

        // NEVER log plaintext NIK/NPWP/KPJ numbers!
        AuditLogger::record('payroll.statutory_exported', $payrollRun, null, [
            'report_type' => $reportType,
            'period_key' => $payrollRun->period_key,
            'count' => $items->count(),
        ], null, $actor);

        $prefix = in_array($payrollRun->status, ['finalized', 'paid'], true) ? '' : 'draft-';
        $filename = match ($reportType) {
            'bpjs_tk' => "{$prefix}sipp-bpjs-tk-{$payrollRun->period_key}.csv",
            'bpjs_kes' => "{$prefix}edabu-bpjs-kes-{$payrollRun->period_key}.csv",
            default => "{$prefix}coretax-ebupot21-{$payrollRun->period_key}.csv",
        };

        return $this->streamCsv($filename, function ($out) use ($items, $payrollRun, $reportType): void {
            match ($reportType) {
                'bpjs_tk' => $this->writeBpjsTkRows($out, $items, $payrollRun),
                'bpjs_kes' => $this->writeBpjsKesRows($out, $items, $payrollRun),
                default => $this->writeCoretaxRows($out, $items, $payrollRun),
            };
        }, ['X-Payroll-Status' => $payrollRun->status]);
    }

    /**
     * @param  resource  $out
     * @param  Collection<int, PayrollItem>  $items
     */
    private function writeBankRows($out, Collection $items, PayrollRun $run, string $fmt): void
    {
        $remark = $this->safeCsvCell($run->label);

        if ($fmt === 'bca') {
            fputcsv($out, ['No. Rekening', 'Nama Penerima', 'Jumlah', 'Berita 1', 'Berita 2', 'Kode Bank', 'Email']);
            foreach ($items as $item) {
                $emp = $item->employee;
                fputcsv($out, [
                    $this->safeCsvCell($emp?->bank_account_encrypted ?? ''),
                    $this->safeCsvCell($emp?->bank_account_holder ?? $emp?->full_name ?? ''),
                    $item->take_home_pay,
                    $remark,
                    $this->safeCsvCell($emp?->nip ?? ''),
                    $this->safeCsvCell($emp?->bank_name ?? 'BCA'),
                    $this->safeCsvCell($emp?->work_email ?? ''),
                ]);
            }

            return;
        }

        if ($fmt === 'mandiri') {
            fputcsv($out, ['Account No', 'Beneficiary Name', 'Currency', 'Amount', 'Remark 1', 'Remark 2', 'Email', 'Bank Name']);
            foreach ($items as $item) {
                $emp = $item->employee;
                fputcsv($out, [
                    $this->safeCsvCell($emp?->bank_account_encrypted ?? ''),
                    $this->safeCsvCell($emp?->bank_account_holder ?? $emp?->full_name ?? ''),
                    'IDR',
                    $item->take_home_pay,
                    $remark,
                    $this->safeCsvCell($emp?->nip ?? ''),
                    $this->safeCsvCell($emp?->work_email ?? ''),
                    $this->safeCsvCell($emp?->bank_name ?? 'MANDIRI'),
                ]);
            }

            return;
        }

        if ($fmt === 'bni') {
            fputcsv($out, ['Record Type', 'Account Number', 'Account Name', 'Amount', 'Currency', 'Remark', 'Email']);
            foreach ($items as $item) {
                $emp = $item->employee;
                fputcsv($out, [
                    'D',
                    $this->safeCsvCell($emp?->bank_account_encrypted ?? ''),
                    $this->safeCsvCell($emp?->bank_account_holder ?? $emp?->full_name ?? ''),
                    $item->take_home_pay,
                    'IDR',
                    $this->safeCsvCell("{$run->label} {$emp?->nip}"),
                    $this->safeCsvCell($emp?->work_email ?? ''),
                ]);
            }

            return;
        }

        if ($fmt === 'bri') {
            fputcsv($out, ['NO', 'NAMA', 'NO_REKENING', 'BANK', 'CABANG', 'NOMINAL', 'KETERANGAN', 'EMAIL']);
            foreach ($items->values() as $idx => $item) {
                $emp = $item->employee;
                fputcsv($out, [
                    $idx + 1,
                    $this->safeCsvCell($emp?->bank_account_holder ?? $emp?->full_name ?? ''),
                    $this->safeCsvCell($emp?->bank_account_encrypted ?? ''),
                    $this->safeCsvCell($emp?->bank_name ?? 'BRI'),
                    $this->safeCsvCell($emp?->bank_branch ?? ''),
                    $item->take_home_pay,
                    $remark,
                    $this->safeCsvCell($emp?->work_email ?? ''),
                ]);
            }

            return;
        }

        // Generic standard summary
        fputcsv($out, ['NIP', 'Nama Karyawan', 'Bank', 'Cabang Bank', 'Atas Nama', 'No. Rekening', 'Take Home Pay (Rp)', 'Keterangan']);
        foreach ($items as $item) {
            $emp = $item->employee;
            fputcsv($out, [
                $this->safeCsvCell($emp?->nip ?? ''),
                $this->safeCsvCell($emp?->full_name ?? ''),
                $this->safeCsvCell($emp?->bank_name ?? ''),
                $this->safeCsvCell($emp?->bank_branch ?? ''),
                $this->safeCsvCell($emp?->bank_account_holder ?? $emp?->full_name ?? ''),
                $this->safeCsvCell($emp?->bank_account_encrypted ?? ''),
                $item->take_home_pay,
                $remark,
            ]);
        }
    }

    /**
     * @param  resource  $out
     * @param  Collection<int, PayrollItem>  $items
     */
    private function writeCoretaxRows($out, Collection $items, PayrollRun $run): void
    {
        [$year, $month] = array_pad(explode('-', $run->period_key), 2, '');
        fputcsv($out, [
            'Masa Pajak', 'Tahun Pajak', 'NIP', 'NIK', 'NPWP', 'Jenis NPWP',
            'Nama Karyawan', 'Status PTKP', 'Kategori TER', 'Tarif TER (%)',
            'Penghasilan Bruto (Rp)', 'PPh 21 Dipotong (Rp)', 'Rekonsiliasi Pasal 17', 'Referensi Slip',
        ]);

        foreach ($items as $item) {
            $emp = $item->employee;
            fputcsv($out, [
                (int) $month,
                (int) $year,
                $this->safeCsvCell($emp?->nip ?? ''),
                $this->safeCsvCell($emp?->nik_encrypted ?? ''),
                $this->safeCsvCell($emp?->npwp_encrypted ?? ''),
                $this->safeCsvCell($emp?->npwp_type ?? ''),
                $this->safeCsvCell($emp?->full_name ?? ''),
                $this->safeCsvCell($item->ptkp_snapshot),
                $this->safeCsvCell($item->ter_category ?? 'PASAL17'),
                $item->ter_rate !== null ? number_format((float) $item->ter_rate * 100, 2, '.', '') : '0.00',
                $item->gross_taxable,
                $item->pph21_amount,
                $run->is_tax_reconcile ? 'Ya' : 'Tidak',
                $this->safeCsvCell($item->public_id),
            ]);
        }
    }

    /**
     * @param  resource  $out
     * @param  Collection<int, PayrollItem>  $items
     */
    private function writeBpjsTkRows($out, Collection $items, PayrollRun $run): void
    {
        fputcsv($out, [
            'Periode', 'NPP Perusahaan', 'No. KPJ', 'NIK', 'NIP', 'Nama Karyawan',
            'Upah Dilaporkan (Rp)', 'JHT Karyawan (2%)', 'JHT Perusahaan (3.7%)',
            'JP Karyawan (1%)', 'JP Perusahaan (2%)', 'JKK Perusahaan',
            'JKM Perusahaan', 'Total Iuran BPJS TK (Rp)', 'Program Aktif',
        ]);

        foreach ($items as $item) {
            $emp = $item->employee;
            $programs = [];
            if ($emp?->bpjs_tk_jht_active) {
                $programs[] = 'JHT';
            }
            if ($emp?->bpjs_tk_jp_active) {
                $programs[] = 'JP';
            }
            if ($emp?->bpjs_tk_jkk_active) {
                $programs[] = 'JKK';
            }
            if ($emp?->bpjs_tk_jkm_active) {
                $programs[] = 'JKM';
            }
            $totalTk = $item->bpjs_jht_employee + $item->bpjs_jht_company
                + $item->bpjs_jp_employee + $item->bpjs_jp_company
                + $item->bpjs_jkk_company + $item->bpjs_jkm_company;
            $reportedWage = $item->bpjs_basis > 0 ? $item->bpjs_basis : $item->gross_taxable;

            fputcsv($out, [
                $this->safeCsvCell($run->period_key),
                $this->safeCsvCell($emp?->bpjs_tk_npp ?? ''),
                $this->safeCsvCell($emp?->bpjs_tk_number ?? ''),
                $this->safeCsvCell($emp?->nik_encrypted ?? ''),
                $this->safeCsvCell($emp?->nip ?? ''),
                $this->safeCsvCell($emp?->full_name ?? ''),
                $reportedWage,
                $item->bpjs_jht_employee,
                $item->bpjs_jht_company,
                $item->bpjs_jp_employee,
                $item->bpjs_jp_company,
                $item->bpjs_jkk_company,
                $item->bpjs_jkm_company,
                $totalTk,
                $this->safeCsvCell(implode(',', $programs)),
            ]);
        }
    }

    /**
     * @param  resource  $out
     * @param  Collection<int, PayrollItem>  $items
     */
    private function writeBpjsKesRows($out, Collection $items, PayrollRun $run): void
    {
        fputcsv($out, [
            'Periode', 'No. Kartu BPJS Kes', 'NIK', 'NIP', 'Nama Karyawan',
            'Faskes Tingkat 1', 'Jumlah Tanggungan', 'Upah Dilaporkan (Rp)',
            'Iuran Karyawan (1%)', 'Iuran Perusahaan (4%)', 'Total Iuran BPJS Kes (Rp)',
        ]);

        foreach ($items as $item) {
            $emp = $item->employee;
            $totalKes = $item->bpjs_kes_employee + $item->bpjs_kes_company;
            $reportedWage = $item->bpjs_basis > 0 ? $item->bpjs_basis : $item->gross_taxable;

            fputcsv($out, [
                $this->safeCsvCell($run->period_key),
                $this->safeCsvCell($emp?->bpjs_kes_number ?? ''),
                $this->safeCsvCell($emp?->nik_encrypted ?? ''),
                $this->safeCsvCell($emp?->nip ?? ''),
                $this->safeCsvCell($emp?->full_name ?? ''),
                $this->safeCsvCell($emp?->bpjs_kes_faskes ?? ''),
                (int) ($emp?->bpjs_kes_family_count ?? 0),
                $reportedWage,
                $item->bpjs_kes_employee,
                $item->bpjs_kes_company,
                $totalKes,
            ]);
        }
    }

    /**
     * @param  callable(resource): void  $writer
     * @param  array<string, string>  $extraHeaders
     */
    private function streamCsv(string $filename, callable $writer, array $extraHeaders = []): StreamedResponse
    {
        return response()->streamDownload(function () use ($writer): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fwrite($out, "\xEF\xBB\xBF");
            $writer($out);
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store, max-age=0',
            ...$extraHeaders,
        ]);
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
