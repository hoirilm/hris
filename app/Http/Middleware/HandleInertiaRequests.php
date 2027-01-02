<?php

namespace App\Http\Middleware;

use App\Models\Company;
use App\Models\UserNotification;
use App\Services\ActionCounterService;
use App\Services\AppNotifier;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    public function __construct(
        private readonly ActionCounterService $actionCounters,
    ) {}

    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $user?->loadMissing(['avatar:id,public_id', 'roles:id,slug,name', 'branchScopes:id,code,name', 'employee:id,public_id,user_id,branch_id,full_name,nip']);

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'companyName' => Company::query()->value('name') ?? config('app.name'),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'avatar' => $user->avatarUrl(),
                    'email_verified_at' => $user->email_verified_at?->toISOString(),
                    'two_factor_enabled' => $user->hasEnabledTwoFactorAuthentication(),
                    'needs_2fa_warning' => $user->hasRole(['super_admin', 'hr_admin', 'payroll_finance']) && ! $user->hasEnabledTwoFactorAuthentication(),
                    'roles' => $user->roles->map(fn ($r) => ['slug' => $r->slug, 'name' => $r->name])->values()->all(),
                    'branch_scopes' => $user->branchScopes->map(fn ($b) => ['id' => $b->id, 'code' => $b->code, 'name' => $b->name])->values()->all(),
                    'employee_public_id' => $user->employee?->public_id,
                    'permissions' => [
                        'manage_employees' => $user->canManageEmployees(),
                        'view_compensation' => $user->canViewCompensation(),
                        'manage_settings' => $user->canManageSettings(),
                        'view_audit_logs' => $user->canViewAuditLogs(),
                        'all_branches' => $user->canAccessAllBranches(),
                        'manage_attendance' => $user->canManageAttendance(),
                        'approve_team' => $user->canApproveTeam(),
                        'manage_holidays' => $user->canManageHolidays(),
                        'manage_reimbursements' => $user->canManageReimbursements(),
                    ],
                ] : null,
            ],
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'warning' => fn () => $request->session()->get('warning'),
                'error' => fn () => $request->session()->get('error'),
            ],
            'navBadges' => fn () => $user ? $this->actionCounters->forUser($user) : [
                'kehadiran' => 0,
                'reimbursement' => 0,
                'payroll' => 0,
            ],
            'bellNotifications' => fn () => $user ? [
                'unread_count' => UserNotification::query()->where('user_id', $user->id)->whereNull('read_at')->count(),
                'items' => UserNotification::query()
                    ->where('user_id', $user->id)
                    ->orderByDesc('created_at')
                    ->orderByDesc('id')
                    ->limit(5)
                    ->get(['public_id', 'type', 'title', 'body', 'link_url', 'read_at', 'created_at'])
                    ->map(fn (UserNotification $n) => [
                        'public_id' => $n->public_id,
                        'type' => $n->type,
                        'title' => $n->title,
                        'body' => $n->body,
                        'link_url' => AppNotifier::safeInternalUrl($n->link_url),
                        'read_at' => $n->read_at?->toISOString(),
                        'created_at' => $n->created_at?->toISOString(),
                    ])
                    ->values()
                    ->all(),
            ] : ['unread_count' => 0, 'items' => []],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
