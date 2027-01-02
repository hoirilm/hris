<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\AssetHandoverLog;
use App\Models\Attachment;
use App\Models\Branch;
use App\Models\Company;
use App\Models\CompanyFile;
use App\Models\CompanyTask;
use App\Models\Department;
use App\Models\Employee;
use App\Models\EmployeeAsset;
use App\Models\EmployeeDocument;
use App\Models\EmployeeOnboardingItem;
use App\Models\EmployeeReprimand;
use App\Models\OnboardingTemplate;
use App\Models\Poll;
use App\Models\PollOption;
use App\Models\PollVote;
use App\Models\User;
use App\Services\AppNotifier;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use App\Services\OnboardingVerifier;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class CompanyController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $user->loadMissing(['roles:id,slug,name', 'employee:id,public_id,full_name,branch_id,department_id,manager_id']);
        $companyId = (int) (Company::query()->value('id') ?? 1);
        $myEmployee = $user->employee;
        $canManageCompany = $user->canManageSettings(); // super_admin, hr_admin
        $canManageEmployees = $user->canManageEmployees(); // super_admin, hr_admin, branch_admin
        $canManageTasks = $user->canApproveTeam(); // admin, manager, or has subordinates
        $subordinateIds = $user->subordinateEmployeeIds();
        $allowedBranchIds = $user->accessibleBranchIds();

        $tab = (string) $request->query('tab', 'pengumuman');
        $allowedTabs = ['pengumuman', 'dokumen', 'polling', 'tugas', 'onboarding', 'aset', 'sp'];
        if (! in_array($tab, $allowedTabs, true)) {
            $tab = 'pengumuman';
        }

        // Helper scope closure for announcements, company files, and polls
        $applyTargetScope = function ($query) use ($canManageCompany, $myEmployee): void {
            if ($canManageCompany) {
                return;
            }
            $query->where(function ($q) use ($myEmployee): void {
                $q->where('target_scope', 'all');
                if ($myEmployee !== null) {
                    $q->orWhere(fn ($b) => $b->where('target_scope', 'branch')->where('target_branch_id', $myEmployee->branch_id));
                    if ($myEmployee->department_id !== null) {
                        $q->orWhere(fn ($d) => $d->where('target_scope', 'department')->where('target_department_id', $myEmployee->department_id));
                    }
                }
            });
            // keep referenced cleanly
        };

        // 1. Announcements
        $readIds = DB::table('announcement_reads')->where('user_id', $user->id)->pluck('announcement_id')->all();
        $announcements = Announcement::query()
            ->with(['targetBranch:id,code,name', 'targetDepartment:id,name', 'creator:id,name', 'attachment:id,public_id,original_name,mime_type,size_bytes'])
            ->where('company_id', $companyId)
            ->when(! $canManageCompany, function ($q): void {
                $q->where('published_at', '<=', now())
                    ->where(fn ($e) => $e->whereNull('expires_at')->orWhere('expires_at', '>=', now()));
            })
            ->tap($applyTargetScope)
            ->withCount('readers')
            ->orderByDesc('is_pinned')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (Announcement $a) => [
                'public_id' => $a->public_id,
                'title' => $a->title,
                'body' => $a->body,
                'category' => $a->category,
                'target_scope' => $a->target_scope,
                'target_branch' => $a->targetBranch,
                'target_department' => $a->targetDepartment,
                'is_pinned' => $a->is_pinned,
                'is_read' => in_array($a->id, $readIds, true),
                'readers_count' => (int) $a->readers_count,
                'published_at' => $a->published_at?->toISOString(),
                'expires_at' => $a->expires_at?->toISOString(),
                'creator_name' => $a->creator?->name ?? 'HR',
                'attachment' => $a->attachment ? [
                    'public_id' => $a->attachment->public_id,
                    'name' => $a->attachment->original_name,
                    'size_bytes' => $a->attachment->size_bytes,
                    'download_url' => URL::temporarySignedRoute('lampiran.signed', now()->addMinutes(15), ['attachment' => $a->attachment->public_id]),
                ] : null,
            ])
            ->values();

        // 2. Company Files
        $companyFiles = CompanyFile::query()
            ->with(['targetBranch:id,code,name', 'targetDepartment:id,name', 'uploader:id,name', 'attachment:id,public_id,original_name,mime_type,size_bytes'])
            ->where('company_id', $companyId)
            ->when(! $canManageCompany, fn ($q) => $q->where('is_active', true))
            ->tap($applyTargetScope)
            ->orderBy('category')
            ->orderByDesc('id')
            ->get()
            ->map(fn (CompanyFile $f) => [
                'public_id' => $f->public_id,
                'title' => $f->title,
                'description' => $f->description,
                'category' => $f->category,
                'version' => $f->version,
                'target_scope' => $f->target_scope,
                'target_branch' => $f->targetBranch,
                'target_department' => $f->targetDepartment,
                'is_active' => $f->is_active,
                'uploaded_by' => $f->uploader?->name ?? 'HR',
                'created_at' => $f->created_at?->toISOString(),
                'file_name' => $f->attachment?->original_name,
                'mime_type' => $f->attachment?->mime_type,
                'size_bytes' => $f->attachment?->size_bytes ?? 0,
                'download_url' => $f->attachment
                    ? URL::temporarySignedRoute('lampiran.signed', now()->addMinutes(15), ['attachment' => $f->attachment->public_id])
                    : null,
                'preview_url' => $f->attachment
                    ? route('lampiran.show', ['attachment' => $f->attachment->public_id, 'inline' => 1])
                    : null,
            ])
            ->values();

        // 3. Polls
        $myVotes = PollVote::query()->where('user_id', $user->id)->pluck('poll_option_id', 'poll_id')->all();
        $polls = Poll::query()
            ->with(['options' => fn ($q) => $q->withCount('votes'), 'targetBranch:id,code,name', 'targetDepartment:id,name', 'creator:id,name'])
            ->where('company_id', $companyId)
            ->tap($applyTargetScope)
            ->withCount('votes')
            ->orderByRaw("CASE WHEN status = 'active' THEN 0 ELSE 1 END")
            ->orderByDesc('id')
            ->limit(30)
            ->get()
            ->map(function (Poll $p) use ($myVotes) {
                $isExpired = $p->closes_at !== null && $p->closes_at->isPast();
                $totalVotes = (int) $p->votes_count;

                return [
                    'public_id' => $p->public_id,
                    'question' => $p->question,
                    'description' => $p->description,
                    'target_scope' => $p->target_scope,
                    'target_branch' => $p->targetBranch,
                    'target_department' => $p->targetDepartment,
                    'is_anonymous' => $p->is_anonymous,
                    'status' => $isExpired ? 'closed' : $p->status,
                    'closes_at' => $p->closes_at?->toISOString(),
                    'total_votes' => $totalVotes,
                    'my_option_id' => $myVotes[$p->id] ?? null,
                    'creator_name' => $p->creator?->name ?? 'HR',
                    'created_at' => $p->created_at?->toISOString(),
                    'options' => $p->options->map(fn (PollOption $o) => [
                        'id' => $o->id,
                        'label' => $o->label,
                        'votes_count' => (int) $o->votes_count,
                        'percentage' => $totalVotes > 0 ? round(((int) $o->votes_count / $totalVotes) * 100, 1) : 0,
                    ])->values(),
                ];
            })
            ->values();

        // 4. Tasks
        $tasks = CompanyTask::query()
            ->with(['assignee:id,public_id,full_name,nip,branch_id', 'creator:id,name'])
            ->where('company_id', $companyId)
            ->when(! $canManageCompany, function ($q) use ($myEmployee, $subordinateIds, $user): void {
                $empIds = array_values(array_unique(array_filter([
                    $myEmployee?->id,
                    ...$subordinateIds,
                ])));
                $q->where(function ($sub) use ($empIds, $user): void {
                    $sub->where('created_by', $user->id);
                    if ($empIds !== []) {
                        $sub->orWhereIn('assigned_to_employee_id', $empIds);
                    }
                });
            })
            ->orderByRaw("CASE status WHEN 'in_review' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'todo' THEN 2 ELSE 3 END")
            ->orderByRaw("CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END")
            ->orderBy('due_date')
            ->orderByDesc('id')
            ->limit(100)
            ->get()
            ->map(function (CompanyTask $t) use ($canManageCompany, $user, $myEmployee) {
                $today = now((string) config('hris.default_timezone', 'Asia/Jakarta'))->toDateString();
                $dueDate = $t->due_date?->toDateString();

                return [
                    'public_id' => $t->public_id,
                    'title' => $t->title,
                    'description' => $t->description,
                    'assignee' => $t->assignee ? [
                        'id' => $t->assignee->id,
                        'public_id' => $t->assignee->public_id,
                        'full_name' => $t->assignee->full_name,
                        'nip' => $t->assignee->nip,
                    ] : null,
                    'is_mine' => $myEmployee !== null && (int) $t->assigned_to_employee_id === (int) $myEmployee->id,
                    'creator_name' => $t->creator?->name ?? 'Sistem',
                    'due_date' => $dueDate,
                    'is_overdue' => $dueDate !== null && $t->status !== 'done' && $dueDate < $today,
                    'priority' => $t->priority,
                    'status' => $t->status,
                    'completed_at' => $t->completed_at?->toISOString(),
                    'created_at' => $t->created_at?->toISOString(),
                    'can_edit' => $canManageCompany || (int) $t->created_by === (int) $user->id,
                    'can_complete' => $canManageCompany || (int) $t->created_by === (int) $user->id,
                    'can_update_status' => $canManageCompany
                        || (int) $t->created_by === (int) $user->id
                        || ($myEmployee !== null && (int) $t->assigned_to_employee_id === (int) $myEmployee->id),
                ];
            })
            ->values();

        // 5. Onboarding Templates & Employee Progress
        $onboardingTemplates = OnboardingTemplate::query()
            ->where('company_id', $companyId)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get()
            ->map(fn (OnboardingTemplate $tpl) => [
                'id' => $tpl->id,
                'title' => $tpl->title,
                'description' => $tpl->description,
                'category' => $tpl->category,
                'verification_mode' => $tpl->verification_mode ?: 'manual_note',
                'action_url' => $tpl->action_url,
                'sort_order' => $tpl->sort_order,
                'is_active' => $tpl->is_active,
            ])
            ->values();

        $onboardingItems = EmployeeOnboardingItem::query()
            ->with([
                'employee:id,public_id,user_id,full_name,nip,branch_id,join_date,phone,address,nik_encrypted,npwp_encrypted,bank_account_encrypted',
                'employee.department:id,name',
                'employee.user:id,two_factor_confirmed_at',
                'completer:id,name',
                'submitter:id,name',
                'reviewer:id,name',
                'proofAttachment:id,public_id,original_name,mime_type,size_bytes',
            ])
            ->whereHas('employee', function ($q) use ($canManageCompany, $allowedBranchIds, $myEmployee, $subordinateIds): void {
                if ($canManageCompany) {
                    return;
                }
                $q->when($allowedBranchIds !== null && count($subordinateIds) === 0 && $myEmployee === null, fn ($b) => $b->whereIn('branch_id', $allowedBranchIds));
                $empIds = array_values(array_unique(array_filter([
                    $myEmployee?->id,
                    ...$subordinateIds,
                ])));
                if ($empIds !== []) {
                    $q->whereIn('id', $empIds);
                } else {
                    $q->whereRaw('1 = 0');
                }
            })
            ->orderBy('employee_id')
            ->orderBy('id')
            ->get();

        $obEmployeeIds = $onboardingItems->pluck('employee_id')->unique()->values()->all();
        $obContext = [
            'asset_employee_ids' => $obEmployeeIds !== []
                ? array_fill_keys(
                    EmployeeAsset::query()
                        ->whereIn('employee_id', $obEmployeeIds)
                        ->where('status', 'borrowed')
                        ->pluck('employee_id')
                        ->map(fn ($id) => (int) $id)
                        ->all(),
                    true,
                )
                : [],
            'contract_employee_ids' => $obEmployeeIds !== []
                ? array_fill_keys(
                    EmployeeDocument::query()
                        ->whereIn('employee_id', $obEmployeeIds)
                        ->whereIn('doc_type', ['pkwt', 'pkwtt', 'sk'])
                        ->pluck('employee_id')
                        ->map(fn ($id) => (int) $id)
                        ->all(),
                    true,
                )
                : [],
        ];

        $onboardingGroups = $onboardingItems
            ->groupBy('employee_id')
            ->map(function ($items) use ($canManageCompany, $myEmployee, $obContext) {
                $emp = $items->first()?->employee;
                $evaluatedItems = $items->map(function (EmployeeOnboardingItem $it) use ($emp, $obContext, $canManageCompany, $myEmployee) {
                    $eval = OnboardingVerifier::evaluate($it, $emp, $obContext);
                    $mode = (string) ($it->verification_mode ?: 'manual_note');
                    $isOwner = $myEmployee !== null && (int) $it->employee_id === (int) $myEmployee->id;
                    // Never send HR/Admin to their own personal /settings/security page for another employee's 2FA check
                    $actionUrl = ($mode === 'auto_2fa' && ! $isOwner) ? null : $eval['action_url'];
                    $actionLabel = ($mode === 'auto_2fa' && ! $isOwner) ? null : $eval['action_label'];
                    $canRemind = $canManageCompany && ! $isOwner && ! $eval['effective_completed'] && $eval['effective_status'] !== 'submitted';
                    $canSubmit = ! $eval['is_auto']
                        && ($mode !== 'hr_only' ? ($canManageCompany || $isOwner) : $canManageCompany)
                        && in_array($eval['effective_status'], ['pending', 'rejected'], true);
                    $canReplaceProof = ! $eval['is_auto']
                        && $mode === 'require_proof'
                        && ($canManageCompany || $isOwner)
                        && $it->proof_attachment_id !== null
                        && in_array($eval['effective_status'], ['submitted', 'completed'], true);
                    $canReview = $canManageCompany && ! $eval['is_auto'] && $eval['effective_status'] === 'submitted';

                    return [
                        'id' => $it->id,
                        'title' => $it->title,
                        'description' => $it->description,
                        'category' => $it->category,
                        'verification_mode' => $mode,
                        'status' => $eval['effective_status'],
                        'is_completed' => $eval['effective_completed'],
                        'is_auto' => $eval['is_auto'],
                        'auto_passed' => $eval['auto_passed'],
                        'missing' => $eval['missing'],
                        'summary' => $eval['summary'],
                        'action_url' => $actionUrl,
                        'action_label' => $actionLabel,
                        'notes' => $it->notes,
                        'submitted_at' => $it->submitted_at?->toISOString(),
                        'submitted_by' => $it->submitter?->name,
                        'reviewed_at' => $it->reviewed_at?->toISOString(),
                        'reviewed_by' => $it->reviewer?->name,
                        'review_note' => $it->review_note,
                        'completed_at' => $it->completed_at?->toISOString(),
                        'completed_by' => $it->completer?->name,
                        'due_date' => $it->due_date?->toDateString(),
                        'can_submit' => $canSubmit,
                        'can_replace_proof' => $canReplaceProof,
                        'can_review' => $canReview,
                        'can_remind' => $canRemind,
                        'can_reopen' => $canManageCompany && ! $eval['is_auto'] && $eval['effective_completed'],
                        'can_toggle' => $canManageCompany && ! $eval['is_auto'],
                        'proof' => $it->proofAttachment ? [
                            'public_id' => $it->proofAttachment->public_id,
                            'name' => $it->proofAttachment->original_name,
                            'mime_type' => $it->proofAttachment->mime_type,
                            'size_bytes' => $it->proofAttachment->size_bytes,
                            'download_url' => URL::temporarySignedRoute('lampiran.signed', now()->addMinutes(15), ['attachment' => $it->proofAttachment->public_id]),
                            'preview_url' => URL::temporarySignedRoute('lampiran.signed', now()->addMinutes(15), ['attachment' => $it->proofAttachment->public_id, 'inline' => 1]),
                        ] : null,
                    ];
                })->values();

                $total = $evaluatedItems->count();
                $done = $evaluatedItems->where('is_completed', true)->count();

                return [
                    'employee' => $emp ? [
                        'id' => $emp->id,
                        'public_id' => $emp->public_id,
                        'full_name' => $emp->full_name,
                        'nip' => $emp->nip,
                        'department' => $emp->department?->name,
                        'join_date' => $emp->join_date?->toDateString(),
                    ] : null,
                    'total' => $total,
                    'completed' => $done,
                    'percent' => $total > 0 ? (int) round(($done / $total) * 100) : 0,
                    'items' => $evaluatedItems,
                ];
            })
            ->values();

        // 6. Company Assets (centralized inventory pool over employee_assets)
        $assets = EmployeeAsset::query()
            ->with([
                'employee:id,public_id,full_name,nip,branch_id',
                'branch:id,code,name',
                'handovers' => fn ($q) => $q->with(['fromEmployee:id,full_name', 'toEmployee:id,full_name', 'actor:id,name'])->limit(10),
            ])
            ->when(! $canManageEmployees, function ($q) use ($myEmployee): void {
                if ($myEmployee !== null) {
                    $q->where('employee_id', $myEmployee->id);
                } else {
                    $q->whereRaw('1 = 0');
                }
            })
            ->when($canManageEmployees && $allowedBranchIds !== null, function ($q) use ($allowedBranchIds): void {
                $q->where(function ($sub) use ($allowedBranchIds): void {
                    $sub->whereIn('branch_id', $allowedBranchIds)
                        ->orWhereHas('employee', fn ($e) => $e->whereIn('branch_id', $allowedBranchIds));
                });
            })
            ->orderByRaw("CASE status WHEN 'borrowed' THEN 0 WHEN 'available' THEN 1 WHEN 'damaged' THEN 2 ELSE 3 END")
            ->orderByDesc('id')
            ->get()
            ->map(fn (EmployeeAsset $a) => [
                'id' => $a->id,
                'asset_name' => $a->asset_name,
                'category' => $a->category,
                'asset_code' => $a->asset_code,
                'condition' => $a->condition,
                'status' => $a->status,
                'assigned_date' => $a->assigned_date?->toDateString(),
                'returned_date' => $a->returned_date?->toDateString(),
                'notes' => $a->notes,
                'branch' => $a->branch,
                'employee' => $a->employee ? [
                    'id' => $a->employee->id,
                    'public_id' => $a->employee->public_id,
                    'full_name' => $a->employee->full_name,
                    'nip' => $a->employee->nip,
                ] : null,
                'handovers' => $a->handovers->map(fn (AssetHandoverLog $h) => [
                    'id' => $h->id,
                    'event_type' => $h->event_type,
                    'condition' => $h->condition,
                    'notes' => $h->notes,
                    'from_name' => $h->fromEmployee?->full_name,
                    'to_name' => $h->toEmployee?->full_name,
                    'actor_name' => $h->actor?->name ?? 'Sistem',
                    'created_at' => $h->created_at?->toISOString(),
                ])->values(),
            ])
            ->values();

        // 7. Reprimands (SP1/SP2/SP3, Teguran)
        $reprimands = EmployeeReprimand::query()
            ->with(['employee:id,public_id,full_name,nip,branch_id', 'employee.department:id,name', 'issuer:id,name', 'attachment:id,public_id,original_name,mime_type,size_bytes'])
            ->when(! $canManageCompany, function ($q) use ($myEmployee, $subordinateIds): void {
                $empIds = array_values(array_unique(array_filter([
                    $myEmployee?->id,
                    ...$subordinateIds,
                ])));
                if ($empIds !== []) {
                    $q->whereIn('employee_id', $empIds);
                } else {
                    $q->whereRaw('1 = 0');
                }
            })
            ->orderByDesc('issued_date')
            ->orderByDesc('id')
            ->get()
            ->map(function (EmployeeReprimand $r) use ($myEmployee) {
                $effectiveStatus = $r->status;
                if ($effectiveStatus === 'active' && $r->valid_until !== null && $r->valid_until->isPast()) {
                    $effectiveStatus = 'expired';
                }

                return [
                    'public_id' => $r->public_id,
                    'employee' => $r->employee ? [
                        'id' => $r->employee->id,
                        'public_id' => $r->employee->public_id,
                        'full_name' => $r->employee->full_name,
                        'nip' => $r->employee->nip,
                        'department' => $r->employee->department?->name,
                    ] : null,
                    'type' => $r->type,
                    'category' => $r->category,
                    'description' => $r->description,
                    'issued_date' => $r->issued_date?->toDateString(),
                    'valid_until' => $r->valid_until?->toDateString(),
                    'status' => $effectiveStatus,
                    'acknowledged_at' => $r->acknowledged_at?->toISOString(),
                    'issuer_name' => $r->issuer?->name ?? 'HR',
                    'can_acknowledge' => $myEmployee !== null && (int) $r->employee_id === (int) $myEmployee->id && $r->acknowledged_at === null && $effectiveStatus === 'active',
                    'attachment' => $r->attachment ? [
                        'public_id' => $r->attachment->public_id,
                        'name' => $r->attachment->original_name,
                        'download_url' => URL::temporarySignedRoute('lampiran.signed', now()->addMinutes(15), ['attachment' => $r->attachment->public_id]),
                    ] : null,
                ];
            })
            ->values();

        // Options for dropdowns (scoped properly)
        $employeeOptions = ($canManageCompany || $canManageEmployees || $canManageTasks)
            ? Employee::query()
                ->where('is_active', true)
                ->when(! $canManageCompany, function ($q) use ($allowedBranchIds, $subordinateIds, $myEmployee): void {
                    if ($subordinateIds !== []) {
                        $q->whereIn('id', array_values(array_unique(array_filter([$myEmployee?->id, ...$subordinateIds]))));
                    } elseif ($allowedBranchIds !== null) {
                        $q->whereIn('branch_id', $allowedBranchIds);
                    }
                })
                ->orderBy('full_name')
                ->get(['id', 'public_id', 'nip', 'full_name', 'branch_id'])
            : collect();

        $branches = Branch::query()
            ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('id', $allowedBranchIds))
            ->where('is_active', true)
            ->orderByDesc('is_head_office')
            ->orderBy('name')
            ->get(['id', 'code', 'name']);

        $departments = Department::query()->where('is_active', true)->orderBy('name')->get(['id', 'code', 'name']);

        return Inertia::render('perusahaan/index', [
            'activeTab' => $tab,
            'announcements' => $announcements,
            'companyFiles' => $companyFiles,
            'polls' => $polls,
            'tasks' => $tasks,
            'onboardingTemplates' => $onboardingTemplates,
            'onboardingGroups' => $onboardingGroups,
            'assets' => $assets,
            'reprimands' => $reprimands,
            'options' => [
                'branches' => $branches,
                'departments' => $departments,
                'employees' => $employeeOptions,
            ],
            'abilities' => [
                'manage_company' => $canManageCompany,
                'manage_assets' => $canManageEmployees,
                'manage_tasks' => $canManageTasks,
                'view_audit_logs' => $user->canViewAuditLogs(),
            ],
            'badges' => [
                'unread_announcements' => $announcements->where('is_read', false)->count(),
                'open_tasks' => $tasks->where('status', '!=', 'done')->count(),
                'active_polls' => $polls->where('status', 'active')->whereNull('my_option_id')->count(),
                'pending_onboarding' => $onboardingGroups->filter(fn ($g) => $g['completed'] < $g['total'])->count(),
                'active_reprimands' => $reprimands->where('status', 'active')->count(),
            ],
        ]);
    }

    // --- ANNOUNCEMENTS ---
    public function storeAnnouncement(Request $request, AttendanceService $attendanceService): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'body' => ['required', 'string', 'max:5000'],
            'category' => ['required', Rule::in(['info', 'policy', 'holiday', 'urgent'])],
            'target_scope' => ['required', Rule::in(['all', 'branch', 'department'])],
            'target_branch_id' => ['nullable', 'integer', 'exists:branches,id', 'required_if:target_scope,branch'],
            'target_department_id' => ['nullable', 'integer', 'exists:departments,id', 'required_if:target_scope,department'],
            'is_pinned' => ['boolean'],
            'expires_at' => ['nullable', 'date'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $attachmentId = null;
        if ($request->hasFile('attachment')) {
            $att = $attendanceService->storePrivateAttachment($request->file('attachment'), 'company/announcements', 'announcement', $user);
            $attachmentId = $att->id;
        }

        $branchId = $data['target_scope'] === 'branch' ? (int) $data['target_branch_id'] : null;
        $deptId = $data['target_scope'] === 'department' ? (int) $data['target_department_id'] : null;

        $announcement = Announcement::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => (int) (Company::query()->value('id') ?? 1),
            'title' => $data['title'],
            'body' => $data['body'],
            'category' => $data['category'],
            'target_scope' => $data['target_scope'],
            'target_branch_id' => $branchId,
            'target_department_id' => $deptId,
            'attachment_id' => $attachmentId,
            'is_pinned' => (bool) ($data['is_pinned'] ?? false),
            'published_at' => now(),
            'expires_at' => $data['expires_at'] ?? null,
            'created_by' => $user->id,
        ]);

        AppNotifier::notifyScope(
            $data['target_scope'],
            $branchId,
            $deptId,
            'announcement',
            'Pengumuman Baru: '.$announcement->title,
            Str::limit(strip_tags($announcement->body), 120),
            '/perusahaan?tab=pengumuman',
            $user->id,
            'Announcement',
            (int) $announcement->id,
        );

        AuditLogger::record('announcement.created', $announcement, null, ['title' => $announcement->title, 'scope' => $announcement->target_scope], null, $user, $request);

        return back()->with('success', 'Pengumuman berhasil dipublikasikan.');
    }

    public function markAnnouncementRead(Request $request, Announcement $announcement): RedirectResponse
    {
        $user = $request->user();
        if (! $user->canManageSettings() && $announcement->target_scope !== 'all') {
            $emp = $user->employee;
            $inScope = $emp !== null && (
                ($announcement->target_scope === 'branch' && (int) $emp->branch_id === (int) $announcement->target_branch_id)
                || ($announcement->target_scope === 'department' && (int) $emp->department_id === (int) $announcement->target_department_id)
            );
            abort_unless($inScope, 403, 'Anda tidak termasuk target pengumuman ini.');
        }

        DB::table('announcement_reads')->upsert(
            [['announcement_id' => $announcement->id, 'user_id' => $user->id, 'read_at' => now()]],
            ['announcement_id', 'user_id'],
            ['read_at'],
        );

        // Two-way sync: mark matching announcement notifications read for this user
        DB::table('user_notifications')
            ->where('user_id', $user->id)
            ->where('entity_type', 'Announcement')
            ->where('entity_id', $announcement->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return back();
    }

    public function destroyAnnouncement(Request $request, Announcement $announcement): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        AuditLogger::record('announcement.deleted', $announcement, ['title' => $announcement->title], null, null, $user, $request);
        DB::table('user_notifications')
            ->where('entity_type', 'Announcement')
            ->where('entity_id', (int) $announcement->id)
            ->delete();
        $announcement->delete();

        return back()->with('success', 'Pengumuman berhasil dihapus.');
    }

    // --- COMPANY FILES ---
    public function storeFile(Request $request, AttendanceService $attendanceService): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:1000'],
            'category' => ['required', Rule::in(['sop', 'policy', 'template', 'handbook', 'other'])],
            'version' => ['nullable', 'string', 'max:20'],
            'target_scope' => ['required', Rule::in(['all', 'branch', 'department'])],
            'target_branch_id' => ['nullable', 'integer', 'exists:branches,id', 'required_if:target_scope,branch'],
            'target_department_id' => ['nullable', 'integer', 'exists:departments,id', 'required_if:target_scope,department'],
            'file' => ['required', 'file', 'mimes:pdf,doc,docx,xls,xlsx,ppt,pptx,jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $attachment = $attendanceService->storePrivateAttachment($request->file('file'), 'company/files', 'company_file', $user);

        $fileRecord = CompanyFile::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => (int) (Company::query()->value('id') ?? 1),
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'category' => $data['category'],
            'version' => $data['version'] ?: '1.0',
            'target_scope' => $data['target_scope'],
            'target_branch_id' => $data['target_scope'] === 'branch' ? (int) $data['target_branch_id'] : null,
            'target_department_id' => $data['target_scope'] === 'department' ? (int) $data['target_department_id'] : null,
            'attachment_id' => $attachment->id,
            'is_active' => true,
            'uploaded_by' => $user->id,
        ]);

        AuditLogger::record('company_file.uploaded', $fileRecord, null, ['title' => $fileRecord->title, 'category' => $fileRecord->category, 'scope' => $fileRecord->target_scope], null, $user, $request);

        return back()->with('success', 'Dokumen perusahaan berhasil diunggah ke penyimpanan privat.');
    }

    public function destroyFile(Request $request, CompanyFile $companyFile): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $attachment = $companyFile->attachment;
        AuditLogger::record('company_file.deleted', $companyFile, ['title' => $companyFile->title], null, null, $user, $request);
        $companyFile->delete();

        if ($attachment !== null) {
            Storage::disk($attachment->disk)->delete($attachment->storage_path);
            $attachment->delete();
        }

        return back()->with('success', 'Dokumen perusahaan berhasil dihapus.');
    }

    // --- POLLS ---
    public function storePoll(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $data = $request->validate([
            'question' => ['required', 'string', 'max:240'],
            'description' => ['nullable', 'string', 'max:1000'],
            'target_scope' => ['required', Rule::in(['all', 'branch', 'department'])],
            'target_branch_id' => ['nullable', 'integer', 'exists:branches,id', 'required_if:target_scope,branch'],
            'target_department_id' => ['nullable', 'integer', 'exists:departments,id', 'required_if:target_scope,department'],
            'is_anonymous' => ['boolean'],
            'closes_at' => ['nullable', 'date'],
            'options' => ['required', 'array', 'min:2', 'max:8'],
            'options.*' => ['required', 'string', 'max:180'],
        ]);

        $branchId = $data['target_scope'] === 'branch' ? (int) $data['target_branch_id'] : null;
        $deptId = $data['target_scope'] === 'department' ? (int) $data['target_department_id'] : null;

        $poll = DB::transaction(function () use ($data, $user, $branchId, $deptId): Poll {
            $poll = Poll::query()->create([
                'public_id' => (string) Str::uuid(),
                'company_id' => (int) (Company::query()->value('id') ?? 1),
                'question' => $data['question'],
                'description' => $data['description'] ?? null,
                'target_scope' => $data['target_scope'],
                'target_branch_id' => $branchId,
                'target_department_id' => $deptId,
                'is_anonymous' => (bool) ($data['is_anonymous'] ?? false),
                'status' => 'active',
                'closes_at' => $data['closes_at'] ?? null,
                'created_by' => $user->id,
            ]);

            foreach (array_values($data['options']) as $idx => $label) {
                $poll->options()->create(['label' => trim($label), 'sort_order' => $idx]);
            }

            return $poll;
        });

        AppNotifier::notifyScope(
            $data['target_scope'],
            $branchId,
            $deptId,
            'poll',
            'Polling Baru: '.$poll->question,
            'Berikan suara Anda sebelum polling ditutup.',
            '/perusahaan?tab=polling',
            $user->id,
            'Poll',
            (int) $poll->id,
        );

        AuditLogger::record('poll.created', $poll, null, ['question' => $poll->question, 'options' => count($data['options'])], null, $user, $request);

        return back()->with('success', 'Polling berhasil dibuat dan dibagikan.');
    }

    public function votePoll(Request $request, Poll $poll): RedirectResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'option_id' => ['required', 'integer', Rule::exists('poll_options', 'id')->where('poll_id', $poll->id)],
        ]);

        abort_if($poll->status !== 'active' || ($poll->closes_at !== null && $poll->closes_at->isPast()), 422, 'Polling sudah ditutup.');

        // Enforce target scope for non-admins
        if (! $user->canManageSettings() && $poll->target_scope !== 'all') {
            $emp = $user->employee;
            $eligible = $emp !== null && (
                ($poll->target_scope === 'branch' && (int) $emp->branch_id === (int) $poll->target_branch_id)
                || ($poll->target_scope === 'department' && (int) $emp->department_id === (int) $poll->target_department_id)
            );
            abort_unless($eligible, 403, 'Anda tidak termasuk target polling ini.');
        }

        PollVote::query()->updateOrCreate(
            ['poll_id' => $poll->id, 'user_id' => $user->id],
            ['poll_option_id' => (int) $data['option_id']],
        );

        return back()->with('success', 'Suara Anda berhasil disimpan.');
    }

    public function closePoll(Request $request, Poll $poll): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $poll->update(['status' => 'closed']);
        AuditLogger::record('poll.closed', $poll, null, ['question' => $poll->question], null, $user, $request);

        return back()->with('success', 'Polling telah ditutup.');
    }

    // --- TASKS ---
    public function storeTask(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canApproveTeam(), 403, 'Anda tidak memiliki izin membuat tugas.');

        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:2000'],
            'assigned_to_employee_id' => ['required', 'integer', 'exists:employees,id'],
            'due_date' => ['nullable', 'date'],
            'priority' => ['required', Rule::in(['low', 'medium', 'high'])],
            'status' => ['nullable', Rule::in(['todo', 'in_progress', 'in_review', 'done'])],
        ]);

        $assignee = Employee::query()->findOrFail($data['assigned_to_employee_id']);
        if (! $user->canManageSettings()) {
            $allowedIds = array_values(array_unique(array_filter([$user->employee?->id, ...$user->subordinateEmployeeIds()])));
            abort_unless(in_array((int) $assignee->id, $allowedIds, true), 403, 'Anda hanya dapat menugaskan anggota tim Anda.');
        }

        $initialStatus = $data['status'] ?? 'todo';
        $task = CompanyTask::query()->create([
            'public_id' => (string) Str::uuid(),
            'company_id' => (int) (Company::query()->value('id') ?? 1),
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'assigned_to_employee_id' => $assignee->id,
            'created_by' => $user->id,
            'due_date' => $data['due_date'] ?? null,
            'priority' => $data['priority'],
            'status' => $initialStatus,
            'completed_at' => $initialStatus === 'done' ? now() : null,
        ]);

        AppNotifier::notifyEmployee(
            $assignee,
            'task',
            'Tugas Baru: '.$task->title,
            $task->due_date ? 'Tenggat: '.$task->due_date->format('d M Y') : 'Ditugaskan oleh '.$user->name,
            '/perusahaan?tab=tugas',
            'CompanyTask',
            (int) $task->id,
        );

        AuditLogger::record('task.created', $task, null, ['title' => $task->title, 'assignee' => $assignee->nip, 'status' => $initialStatus], null, $user, $request);

        return back()->with('success', 'Tugas berhasil diberikan kepada '.$assignee->full_name.'.');
    }

    public function updateTask(Request $request, CompanyTask $task): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings() || (int) $task->created_by === (int) $user->id, 403, 'Anda tidak memiliki izin mengubah tugas ini.');

        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:2000'],
            'assigned_to_employee_id' => ['required', 'integer', 'exists:employees,id'],
            'due_date' => ['nullable', 'date'],
            'priority' => ['required', Rule::in(['low', 'medium', 'high'])],
            'status' => ['required', Rule::in(['todo', 'in_progress', 'in_review', 'done'])],
        ]);

        $assignee = Employee::query()->findOrFail($data['assigned_to_employee_id']);
        if (! $user->canManageSettings()) {
            $allowedIds = array_values(array_unique(array_filter([$user->employee?->id, ...$user->subordinateEmployeeIds()])));
            abort_unless(in_array((int) $assignee->id, $allowedIds, true), 403, 'Anda hanya dapat menugaskan anggota tim Anda.');
        }

        $oldAssigneeId = (int) $task->assigned_to_employee_id;
        $oldStatus = $task->status;

        $task->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'assigned_to_employee_id' => $assignee->id,
            'due_date' => $data['due_date'] ?? null,
            'priority' => $data['priority'],
            'status' => $data['status'],
            'completed_at' => $data['status'] === 'done'
                ? ($task->completed_at ?? now())
                : null,
        ]);

        if ($oldAssigneeId !== (int) $assignee->id) {
            AppNotifier::notifyEmployee(
                $assignee,
                'task',
                'Tugas Baru: '.$task->title,
                $task->due_date ? 'Tenggat: '.$task->due_date->format('d M Y') : 'Dialihkan oleh '.$user->name,
                '/perusahaan?tab=tugas',
                'CompanyTask',
                (int) $task->id,
            );
        }

        AuditLogger::record('task.updated', $task, ['status' => $oldStatus], [
            'title' => $task->title,
            'assignee' => $assignee->nip,
            'status' => $task->status,
            'priority' => $task->priority,
        ], null, $user, $request);

        return back()->with('success', 'Tugas berhasil diperbarui.');
    }

    public function updateTaskStatus(Request $request, CompanyTask $task): RedirectResponse
    {
        $user = $request->user();
        $isAssignee = $user->employee !== null && (int) $task->assigned_to_employee_id === (int) $user->employee->id;
        $canUpdate = $user->canManageSettings() || (int) $task->created_by === (int) $user->id || $isAssignee;
        abort_unless($canUpdate, 403);

        $data = $request->validate([
            'status' => ['required', Rule::in(['todo', 'in_progress', 'in_review', 'done'])],
        ]);

        $oldStatus = $task->status;
        $newStatus = $data['status'];
        $canComplete = $user->canManageSettings() || (int) $task->created_by === (int) $user->id;
        if (! $canComplete && ($newStatus === 'done' || $oldStatus === 'done')) {
            abort(403, 'Hanya pembuat tugas atau HR yang dapat menandai tugas selesai atau membukanya kembali.');
        }

        $task->update([
            'status' => $newStatus,
            'completed_at' => $newStatus === 'done' ? now() : null,
        ]);

        if ($oldStatus !== $newStatus) {
            AuditLogger::record('task.status_updated', $task, ['status' => $oldStatus], ['status' => $newStatus], null, $user, $request);

            if ($newStatus === 'in_review' && $task->created_by !== null && (int) $task->created_by !== (int) $user->id) {
                AppNotifier::notifyUser(
                    (int) $task->created_by,
                    'task',
                    'Tugas Siap Direview: '.$task->title,
                    'Diajukan untuk review oleh '.$user->name,
                    '/perusahaan?tab=tugas',
                    'CompanyTask',
                    (int) $task->id,
                );
            } elseif ($newStatus === 'done' && $task->created_by !== null && (int) $task->created_by !== (int) $user->id) {
                AppNotifier::notifyUser(
                    (int) $task->created_by,
                    'task',
                    'Tugas Selesai: '.$task->title,
                    'Diselesaikan oleh '.$user->name,
                    '/perusahaan?tab=tugas',
                    'CompanyTask',
                    (int) $task->id,
                );
            } elseif ($oldStatus === 'in_review' && in_array($newStatus, ['todo', 'in_progress'], true) && ! $isAssignee) {
                $assignee = $task->assignee()->first(['id', 'user_id']);
                if ($assignee !== null) {
                    AppNotifier::notifyEmployee(
                        $assignee,
                        'task',
                        'Tugas Perlu Revisi: '.$task->title,
                        'Dikembalikan ke tahap '.($newStatus === 'in_progress' ? 'Dikerjakan' : 'Belum Mulai').' oleh '.$user->name,
                        '/perusahaan?tab=tugas',
                        'CompanyTask',
                        (int) $task->id,
                    );
                }
            }
        }

        return back()->with('success', 'Stage tugas diperbarui.');
    }

    public function destroyTask(Request $request, CompanyTask $task): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings() || (int) $task->created_by === (int) $user->id, 403);

        AuditLogger::record('task.deleted', $task, ['title' => $task->title], null, null, $user, $request);
        DB::table('user_notifications')
            ->where('entity_type', 'CompanyTask')
            ->where('entity_id', (int) $task->id)
            ->delete();
        DB::table('user_notifications')
            ->where('entity_type', 'CompanyTaskReminder')
            ->where('entity_id', (int) $task->id)
            ->delete();
        $task->delete();

        return back()->with('success', 'Tugas berhasil dihapus.');
    }

    // --- ONBOARDING ---
    public function storeOnboardingTemplate(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:300'],
            'category' => ['required', Rule::in(['admin', 'document', 'it', 'culture', 'other'])],
            'verification_mode' => ['nullable', Rule::in(OnboardingVerifier::MODES)],
            'action_url' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:999'],
        ]);

        OnboardingTemplate::query()->create([
            'company_id' => (int) (Company::query()->value('id') ?? 1),
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'category' => $data['category'],
            'verification_mode' => $data['verification_mode'] ?? 'manual_note',
            'action_url' => AppNotifier::safeInternalUrl($data['action_url'] ?? null),
            'sort_order' => (int) ($data['sort_order'] ?? 0),
            'is_active' => true,
        ]);

        return back()->with('success', 'Item template onboarding ditambahkan.');
    }

    public function updateOnboardingTemplate(Request $request, OnboardingTemplate $template): RedirectResponse
    {
        abort_unless($request->user()->canManageSettings(), 403);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:300'],
            'category' => ['required', Rule::in(['admin', 'document', 'it', 'culture', 'other'])],
            'verification_mode' => ['required', Rule::in(OnboardingVerifier::MODES)],
            'action_url' => ['nullable', 'string', 'max:255'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:999'],
        ]);

        $template->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'category' => $data['category'],
            'verification_mode' => $data['verification_mode'],
            'action_url' => AppNotifier::safeInternalUrl($data['action_url'] ?? null),
            'sort_order' => (int) ($data['sort_order'] ?? $template->sort_order),
        ]);

        return back()->with('success', 'Template onboarding diperbarui.');
    }

    public function destroyOnboardingTemplate(Request $request, OnboardingTemplate $template): RedirectResponse
    {
        abort_unless($request->user()->canManageSettings(), 403);
        $template->delete();

        return back()->with('success', 'Item template onboarding dihapus.');
    }

    public function assignOnboarding(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $data = $request->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'due_date' => ['nullable', 'date'],
        ]);

        $employee = Employee::query()->findOrFail($data['employee_id']);
        $templates = OnboardingTemplate::query()
            ->where('company_id', (int) (Company::query()->value('id') ?? 1))
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get();

        abort_if($templates->isEmpty(), 422, 'Belum ada template onboarding aktif. Tambahkan template terlebih dahulu.');

        $existingTplIds = EmployeeOnboardingItem::query()
            ->where('employee_id', $employee->id)
            ->whereNotNull('template_id')
            ->pluck('template_id')
            ->all();

        $created = 0;
        foreach ($templates as $tpl) {
            if (in_array($tpl->id, $existingTplIds, true)) {
                continue;
            }
            EmployeeOnboardingItem::query()->create([
                'employee_id' => $employee->id,
                'template_id' => $tpl->id,
                'title' => $tpl->title,
                'description' => $tpl->description,
                'category' => $tpl->category,
                'verification_mode' => $tpl->verification_mode ?: 'manual_note',
                'action_url' => $tpl->action_url,
                'status' => 'pending',
                'due_date' => $data['due_date'] ?? null,
            ]);
            $created++;
        }

        if ($created > 0) {
            AppNotifier::notifyEmployee(
                $employee,
                'onboarding',
                'Checklist Onboarding Baru',
                "Ada {$created} langkah orientasi untuk Anda selesaikan.",
                '/perusahaan?tab=onboarding',
            );
            AuditLogger::record('onboarding.assigned', $employee, null, ['items_created' => $created], null, $user, $request);
        }

        return back()->with('success', $created > 0 ? "{$created} langkah onboarding diterapkan untuk {$employee->full_name}." : 'Semua item template sudah ada pada checklist karyawan ini.');
    }

    public function toggleOnboardingItem(Request $request, EmployeeOnboardingItem $item): RedirectResponse
    {
        $user = $request->user();
        $isOwner = $user->employee !== null && (int) $item->employee_id === (int) $user->employee->id;
        abort_unless($user->canManageSettings() || $isOwner, 403);

        $mode = (string) ($item->verification_mode ?: 'manual_note');
        abort_if(OnboardingVerifier::isAuto($mode), 422, 'Langkah ini diverifikasi otomatis oleh sistem.');
        if ($mode === 'hr_only') {
            abort_unless($user->canManageSettings(), 403, 'Langkah ini hanya dapat diverifikasi oleh HR.');
        }
        if (! $user->canManageSettings() && in_array($mode, ['manual_note', 'require_proof'], true)) {
            abort(422, 'Lengkapi catatan atau bukti terlebih dahulu melalui tombol aksi langkah ini.');
        }

        $next = ! $item->is_completed;
        $item->update([
            'status' => $next ? 'completed' : 'pending',
            'is_completed' => $next,
            'completed_at' => $next ? now() : null,
            'completed_by' => $next ? $user->id : null,
            'reviewed_at' => $next ? now() : null,
            'reviewed_by' => $next ? $user->id : null,
        ]);

        return back();
    }

    public function submitOnboardingItem(Request $request, EmployeeOnboardingItem $item, AttendanceService $attendanceService): RedirectResponse
    {
        $user = $request->user();
        $isOwner = $user->employee !== null && (int) $item->employee_id === (int) $user->employee->id;
        $isHr = $user->canManageSettings();
        abort_unless($isHr || $isOwner, 403);

        $mode = (string) ($item->verification_mode ?: 'manual_note');
        abort_if(OnboardingVerifier::isAuto($mode), 422, 'Langkah ini diverifikasi otomatis oleh sistem.');
        if ($mode === 'hr_only' && ! $isHr) {
            abort(403, 'Langkah ini hanya dapat diselesaikan oleh HR/Admin.');
        }

        if ($mode === 'manual_note' || $mode === 'hr_only') {
            $data = $request->validate([
                'notes' => ['required', 'string', 'min:5', 'max:500'],
            ], [
                'notes.required' => 'Catatan atau tanggal pelaksanaan wajib diisi.',
                'notes.min' => 'Catatan minimal 5 karakter.',
            ]);

            $item->update([
                'notes' => $data['notes'],
                'status' => 'completed',
                'is_completed' => true,
                'submitted_at' => now(),
                'submitted_by' => $user->id,
                'completed_at' => now(),
                'completed_by' => $user->id,
                'review_note' => null,
            ]);

            AuditLogger::record('onboarding.completed', $item, null, ['title' => $item->title, 'mode' => $mode], $data['notes'], $user, $request);

            if ($isOwner && ! $isHr) {
                $hrIds = User::query()
                    ->where('is_active', true)
                    ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['super_admin', 'hr_admin']))
                    ->pluck('id')
                    ->all();
                $empName = $item->employee?->full_name ?? $user->name;
                foreach ($hrIds as $uid) {
                    AppNotifier::notifyUser(
                        (int) $uid,
                        'onboarding',
                        "Onboarding Selesai: {$empName}",
                        "{$item->title} — {$data['notes']}",
                        '/perusahaan?tab=onboarding',
                        'EmployeeOnboardingItem',
                        (int) $item->id,
                    );
                }
            }

            return back()->with('success', 'Langkah onboarding ditandai selesai.');
        }

        // require_proof mode: requires attachment file OR substantive note -> awaits HR review
        $data = $request->validate([
            'notes' => ['nullable', 'string', 'max:500'],
            'proof' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
        ]);

        if (! $request->hasFile('proof') && in_array($item->status, ['submitted', 'completed'], true)) {
            return back()->withErrors([
                'proof' => 'Pilih file bukti baru untuk mengganti lampiran.',
            ]);
        }

        if (! $request->hasFile('proof') && $item->proof_attachment_id === null && trim((string) ($data['notes'] ?? '')) === '') {
            return back()->withErrors([
                'proof' => 'Unggah file bukti atau isi catatan penyelesaian terlebih dahulu.',
            ]);
        }

        $newAttachment = null;
        $oldAttachment = null;
        $replacedProof = false;

        try {
            DB::transaction(function () use ($request, $attendanceService, $item, $data, $isHr, $user, &$newAttachment, &$oldAttachment, &$replacedProof): void {
                $lockedItem = EmployeeOnboardingItem::query()->lockForUpdate()->findOrFail($item->id);
                $proofId = $lockedItem->proof_attachment_id;

                if ($request->hasFile('proof')) {
                    $oldAttachment = $lockedItem->proof_attachment_id !== null
                        ? Attachment::query()->find($lockedItem->proof_attachment_id)
                        : null;
                    $empPublicId = $lockedItem->employee?->public_id ?? 'unknown';
                    $newAttachment = $attendanceService->storePrivateAttachment($request->file('proof'), "company/onboarding/{$empPublicId}", 'onboarding_proof', $user);
                    $proofId = $newAttachment->id;
                    $replacedProof = $oldAttachment !== null && (int) $oldAttachment->id !== (int) $newAttachment->id;
                }

                $lockedItem->update([
                    'notes' => filled($data['notes'] ?? null) ? trim((string) $data['notes']) : $lockedItem->notes,
                    'proof_attachment_id' => $proofId,
                    'status' => $isHr ? 'completed' : 'submitted',
                    'is_completed' => $isHr,
                    'submitted_at' => now(),
                    'submitted_by' => $user->id,
                    'completed_at' => $isHr ? now() : null,
                    'completed_by' => $isHr ? $user->id : null,
                    'reviewed_at' => $isHr ? now() : null,
                    'reviewed_by' => $isHr ? $user->id : null,
                    'review_note' => null,
                ]);

                if ($replacedProof && $oldAttachment !== null) {
                    $oldAttachment->delete();
                }

                AuditLogger::record($isHr ? 'onboarding.completed' : 'onboarding.submitted', $lockedItem, null, [
                    'title' => $lockedItem->title,
                    'has_proof' => $proofId !== null,
                    'replaced_proof' => $replacedProof,
                ], $data['notes'] ?? null, $user, $request);
            });
        } catch (\Throwable $e) {
            if ($newAttachment !== null) {
                Storage::disk($newAttachment->disk)->delete($newAttachment->storage_path);
            }
            throw $e;
        }

        if ($replacedProof && $oldAttachment !== null) {
            Storage::disk($oldAttachment->disk)->delete($oldAttachment->storage_path);
        }

        if (! $isHr) {
            $hrIds = User::query()
                ->where('is_active', true)
                ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['super_admin', 'hr_admin']))
                ->pluck('id')
                ->all();
            $empName = $item->employee?->full_name ?? $user->name;
            $notifBody = $replacedProof
                ? "File bukti untuk \"{$item->title}\" diperbarui dan menunggu tinjauan HR."
                : "Bukti untuk \"{$item->title}\" menunggu tinjauan HR.";
            foreach ($hrIds as $uid) {
                AppNotifier::notifyUser(
                    (int) $uid,
                    'onboarding',
                    "Verifikasi Onboarding: {$empName}",
                    $notifBody,
                    '/perusahaan?tab=onboarding',
                    'EmployeeOnboardingItem',
                    (int) $item->id,
                );
            }

            return back()->with('success', $replacedProof
                ? 'File bukti berhasil diperbarui, file lama dihapus, dan menunggu verifikasi HR.'
                : 'Bukti berhasil dikirim dan menunggu verifikasi HR.');
        }

        return back()->with('success', $replacedProof
            ? 'File bukti berhasil diperbarui & file lama dihapus.'
            : 'Bukti disimpan & langkah ditandai selesai.');
    }

    public function reviewOnboardingItem(Request $request, EmployeeOnboardingItem $item): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $mode = (string) ($item->verification_mode ?: 'manual_note');
        abort_if(OnboardingVerifier::isAuto($mode), 422, 'Langkah otomatis diverifikasi oleh sistem.');

        $data = $request->validate([
            'decision' => ['required', Rule::in(['approve', 'reject', 'reopen'])],
            'review_note' => ['nullable', 'required_if:decision,reject', 'string', 'max:500'],
        ], [
            'review_note.required_if' => 'Alasan wajib diisi saat meminta perbaikan.',
        ]);

        $employee = $item->employee()->first(['id', 'user_id']);
        if ($data['decision'] === 'approve') {
            $item->update([
                'status' => 'completed',
                'is_completed' => true,
                'completed_at' => now(),
                'completed_by' => $user->id,
                'reviewed_at' => now(),
                'reviewed_by' => $user->id,
                'review_note' => $data['review_note'] ?? null,
            ]);
            AuditLogger::record('onboarding.approved', $item, null, ['title' => $item->title], $data['review_note'] ?? null, $user, $request);
            if ($employee !== null) {
                AppNotifier::notifyEmployee($employee, 'onboarding', "Onboarding Disetujui: {$item->title}", $data['review_note'] ?: 'Langkah onboarding Anda telah diverifikasi HR.', '/perusahaan?tab=onboarding', 'EmployeeOnboardingItem', (int) $item->id);
            }

            return back()->with('success', 'Langkah onboarding diverifikasi & disetujui.');
        }

        if ($data['decision'] === 'reject') {
            $item->update([
                'status' => 'rejected',
                'is_completed' => false,
                'completed_at' => null,
                'completed_by' => null,
                'reviewed_at' => now(),
                'reviewed_by' => $user->id,
                'review_note' => $data['review_note'],
            ]);
            AuditLogger::record('onboarding.rejected', $item, null, ['title' => $item->title], $data['review_note'], $user, $request);
            if ($employee !== null) {
                AppNotifier::notifyEmployee($employee, 'onboarding', "Onboarding Perlu Perbaikan: {$item->title}", $data['review_note'], '/perusahaan?tab=onboarding', 'EmployeeOnboardingItem', (int) $item->id);
            }

            return back()->with('success', 'Permintaan perbaikan dikirim ke karyawan.');
        }

        $item->update([
            'status' => 'pending',
            'is_completed' => false,
            'completed_at' => null,
            'completed_by' => null,
            'reviewed_at' => now(),
            'reviewed_by' => $user->id,
            'review_note' => $data['review_note'] ?? null,
        ]);

        return back()->with('success', 'Langkah onboarding dibuka kembali.');
    }

    public function remindOnboardingItem(Request $request, EmployeeOnboardingItem $item): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $employee = $item->employee()->first(['id', 'user_id', 'full_name']);
        if ($employee === null || $employee->user_id === null) {
            return back()->with('error', 'Akun karyawan belum terhubung untuk dikirim notifikasi.');
        }

        $link = $item->verification_mode === 'auto_2fa' ? '/settings/security' : '/perusahaan?tab=onboarding';
        AppNotifier::notifyEmployee(
            $employee,
            'onboarding',
            "Pengingat Onboarding: {$item->title}",
            "Mohon segera selesaikan langkah onboarding \"{$item->title}\" (diingatkan oleh {$user->name}).",
            $link,
            'EmployeeOnboardingReminder',
            (int) $item->id,
        );

        return back()->with('success', "Pengingat dikirim ke {$employee->full_name}.");
    }

    // --- COMPANY ASSETS (CENTRALIZED POOL + HANDOVER HISTORY) ---
    public function storeAsset(Request $request): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageEmployees(), 403);

        $data = $request->validate([
            'asset_name' => ['required', 'string', 'max:160'],
            'category' => ['required', Rule::in(['laptop', 'phone', 'monitor', 'peripheral', 'vehicle', 'access_card', 'uniform', 'other'])],
            'asset_code' => ['nullable', 'string', 'max:60'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'employee_id' => ['nullable', 'integer', 'exists:employees,id'],
            'condition' => ['required', Rule::in(['good', 'fair', 'damaged', 'lost'])],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $employeeId = ! empty($data['employee_id']) ? (int) $data['employee_id'] : null;
        $status = $employeeId !== null ? 'borrowed' : 'available';

        $asset = DB::transaction(function () use ($data, $employeeId, $status, $user): EmployeeAsset {
            $asset = EmployeeAsset::query()->create([
                'employee_id' => $employeeId,
                'branch_id' => ! empty($data['branch_id']) ? (int) $data['branch_id'] : null,
                'asset_name' => $data['asset_name'],
                'category' => $data['category'],
                'asset_code' => $data['asset_code'] ?? null,
                'assigned_date' => $employeeId !== null ? now()->toDateString() : null,
                'condition' => $data['condition'],
                'status' => $status,
                'notes' => $data['notes'] ?? null,
                'created_by' => $user->id,
            ]);

            AssetHandoverLog::query()->create([
                'asset_id' => $asset->id,
                'to_employee_id' => $employeeId,
                'event_type' => $employeeId !== null ? 'assigned' : 'created',
                'condition' => $asset->condition,
                'notes' => $data['notes'] ?? ($employeeId !== null ? 'Didaftarkan dan langsung dipinjamkan.' : 'Ditambahkan ke stok tersedia.'),
                'acted_by' => $user->id,
            ]);

            return $asset;
        });

        AuditLogger::record('asset.created', $asset, null, ['name' => $asset->asset_name, 'status' => $asset->status], null, $user, $request);

        return back()->with('success', 'Aset perusahaan berhasil ditambahkan.');
    }

    public function handoverAsset(Request $request, EmployeeAsset $asset): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageEmployees(), 403);

        $data = $request->validate([
            'action' => ['required', Rule::in(['assign', 'transfer', 'return', 'condition'])],
            'employee_id' => ['nullable', 'integer', 'exists:employees,id', 'required_if:action,assign,transfer'],
            'condition' => ['required', Rule::in(['good', 'fair', 'damaged', 'lost'])],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        DB::transaction(function () use ($asset, $data, $user, $request): void {
            /** @var EmployeeAsset $asset */
            $asset = EmployeeAsset::query()->lockForUpdate()->findOrFail($asset->id);

            $fromEmployeeId = $asset->employee_id;
            $toEmployeeId = null;
            $eventType = 'status_changed';
            $status = $asset->status;

            if ($data['action'] === 'assign' || $data['action'] === 'transfer') {
                $toEmployeeId = (int) $data['employee_id'];
                $status = 'borrowed';
                $eventType = $fromEmployeeId !== null ? 'transferred' : 'assigned';
                $asset->update([
                    'employee_id' => $toEmployeeId,
                    'assigned_date' => now()->toDateString(),
                    'returned_date' => null,
                    'condition' => $data['condition'],
                    'status' => $status,
                ]);
            } elseif ($data['action'] === 'return') {
                $status = $data['condition'] === 'damaged' ? 'damaged' : ($data['condition'] === 'lost' ? 'lost' : 'available');
                $eventType = 'returned';
                $asset->update([
                    'employee_id' => null,
                    'returned_date' => now()->toDateString(),
                    'condition' => $data['condition'],
                    'status' => $status,
                ]);
            } else {
                $asset->update([
                    'condition' => $data['condition'],
                    'status' => $data['condition'] === 'lost' ? 'lost' : ($data['condition'] === 'damaged' && $asset->employee_id === null ? 'damaged' : $asset->status),
                ]);
            }

            AssetHandoverLog::query()->create([
                'asset_id' => $asset->id,
                'from_employee_id' => $fromEmployeeId,
                'to_employee_id' => $toEmployeeId,
                'event_type' => $eventType,
                'condition' => $data['condition'],
                'notes' => $data['notes'] ?? null,
                'acted_by' => $user->id,
            ]);

            AuditLogger::record('asset.handover', $asset, ['employee_id' => $fromEmployeeId], ['event' => $eventType, 'employee_id' => $toEmployeeId, 'condition' => $data['condition']], null, $user, $request);
        });

        return back()->with('success', 'Riwayat serah terima aset berhasil diperbarui.');
    }

    // --- REPRIMANDS (SP1/SP2/SP3, TEGURAN) ---
    public function storeReprimand(Request $request, AttendanceService $attendanceService): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $data = $request->validate([
            'employee_id' => ['required', 'integer', 'exists:employees,id'],
            'type' => ['required', Rule::in(['verbal', 'written', 'sp1', 'sp2', 'sp3'])],
            'category' => ['required', 'string', 'max:100'],
            'description' => ['required', 'string', 'max:3000'],
            'issued_date' => ['required', 'date'],
            'valid_until' => ['nullable', 'date', 'after_or_equal:issued_date'],
            'attachment' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $employee = Employee::query()->findOrFail($data['employee_id']);
        $attachmentId = null;
        if ($request->hasFile('attachment')) {
            $att = $attendanceService->storePrivateAttachment($request->file('attachment'), 'company/reprimands/'.$employee->public_id, 'reprimand', $user);
            $attachmentId = $att->id;
        }

        $reprimand = EmployeeReprimand::query()->create([
            'public_id' => (string) Str::uuid(),
            'employee_id' => $employee->id,
            'type' => $data['type'],
            'category' => $data['category'],
            'description' => $data['description'],
            'issued_date' => $data['issued_date'],
            'valid_until' => $data['valid_until'] ?? null,
            'status' => 'active',
            'attachment_id' => $attachmentId,
            'issued_by' => $user->id,
        ]);

        AppNotifier::notifyEmployee(
            $employee,
            'reprimand',
            'Pencatatan Kedisiplinan: '.strtoupper($reprimand->type),
            $reprimand->category,
            '/perusahaan?tab=sp',
            'EmployeeReprimand',
            (int) $reprimand->id,
        );

        AuditLogger::record('reprimand.issued', $reprimand, null, ['employee' => $employee->nip, 'type' => $reprimand->type, 'category' => $reprimand->category], null, $user, $request);

        return back()->with('success', 'Surat peringatan / teguran berhasil dicatat.');
    }

    public function acknowledgeReprimand(Request $request, EmployeeReprimand $reprimand): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->employee !== null && (int) $reprimand->employee_id === (int) $user->employee->id, 403);

        if ($reprimand->acknowledged_at === null) {
            $reprimand->update(['acknowledged_at' => now()]);
            AuditLogger::record('reprimand.acknowledged', $reprimand, null, ['employee_id' => $reprimand->employee_id], null, $user, $request);
        }

        return back()->with('success', 'Konfirmasi penerimaan surat berhasil dicatat.');
    }

    public function revokeReprimand(Request $request, EmployeeReprimand $reprimand): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user->canManageSettings(), 403);

        $reprimand->update(['status' => 'revoked']);
        AuditLogger::record('reprimand.revoked', $reprimand, ['status' => 'active'], ['status' => 'revoked'], null, $user, $request);

        $emp = $reprimand->employee()->first(['id', 'user_id']);
        if ($emp !== null) {
            AppNotifier::notifyEmployee(
                $emp,
                'reprimand',
                'Pencabutan Surat Peringatan: '.strtoupper($reprimand->type),
                "Status catatan kedisiplinan ({$reprimand->category}) telah dicabut.",
                '/perusahaan?tab=sp',
                'EmployeeReprimand',
                (int) $reprimand->id,
            );
        }

        return back()->with('success', 'Status surat peringatan diubah menjadi dicabut.');
    }
}
