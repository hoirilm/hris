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
];
