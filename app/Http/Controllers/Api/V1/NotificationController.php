<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\UserNotification;
use App\Services\AppNotifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class NotificationController extends Controller
{
    private const ALLOWED_TYPES = ['announcement', 'task', 'reprimand', 'onboarding', 'poll', 'approval', 'system'];

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $filter = (string) $request->query('filter', 'all');
        $type = (string) $request->query('type', 'all');

        $paginator = UserNotification::query()
            ->where('user_id', $user->id)
            ->when($filter === 'unread', fn ($q) => $q->whereNull('read_at'))
            ->when(in_array($type, self::ALLOWED_TYPES, true), fn ($q) => $q->where('type', $type))
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(20);

        return response()->json([
            'unread_count' => UserNotification::query()->where('user_id', $user->id)->whereNull('read_at')->count(),
            'data' => $paginator->getCollection()->map(fn (UserNotification $n) => [
                'id' => $n->public_id,
                'type' => $n->type,
                'title' => $n->title,
                'body' => $n->body,
                'link_url' => AppNotifier::safeInternalUrl($n->link_url),
                'read_at' => $n->read_at?->toISOString(),
                'created_at' => $n->created_at?->toISOString(),
            ])->values(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function markRead(Request $request, UserNotification $notification): JsonResponse
    {
        abort_unless((int) $notification->user_id === (int) $request->user()->id, 403);

        if ($notification->read_at === null) {
            $notification->update(['read_at' => now()]);
        }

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

        return response()->json(['message' => 'Notifikasi ditandai dibaca.']);
    }

    public function markUnread(Request $request, UserNotification $notification): JsonResponse
    {
        abort_unless((int) $notification->user_id === (int) $request->user()->id, 403);

        $notification->update(['read_at' => null]);

        if ($notification->entity_type === 'Announcement' && $notification->entity_id !== null) {
            DB::table('announcement_reads')
                ->where('announcement_id', (int) $notification->entity_id)
                ->where('user_id', (int) $request->user()->id)
                ->delete();
        }

        return response()->json(['message' => 'Notifikasi ditandai belum dibaca.']);
    }

    public function markAllRead(Request $request): JsonResponse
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

        $updated = UserNotification::query()
            ->where('user_id', $userId)
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        if ($announcementIds !== []) {
            $existingIds = Announcement::query()->whereIn('id', $announcementIds)->pluck('id')->all();
            if ($existingIds !== []) {
                $now = now();
                DB::table('announcement_reads')->upsert(
                    array_map(fn ($aid) => ['announcement_id' => (int) $aid, 'user_id' => $userId, 'read_at' => $now], $existingIds),
                    ['announcement_id', 'user_id'],
                    ['read_at'],
                );
            }
        }

        return response()->json([
            'message' => 'Semua notifikasi ditandai dibaca.',
            'updated' => $updated,
        ]);
    }

    public function clearRead(Request $request): JsonResponse
    {
        $deleted = UserNotification::query()
            ->where('user_id', $request->user()->id)
            ->whereNotNull('read_at')
            ->delete();

        return response()->json([
            'message' => $deleted > 0 ? "{$deleted} notifikasi yang sudah dibaca dibersihkan." : 'Tidak ada notifikasi yang sudah dibaca.',
            'deleted' => $deleted,
        ]);
    }
}
