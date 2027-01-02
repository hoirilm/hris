<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\ProfileDeleteRequest;
use App\Http\Requests\Settings\ProfileUpdateRequest;
use App\Models\Attachment;
use App\Models\Employee;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class ProfileController extends Controller
{
    /**
     * Show the user's profile settings page.
     */
    public function edit(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();
        // Query directly instead of loadMissing(), because HandleInertiaRequests
        // preloads a slim subset of columns on $user->employee.
        $emp = Employee::query()
            ->with([
                'branch:id,code,name',
                'department:id,name',
                'jobPosition:id,name,level_name',
            ])
            ->where('user_id', $user->id)
            ->first([
                'id',
                'public_id',
                'user_id',
                'nip',
                'full_name',
                'work_email',
                'branch_id',
                'department_id',
                'job_position_id',
                'work_mode',
            ]);

        return Inertia::render('settings/profile', [
            'mustVerifyEmail' => $user instanceof MustVerifyEmail,
            'status' => $request->session()->get('status'),
            'canEditEmail' => $user->hasRole('super_admin'),
            'employeeSummary' => $emp !== null ? [
                'public_id' => $emp->public_id,
                'nip' => $emp->nip,
                'full_name' => $emp->full_name,
                'work_email' => $emp->work_email,
                'work_mode' => $emp->work_mode,
                'branch' => $emp->branch ? ['code' => $emp->branch->code, 'name' => $emp->branch->name] : null,
                'department' => $emp->department?->name,
                'job_position' => $emp->jobPosition?->name,
                'job_position_level' => $emp->jobPosition?->level_name,
            ] : null,
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();
        $old = $user->only(['name', 'email']);

        $user->fill($request->validated());

        $emailChanged = $user->isDirty('email');
        if ($emailChanged) {
            $user->email_verified_at = null;
        }

        if ($user->isDirty(['name', 'email'])) {
            $user->save();
            AuditLogger::record(
                'user.profile_updated',
                $user,
                $old,
                $user->only(['name', 'email']),
                null,
                $user,
                $request,
            );
        }

        return to_route('profile.edit')->with(
            'success',
            $emailChanged
                ? 'Profil diperbarui. Silakan verifikasi alamat email baru Anda.'
                : 'Profil berhasil diperbarui.',
        );
    }

    /**
     * Upload or replace the authenticated user's profile picture.
     */
    public function updateAvatar(Request $request, AttendanceService $attendanceService): RedirectResponse
    {
        $request->validate([
            'avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ], [
            'avatar.required' => 'Pilih file foto terlebih dahulu.',
            'avatar.image' => 'File harus berupa gambar yang valid.',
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

        AuditLogger::record('user.avatar_updated', $user, null, [
            'attachment_id' => $attachment->public_id,
            'mime' => $attachment->mime_type,
        ], null, $user, $request);

        return to_route('profile.edit')->with('success', 'Foto profil berhasil diperbarui.');
    }

    /**
     * Remove the authenticated user's profile picture.
     */
    public function destroyAvatar(Request $request): RedirectResponse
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
            AuditLogger::record('user.avatar_removed', $user, null, null, null, $user, $request);
        }

        return to_route('profile.edit')->with('success', 'Foto profil berhasil dihapus.');
    }

    /**
     * Delete the user's profile.
     */
    public function destroy(ProfileDeleteRequest $request): RedirectResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($user->employee()->where('is_active', true)->exists()) {
            return back()->withErrors([
                'password' => 'Akun yang terhubung dengan karyawan aktif tidak dapat dihapus sendiri. Hubungi HR/Admin untuk proses offboarding.',
            ]);
        }

        if ($user->hasRole('super_admin')) {
            $otherSuperAdmins = User::query()
                ->where('is_active', true)
                ->where('id', '!=', $user->id)
                ->whereHas('roles', fn ($q) => $q->where('slug', 'super_admin'))
                ->exists();

            if (! $otherSuperAdmins) {
                return back()->withErrors([
                    'password' => 'Super Admin terakhir tidak dapat menghapus akunnya sendiri.',
                ]);
            }
        }

        $hasAuditHistory = DB::table('audit_logs')->where('actor_id', $user->id)->exists();
        if ($hasAuditHistory) {
            return back()->withErrors([
                'password' => 'Akun yang memiliki riwayat audit tidak dapat dihapus permanen. Hubungi HR/Admin untuk penonaktifan akun.',
            ]);
        }

        $oldSnapshot = $user->only(['id', 'name', 'email']);
        $oldAvatar = $user->avatar_attachment_id !== null
            ? Attachment::query()->find($user->avatar_attachment_id)
            : null;

        // Delete before ending guard session so AppServiceProvider's Logout audit listener
        // does not attach actor_id to an immutable audit_logs row during deletion.
        $user->delete();

        Auth::forgetGuards();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        AuditLogger::record('user.deleted', null, $oldSnapshot, null, 'Self-deleted unlinked account', null, $request);

        if ($oldAvatar !== null) {
            Storage::disk($oldAvatar->disk)->delete($oldAvatar->storage_path);
            $oldAvatar->delete();
        }

        return redirect('/');
    }
}
