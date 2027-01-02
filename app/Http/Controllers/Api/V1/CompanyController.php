<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\AssetHandoverLog;
use App\Models\Attachment;
use App\Models\AttendanceRecord;
use App\Models\Company;
use App\Models\CompanyFile;
use App\Models\CompanyTask;
use App\Models\Employee;
use App\Models\EmployeeAsset;
use App\Models\EmployeeDocument;
use App\Models\EmployeeOnboardingItem;
use App\Models\EmployeeReprimand;
use App\Models\LeaveRequest;
use App\Models\Poll;
use App\Models\PollOption;
use App\Models\PollVote;
use App\Models\User;
use App\Services\AppNotifier;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use App\Services\OnboardingVerifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class CompanyController extends Controller
{
    public function overview(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing('employee:id,user_id,company_id,branch_id,department_id');
        $companyId = (int) ($user->employee?->company_id ?? Company::query()->value('id') ?? 1);
        $emp = $user->employee;
        $canManageCompany = $user->canManageSettings();

        $applyScope = fn ($query) => $this->applyTargetScope($query, $canManageCompany, $emp);

        $readAnnouncementIds = DB::table('announcement_reads')
            ->where('user_id', $user->id)
            ->pluck('announcement_id')
            ->all();

        $unreadAnnouncements = Announcement::query()
            ->where('company_id', $companyId)
            ->when(! $canManageCompany, fn ($q) => $q
                ->where('published_at', '<=', now())
                ->where(fn ($e) => $e->whereNull('expires_at')->orWhere('expires_at', '>=', now())))
            ->tap($applyScope)
            ->when($readAnnouncementIds !== [], fn ($q) => $q->whereNotIn('id', $readAnnouncementIds))
            ->count();

        $documentsCount = CompanyFile::query()
            ->where('company_id', $companyId)
            ->when(! $canManageCompany, fn ($q) => $q->where('is_active', true))
            ->tap($applyScope)
            ->count();

        $activePolls = Poll::query()
            ->where('company_id', $companyId)
            ->where('status', 'active')
            ->where(fn ($q) => $q->whereNull('closes_at')->orWhere('closes_at', '>', now()))
            ->tap($applyScope)
            ->count();

        $openTasks = $emp !== null
            ? CompanyTask::query()
                ->where('company_id', $companyId)
                ->where('assigned_to_employee_id', $emp->id)
                ->where('status', '!=', 'done')
                ->count()
            : 0;

        $pendingOnboarding = $emp !== null
            ? EmployeeOnboardingItem::query()
                ->where('employee_id', $emp->id)
                ->where('is_completed', false)
                ->count()
            : 0;

        $assignedAssets = $emp !== null
            ? EmployeeAsset::query()
                ->where('employee_id', $emp->id)
                ->where('status', 'borrowed')
                ->count()
            : 0;

        $activeReprimands = $emp !== null
            ? EmployeeReprimand::query()
                ->where('employee_id', $emp->id)
                ->where('status', 'active')
                ->count()
            : 0;

        $allowedBranchIds = $user->accessibleBranchIds();
        $directoryCount = Employee::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
            ->count();

        return response()->json([
            'unread_announcements' => $unreadAnnouncements,
            'documents_count' => $documentsCount,
            'active_polls' => $activePolls,
            'open_tasks' => $openTasks,
            'pending_onboarding' => $pendingOnboarding,
            'assigned_assets' => $assignedAssets,
            'active_reprimands' => $activeReprimands,
            'directory_count' => $directoryCount,
        ]);
    }

    public function announcements(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing('employee:id,user_id,company_id,branch_id,department_id');
        $companyId = (int) ($user->employee?->company_id ?? Company::query()->value('id') ?? 1);
        $canManageCompany = $user->canManageSettings();
        $readIds = DB::table('announcement_reads')->where('user_id', $user->id)->pluck('announcement_id')->all();

        $items = Announcement::query()
            ->with(['creator:id,name', 'attachment:id,public_id,original_name,mime_type,size_bytes'])
            ->where('company_id', $companyId)
            ->when(! $canManageCompany, fn ($q) => $q
                ->where('published_at', '<=', now())
                ->where(fn ($e) => $e->whereNull('expires_at')->orWhere('expires_at', '>=', now())))
            ->tap(fn ($q) => $this->applyTargetScope($q, $canManageCompany, $user->employee))
            ->orderByDesc('is_pinned')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (Announcement $a) => [
                'id' => $a->public_id,
                'title' => $a->title,
                'body' => $a->body,
                'category' => $a->category,
                'is_pinned' => (bool) $a->is_pinned,
                'is_read' => in_array($a->id, $readIds, true),
                'published_at' => $a->published_at?->toISOString(),
                'creator_name' => $a->creator?->name ?? 'HR',
                'attachment' => $a->attachment ? [
                    'id' => $a->attachment->public_id,
                    'name' => $a->attachment->original_name,
                    'mime_type' => $a->attachment->mime_type,
                    'size_bytes' => (int) $a->attachment->size_bytes,
                ] : null,
            ])
            ->values();

        return response()->json(['announcements' => $items]);
    }

    public function markAnnouncementRead(Request $request, Announcement $announcement): JsonResponse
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

        DB::table('user_notifications')
            ->where('user_id', $user->id)
            ->where('entity_type', 'Announcement')
            ->where('entity_id', $announcement->id)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json(['message' => 'Pengumuman ditandai sudah dibaca.']);
    }

    public function files(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing('employee:id,user_id,company_id,branch_id,department_id');
        $companyId = (int) ($user->employee?->company_id ?? Company::query()->value('id') ?? 1);
        $canManageCompany = $user->canManageSettings();

        $files = CompanyFile::query()
            ->with(['uploader:id,name', 'attachment:id,public_id,original_name,mime_type,size_bytes'])
            ->where('company_id', $companyId)
            ->when(! $canManageCompany, fn ($q) => $q->where('is_active', true))
            ->tap(fn ($q) => $this->applyTargetScope($q, $canManageCompany, $user->employee))
            ->orderBy('category')
            ->orderByDesc('id')
            ->get()
            ->map(fn (CompanyFile $f) => [
                'id' => $f->public_id,
                'title' => $f->title,
                'description' => $f->description,
                'category' => $f->category,
                'version' => $f->version,
                'uploaded_by' => $f->uploader?->name ?? 'HR',
                'created_at' => $f->created_at?->toISOString(),
                'attachment' => $f->attachment ? [
                    'id' => $f->attachment->public_id,
                    'name' => $f->attachment->original_name,
                    'mime_type' => $f->attachment->mime_type,
                    'size_bytes' => (int) $f->attachment->size_bytes,
                ] : null,
            ])
            ->values();

        return response()->json(['files' => $files]);
    }

    public function polls(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing('employee:id,user_id,company_id,branch_id,department_id');
        $companyId = (int) ($user->employee?->company_id ?? Company::query()->value('id') ?? 1);
        $canManageCompany = $user->canManageSettings();
        $myVotes = PollVote::query()->where('user_id', $user->id)->pluck('poll_option_id', 'poll_id')->all();

        $polls = Poll::query()
            ->with(['options' => fn ($q) => $q->withCount('votes'), 'creator:id,name'])
            ->where('company_id', $companyId)
            ->tap(fn ($q) => $this->applyTargetScope($q, $canManageCompany, $user->employee))
            ->withCount('votes')
            ->orderByRaw("CASE WHEN status = 'active' THEN 0 ELSE 1 END")
            ->orderByDesc('id')
            ->limit(30)
            ->get()
            ->map(function (Poll $p) use ($myVotes) {
                $isExpired = $p->closes_at !== null && $p->closes_at->isPast();
                $totalVotes = (int) $p->votes_count;

                return [
                    'id' => $p->public_id,
                    'question' => $p->question,
                    'description' => $p->description,
                    'is_anonymous' => (bool) $p->is_anonymous,
                    'status' => $isExpired ? 'closed' : $p->status,
                    'closes_at' => $p->closes_at?->toISOString(),
                    'total_votes' => $totalVotes,
                    'my_option_id' => $myVotes[$p->id] ?? null,
                    'creator_name' => $p->creator?->name ?? 'HR',
                    'options' => $p->options->map(fn (PollOption $o) => [
                        'id' => $o->id,
                        'label' => $o->label,
                        'votes_count' => (int) $o->votes_count,
                        'percentage' => $totalVotes > 0 ? round(((int) $o->votes_count / $totalVotes) * 100, 1) : 0.0,
                    ])->values(),
                ];
            })
            ->values();

        return response()->json(['polls' => $polls]);
    }

    public function votePoll(Request $request, Poll $poll): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'option_id' => ['required', 'integer', Rule::exists('poll_options', 'id')->where('poll_id', $poll->id)],
        ]);

        abort_if($poll->status !== 'active' || ($poll->closes_at !== null && $poll->closes_at->isPast()), 422, 'Polling sudah ditutup.');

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

        return response()->json(['message' => 'Suara Anda berhasil disimpan.']);
    }

    public function tasks(Request $request): JsonResponse
    {
        $user = $request->user();
        $emp = $user->employee;
        $companyId = (int) ($user->employee?->company_id ?? Company::query()->value('id') ?? 1);
        $canManageCompany = $user->canManageSettings();
        $subordinateIds = $user->subordinateEmployeeIds();

        $today = now((string) config('hris.default_timezone', 'Asia/Jakarta'))->toDateString();

        $tasks = CompanyTask::query()
            ->with(['assignee:id,public_id,full_name,nip', 'creator:id,name'])
            ->where('company_id', $companyId)
            ->when(! $canManageCompany, function ($q) use ($emp, $subordinateIds, $user): void {
                $empIds = array_values(array_unique(array_filter([$emp?->id, ...$subordinateIds])));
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
            ->map(function (CompanyTask $t) use ($canManageCompany, $user, $emp, $today): array {
                $dueDate = $t->due_date?->toDateString();

                return [
                    'id' => $t->public_id,
                    'title' => $t->title,
                    'description' => $t->description,
                    'assignee_name' => $t->assignee?->full_name,
                    'is_mine' => $emp !== null && (int) $t->assigned_to_employee_id === (int) $emp->id,
                    'creator_name' => $t->creator?->name ?? 'Sistem',
                    'due_date' => $dueDate,
                    'is_overdue' => $dueDate !== null && $t->status !== 'done' && $dueDate < $today,
                    'priority' => $t->priority,
                    'status' => $t->status,
                    'completed_at' => $t->completed_at?->toISOString(),
                    'created_at' => $t->created_at?->toISOString(),
                    'can_complete' => $canManageCompany || (int) $t->created_by === (int) $user->id,
                    'can_update_status' => $canManageCompany
                        || (int) $t->created_by === (int) $user->id
                        || ($emp !== null && (int) $t->assigned_to_employee_id === (int) $emp->id),
                ];
            })
            ->values();

        return response()->json(['tasks' => $tasks]);
    }

    public function updateTaskStatus(Request $request, CompanyTask $task): JsonResponse
    {
        $user = $request->user();
        $isAssignee = $user->employee !== null && (int) $task->assigned_to_employee_id === (int) $user->employee->id;
        abort_unless($user->canManageSettings() || (int) $task->created_by === (int) $user->id || $isAssignee, 403);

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

        return response()->json([
            'message' => 'Status tugas diperbarui.',
            'status' => $task->status,
        ]);
    }

    public function onboarding(Request $request): JsonResponse
    {
        $user = $request->user();
        $emp = $user->employee()->with('user:id,two_factor_confirmed_at')->first();
        if ($emp === null) {
            return response()->json(['items' => [], 'completed_count' => 0, 'total_count' => 0]);
        }

        $items = EmployeeOnboardingItem::query()
            ->with(['proofAttachment:id,public_id,original_name,mime_type,size_bytes'])
            ->where('employee_id', $emp->id)
            ->orderBy('id')
            ->get();

        $obContext = [
            'asset_employee_ids' => EmployeeAsset::query()
                ->where('employee_id', $emp->id)
                ->where('status', 'borrowed')
                ->exists() ? [(int) $emp->id => true] : [],
            'contract_employee_ids' => EmployeeDocument::query()
                ->where('employee_id', $emp->id)
                ->whereIn('doc_type', ['pkwt', 'pkwtt', 'sk'])
                ->exists() ? [(int) $emp->id => true] : [],
        ];

        $mapped = $items->map(function (EmployeeOnboardingItem $it) use ($emp, $obContext) {
            $eval = OnboardingVerifier::evaluate($it, $emp, $obContext);
            $mode = (string) ($it->verification_mode ?: 'manual_note');
            $canSubmit = ! $eval['is_auto']
                && $mode !== 'hr_only'
                && in_array($eval['effective_status'], ['pending', 'rejected'], true);
            $canReplaceProof = ! $eval['is_auto']
                && $mode === 'require_proof'
                && $it->proof_attachment_id !== null
                && in_array($eval['effective_status'], ['submitted', 'completed'], true);

            return [
                'id' => $it->id,
                'title' => $it->title,
                'description' => $it->description,
                'category' => $it->category,
                'verification_mode' => $mode,
                'status' => $eval['effective_status'],
                'is_completed' => (bool) $eval['effective_completed'],
                'is_auto' => (bool) $eval['is_auto'],
                'summary' => $eval['summary'],
                'missing' => $eval['missing'],
                'notes' => $it->notes,
                'review_note' => $it->review_note,
                'due_date' => $it->due_date?->toDateString(),
                'can_submit' => $canSubmit,
                'can_replace_proof' => $canReplaceProof,
                'proof' => $it->proofAttachment ? [
                    'id' => $it->proofAttachment->public_id,
                    'name' => $it->proofAttachment->original_name,
                    'mime_type' => $it->proofAttachment->mime_type,
                    'size_bytes' => (int) $it->proofAttachment->size_bytes,
                ] : null,
            ];
        })->values();

        return response()->json([
            'items' => $mapped,
            'completed_count' => $mapped->where('is_completed', true)->count(),
            'total_count' => $mapped->count(),
        ]);
    }

    public function submitOnboardingItem(Request $request, EmployeeOnboardingItem $item, AttendanceService $attendanceService): JsonResponse
    {
        $user = $request->user();
        $isOwner = $user->employee !== null && (int) $item->employee_id === (int) $user->employee->id;
        abort_unless($isOwner, 403);

        $mode = (string) ($item->verification_mode ?: 'manual_note');
        abort_if(OnboardingVerifier::isAuto($mode), 422, 'Langkah ini diverifikasi otomatis oleh sistem.');
        abort_if($mode === 'hr_only', 403, 'Langkah ini hanya dapat diselesaikan oleh HR/Admin.');

        if ($mode === 'manual_note') {
            $data = $request->validate([
                'notes' => ['required', 'string', 'min:5', 'max:500'],
            ], [
                'notes.required' => 'Catatan pelaksanaan wajib diisi.',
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
            $this->notifyHrOnboarding($item, $user, "Onboarding Selesai: {$user->employee->full_name}", "{$item->title} — {$data['notes']}");

            return response()->json(['message' => 'Langkah onboarding ditandai selesai.']);
        }

        $data = $request->validate([
            'notes' => ['nullable', 'string', 'max:500'],
            'proof' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:5120'],
        ]);

        if (! $request->hasFile('proof') && in_array($item->status, ['submitted', 'completed'], true)) {
            return response()->json(['message' => 'Pilih file bukti baru untuk mengganti lampiran.'], 422);
        }

        if (! $request->hasFile('proof') && $item->proof_attachment_id === null && trim((string) ($data['notes'] ?? '')) === '') {
            return response()->json(['message' => 'Unggah file bukti atau isi catatan penyelesaian terlebih dahulu.'], 422);
        }

        $newAttachment = null;
        $oldAttachment = null;
        $replacedProof = false;

        try {
            DB::transaction(function () use ($request, $attendanceService, $item, $data, $user, &$newAttachment, &$oldAttachment, &$replacedProof): void {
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
                    'status' => 'submitted',
                    'is_completed' => false,
                    'submitted_at' => now(),
                    'submitted_by' => $user->id,
                    'completed_at' => null,
                    'completed_by' => null,
                    'reviewed_at' => null,
                    'reviewed_by' => null,
                    'review_note' => null,
                ]);

                if ($replacedProof && $oldAttachment !== null) {
                    $oldAttachment->delete();
                }

                AuditLogger::record('onboarding.submitted', $lockedItem, null, [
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

        $body = $replacedProof
            ? "File bukti untuk \"{$item->title}\" diperbarui dan menunggu tinjauan HR."
            : "Bukti untuk \"{$item->title}\" menunggu tinjauan HR.";
        $this->notifyHrOnboarding($item, $user, "Verifikasi Onboarding: {$user->employee->full_name}", $body);

        return response()->json([
            'message' => $replacedProof
                ? 'File bukti diperbarui, file lama dihapus, dan menunggu verifikasi HR.'
                : 'Bukti berhasil dikirim dan menunggu verifikasi HR.',
        ]);
    }

    public function assets(Request $request): JsonResponse
    {
        $emp = $request->user()->employee;
        if ($emp === null) {
            return response()->json(['assets' => []]);
        }

        $assets = EmployeeAsset::query()
            ->with([
                'branch:id,code,name',
                'handovers' => fn ($q) => $q->with(['fromEmployee:id,full_name', 'toEmployee:id,full_name', 'actor:id,name'])->limit(10),
            ])
            ->where('employee_id', $emp->id)
            ->orderByRaw("CASE status WHEN 'borrowed' THEN 0 ELSE 1 END")
            ->orderByDesc('assigned_date')
            ->get()
            ->map(fn (EmployeeAsset $a) => [
                'id' => $a->id,
                'asset_code' => $a->asset_code,
                'name' => $a->asset_name,
                'category' => $a->category,
                'serial_number' => $a->serial_number ?? null,
                'condition' => $a->condition,
                'status' => $a->status,
                'branch_name' => $a->branch?->name,
                'branch_code' => $a->branch?->code,
                'assigned_date' => $a->assigned_date?->toDateString(),
                'returned_date' => $a->returned_date?->toDateString(),
                'notes' => $a->notes,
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

        return response()->json(['assets' => $assets]);
    }

    public function reportAssetIssue(Request $request, EmployeeAsset $asset): JsonResponse
    {
        $user = $request->user();
        $emp = $user->employee;
        abort_unless($emp !== null && (int) $asset->employee_id === (int) $emp->id, 403);

        $data = $request->validate([
            'issue_type' => ['required', Rule::in(['damaged', 'lost', 'maintenance', 'other'])],
            'description' => ['required', 'string', 'min:5', 'max:500'],
        ], [
            'description.required' => 'Keterangan kendala wajib diisi.',
            'description.min' => 'Keterangan kendala minimal 5 karakter.',
        ]);

        $issueLabel = match ($data['issue_type']) {
            'damaged' => 'Kerusakan',
            'lost' => 'Kehilangan',
            'maintenance' => 'Butuh Servis',
            default => 'Kendala Lainnya',
        };

        AuditLogger::record('asset.issue_reported', $asset, null, [
            'asset_code' => $asset->asset_code,
            'asset_name' => $asset->asset_name,
            'issue_type' => $data['issue_type'],
        ], $data['description'], $user, $request);

        $recipientIds = User::query()
            ->where('is_active', true)
            ->where('id', '!=', (int) $user->id)
            ->where(function ($q) use ($emp): void {
                $q->whereHas('roles', fn ($r) => $r->whereIn('slug', ['super_admin', 'hr_admin']))
                    ->orWhere(function ($b) use ($emp): void {
                        $b->whereHas('roles', fn ($r) => $r->where('slug', 'branch_admin'))
                            ->whereHas('branchScopes', fn ($bs) => $bs->where('branches.id', $emp->branch_id));
                    });
            })
            ->pluck('id')
            ->unique()
            ->all();

        $title = "Laporan Aset ({$issueLabel}): {$asset->asset_name}";
        $body = "{$emp->full_name} melaporkan {$issueLabel} pada aset {$asset->asset_code}: {$data['description']}";
        foreach ($recipientIds as $uid) {
            AppNotifier::notifyUser(
                (int) $uid,
                'system',
                $title,
                $body,
                '/perusahaan?tab=aset',
                'EmployeeAsset',
                (int) $asset->id,
            );
        }

        return response()->json([
            'message' => 'Laporan kendala aset berhasil dikirim ke tim HR.',
        ]);
    }

    public function reprimands(Request $request): JsonResponse
    {
        $emp = $request->user()->employee;
        if ($emp === null) {
            return response()->json(['reprimands' => []]);
        }

        $items = EmployeeReprimand::query()
            ->with(['issuer:id,name', 'attachment:id,public_id,original_name,mime_type,size_bytes'])
            ->where('employee_id', $emp->id)
            ->orderByDesc('issued_date')
            ->orderByDesc('id')
            ->get()
            ->map(fn (EmployeeReprimand $r) => [
                'id' => $r->public_id,
                'type' => $r->type,
                'category' => $r->category,
                'description' => $r->description,
                'status' => $r->status,
                'issued_date' => $r->issued_date?->toDateString(),
                'valid_until' => $r->valid_until?->toDateString(),
                'acknowledged_at' => $r->acknowledged_at?->toISOString(),
                'issuer_name' => $r->issuer?->name ?? 'HR',
                'attachment' => $r->attachment ? [
                    'id' => $r->attachment->public_id,
                    'name' => $r->attachment->original_name,
                    'mime_type' => $r->attachment->mime_type,
                    'size_bytes' => (int) $r->attachment->size_bytes,
                ] : null,
            ])
            ->values();

        return response()->json(['reprimands' => $items]);
    }

    public function acknowledgeReprimand(Request $request, EmployeeReprimand $reprimand): JsonResponse
    {
        $user = $request->user();
        abort_unless($user->employee !== null && (int) $reprimand->employee_id === (int) $user->employee->id, 403);

        if ($reprimand->acknowledged_at === null) {
            $reprimand->update(['acknowledged_at' => now()]);
            AuditLogger::record('reprimand.acknowledged', $reprimand, null, ['employee_id' => $reprimand->employee_id], null, $user, $request);
        }

        return response()->json(['message' => 'Konfirmasi penerimaan surat berhasil dicatat.']);
    }

    public function directory(Request $request): JsonResponse
    {
        $user = $request->user();
        $companyId = (int) ($user->employee?->company_id ?? Company::query()->value('id') ?? 1);
        $allowedBranchIds = $user->accessibleBranchIds();
        $search = trim((string) $request->query('q', ''));
        $myEmpId = $user->employee?->id;

        $employees = Employee::query()
            ->with([
                'branch:id,code,name',
                'department:id,name',
                'jobPosition:id,name',
                'user:id,email,avatar_attachment_id',
                'user.avatar:id,public_id',
            ])
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
            ->when($search !== '', function ($q) use ($search): void {
                $like = '%'.addcslashes($search, '%_\\').'%';
                $q->where(function ($sub) use ($like): void {
                    $sub->where('full_name', 'ilike', $like)
                        ->orWhere('nip', 'ilike', $like)
                        ->orWhereHas('department', fn ($d) => $d->where('name', 'ilike', $like))
                        ->orWhereHas('jobPosition', fn ($j) => $j->where('name', 'ilike', $like));
                });
            })
            ->orderBy('full_name')
            ->limit(100)
            ->get()
            ->map(fn (Employee $e) => [
                'public_id' => $e->public_id,
                'full_name' => $e->full_name,
                'nip' => $e->nip,
                'job_position' => $e->jobPosition?->name,
                'department' => $e->department?->name,
                'branch_name' => $e->branch?->name,
                'branch_code' => $e->branch?->code,
                'work_mode' => $e->work_mode,
                'work_email' => $e->user?->email,
                'avatar_attachment_id' => $e->user?->avatar?->public_id,
                'is_self' => $myEmpId !== null && (int) $e->id === (int) $myEmpId,
            ])
            ->values();

        return response()->json(['employees' => $employees]);
    }

    public function showColleague(Request $request, Employee $employee): JsonResponse
    {
        $user = $request->user();
        $allowedBranchIds = $user->accessibleBranchIds();
        abort_unless($employee->is_active, 404);
        if ($allowedBranchIds !== null) {
            abort_unless(in_array((int) $employee->branch_id, $allowedBranchIds, true), 403);
        }

        $employee->loadMissing([
            'branch:id,code,name,timezone',
            'department:id,name',
            'jobPosition:id,name',
            'manager:id,public_id,full_name',
            'user:id,email,avatar_attachment_id',
            'user.avatar:id,public_id',
        ]);

        $tz = (string) ($employee->branch?->timezone ?? config('hris.default_timezone', 'Asia/Jakarta'));
        $nowTz = Carbon::now($tz);
        $today = $nowTz->toDateString();

        $isOnLeaveToday = LeaveRequest::query()
            ->where('employee_id', $employee->id)
            ->where('status', 'approved')
            ->whereDate('start_date', '<=', $today)
            ->whereDate('end_date', '>=', $today)
            ->exists();

        $todayStatus = null;
        if ($isOnLeaveToday) {
            $todayStatus = 'cuti';
        } else {
            $todayAtt = AttendanceRecord::query()
                ->where('employee_id', $employee->id)
                ->whereDate('work_date', $today)
                ->whereNotNull('clock_in_at')
                ->whereIn('status', ['present', 'late', 'wfa'])
                ->first(['status', 'work_mode']);
            if ($todayAtt !== null) {
                $todayStatus = ($todayAtt->status === 'wfa' || $todayAtt->work_mode === 'wfa') ? 'wfa' : 'hadir';
            }
        }

        $tenureLabel = null;
        if ($employee->join_date !== null) {
            $totalMonths = (int) floor($employee->join_date->diffInMonths($nowTz));
            if ($totalMonths >= 12) {
                $years = intdiv($totalMonths, 12);
                $remMonths = $totalMonths % 12;
                $tenureLabel = $remMonths > 0 ? "{$years} thn {$remMonths} bln" : "{$years} thn";
            } elseif ($totalMonths >= 1) {
                $tenureLabel = "{$totalMonths} bln";
            } else {
                $tenureLabel = 'Baru';
            }
        }

        $subordinates = Employee::query()
            ->where('manager_id', $employee->id)
            ->where('is_active', true)
            ->when($allowedBranchIds !== null, fn ($q) => $q->whereIn('branch_id', $allowedBranchIds))
            ->with(['jobPosition:id,name', 'department:id,name', 'user:id,avatar_attachment_id', 'user.avatar:id,public_id'])
            ->orderBy('full_name')
            ->limit(24)
            ->get()
            ->map(fn (Employee $sub) => [
                'public_id' => $sub->public_id,
                'full_name' => $sub->full_name,
                'nip' => $sub->nip,
                'job_position' => $sub->jobPosition?->name,
                'department' => $sub->department?->name,
                'work_mode' => $sub->work_mode,
                'avatar_attachment_id' => $sub->user?->avatar?->public_id,
            ])
            ->values();

        return response()->json([
            'employee' => [
                'public_id' => $employee->public_id,
                'full_name' => $employee->full_name,
                'nip' => $employee->nip,
                'job_position' => $employee->jobPosition?->name,
                'department' => $employee->department?->name,
                'branch_name' => $employee->branch?->name,
                'branch_code' => $employee->branch?->code,
                'work_mode' => $employee->work_mode,
                'work_email' => $employee->user?->email,
                'avatar_attachment_id' => $employee->user?->avatar?->public_id,
                'today_status' => $todayStatus,
                'tenure_label' => $tenureLabel,
                'manager_name' => $employee->manager?->full_name,
                'is_self' => $user->employee !== null && (int) $employee->id === (int) $user->employee->id,
                'subordinates' => $subordinates,
            ],
        ]);
    }

    private function applyTargetScope($query, bool $canManageCompany, ?Employee $employee): void
    {
        if ($canManageCompany) {
            return;
        }
        $query->where(function ($q) use ($employee): void {
            $q->where('target_scope', 'all');
            if ($employee !== null) {
                $q->orWhere(fn ($b) => $b->where('target_scope', 'branch')->where('target_branch_id', $employee->branch_id));
                if ($employee->department_id !== null) {
                    $q->orWhere(fn ($d) => $d->where('target_scope', 'department')->where('target_department_id', $employee->department_id));
                }
            }
        });
    }

    private function notifyHrOnboarding(EmployeeOnboardingItem $item, User $actor, string $title, string $body): void
    {
        $hrIds = User::query()
            ->where('is_active', true)
            ->where('id', '!=', (int) $actor->id)
            ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['super_admin', 'hr_admin']))
            ->pluck('id')
            ->all();

        foreach ($hrIds as $uid) {
            AppNotifier::notifyUser(
                (int) $uid,
                'onboarding',
                $title,
                $body,
                '/perusahaan?tab=onboarding',
                'EmployeeOnboardingItem',
                (int) $item->id,
            );
        }
    }
}
