<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Middleware\EnsureActiveApiUser;
use App\Models\Attachment;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use App\Services\SensitiveData;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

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

        $token = $user->createToken(
            $data['device_name'],
            ['ess'],
            now()->addDays(EnsureActiveApiUser::TOKEN_TTL_DAYS),
        );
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
        $token = $user->currentAccessToken();

        return response()->json([
            'user' => $this->serializeUser($user),
            'token_expires_at' => $token instanceof PersonalAccessToken && $token->expires_at instanceof CarbonInterface
                ? $token->expires_at->toISOString()
                : null,
        ]);
    }

    public function refresh(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $currentToken = $user->currentAccessToken();
        $deviceName = ($currentToken instanceof PersonalAccessToken && is_string($currentToken->name) && trim($currentToken->name) !== '')
            ? $currentToken->name
            : 'KaryaHR Mobile';

        $newToken = DB::transaction(function () use ($user, $currentToken, $deviceName) {
            if ($currentToken instanceof PersonalAccessToken) {
                $currentToken->delete();
            }

            $created = $user->createToken(
                $deviceName,
                ['ess'],
                now()->addDays(EnsureActiveApiUser::TOKEN_TTL_DAYS),
            );
            $user->forceFill(['last_login_at' => now()])->saveQuietly();

            return $created;
        });

        AuditLogger::record('api.token_refreshed', $user, null, [
            'device_name' => $deviceName,
        ], actor: $user, request: $request);

        return response()->json([
            'token' => $newToken->plainTextToken,
            'token_type' => 'Bearer',
            'expires_at' => $newToken->accessToken->expires_at?->toISOString(),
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

    public function updateAvatar(Request $request, AttendanceService $attendanceService): JsonResponse
    {
        $request->validate([
            'avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ], [
            'avatar.required' => 'Pilih foto profil terlebih dahulu.',
            'avatar.image' => 'File harus berupa gambar.',
            'avatar.mimes' => 'Format foto harus JPG, PNG, atau WEBP.',
            'avatar.max' => 'Ukuran foto maksimal 2 MB.',
        ]);

        /** @var User $user */
        $user = $request->user();
        $oldAvatar = $user->avatar_attachment_id !== null
            ? Attachment::query()->find($user->avatar_attachment_id)
            : null;

        $attachment = $attendanceService->storePrivateAttachment(
            $request->file('avatar'),
            'avatars/'.$user->id,
            'avatar',
            $user,
        );

        $user->update(['avatar_attachment_id' => $attachment->id]);
        $user->unsetRelation('avatar');

        if ($oldAvatar !== null) {
            Storage::disk($oldAvatar->disk)->delete($oldAvatar->storage_path);
            $oldAvatar->delete();
        }

        AuditLogger::record('api.avatar_updated', $user, null, [
            'attachment_id' => $attachment->public_id,
        ], actor: $user, request: $request);

        return response()->json([
            'message' => 'Foto profil berhasil diperbarui.',
            'user' => $this->serializeUser($user->refresh()),
        ]);
    }

    public function removeAvatar(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();
        $oldAvatar = $user->avatar_attachment_id !== null
            ? Attachment::query()->find($user->avatar_attachment_id)
            : null;

        if ($oldAvatar !== null) {
            $user->update(['avatar_attachment_id' => null]);
            $user->unsetRelation('avatar');
            Storage::disk($oldAvatar->disk)->delete($oldAvatar->storage_path);
            $oldAvatar->delete();
            AuditLogger::record('api.avatar_removed', $user, null, null, actor: $user, request: $request);
        }

        return response()->json([
            'message' => 'Foto profil berhasil dihapus.',
            'user' => $this->serializeUser($user->refresh()),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeUser(User $user): array
    {
        $user->loadMissing([
            'avatar:id,public_id',
            'roles:id,slug,name',
            'employee.branch:id,code,name,timezone,latitude,longitude,geofence_radius_m,require_selfie_wfo,require_selfie_wfa',
            'employee.department:id,name',
            'employee.jobPosition:id,name',
            'employee.manager:id,full_name',
            'employee.workSchedule:id,name,start_time,end_time',
        ]);
        $emp = $user->employee;

        $tenureLabel = null;
        if ($emp?->join_date !== null) {
            $tz = (string) ($emp->branch?->timezone ?? config('hris.default_timezone', 'Asia/Jakarta'));
            $totalMonths = (int) floor($emp->join_date->diffInMonths(Carbon::now($tz)));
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

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'avatar_attachment_id' => $user->avatar?->public_id,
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
                'employment_status' => $emp->employment_status,
                'join_date' => $emp->join_date?->toDateString(),
                'contract_end_date' => $emp->contract_end_date?->toDateString(),
                'tenure_label' => $tenureLabel,
                'work_email' => $emp->work_email ?? $user->email,
                'manager_name' => $emp->manager?->full_name,
                'phone' => $emp->phone,
                'address' => $emp->address,
                'ptkp_status' => $emp->ptkp_status,
                'tax_method' => $emp->tax_method,
                'nik_masked' => SensitiveData::mask($emp->nik_encrypted, 4, 4),
                'npwp_masked' => SensitiveData::mask($emp->npwp_encrypted, 4, 4),
                'bank_name' => $emp->bank_name,
                'bank_branch' => $emp->bank_branch,
                'bank_account_masked' => SensitiveData::mask($emp->bank_account_encrypted, 0, 4),
                'bpjs_kes_active' => (bool) $emp->bpjs_kes_active,
                'bpjs_kes_faskes' => $emp->bpjs_kes_faskes,
                'bpjs_tk_active' => (bool) $emp->bpjs_tk_active,
                'department' => $emp->department?->name,
                'job_position' => $emp->jobPosition?->name,
                'work_schedule' => $emp->workSchedule !== null ? [
                    'name' => $emp->workSchedule->name,
                    'start_time' => substr((string) $emp->workSchedule->start_time, 0, 5),
                    'end_time' => substr((string) $emp->workSchedule->end_time, 0, 5),
                ] : null,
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
