<?php

namespace App\Http\Controllers\Hris;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\UserNotification;
use App\Services\AppNotifier;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class NotificationController extends Controller
{
    private const ALLOWED_TYPES = ['announcement', 'task', 'reprimand', 'onboarding', 'poll', 'approval', 'system'];

    public function index(Request $request): Response
    {
        $user = $request->user();
        $filter = (string) $request->query('filter', 'all');
        $type = (string) $request->query('type', 'all');

        $notifications = UserNotification::query()
            ->where('user_id', $user->id)
            ->when($filter === 'unread', fn ($q) => $q->whereNull('read_at'))
            ->when(in_array($type, self::ALLOWED_TYPES, true), fn ($q) => $q->where('type', $type))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (UserNotification $n) => [
                'public_id' => $n->public_id,
                'type' => $n->type,
                'title' => $n->title,
                'body' => $n->body,
                'link_url' => AppNotifier::safeInternalUrl($n->link_url),
                'read_at' => $n->read_at?->toISOString(),
                'created_at' => $n->created_at?->toISOString(),
            ]);

        return Inertia::render('notifikasi/index', [
            'notifications' => $notifications,
            'filter' => $filter,
            'typeFilter' => in_array($type, self::ALLOWED_TYPES, true) ? $type : 'all',
            'unreadCount' => UserNotification::query()->where('user_id', $user->id)->whereNull('read_at')->count(),
            'readCount' => UserNotification::query()->where('user_id', $user->id)->whereNotNull('read_at')->count(),
        ]);
    }

    public function markRead(Request $request, UserNotification $notification): RedirectResponse
    {
        abort_unless((int) $notification->user_id === (int) $request->user()->id, 403);

        if ($notification->read_at === null) {
            $notification->update(['read_at' => now()]);
        }

        // Two-way sync with announcement_reads when notification links to an existing announcement
        if (
            $notification->entity_type === 'Announcement'
            && $notification->entity_id !== null
            && Announcement::query()->whereKey((int) $notification->entity_id)->exists()
        ) {
            DB::table('announcement_reads')->upsert(
                [[
                    'announcement_id' => (int) $notification->entity_id,
                    'user_id' => (int) $request->user()->id,
                    'read_at' => now(),
                ]],
                ['announcement_id', 'user_id'],
                ['read_at'],
            );
        }

        if ($request->boolean('stay')) {
            return back();
        }

        $safeUrl = AppNotifier::safeInternalUrl($notification->link_url);
        if ($safeUrl !== null) {
            return redirect($safeUrl);
        }

        return back();
    }

    public function markUnread(Request $request, UserNotification $notification): RedirectResponse
    {
        abort_unless((int) $notification->user_id === (int) $request->user()->id, 403);

        $notification->update(['read_at' => null]);

        if ($notification->entity_type === 'Announcement' && $notification->entity_id !== null) {
            DB::table('announcement_reads')
                ->where('announcement_id', (int) $notification->entity_id)
                ->where('user_id', (int) $request->user()->id)
                ->delete();
        }

        return back();
    }

    public function markAllRead(Request $request): RedirectResponse
    {
        $userId = (int) $request->user()->id;

        $announcementIds = UserNotification::query()
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->where('entity_type', 'Announcement')
            ->whereNotNull('entity_id')
            ->pluck('entity_id')
            ->unique()
            ->all();

        UserNotification::query()
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        if ($announcementIds !== []) {
            $existingIds = Announcement::query()->whereIn('id', $announcementIds)->pluck('id')->all();
            if ($existingIds !== []) {
                $now = now();
                $rows = array_map(fn ($aid) => [
                    'announcement_id' => (int) $aid,
                    'user_id' => $userId,
                    'read_at' => $now,
                ], $existingIds);
                DB::table('announcement_reads')->upsert($rows, ['announcement_id', 'user_id'], ['read_at']);
            }
        }

        return back()->with('success', 'Semua notifikasi ditandai telah dibaca.');
    }

    public function clearRead(Request $request): RedirectResponse
    {
        $deleted = UserNotification::query()
            ->where('user_id', $request->user()->id)
            ->whereNotNull('read_at')
            ->delete();

        return back()->with('success', $deleted > 0 ? "{$deleted} notifikasi yang sudah dibaca dibersihkan." : 'Tidak ada notifikasi yang sudah dibaca.');
    }
}
