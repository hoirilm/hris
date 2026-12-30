<?php

namespace Tests\Feature;

use App\Models\Attachment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class UserAvatarTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_upload_replace_view_and_remove_avatar(): void
    {
        Storage::fake('private');
        $user = User::factory()->create(['email_verified_at' => now()]);
        $otherUser = User::factory()->create(['email_verified_at' => now()]);

        // Upload first avatar
        $this->actingAs($user)->post('/settings/profile/avatar', [
            'avatar' => UploadedFile::fake()->image('me.png', 200, 200),
        ])->assertRedirect(route('profile.edit'));

        $user->refresh();
        $this->assertNotNull($user->avatar_attachment_id);
        $firstAttachment = Attachment::query()->findOrFail($user->avatar_attachment_id);
        $this->assertSame('image/png', $firstAttachment->mime_type);
        Storage::disk('private')->assertExists($firstAttachment->storage_path);

        // Shared Inertia auth.user.avatar points to private attachment inline endpoint
        $this->actingAs($user)->get(route('profile.edit'))->assertOk()->assertInertia(
            fn (Assert $page) => $page->where(
                'auth.user.avatar',
                fn ($url) => is_string($url)
                    && str_contains($url, "/lampiran/{$firstAttachment->public_id}")
                    && str_contains($url, 'inline=1')
            )
        );

        // Owner can view inline; unrelated user gets 403
        $this->actingAs($user)
            ->get(route('lampiran.show', ['attachment' => $firstAttachment->public_id, 'inline' => 1]))
            ->assertOk()
            ->assertHeader('X-Content-Type-Options', 'nosniff');

        $this->actingAs($otherUser)
            ->get(route('lampiran.show', ['attachment' => $firstAttachment->public_id, 'inline' => 1]))
            ->assertForbidden();

        // Replace avatar -> old attachment & file deleted
        $this->actingAs($user)->post('/settings/profile/avatar', [
            'avatar' => UploadedFile::fake()->image('me2.jpg', 300, 300),
        ])->assertRedirect(route('profile.edit'));

        $user->refresh();
        $secondAttachment = Attachment::query()->findOrFail($user->avatar_attachment_id);
        $this->assertNotSame($firstAttachment->id, $secondAttachment->id);
        $this->assertNull(Attachment::query()->find($firstAttachment->id));
        Storage::disk('private')->assertMissing($firstAttachment->storage_path);
        Storage::disk('private')->assertExists($secondAttachment->storage_path);

        // Remove avatar -> file & attachment deleted, column cleared
        $this->actingAs($user)->delete('/settings/profile/avatar')->assertRedirect(route('profile.edit'));
        $user->refresh();
        $this->assertNull($user->avatar_attachment_id);
        $this->assertNull(Attachment::query()->find($secondAttachment->id));
        Storage::disk('private')->assertMissing($secondAttachment->storage_path);
    }

    public function test_avatar_upload_rejects_non_image_files(): void
    {
        Storage::fake('private');
        $user = User::factory()->create(['email_verified_at' => now()]);

        $this->actingAs($user)->post('/settings/profile/avatar', [
            'avatar' => UploadedFile::fake()->create('script.pdf', 100, 'application/pdf'),
        ])->assertSessionHasErrors('avatar');

        $this->assertNull($user->fresh()->avatar_attachment_id);
    }
}
