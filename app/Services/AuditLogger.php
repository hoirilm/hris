<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;

class AuditLogger
{
    /**
     * Keys that must never be persisted in plaintext inside audit_logs.
     *
     * @var list<string>
     */
    private const REDACTED_KEYS = [
        'password',
        'password_confirmation',
        'current_password',
        'new_password',
        'remember_token',
        'token',
        'access_token',
        'refresh_token',
        'api_key',
        'secret',
        'otp',
        'two_factor_secret',
        'two_factor_recovery_codes',
        'two_factor_code',
        'credential_id',
        'public_key',
        'fingerprint_pin',
        'nik',
        'nik_encrypted',
        'nik_hash',
        'npwp',
        'npwp_encrypted',
        'bank_account_number',
        'bank_account_encrypted',
    ];

    /**
     * @param  array<string, mixed>|null  $oldValues
     * @param  array<string, mixed>|null  $newValues
     */
    public static function record(
        string $action,
        ?Model $entity = null,
        ?array $oldValues = null,
        ?array $newValues = null,
        ?string $reason = null,
        ?User $actor = null,
        ?Request $request = null,
        ?string $source = null,
        ?float $latitude = null,
        ?float $longitude = null,
    ): AuditLog {
        $req = $request ?? (app()->bound('request') ? app('request') : null);
        $user = $actor ?? ($req?->user() instanceof User ? $req->user() : null);

        $resolvedSource = self::detectSource($action, $req, $source);
        [$lat, $lng] = self::detectCoordinates($req, $newValues, $latitude, $longitude);

        return AuditLog::query()->create([
            'actor_id' => $user?->id,
            'action' => $action,
            'entity_type' => $entity ? class_basename($entity) : null,
            'entity_id' => $entity?->getKey(),
            'old_values' => self::redact($oldValues),
            'new_values' => self::redact($newValues),
            'reason' => $reason,
            'ip_address' => $req?->ip(),
            'source' => $resolvedSource,
            'latitude' => $lat,
            'longitude' => $lng,
            'user_agent' => $req ? mb_substr((string) $req->userAgent(), 0, 500) : null,
        ]);
    }

    private static function detectSource(string $action, ?Request $req, ?string $explicit): string
    {
        if ($explicit !== null && in_array($explicit, ['web', 'mobile', 'system'], true)) {
            return $explicit;
        }

        if ($req === null) {
            return 'system';
        }

        $platformHeader = strtolower(trim((string) $req->header('X-Client-Platform', '')));
        if (in_array($platformHeader, ['mobile', 'android', 'ios', 'flutter'], true)) {
            return 'mobile';
        }
        if ($platformHeader === 'web') {
            return 'web';
        }

        if ($req->is('api/*') || str_starts_with($action, 'api.') || $req->bearerToken() !== null) {
            return 'mobile';
        }

        return 'web';
    }

    /**
     * @param  array<string, mixed>|null  $newValues
     * @return array{0: float|null, 1: float|null}
     */
    private static function detectCoordinates(?Request $req, ?array $newValues, ?float $explicitLat, ?float $explicitLng): array
    {
        $rawLat = $explicitLat
            ?? ($newValues['latitude'] ?? $newValues['lat'] ?? null)
            ?? $req?->input('latitude')
            ?? $req?->input('lat')
            ?? $req?->header('X-Client-Lat');

        $rawLng = $explicitLng
            ?? ($newValues['longitude'] ?? $newValues['lng'] ?? null)
            ?? $req?->input('longitude')
            ?? $req?->input('lng')
            ?? $req?->header('X-Client-Lng');

        if (! is_numeric($rawLat) || ! is_numeric($rawLng)) {
            return [null, null];
        }

        $lat = (float) $rawLat;
        $lng = (float) $rawLng;

        if ($lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
            return [null, null];
        }

        return [round($lat, 7), round($lng, 7)];
    }

    /**
     * @param  array<string, mixed>|null  $data
     * @return array<string, mixed>|null
     */
    private static function redact(?array $data): ?array
    {
        if ($data === null) {
            return null;
        }

        $clean = [];
        foreach ($data as $key => $value) {
            if (in_array(strtolower((string) $key), self::REDACTED_KEYS, true)) {
                $clean[$key] = '[REDACTED]';

                continue;
            }
            $clean[$key] = is_array($value) ? self::redact($value) : $value;
        }

        return $clean;
    }
}
