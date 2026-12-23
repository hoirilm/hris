<?php

namespace App\Services;

use RuntimeException;

class SensitiveData
{
    /**
     * Compute a deterministic HMAC-SHA256 blind index for uniqueness checks
     * without decrypting stored sensitive values (such as NIK).
     */
    public static function blindIndex(?string $value): ?string
    {
        if ($value === null || trim($value) === '') {
            return null;
        }

        $key = (string) config('hris.blind_index_key');
        if ($key === '') {
            throw new RuntimeException('HRIS blind index key is not configured.');
        }

        $normalized = preg_replace('/\D+/', '', trim($value)) ?: strtoupper(trim($value));

        return hash_hmac('sha256', $normalized, $key);
    }

    /**
     * Mask sensitive identifiers for list views (e.g. "3171••••••••0001").
     */
    public static function mask(?string $value, int $visibleStart = 4, int $visibleEnd = 4): ?string
    {
        if ($value === null || trim($value) === '') {
            return null;
        }

        $clean = trim($value);
        $len = strlen($clean);

        if ($len <= ($visibleStart + $visibleEnd)) {
            return str_repeat('•', max(4, $len));
        }

        return substr($clean, 0, $visibleStart)
            .str_repeat('•', min(8, $len - $visibleStart - $visibleEnd))
            .substr($clean, -$visibleEnd);
    }
}
