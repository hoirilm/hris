<?php

namespace App\Providers;

use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Event::listen(Login::class, function (Login $event): void {
            if ($event->user instanceof User) {
                $event->user->forceFill(['last_login_at' => now()])->saveQuietly();
                AuditLogger::record('auth.login', $event->user, null, ['email' => $event->user->email], actor: $event->user);
            }
        });

        Event::listen(Failed::class, function (Failed $event): void {
            $email = is_array($event->credentials) ? (string) ($event->credentials['email'] ?? '') : '';
            AuditLogger::record(
                'auth.login_failed',
                $event->user instanceof User ? $event->user : null,
                null,
                ['email' => $email],
                actor: $event->user instanceof User ? $event->user : null,
            );
        });
    }
}
