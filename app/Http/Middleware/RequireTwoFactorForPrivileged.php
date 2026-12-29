<?php

namespace App\Http\Middleware;

use App\Models\Role;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireTwoFactorForPrivileged
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! config('hris.enforce_privileged_2fa', false)) {
            return $next($request);
        }

        $user = $request->user();
        if ($user === null) {
            return $next($request);
        }

        if ($request->is('settings/*', 'logout', 'user/*')) {
            return $next($request);
        }

        $isPrivileged = $user->hasRole([Role::SUPER_ADMIN, Role::HR_ADMIN, Role::PAYROLL_FINANCE]);
        if ($isPrivileged && ! $user->hasEnabledTwoFactorAuthentication()) {
            return redirect()->route('security.edit')
                ->with('error', 'Akun dengan hak akses tinggi wajib mengaktifkan Autentikasi 2 Faktor (2FA) sebelum mengakses modul ini.');
        }

        return $next($request);
    }
}
