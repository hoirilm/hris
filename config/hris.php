<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Blind Index Key (HMAC-SHA256 for Encrypted Columns)
    |--------------------------------------------------------------------------
    |
    | Used to hash sensitive fields such as NIK so uniqueness checks work
    | without decrypting records. Falls back to APP_KEY if not explicitly set.
    |
    */
    'blind_index_key' => env('HRIS_BLIND_INDEX_KEY') ?: env('APP_KEY'),

    /*
    |--------------------------------------------------------------------------
    | Private Attachments Disk
    |--------------------------------------------------------------------------
    */
    'attachments_disk' => env('HRIS_ATTACHMENTS_DISK', 'private'),

    /*
    |--------------------------------------------------------------------------
    | Default Company Timezone
    |--------------------------------------------------------------------------
    */
    'default_timezone' => env('APP_TIMEZONE', 'Asia/Jakarta'),

    /*
    |--------------------------------------------------------------------------
    | Security Hardening Controls
    |--------------------------------------------------------------------------
    */
    'enforce_privileged_2fa' => (bool) env('HRIS_ENFORCE_PRIVILEGED_2FA', false),
    'signed_url_ttl_minutes' => (int) env('HRIS_SIGNED_URL_TTL_MINUTES', 15),
    'backup_retention_days' => (int) env('HRIS_BACKUP_RETENTION_DAYS', 14),
];
