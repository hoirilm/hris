<?php

use App\Http\Controllers\Api\V1\ApprovalController;
use App\Http\Controllers\Api\V1\AttendanceController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CompanyController;
use App\Http\Controllers\Api\V1\LeaveController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\OvertimeController;
use App\Http\Controllers\Api\V1\PayrollController;
use App\Http\Controllers\Api\V1\ReimbursementController;
use App\Http\Controllers\Hris\AttachmentController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->name('api.v1.')->group(function () {
    // Public auth endpoint (rate-limited against brute-force)
    Route::post('/auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:10,1')
        ->name('auth.login');

    // Authenticated ESS & MSS endpoints via Laravel Sanctum Bearer Token
    Route::middleware(['auth:sanctum', 'throttle:120,1'])->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me'])->name('auth.me');
        Route::post('/auth/refresh', [AuthController::class, 'refresh'])->middleware('throttle:20,1')->name('auth.refresh');
        Route::post('/auth/logout', [AuthController::class, 'logout'])->name('auth.logout');
        Route::post('/auth/logout-all', [AuthController::class, 'logoutAll'])->name('auth.logout-all');
        Route::post('/auth/password', [AuthController::class, 'updatePassword'])->middleware('throttle:10,1')->name('auth.password');
        Route::post('/auth/avatar', [AuthController::class, 'updateAvatar'])->middleware('throttle:20,1')->name('auth.avatar');
        Route::delete('/auth/avatar', [AuthController::class, 'removeAvatar'])->middleware('throttle:20,1')->name('auth.avatar.delete');

        // Kehadiran (WFO GPS + anti-mock flag / WFA + selfie)
        Route::prefix('attendance')->name('attendance.')->group(function () {
            Route::get('/today', [AttendanceController::class, 'today'])->name('today');
            Route::get('/history', [AttendanceController::class, 'history'])->name('history');
            Route::post('/clock-in', [AttendanceController::class, 'clockIn'])->name('clock-in');
            Route::post('/clock-out', [AttendanceController::class, 'clockOut'])->name('clock-out');
        });

        // Cuti & Izin
        Route::prefix('leaves')->name('leaves.')->group(function () {
            Route::get('/', [LeaveController::class, 'index'])->name('index');
            Route::post('/', [LeaveController::class, 'store'])->name('store');
            Route::post('/{leaveRequest}/cancel', [LeaveController::class, 'cancel'])->name('cancel');
        });

        // Lembur
        Route::prefix('overtimes')->name('overtimes.')->group(function () {
            Route::get('/', [OvertimeController::class, 'index'])->name('index');
            Route::post('/', [OvertimeController::class, 'store'])->name('store');
            Route::post('/{overtimeRequest}/cancel', [OvertimeController::class, 'cancel'])->name('cancel');
        });

        // Persetujuan Tim (MSS)
        Route::prefix('approvals')->name('approvals.')->group(function () {
            Route::get('/', [ApprovalController::class, 'index'])->name('index');
            Route::post('/leaves/{leaveRequest}', [ApprovalController::class, 'decideLeave'])->name('leave.decide');
            Route::post('/overtimes/{overtimeRequest}', [ApprovalController::class, 'decideOvertime'])->name('overtime.decide');
            Route::post('/reimbursements/{reimbursement}', [ApprovalController::class, 'decideReimbursement'])->name('reimbursement.decide');
        });

        // Reimbursement
        Route::prefix('reimbursements')->name('reimbursements.')->group(function () {
            Route::get('/', [ReimbursementController::class, 'index'])->name('index');
            Route::post('/', [ReimbursementController::class, 'store'])->name('store');
            Route::post('/{reimbursement}/cancel', [ReimbursementController::class, 'cancel'])->name('cancel');
        });

        // Lampiran privat terotorisasi (Bearer token, tanpa cache persisten di mobile)
        Route::get('/attachments/{attachment}', [AttachmentController::class, 'show'])->name('attachments.show');

        // Slip Gaji, Bukti Potong 1721-A1 & Kasbon Pribadi
        Route::get('/payslips', [PayrollController::class, 'payslips'])->name('payslips.index');
        Route::get('/payslips/{payrollItem}', [PayrollController::class, 'showPayslip'])->name('payslips.show');
        Route::get('/bupot-1721a1/{year}', [PayrollController::class, 'bupot1721A1'])->whereNumber('year')->name('bupot.show');
        Route::get('/loans', [PayrollController::class, 'loans'])->name('loans.index');
        Route::post('/loans', [PayrollController::class, 'storeLoan'])->name('loans.store');
        Route::post('/loans/{loan}/cancel', [PayrollController::class, 'cancelLoan'])->name('loans.cancel');

        // Notifikasi Persisten (sinkron dengan web)
        Route::prefix('notifications')->name('notifications.')->group(function () {
            Route::get('/', [NotificationController::class, 'index'])->name('index');
            Route::post('/read-all', [NotificationController::class, 'markAllRead'])->name('read-all');
            Route::delete('/clear-read', [NotificationController::class, 'clearRead'])->name('clear-read');
            Route::post('/{notification}/read', [NotificationController::class, 'markRead'])->name('read');
            Route::post('/{notification}/unread', [NotificationController::class, 'markUnread'])->name('unread');
        });

        // Hub Perusahaan & Direktori Rekan Kerja (ESS read/self-action, aman UU PDP)
        Route::prefix('company')->name('company.')->group(function () {
            Route::get('/overview', [CompanyController::class, 'overview'])->name('overview');
            Route::get('/announcements', [CompanyController::class, 'announcements'])->name('announcements.index');
            Route::post('/announcements/{announcement}/read', [CompanyController::class, 'markAnnouncementRead'])->name('announcements.read');
            Route::get('/files', [CompanyController::class, 'files'])->name('files.index');
            Route::get('/polls', [CompanyController::class, 'polls'])->name('polls.index');
            Route::post('/polls/{poll}/vote', [CompanyController::class, 'votePoll'])->name('polls.vote');
            Route::get('/tasks', [CompanyController::class, 'tasks'])->name('tasks.index');
            Route::post('/tasks/{task}/status', [CompanyController::class, 'updateTaskStatus'])->name('tasks.status');
            Route::get('/onboarding', [CompanyController::class, 'onboarding'])->name('onboarding.index');
            Route::post('/onboarding/{item}/submit', [CompanyController::class, 'submitOnboardingItem'])->name('onboarding.submit');
            Route::get('/assets', [CompanyController::class, 'assets'])->name('assets.index');
            Route::post('/assets/{asset}/report', [CompanyController::class, 'reportAssetIssue'])->name('assets.report');
            Route::get('/reprimands', [CompanyController::class, 'reprimands'])->name('reprimands.index');
            Route::post('/reprimands/{reprimand}/acknowledge', [CompanyController::class, 'acknowledgeReprimand'])->name('reprimands.acknowledge');
            Route::get('/directory', [CompanyController::class, 'directory'])->name('directory.index');
            Route::get('/directory/{employee}', [CompanyController::class, 'showColleague'])->name('directory.show');
        });
    });
});
