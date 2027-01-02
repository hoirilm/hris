<?php

use App\Http\Controllers\Hris\AttachmentController;
use App\Http\Controllers\Hris\AttendanceController;
use App\Http\Controllers\Hris\AuditLogController;
use App\Http\Controllers\Hris\BranchController;
use App\Http\Controllers\Hris\CompanyController;
use App\Http\Controllers\Hris\DashboardController;
use App\Http\Controllers\Hris\EmployeeController;
use App\Http\Controllers\Hris\GlobalSearchController;
use App\Http\Controllers\Hris\NotificationController;
use App\Http\Controllers\Hris\OrganizationController;
use App\Http\Controllers\Hris\PayrollController;
use App\Http\Controllers\Hris\ReimbursementController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => auth()->check()
    ? redirect()->route('dashboard')
    : redirect()->route('login')
)->name('home');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('beranda', DashboardController::class)->name('dashboard');
    Route::redirect('dashboard', '/beranda');
    Route::get('cari', GlobalSearchController::class)->middleware('throttle:30,1')->name('cari');

    // Modul Tahap 1: Karyawan
    Route::prefix('karyawan')->name('karyawan.')->group(function () {
        Route::get('/', [EmployeeController::class, 'index'])->name('index');
        Route::get('/bagan', [EmployeeController::class, 'orgChart'])->name('org-chart');
        Route::get('/export', [EmployeeController::class, 'export'])->middleware('throttle:10,1')->name('export');
        Route::post('/bulk', [EmployeeController::class, 'bulkAction'])->name('bulk');
        Route::get('/tambah', [EmployeeController::class, 'create'])->name('create');
        Route::post('/', [EmployeeController::class, 'store'])->name('store');
        Route::get('/{employee}', [EmployeeController::class, 'show'])->name('show');
        Route::get('/{employee}/ubah', [EmployeeController::class, 'edit'])->name('edit');
        Route::put('/{employee}', [EmployeeController::class, 'update'])->name('update');
        Route::post('/{employee}/aksi-kontrak', [EmployeeController::class, 'contractAction'])->name('contract-action');
        Route::delete('/{employee}', [EmployeeController::class, 'destroy'])->name('destroy');
        Route::post('/{employee}/ungkap-pii', [EmployeeController::class, 'revealPii'])->middleware('throttle:10,1')->name('pii.reveal');
        Route::put('/{employee}/payroll-info', [EmployeeController::class, 'updatePayrollInfo'])->name('payroll-info.update');
        Route::post('/{employee}/kompensasi', [EmployeeController::class, 'storeCompensation'])->name('compensation.store');
        Route::post('/{employee}/dokumen', [EmployeeController::class, 'storeDocument'])->name('document.store');
        Route::post('/{employee}/keluarga', [EmployeeController::class, 'storeFamily'])->name('family.store');
        Route::delete('/{employee}/keluarga/{family}', [EmployeeController::class, 'destroyFamily'])->name('family.destroy');
        Route::post('/{employee}/edukasi', [EmployeeController::class, 'storeEducation'])->name('education.store');
        Route::delete('/{employee}/edukasi/{education}', [EmployeeController::class, 'destroyEducation'])->name('education.destroy');
        Route::post('/{employee}/aset', [EmployeeController::class, 'storeAsset'])->name('asset.store');
        Route::put('/{employee}/aset/{asset}', [EmployeeController::class, 'updateAsset'])->name('asset.update');
        Route::delete('/{employee}/aset/{asset}', [EmployeeController::class, 'destroyAsset'])->name('asset.destroy');
    });

    // Unduh file privat terotorisasi (dan endpoint signed URL sementara 15 menit)
    Route::get('lampiran/{attachment}', [AttachmentController::class, 'show'])->name('lampiran.show');
    Route::get('lampiran-signed/{attachment}', [AttachmentController::class, 'show'])
        ->middleware('signed')
        ->name('lampiran.signed');

    // Modul Tahap 1: Pengaturan Perusahaan, Cabang & Audit
    Route::prefix('pengaturan')->name('pengaturan.')->group(function () {
        Route::get('/cabang', [BranchController::class, 'index'])->name('cabang.index');
        Route::post('/cabang', [BranchController::class, 'store'])->name('cabang.store');
        Route::put('/cabang/{branch}', [BranchController::class, 'update'])->name('cabang.update');

        Route::get('/organisasi', [OrganizationController::class, 'index'])->name('organisasi.index');
        Route::put('/organisasi/perusahaan', [OrganizationController::class, 'updateCompany'])->name('perusahaan.update');
        Route::post('/organisasi/departemen', [OrganizationController::class, 'storeDepartment'])->name('departemen.store');
        Route::put('/organisasi/departemen/{department}', [OrganizationController::class, 'updateDepartment'])->name('departemen.update');
        Route::delete('/organisasi/departemen/{department}', [OrganizationController::class, 'destroyDepartment'])->name('departemen.destroy');
        Route::post('/organisasi/jabatan', [OrganizationController::class, 'storePosition'])->name('jabatan.store');
        Route::put('/organisasi/jabatan/{position}', [OrganizationController::class, 'updatePosition'])->name('jabatan.update');
        Route::delete('/organisasi/jabatan/{position}', [OrganizationController::class, 'destroyPosition'])->name('jabatan.destroy');

        Route::get('/audit-log', [AuditLogController::class, 'index'])->name('audit.index');
        Route::get('/audit-log/export', [AuditLogController::class, 'export'])->middleware('throttle:10,1')->name('audit.export');
    });

    // Modul Perusahaan (Company Relational: Pengumuman, Dokumen, Polling, Tugas, Onboarding, Aset, SP)
    Route::prefix('perusahaan')->name('perusahaan.')->group(function () {
        Route::get('/', [CompanyController::class, 'index'])->name('index');

        Route::post('/pengumuman', [CompanyController::class, 'storeAnnouncement'])->name('announcements.store');
        Route::post('/pengumuman/{announcement}/baca', [CompanyController::class, 'markAnnouncementRead'])->name('announcements.read');
        Route::delete('/pengumuman/{announcement}', [CompanyController::class, 'destroyAnnouncement'])->name('announcements.destroy');

        Route::post('/dokumen', [CompanyController::class, 'storeFile'])->name('files.store');
        Route::delete('/dokumen/{companyFile}', [CompanyController::class, 'destroyFile'])->name('files.destroy');

        Route::post('/polling', [CompanyController::class, 'storePoll'])->name('polls.store');
        Route::post('/polling/{poll}/vote', [CompanyController::class, 'votePoll'])->name('polls.vote');
        Route::post('/polling/{poll}/tutup', [CompanyController::class, 'closePoll'])->name('polls.close');

        Route::post('/tugas', [CompanyController::class, 'storeTask'])->name('tasks.store');
        Route::patch('/tugas/{task}', [CompanyController::class, 'updateTask'])->name('tasks.update');
        Route::patch('/tugas/{task}/status', [CompanyController::class, 'updateTaskStatus'])->name('tasks.status');
        Route::delete('/tugas/{task}', [CompanyController::class, 'destroyTask'])->name('tasks.destroy');

        Route::post('/onboarding/template', [CompanyController::class, 'storeOnboardingTemplate'])->name('onboarding.template.store');
        Route::patch('/onboarding/template/{template}', [CompanyController::class, 'updateOnboardingTemplate'])->name('onboarding.template.update');
        Route::delete('/onboarding/template/{template}', [CompanyController::class, 'destroyOnboardingTemplate'])->name('onboarding.template.destroy');
        Route::post('/onboarding/terapkan', [CompanyController::class, 'assignOnboarding'])->name('onboarding.assign');
        Route::patch('/onboarding/item/{item}/toggle', [CompanyController::class, 'toggleOnboardingItem'])->name('onboarding.item.toggle');
        Route::post('/onboarding/item/{item}/kirim', [CompanyController::class, 'submitOnboardingItem'])->name('onboarding.item.submit');
        Route::post('/onboarding/item/{item}/verifikasi', [CompanyController::class, 'reviewOnboardingItem'])->name('onboarding.item.review');
        Route::post('/onboarding/item/{item}/ingatkan', [CompanyController::class, 'remindOnboardingItem'])->name('onboarding.item.remind');

        Route::post('/aset', [CompanyController::class, 'storeAsset'])->name('assets.store');
        Route::post('/aset/{asset}/serah-terima', [CompanyController::class, 'handoverAsset'])->name('assets.handover');

        Route::post('/sp', [CompanyController::class, 'storeReprimand'])->name('reprimands.store');
        Route::post('/sp/{reprimand}/konfirmasi', [CompanyController::class, 'acknowledgeReprimand'])->name('reprimands.acknowledge');
        Route::post('/sp/{reprimand}/cabut', [CompanyController::class, 'revokeReprimand'])->name('reprimands.revoke');
    });

    // Pusat Notifikasi Persisten
    Route::prefix('notifikasi')->name('notifikasi.')->group(function () {
        Route::get('/', [NotificationController::class, 'index'])->name('index');
        Route::post('/baca-semua', [NotificationController::class, 'markAllRead'])->name('read-all');
        Route::delete('/bersihkan', [NotificationController::class, 'clearRead'])->name('clear-read');
        Route::post('/{notification}/baca', [NotificationController::class, 'markRead'])->name('read');
        Route::post('/{notification}/belum-baca', [NotificationController::class, 'markUnread'])->name('unread');
    });

    // Modul Tahap 2A: Kehadiran, Fingerprint, Cuti & Lembur
    Route::prefix('kehadiran')->name('kehadiran.')->group(function () {
        Route::get('/', [AttendanceController::class, 'index'])->name('index');
        Route::post('/clock-in', [AttendanceController::class, 'clockIn'])->name('clock-in');
        Route::post('/clock-out', [AttendanceController::class, 'clockOut'])->name('clock-out');
        Route::post('/manual', [AttendanceController::class, 'storeManual'])->name('manual');
        Route::get('/rekap/export', [AttendanceController::class, 'exportRecap'])->middleware('throttle:10,1')->name('recap.export');
        Route::post('/rekap/{record}/tinjau', [AttendanceController::class, 'reviewRecord'])->name('review');

        Route::post('/cuti', [AttendanceController::class, 'storeLeave'])->name('leave.store');
        Route::post('/bulk-cuti', [AttendanceController::class, 'bulkDecideLeave'])->name('leave.bulk-decide');
        Route::post('/cuti/{leaveRequest}/keputusan', [AttendanceController::class, 'decideLeave'])->name('leave.decide');
        Route::post('/cuti/{leaveRequest}/batal', [AttendanceController::class, 'cancelLeave'])->name('leave.cancel');
        Route::post('/cuti/{leaveRequest}/revoke', [AttendanceController::class, 'revokeLeave'])->name('leave.revoke');

        Route::post('/lembur', [AttendanceController::class, 'storeOvertime'])->name('overtime.store');
        Route::post('/bulk-lembur', [AttendanceController::class, 'bulkDecideOvertime'])->name('overtime.bulk-decide');
        Route::post('/lembur/{overtimeRequest}/keputusan', [AttendanceController::class, 'decideOvertime'])->name('overtime.decide');
        Route::post('/lembur/{overtimeRequest}/batal', [AttendanceController::class, 'cancelOvertime'])->name('overtime.cancel');

        Route::post('/fingerprint/preview', [AttendanceController::class, 'previewFingerprint'])->middleware('throttle:15,1')->name('fingerprint.preview');
        Route::post('/fingerprint/import', [AttendanceController::class, 'importFingerprint'])->middleware('throttle:15,1')->name('fingerprint.import');
        Route::get('/fingerprint/{import}', [AttendanceController::class, 'showImportLogs'])->name('fingerprint.show');

        Route::post('/hari-libur', [AttendanceController::class, 'storeHoliday'])->name('holiday.store');
        Route::delete('/hari-libur/{holiday}', [AttendanceController::class, 'destroyHoliday'])->name('holiday.destroy');
    });

    // Modul Tahap 2B: Reimbursement
    Route::prefix('reimbursement')->name('reimbursement.')->group(function () {
        Route::get('/', [ReimbursementController::class, 'index'])->name('index');
        Route::get('/export', [ReimbursementController::class, 'export'])->middleware('throttle:10,1')->name('export');
        Route::post('/', [ReimbursementController::class, 'store'])->name('store');
        Route::post('/bulk-keputusan', [ReimbursementController::class, 'bulkDecide'])->name('bulk-decide');
        Route::post('/bulk-bayar', [ReimbursementController::class, 'bulkPay'])->name('bulk-pay');
        Route::post('/kategori', [ReimbursementController::class, 'storeCategory'])->name('category.store');
        Route::put('/kategori/{category}', [ReimbursementController::class, 'updateCategory'])->name('category.update');
        Route::post('/{reimbursement}/keputusan', [ReimbursementController::class, 'decide'])->name('decide');
        Route::post('/{reimbursement}/bayar', [ReimbursementController::class, 'pay'])->name('pay');
        Route::post('/{reimbursement}/batal', [ReimbursementController::class, 'cancel'])->name('cancel');
    });

    // Modul Tahap 3: Payroll, Kasbon, BPJS & PPh 21 TER / Pasal 17
    Route::prefix('payroll')->name('payroll.')->group(function () {
        Route::get('/', [PayrollController::class, 'index'])->name('index');
        Route::post('/run', [PayrollController::class, 'storeRun'])->name('run.store');
        Route::post('/run/{payrollRun}/hitung', [PayrollController::class, 'calculateRun'])->name('run.calculate');
        Route::post('/run/{payrollRun}/bonus-massal', [PayrollController::class, 'storeBulkBonus'])->name('run.bulk-bonus');
        Route::delete('/run/{payrollRun}', [PayrollController::class, 'destroyRun'])->name('run.destroy');
        Route::post('/run/{payrollRun}/ajukan-review', [PayrollController::class, 'submitReview'])->name('run.submit-review');
        Route::post('/run/{payrollRun}/tolak-review', [PayrollController::class, 'rejectReview'])->name('run.reject-review');
        Route::post('/run/{payrollRun}/finalisasi', [PayrollController::class, 'finalizeRun'])->name('run.finalize');
        Route::post('/run/{payrollRun}/bayar', [PayrollController::class, 'payRun'])->name('run.pay');
        Route::post('/run/{payrollRun}/buka-kembali', [PayrollController::class, 'reopenRun'])->name('run.reopen');
        Route::post('/item/{payrollItem}/penyesuaian', [PayrollController::class, 'storeAdjustment'])->name('item.adjustment.store');
        Route::delete('/item/{payrollItem}/baris/{line}', [PayrollController::class, 'destroyAdjustment'])->name('item.adjustment.destroy');
        Route::get('/run/{payrollRun}/export-bank', [PayrollController::class, 'exportBank'])->middleware('throttle:10,1')->name('run.export-bank');
        Route::get('/run/{payrollRun}/export-statutory', [PayrollController::class, 'exportStatutory'])->middleware('throttle:10,1')->name('run.export-statutory');
        Route::get('/laporan/export', [PayrollController::class, 'exportReport'])->middleware('throttle:10,1')->name('report.export');
        Route::get('/slip/{payrollItem}', [PayrollController::class, 'showSlip'])->name('slip.show');
        Route::get('/bupot-1721a1/{year}', [PayrollController::class, 'showBupot1721A1'])->whereNumber('year')->name('bupot.show');

        Route::post('/kasbon', [PayrollController::class, 'storeLoan'])->name('loan.store');
        Route::post('/kasbon/{loan}/setujui', [PayrollController::class, 'approveLoan'])->name('loan.approve');
        Route::post('/kasbon/{loan}/tolak', [PayrollController::class, 'rejectLoan'])->name('loan.reject');
        Route::post('/kasbon/{loan}/batal', [PayrollController::class, 'cancelLoan'])->name('loan.cancel');
        Route::post('/kasbon/{loan}/lunas-dini', [PayrollController::class, 'earlyPayoffLoan'])->name('loan.early-payoff');
        Route::post('/cicilan/{installment}/tunda', [PayrollController::class, 'skipLoanInstallment'])->name('loan.installment.skip');

        Route::put('/pengaturan', [PayrollController::class, 'updateSettings'])->name('settings.update');
        Route::delete('/pengaturan/{payrollSetting}', [PayrollController::class, 'destroyBranchSetting'])->name('settings.destroy');
        Route::put('/tarif/{statutoryRate}', [PayrollController::class, 'updateStatutoryRate'])->name('rates.update');
    });
});

require __DIR__.'/settings.php';
