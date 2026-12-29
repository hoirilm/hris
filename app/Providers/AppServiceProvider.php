<?php

namespace App\Providers;

use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        Password::defaults(function () {
            $rule = Password::min(8);

            return app()->isProduction()
                ? $rule->min(10)->letters()->numbers()->symbols()->uncompromised()
                : $rule;
        });

        Event::listen(Login::class, function (Login $event): void {
            if ($event->user instanceof User) {
                $event->user->forceFill(['last_login_at' => now()])->saveQuietly();
                AuditLogger::record('auth.login', $event->user, null, ['email' => $event->user->email], actor: $event->user);
            }
        });

        Event::listen(Logout::class, function (Logout $event): void {
            if ($event->user instanceof User) {
                AuditLogger::record('auth.logout', $event->user, null, ['email' => $event->user->email], actor: $event->user);
            }
        });

        Event::listen(PasswordReset::class, function (PasswordReset $event): void {
            if ($event->user instanceof User) {
                AuditLogger::record('auth.password_reset', $event->user, null, ['email' => $event->user->email], actor: $event->user);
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
