<?php

use App\Http\Controllers\Hris\AttachmentController;
use App\Http\Controllers\Hris\AttendanceController;
use App\Http\Controllers\Hris\AuditLogController;
use App\Http\Controllers\Hris\BranchController;
use App\Http\Controllers\Hris\DashboardController;
use App\Http\Controllers\Hris\EmployeeController;
use App\Http\Controllers\Hris\GlobalSearchController;
use App\Http\Controllers\Hris\OrganizationController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => auth()->check()
    ? redirect()->route('dashboard')
    : redirect()->route('login')
)->name('home');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('beranda', DashboardController::class)->name('dashboard');
    Route::redirect('dashboard', '/beranda');
    Route::get('cari', GlobalSearchController::class)->name('cari');

    // Modul Tahap 1: Karyawan
    Route::prefix('karyawan')->name('karyawan.')->group(function () {
        Route::get('/', [EmployeeController::class, 'index'])->name('index');
        Route::get('/bagan', [EmployeeController::class, 'orgChart'])->name('org-chart');
        Route::get('/export', [EmployeeController::class, 'export'])->name('export');
        Route::post('/bulk', [EmployeeController::class, 'bulkAction'])->name('bulk');
        Route::get('/tambah', [EmployeeController::class, 'create'])->name('create');
        Route::post('/', [EmployeeController::class, 'store'])->name('store');
        Route::get('/{employee}', [EmployeeController::class, 'show'])->name('show');
        Route::get('/{employee}/ubah', [EmployeeController::class, 'edit'])->name('edit');
        Route::put('/{employee}', [EmployeeController::class, 'update'])->name('update');
        Route::delete('/{employee}', [EmployeeController::class, 'destroy'])->name('destroy');
        Route::post('/{employee}/kompensasi', [EmployeeController::class, 'storeCompensation'])->name('compensation.store');
        Route::post('/{employee}/dokumen', [EmployeeController::class, 'storeDocument'])->name('document.store');
    });

    // Unduh file privat terotorisasi
    Route::get('lampiran/{attachment}', [AttachmentController::class, 'show'])->name('lampiran.show');

    // Modul Tahap 1: Pengaturan Perusahaan, Cabang & Audit
    Route::prefix('pengaturan')->name('pengaturan.')->group(function () {
        Route::get('/cabang', [BranchController::class, 'index'])->name('cabang.index');
        Route::post('/cabang', [BranchController::class, 'store'])->name('cabang.store');
        Route::put('/cabang/{branch}', [BranchController::class, 'update'])->name('cabang.update');

        Route::get('/organisasi', [OrganizationController::class, 'index'])->name('organisasi.index');
        Route::post('/organisasi/departemen', [OrganizationController::class, 'storeDepartment'])->name('departemen.store');
        Route::post('/organisasi/jabatan', [OrganizationController::class, 'storePosition'])->name('jabatan.store');

        Route::get('/audit-log', [AuditLogController::class, 'index'])->name('audit.index');
    });

    // Modul Tahap 2A: Kehadiran, Fingerprint, Cuti & Lembur
    Route::prefix('kehadiran')->name('kehadiran.')->group(function () {
        Route::get('/', [AttendanceController::class, 'index'])->name('index');
        Route::post('/clock-in', [AttendanceController::class, 'clockIn'])->name('clock-in');
        Route::post('/clock-out', [AttendanceController::class, 'clockOut'])->name('clock-out');
        Route::post('/manual', [AttendanceController::class, 'storeManual'])->name('manual');
        Route::post('/rekap/{record}/tinjau', [AttendanceController::class, 'reviewRecord'])->name('review');

        Route::post('/cuti', [AttendanceController::class, 'storeLeave'])->name('leave.store');
        Route::post('/cuti/{leaveRequest}/keputusan', [AttendanceController::class, 'decideLeave'])->name('leave.decide');
        Route::post('/cuti/{leaveRequest}/batal', [AttendanceController::class, 'cancelLeave'])->name('leave.cancel');

        Route::post('/lembur', [AttendanceController::class, 'storeOvertime'])->name('overtime.store');
        Route::post('/lembur/{overtimeRequest}/keputusan', [AttendanceController::class, 'decideOvertime'])->name('overtime.decide');
        Route::post('/lembur/{overtimeRequest}/batal', [AttendanceController::class, 'cancelOvertime'])->name('overtime.cancel');

        Route::post('/fingerprint/preview', [AttendanceController::class, 'previewFingerprint'])->name('fingerprint.preview');
        Route::post('/fingerprint/import', [AttendanceController::class, 'importFingerprint'])->name('fingerprint.import');
        Route::get('/fingerprint/{import}', [AttendanceController::class, 'showImportLogs'])->name('fingerprint.show');

        Route::post('/hari-libur', [AttendanceController::class, 'storeHoliday'])->name('holiday.store');
        Route::delete('/hari-libur/{holiday}', [AttendanceController::class, 'destroyHoliday'])->name('holiday.destroy');
    });

    // Placeholder rapi untuk Tahap 2B & 3 (skema DB sudah siap)
    Route::inertia('reimbursement', 'roadmap/module', [
        'title' => 'Reimbursement',
        'phase' => 'Tahap 2',
        'summary' => 'Pengajuan klaim operasional dengan unggah bukti struk privat, plafon otomatis, persetujuan atasan & finance, dan opsi cair via payroll.',
        'tablesReady' => ['reimbursement_categories', 'reimbursements'],
    ])->name('reimbursement.index');

    Route::inertia('payroll', 'roadmap/module', [
        'title' => 'Payroll',
        'phase' => 'Tahap 3',
        'summary' => 'Hitung gaji otomatis termasuk uang makan/transport harian, potongan telat & alpa, cicilan kasbon, bonus/THR, BPJS 2026, PPh 21 TER + rekonsiliasi Desember.',
        'tablesReady' => ['payroll_settings', 'statutory_rates', 'employee_loans', 'loan_installments', 'payroll_runs', 'payroll_items', 'payroll_item_lines'],
    ])->name('payroll.index');
});

require __DIR__.'/settings.php';
