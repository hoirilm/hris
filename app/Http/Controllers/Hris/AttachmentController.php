<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use App\Models\EmployeeDocument;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AttachmentController extends Controller
{
    public function show(Request $request, Attachment $attachment): StreamedResponse
    {
        $user = $request->user();
        $allowed = false;

        $doc = EmployeeDocument::query()->with('employee:id,branch_id,user_id')->where('attachment_id', $attachment->id)->first();
        if ($doc && $doc->employee) {
            $isSelf = $user->employee?->id === $doc->employee->id;
            $branchIds = $user->accessibleBranchIds();
            $allowed = $isSelf || ($user->canManageEmployees() && ($branchIds === null || in_array((int) $doc->employee->branch_id, $branchIds, true)));
        } elseif ($user->hasRole(['super_admin', 'hr_admin', 'payroll_finance'])) {
            $allowed = true;
        }

        abort_unless($allowed, 403, 'Anda tidak diizinkan mengakses file ini.');

        $disk = Storage::disk($attachment->disk);
        abort_unless($disk->exists($attachment->storage_path), 404);

        return $disk->download($attachment->storage_path, $attachment->original_name, [
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
