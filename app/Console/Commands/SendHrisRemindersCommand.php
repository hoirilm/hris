<?php

namespace App\Console\Commands;

use App\Models\CompanyTask;
use App\Models\Employee;
use App\Models\User;
use App\Models\UserNotification;
use App\Services\AppNotifier;
use Illuminate\Console\Command;

class SendHrisRemindersCommand extends Command
{
    protected $signature = 'hris:send-reminders';

    protected $description = 'Kirim notifikasi pengingat kontrak/probation ≤ 30 hari, tugas jatuh tempo ≤ 3 hari, dan bersihkan notifikasi terbaca > 90 hari';

    public function handle(): int
    {
        $tz = (string) config('hris.default_timezone', 'Asia/Jakarta');
        $today = now($tz)->toDateString();
        $in3Days = now($tz)->addDays(3)->toDateString();
        $in30Days = now($tz)->addDays(30)->toDateString();
        $sent = 0;

        // 1. Tugas jatuh tempo dalam <= 3 hari (dedup per task per hari)
        $tasks = CompanyTask::query()
            ->with('assignee:id,user_id,full_name')
            ->whereIn('status', ['todo', 'in_progress'])
            ->whereNotNull('due_date')
            ->whereBetween('due_date', [$today, $in3Days])
            ->get();

        foreach ($tasks as $task) {
            $emp = $task->assignee;
            if ($emp === null || $emp->user_id === null) {
                continue;
            }
            $already = UserNotification::query()
                ->where('user_id', $emp->user_id)
                ->where('entity_type', 'CompanyTaskReminder')
                ->where('entity_id', $task->id)
                ->whereDate('created_at', $today)
                ->exists();
            if ($already) {
                continue;
            }
            AppNotifier::notifyEmployee(
                $emp,
                'task',
                'Pengingat Tenggat Tugas: '.$task->title,
                'Jatuh tempo '.$task->due_date->format('d M Y'),
                '/perusahaan?tab=tugas',
                'CompanyTaskReminder',
                (int) $task->id,
            );
            $sent++;
        }

        // 2. Kontrak / probation berakhir <= 30 hari -> kirim ke HR/Super Admin (dedup per employee per hari)
        $expiringEmployees = Employee::query()
            ->where('is_active', true)
            ->whereNotNull('contract_end_date')
            ->whereBetween('contract_end_date', [$today, $in30Days])
            ->get(['id', 'public_id', 'full_name', 'nip', 'contract_end_date']);

        if ($expiringEmployees->isNotEmpty()) {
            $hrUserIds = User::query()
                ->where('is_active', true)
                ->whereHas('roles', fn ($q) => $q->whereIn('slug', ['super_admin', 'hr_admin']))
                ->pluck('id')
                ->all();

            foreach ($expiringEmployees as $emp) {
                foreach ($hrUserIds as $uid) {
                    $already = UserNotification::query()
                        ->where('user_id', $uid)
                        ->where('entity_type', 'ContractReminder')
                        ->where('entity_id', $emp->id)
                        ->whereDate('created_at', $today)
                        ->exists();
                    if ($already) {
                        continue;
                    }
                    AppNotifier::notifyUser(
                        (int) $uid,
                        'system',
                        "Pengingat Kontrak: {$emp->full_name}",
                        "Kontrak/probation berakhir pada {$emp->contract_end_date->format('d M Y')}.",
                        "/karyawan/{$emp->public_id}",
                        'ContractReminder',
                        (int) $emp->id,
                    );
                    $sent++;
                }
            }
        }

        // 3. Auto-prune notifikasi yang sudah dibaca > 90 hari
        $pruned = UserNotification::query()
            ->whereNotNull('read_at')
            ->where('read_at', '<', now()->subDays(90))
            ->delete();

        $this->info("Pengingat terkirim: {$sent}; notifikasi lama dibersihkan: {$pruned}");

        return self::SUCCESS;
    }
}
