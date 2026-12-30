<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\ProfileDeleteRequest;
use App\Http\Requests\Settings\ProfileUpdateRequest;
use App\Models\Attachment;
use App\Models\User;
use App\Services\AttendanceService;
use App\Services\AuditLogger;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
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
        return Inertia::render('settings/profile', [
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'status' => $request->session()->get('status'),
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $request->user()->fill($request->validated());

        if ($request->user()->isDirty('email')) {
            $request->user()->email_verified_at = null;
        }

        $request->user()->save();

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Profile updated.')]);

        return to_route('profile.edit');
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

        $oldAvatar = $user->avatar_attachment_id !== null
            ? Attachment::query()->find($user->avatar_attachment_id)
            : null;

        Auth::logout();

        $user->delete();

        if ($oldAvatar !== null) {
            Storage::disk($oldAvatar->disk)->delete($oldAvatar->storage_path);
            $oldAvatar->delete();
        }

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/');
    }
}
