<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\PasswordUpdateRequest;
use App\Http\Requests\Settings\TwoFactorAuthenticationRequest;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rules\Password;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Fortify\Features;

class SecurityController extends Controller
{
    /**
     * Show the user's security settings page.
     */
    public function edit(TwoFactorAuthenticationRequest $request): Response
    {
        $props = [
            'canManageTwoFactor' => Features::canManageTwoFactorAuthentication(),
            'canManagePasskeys' => Features::canManagePasskeys(),
            'passkeys' => Features::canManagePasskeys()
                ? $request->user()
                    ->passkeys()
                    ->select(['id', 'name', 'credential', 'created_at', 'last_used_at'])
                    ->latest()
                    ->get()
                    ->map(fn ($passkey) => [
                        'id' => $passkey->id,
                        'name' => $passkey->name,
                        'authenticator' => $passkey->authenticator,
                        'created_at_diff' => $passkey->created_at->diffForHumans(),
                        'last_used_at_diff' => $passkey->last_used_at?->diffForHumans(),
                    ])
                    ->values()
                    ->all()
                : [],
            'sessions' => $this->activeSessions($request),
            'passwordRules' => Password::defaults()->toPasswordRulesString(),
        ];

        if (Features::canManageTwoFactorAuthentication()) {
            $request->ensureStateIsValid();

            $props['twoFactorEnabled'] = $request->user()->hasEnabledTwoFactorAuthentication();
            $props['requiresConfirmation'] = Features::optionEnabled(Features::twoFactorAuthentication(), 'confirm');
        }

        return Inertia::render('settings/security', $props);
    }

    /**
     * Update the user's password.
     */
    public function update(PasswordUpdateRequest $request): RedirectResponse
    {
        $request->user()->update([
            'password' => $request->password,
        ]);

        AuditLogger::record('auth.password_updated', $request->user(), null, null, null, $request->user());
        Inertia::flash('toast', ['type' => 'success', 'message' => __('Password updated.')]);

        return back();
    }

    public function revokeOtherSessions(Request $request): RedirectResponse
    {
        $request->validate([
            'password' => ['required', 'current_password'],
        ]);

        $user = $request->user();
        Auth::logoutOtherDevices((string) $request->input('password'));

        $deleted = 0;
        if (config('session.driver') === 'database') {
            $deleted = DB::table((string) config('session.table', 'sessions'))
                ->where('user_id', $user->id)
                ->where('id', '!=', $request->session()->getId())
                ->delete();
        }

        AuditLogger::record('auth.sessions_revoked', $user, null, ['revoked_count' => $deleted], null, $user);

        return back()->with('success', "Berhasil keluar dari {$deleted} sesi perangkat lain.");
    }

    public function revokeSession(Request $request, string $sessionId): RedirectResponse
    {
        $user = $request->user();
        if (config('session.driver') !== 'database') {
            return back()->with('error', 'Manajemen sesi per-perangkat memerlukan driver session database.');
        }

        if ($sessionId === $request->session()->getId()) {
            return back()->with('error', 'Gunakan tombol keluar untuk mengakhiri sesi perangkat ini.');
        }

        $deleted = DB::table((string) config('session.table', 'sessions'))
            ->where('id', $sessionId)
            ->where('user_id', $user->id)
            ->delete();

        if ($deleted > 0) {
            AuditLogger::record('auth.session_revoked', $user, null, ['session_prefix' => substr($sessionId, 0, 8)], null, $user);
        }

        return back()->with('success', 'Sesi perangkat berhasil diakhiri.');
    }

    /**
     * @return list<array{id: string, ip_address: string|null, device: string, is_current: bool, last_active: string}>
     */
    private function activeSessions(Request $request): array
    {
        if (config('session.driver') !== 'database') {
            return [];
        }

        $currentId = $request->session()->getId();

        return DB::table((string) config('session.table', 'sessions'))
            ->where('user_id', $request->user()->id)
            ->orderByDesc('last_activity')
            ->limit(20)
            ->get()
            ->map(fn ($row) => [
                'id' => (string) $row->id,
                'ip_address' => $row->ip_address ? (string) $row->ip_address : null,
                'device' => $this->parseDevice((string) ($row->user_agent ?? '')),
                'is_current' => (string) $row->id === $currentId,
                'last_active' => Carbon::createFromTimestamp((int) $row->last_activity)->diffForHumans(),
            ])
            ->values()
            ->all();
    }

    private function parseDevice(string $ua): string
    {
        $os = match (true) {
            str_contains($ua, 'Mac OS') => 'macOS',
            str_contains($ua, 'Windows') => 'Windows',
            str_contains($ua, 'iPhone') || str_contains($ua, 'iPad') => 'iOS',
            str_contains($ua, 'Android') => 'Android',
            str_contains($ua, 'Linux') => 'Linux',
            default => 'Perangkat',
        };

        $browser = match (true) {
            str_contains($ua, 'Edg/') => 'Edge',
            str_contains($ua, 'Chrome/') => 'Chrome',
            str_contains($ua, 'Safari/') => 'Safari',
            str_contains($ua, 'Firefox/') => 'Firefox',
            default => 'Browser',
        };

        return "{$browser} · {$os}";
    }
}
