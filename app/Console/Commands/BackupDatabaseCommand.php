<?php

namespace App\Console\Commands;

use App\Services\AuditLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Symfony\Component\Process\Process;

class BackupDatabaseCommand extends Command
{
    protected $signature = 'hris:backup {--keep= : Override retention days}';

    protected $description = 'Create a compressed PostgreSQL backup inside private storage and prune old archives';

    public function handle(): int
    {
        $conn = (string) config('database.default');
        $dbConfig = (array) config("database.connections.{$conn}", []);
        if (($dbConfig['driver'] ?? '') !== 'pgsql') {
            $this->error('hris:backup saat ini mendukung koneksi PostgreSQL (pgsql).');

            return self::FAILURE;
        }

        $backupDir = storage_path('app/private/backups');
        File::ensureDirectoryExists($backupDir);

        $timestamp = now()->format('Ymd-His');
        $filePath = "{$backupDir}/hris-{$timestamp}.sql.gz";

        $env = array_filter([
            'PGPASSWORD' => (string) ($dbConfig['password'] ?? ''),
        ], fn ($v) => $v !== '');

        $cmd = sprintf(
            'pg_dump -h %s -p %s -U %s %s | gzip > %s',
            escapeshellarg((string) ($dbConfig['host'] ?? '127.0.0.1')),
            escapeshellarg((string) ($dbConfig['port'] ?? '5432')),
            escapeshellarg((string) ($dbConfig['username'] ?? '')),
            escapeshellarg((string) ($dbConfig['database'] ?? '')),
            escapeshellarg($filePath),
        );

        $process = Process::fromShellCommandline($cmd, null, $env, null, 300);
        $process->run();

        if (! $process->isSuccessful() || ! File::exists($filePath) || File::size($filePath) === 0) {
            if (File::exists($filePath)) {
                File::delete($filePath);
            }
            $this->error('Backup gagal: '.trim($process->getErrorOutput()));

            return self::FAILURE;
        }

        $retentionDays = (int) ($this->option('keep') ?: config('hris.backup_retention_days', 14));
        $cutoff = now()->subDays(max(1, $retentionDays))->getTimestamp();
        $pruned = 0;

        foreach (File::files($backupDir) as $file) {
            if (str_ends_with($file->getFilename(), '.sql.gz') && $file->getMTime() < $cutoff) {
                File::delete($file->getPathname());
                $pruned++;
            }
        }

        AuditLogger::record('system.database_backup', null, null, [
            'filename' => basename($filePath),
            'size_bytes' => File::size($filePath),
            'pruned_old_backups' => $pruned,
        ]);

        $this->info('Backup berhasil disimpan: '.basename($filePath)." (pruned: {$pruned})");

        return self::SUCCESS;
    }
}
