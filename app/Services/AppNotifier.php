<?php

namespace App\Services;

use App\Models\Employee;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Support\Str;

class AppNotifier
{
    public static function notifyUser(
        int $userId,
        string $type,
        string $title,
        ?string $body = null,
        ?string $linkUrl = null,
    ): void {
        UserNotification::query()->create([
            'public_id' => (string) Str::uuid(),
            'user_id' => $userId,
            'type' => $type,
            'title' => mb_substr($title, 0, 180),
            'body' => $body !== null ? mb_substr($body, 0, 500) : null,
            'link_url' => $linkUrl,
        ]);
    }

    /**
     * Notify active users matching an optional branch/department target scope.
     */
    public static function notifyScope(
        string $targetScope,
        ?int $branchId,
        ?int $departmentId,
        string $type,
        string $title,
        ?string $body = null,
        ?string $linkUrl = null,
        ?int $excludeUserId = null,
    ): void {
        $userIds = User::query()
            ->where('is_active', true)
            ->when($excludeUserId !== null, fn ($q) => $q->where('id', '!=', $excludeUserId))
            ->when($targetScope === 'branch' && $branchId !== null, function ($q) use ($branchId): void {
                $q->whereHas('employee', fn ($e) => $e->where('is_active', true)->where('branch_id', $branchId));
            })
            ->when($targetScope === 'department' && $departmentId !== null, function ($q) use ($departmentId): void {
                $q->whereHas('employee', fn ($e) => $e->where('is_active', true)->where('department_id', $departmentId));
            })
            ->pluck('id')
            ->all();

        $now = now();
        $rows = [];
        foreach ($userIds as $uid) {
            $rows[] = [
                'public_id' => (string) Str::uuid(),
                'user_id' => (int) $uid,
                'type' => $type,
                'title' => mb_substr($title, 0, 180),
                'body' => $body !== null ? mb_substr($body, 0, 500) : null,
                'link_url' => $linkUrl,
                'created_at' => $now,
            ];
        }

        if ($rows !== []) {
            UserNotification::query()->insert($rows);
        }
    }

    public static function notifyEmployee(
        Employee $employee,
        string $type,
        string $title,
        ?string $body = null,
        ?string $linkUrl = null,
    ): void {
        if ($employee->user_id !== null) {
            self::notifyUser((int) $employee->user_id, $type, $title, $body, $linkUrl);
        }
    }
}
