<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Http\Requests\Hris\BranchRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class BranchController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless($request->user()->canManageSettings(), 403);

        $branches = Branch::query()
            ->withCount(['employees as active_employees_count' => fn ($q) => $q->where('is_active', true)])
            ->orderByDesc('is_head_office')
            ->orderBy('name')
            ->get();

        return Inertia::render('pengaturan/cabang', [
            'branches' => $branches,
        ]);
    }

    public function store(BranchRequest $request): RedirectResponse
    {
        $companyId = Company::query()->value('id');
        $branch = Branch::query()->create([...$request->validated(), 'company_id' => $companyId]);

        AuditLogger::record('branch.created', $branch, null, $branch->only(['code', 'name', 'city', 'geofence_radius_m']));

        return back()->with('success', "Cabang {$branch->name} berhasil ditambahkan.");
    }

    public function update(BranchRequest $request, Branch $branch): RedirectResponse
    {
        $old = $branch->only(['code', 'name', 'city', 'latitude', 'longitude', 'geofence_radius_m', 'is_active']);
        $branch->update($request->validated());

        AuditLogger::record('branch.updated', $branch, $old, $branch->only(array_keys($old)));

        return back()->with('success', "Cabang {$branch->name} berhasil diperbarui.");
    }
}
