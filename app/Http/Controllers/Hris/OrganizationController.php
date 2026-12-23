<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Company;
use App\Models\Department;
use App\Models\JobPosition;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class OrganizationController extends Controller
{
    public function index(Request $request): Response
    {
        abort_unless($request->user()->canManageSettings(), 403);

        return Inertia::render('pengaturan/organisasi', [
            'company' => Company::query()->first(),
            'departments' => Department::query()
                ->withCount(['employees as active_employees_count' => fn ($q) => $q->where('is_active', true)])
                ->orderBy('name')
                ->get(),
            'positions' => JobPosition::query()
                ->withCount(['employees as active_employees_count' => fn ($q) => $q->where('is_active', true)])
                ->orderByDesc('level_rank')
                ->orderBy('name')
                ->get(),
        ]);
    }

    public function storeDepartment(Request $request): RedirectResponse
    {
        abort_unless($request->user()->canManageSettings(), 403);
        $companyId = Company::query()->value('id');

        $data = $request->validate([
            'code' => ['required', 'string', 'max:24', Rule::unique('departments', 'code')->where(fn ($q) => $q->where('company_id', $companyId))],
            'name' => ['required', 'string', 'max:120'],
        ]);

        $dept = Department::query()->create([...$data, 'company_id' => $companyId, 'is_active' => true]);
        AuditLogger::record('department.created', $dept, null, $dept->only(['code', 'name']));

        return back()->with('success', "Departemen {$dept->name} ditambahkan.");
    }

    public function storePosition(Request $request): RedirectResponse
    {
        abort_unless($request->user()->canManageSettings(), 403);
        $companyId = Company::query()->value('id');

        $data = $request->validate([
            'code' => ['required', 'string', 'max:32', Rule::unique('job_positions', 'code')->where(fn ($q) => $q->where('company_id', $companyId))],
            'name' => ['required', 'string', 'max:120'],
            'level_rank' => ['required', 'integer', 'between:1,6'],
            'level_name' => ['required', 'string', 'max:40'],
        ]);

        $pos = JobPosition::query()->create([...$data, 'company_id' => $companyId]);
        AuditLogger::record('position.created', $pos, null, $pos->only(['code', 'name', 'level_rank']));

        return back()->with('success', "Jabatan {$pos->name} ditambahkan.");
    }
}
