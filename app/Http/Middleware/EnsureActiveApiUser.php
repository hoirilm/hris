<?php

namespace App\Http\Middleware;

use Carbon\CarbonInterface;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

class EnsureActiveApiUser
{
    public const int TOKEN_TTL_DAYS = 30;

    public const int RENEW_WHEN_REMAINING_DAYS_LT = 23;

    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if ($user !== null && $user->is_active === false) {
            $token = $user->currentAccessToken();
            if ($token !== null && method_exists($token, 'delete')) {
                $token->delete();
            }

            return response()->json([
                'message' => 'Akun Anda sedang dinonaktifkan. Hubungi HR atau Admin.',
            ], 403);
        }

        if ($user !== null) {
            $token = $user->currentAccessToken();
            if (
                $token instanceof PersonalAccessToken
                && $token->expires_at instanceof CarbonInterface
                && $token->expires_at->isFuture()
                && $token->expires_at->lt(now()->addDays(self::RENEW_WHEN_REMAINING_DAYS_LT))
            ) {
                $token->forceFill([
                    'expires_at' => now()->addDays(self::TOKEN_TTL_DAYS),
                ])->saveQuietly();
            }
        }

        return $next($request);
    }
}
