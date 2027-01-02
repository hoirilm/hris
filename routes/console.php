<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('hris:send-reminders')
    ->dailyAt('08:00')
    ->timezone((string) config('hris.default_timezone', 'Asia/Jakarta'));
