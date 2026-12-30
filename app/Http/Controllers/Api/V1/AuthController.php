<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['required', 'string', 'max:100'],
        ]);

        /** @var User|null $user */
        $user = User::query()->where('email', mb_strtolower(trim($data['email'])))->first();

        if ($user === null || ! Hash::check($data['password'], $user->password)) {
            AuditLogger::record('api.login_failed', $user, null, ['email' => $data['email']], actor: $user, request: $request);
            throw ValidationException::withMessages([
                'email' => ['Email atau kata sandi tidak sesuai.'],
            ]);
        }

        if (! $user->is_active) {
            return response()->json([
                'message' => 'Akun Anda sedang dinonaktifkan. Hubungi HR atau Admin.',
            ], 403);
        }

        $token = $user->createToken($data['device_name'], ['ess'], now()->addDays(30));
        $user->forceFill(['last_login_at' => now()])->saveQuietly();

        AuditLogger::record('api.login', $user, null, [
            'email' => $user->email,
            'device_name' => $data['device_name'],
        ], actor: $user, request: $request);

        return response()->json([
            'token' => $token->plainTextToken,
            'token_type' => 'Bearer',
            'expires_at' => $token->accessToken->expires_at?->toISOString(),
            'user' => $this->serializeUser($user),
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        return response()->json([
            'user' => $this->serializeUser($user),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $token = $user->currentAccessToken();
        if ($token !== null && method_exists($token, 'delete')) {
            $token->delete();
        }

        AuditLogger::record('api.logout', $user, null, null, actor: $user, request: $request);

        return response()->json(['message' => 'Berhasil logout.']);
    }

    public function logoutAll(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $count = $user->tokens()->delete();

        AuditLogger::record('api.tokens_revoked', $user, null, ['revoked_count' => $count], actor: $user, request: $request);

        return response()->json([
            'message' => 'Semua sesi perangkat telah diakhiri.',
            'revoked_count' => $count,
        ]);
    }

    public function updatePassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
            'revoke_other_sessions' => ['nullable', 'boolean'],
        ], [
            'password.min' => 'Kata sandi baru minimal 8 karakter.',
            'password.confirmed' => 'Konfirmasi kata sandi baru tidak cocok.',
        ]);

        /** @var User $user */
        $user = $request->user();

        if (! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Kata sandi saat ini tidak sesuai.'],
            ]);
        }

        $user->update(['password' => $data['password']]);

        $revoked = 0;
        if ((bool) ($data['revoke_other_sessions'] ?? true)) {
            $currentToken = $user->currentAccessToken();
            $currentId = $currentToken !== null && property_exists($currentToken, 'id') ? $currentToken->id : null;
            $query = $user->tokens();
            if ($currentId !== null) {
                $query->where('id', '!=', $currentId);
            }
            $revoked = $query->delete();
        }

        AuditLogger::record('api.password_updated', $user, null, [
            'revoked_other_tokens' => $revoked,
        ], actor: $user, request: $request);

        return response()->json([
            'message' => $revoked > 0
                ? "Kata sandi berhasil diperbarui. {$revoked} sesi perangkat lain diakhiri."
                : 'Kata sandi berhasil diperbarui.',
            'revoked_other_tokens' => $revoked,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeUser(User $user): array
    {
        $user->loadMissing(['roles:id,slug,name', 'employee.branch:id,code,name,timezone,latitude,longitude,geofence_radius_m,require_selfie_wfo,require_selfie_wfa', 'employee.department:id,name', 'employee.jobPosition:id,name']);
        $emp = $user->employee;

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'roles' => $user->roles->map(fn ($r) => ['slug' => $r->slug, 'name' => $r->name])->values()->all(),
            'permissions' => [
                'approve_team' => $user->canApproveTeam(),
                'manage_attendance' => $user->canManageAttendance(),
                'manage_reimbursements' => $user->canManageReimbursements(),
                'view_compensation' => $user->canViewCompensation(),
            ],
            'employee' => $emp !== null ? [
                'public_id' => $emp->public_id,
                'nip' => $emp->nip,
                'full_name' => $emp->full_name,
                'work_mode' => $emp->work_mode,
                'department' => $emp->department?->name,
                'job_position' => $emp->jobPosition?->name,
                'branch' => $emp->branch !== null ? [
                    'id' => $emp->branch->id,
                    'code' => $emp->branch->code,
                    'name' => $emp->branch->name,
                    'timezone' => $emp->branch->timezone,
                    'latitude' => $emp->branch->latitude,
                    'longitude' => $emp->branch->longitude,
                    'geofence_radius_m' => $emp->branch->geofence_radius_m,
                    'require_selfie_wfo' => $emp->branch->require_selfie_wfo,
                    'require_selfie_wfa' => $emp->branch->require_selfie_wfa,
                ] : null,
            ] : null,
        ];
    }
}
