<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GlobalSearchController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $q = trim((string) $request->query('q', ''));
        if (mb_strlen($q) < 2) {
            return response()->json(['employees' => []]);
        }

        $allowedBranchIds = $user->accessibleBranchIds();
        $canSearchPin = $user->canManageEmployees();
        $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], mb_strtolower($q)).'%';

        $employees = Employee::query()
            ->with(['branch:id,code,name', 'jobPosition:id,name'])
            ->where('is_active', true)
            ->when($allowedBranchIds !== null, fn ($query) => $query->whereIn('branch_id', $allowedBranchIds))
            ->where(function ($sub) use ($like, $canSearchPin): void {
                $sub->whereRaw("LOWER(full_name) LIKE ? ESCAPE '\\'", [$like])
                    ->orWhereRaw("LOWER(nip) LIKE ? ESCAPE '\\'", [$like])
                    ->orWhereRaw("LOWER(work_email) LIKE ? ESCAPE '\\'", [$like]);
                if ($canSearchPin) {
                    $sub->orWhereRaw("LOWER(COALESCE(fingerprint_pin, '')) LIKE ? ESCAPE '\\'", [$like]);
                }
            })
            ->orderBy('full_name')
            ->limit(8)
            ->get()
            ->map(fn (Employee $emp) => [
                'public_id' => $emp->public_id,
                'full_name' => $emp->full_name,
                'nip' => $emp->nip,
                'branch_code' => $emp->branch?->code,
                'position' => $emp->jobPosition?->name,
                'href' => "/karyawan/{$emp->public_id}",
            ])
            ->values();

        return response()->json(['employees' => $employees]);
    }
}
