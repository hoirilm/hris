import { useForm } from '@inertiajs/react';
import { Eye, Fingerprint, Upload } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import { formatDateTimeId, getXsrfToken } from '@/lib/format';
import type { BranchOption, ImportBatchRow } from './types';

type PreviewData = {
    delimiter: string;
    headers: string[];
    sample_rows: string[][];
    suggested_mapping: {
        pin: string;
        timestamp: string;
        punch_type: string;
    };
};

type LogEntry = {
    id: number;
    fingerprint_pin: string;
    employee_name: string | null;
    employee_nip: string | null;
    punched_at: string;
    punch_type: string;
    match_status: string;
};

export function FingerprintPanel({
    branches,
    imports,
}: {
    branches: BranchOption[];
    imports: ImportBatchRow[];
}) {
    const [preview, setPreview] = useState<PreviewData | null>(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [logsOpen, setLogsOpen] = useState(false);
    const [logsLoading, setLogsLoading] = useState(false);
    const [logs, setLogs] = useState<LogEntry[]>([]);
    const [activeBatchTitle, setActiveBatchTitle] = useState('');

    const form = useForm<{
        branch_id: string;
        source_device: string;
        pin_column: string;
        timestamp_column: string;
        punch_type_column: string;
        file: File | null;
    }>({
        branch_id: branches[0] ? String(branches[0].id) : '',
        source_device: 'zkteco',
        pin_column: '0',
        timestamp_column: '1',
        punch_type_column: 'none',
        file: null,
    });

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        form.setData('file', file);
        setPreview(null);
        setPreviewError(null);
        if (!file) return;

        setPreviewLoading(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await fetch('/kehadiran/fingerprint/preview', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getXsrfToken(),
                },
                body: fd,
            });
            const json = await res.json();
            if (!res.ok) {
                setPreviewError(json.message ?? 'Gagal membaca file CSV.');
                return;
            }
            const data = json as PreviewData;
            setPreview(data);
            form.setData((prev) => ({
                ...prev,
                pin_column: data.suggested_mapping.pin,
                timestamp_column: data.suggested_mapping.timestamp,
                punch_type_column: data.suggested_mapping.punch_type || 'none',
            }));
        } catch {
            setPreviewError('Terjadi kesalahan saat membaca header CSV.');
        } finally {
            setPreviewLoading(false);
        }
    };

    const submitImport = (e: React.FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            ...data,
            punch_type_column:
                data.punch_type_column === 'none' ? '' : data.punch_type_column,
        }));
        form.post('/kehadiran/fingerprint/import', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                form.setData('file', null);
                setPreview(null);
            },
        });
    };

    const openLogs = async (batch: ImportBatchRow) => {
        setActiveBatchTitle(`Batch #${batch.id} — ${batch.branch_code ?? ''}`);
        setLogsOpen(true);
        setLogsLoading(true);
        try {
            const res = await fetch(`/kehadiran/fingerprint/${batch.id}`, {
                headers: { Accept: 'application/json' },
            });
            const json = await res.json();
            setLogs((json.logs as LogEntry[]) ?? []);
        } finally {
            setLogsLoading(false);
        }
    };

    return (
        <div className="space-y-5">
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Fingerprint className="size-4" />
                        Impor CSV Mesin Fingerprint
                    </CardTitle>
                    <CardDescription>
                        Cadangan dari mesin ZKTeco, Fingerspot, Solution, atau
                        CSV umum. Setiap baris dilindungi hash unik sehingga
                        unggah ulang tidak pernah menggandakan data.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={submitImport} className="space-y-4">
                        <div className="grid gap-3 md:grid-cols-3">
                            <div className="grid gap-1.5">
                                <Label>Cabang Mesin *</Label>
                                <Select
                                    value={form.data.branch_id}
                                    onValueChange={(v) =>
                                        form.setData('branch_id', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih cabang" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {branches.map((b) => (
                                            <SelectItem
                                                key={b.id}
                                                value={String(b.id)}
                                            >
                                                {b.code} — {b.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={form.errors.branch_id} />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Sumber Mesin</Label>
                                <Select
                                    value={form.data.source_device}
                                    onValueChange={(v) =>
                                        form.setData('source_device', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="zkteco">
                                            ZKTeco
                                        </SelectItem>
                                        <SelectItem value="fingerspot">
                                            Fingerspot
                                        </SelectItem>
                                        <SelectItem value="solution">
                                            Solution
                                        </SelectItem>
                                        <SelectItem value="generic_csv">
                                            CSV Umum
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-1.5">
                                <Label htmlFor="fp-csv">File CSV *</Label>
                                <Input
                                    id="fp-csv"
                                    type="file"
                                    accept=".csv,.txt"
                                    onChange={handleFileSelect}
                                />
                                <InputError message={form.errors.file} />
                            </div>
                        </div>

                        {previewLoading && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Spinner /> Membaca kolom CSV...
                            </div>
                        )}
                        {previewError && (
                            <p className="text-sm text-destructive">
                                {previewError}
                            </p>
                        )}

                        {preview && (
                            <div className="space-y-4 rounded-lg border bg-muted/30 p-4">
                                <div className="text-sm font-medium">
                                    Pemetaan Kolom (Delimiter terdeteksi:{' '}
                                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                                        {preview.delimiter === '\t'
                                            ? 'TAB'
                                            : preview.delimiter}
                                    </code>
                                    )
                                </div>
                                <div className="grid gap-3 md:grid-cols-3">
                                    <div className="grid gap-1.5">
                                        <Label>Kolom PIN Fingerprint *</Label>
                                        <Select
                                            value={form.data.pin_column}
                                            onValueChange={(v) =>
                                                form.setData('pin_column', v)
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {preview.headers.map((h, i) => (
                                                    <SelectItem
                                                        key={i}
                                                        value={String(i)}
                                                    >
                                                        [{i + 1}]{' '}
                                                        {h || `Kolom ${i + 1}`}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label>
                                            Kolom Tanggal & Jam Scan *
                                        </Label>
                                        <Select
                                            value={form.data.timestamp_column}
                                            onValueChange={(v) =>
                                                form.setData(
                                                    'timestamp_column',
                                                    v,
                                                )
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {preview.headers.map((h, i) => (
                                                    <SelectItem
                                                        key={i}
                                                        value={String(i)}
                                                    >
                                                        [{i + 1}]{' '}
                                                        {h || `Kolom ${i + 1}`}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label>
                                            Kolom Tipe In/Out (Opsional)
                                        </Label>
                                        <Select
                                            value={form.data.punch_type_column}
                                            onValueChange={(v) =>
                                                form.setData(
                                                    'punch_type_column',
                                                    v,
                                                )
                                            }
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">
                                                    Tidak ada (otomatis)
                                                </SelectItem>
                                                {preview.headers.map((h, i) => (
                                                    <SelectItem
                                                        key={i}
                                                        value={String(i)}
                                                    >
                                                        [{i + 1}]{' '}
                                                        {h || `Kolom ${i + 1}`}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>

                                {preview.sample_rows.length > 0 && (
                                    <div className="overflow-x-auto rounded-md border bg-background">
                                        <table className="w-full text-xs">
                                            <thead>
                                                <tr className="border-b bg-muted/50 text-left">
                                                    {preview.headers.map(
                                                        (h, i) => (
                                                            <th
                                                                key={i}
                                                                className="px-2.5 py-1.5 font-medium"
                                                            >
                                                                {h ||
                                                                    `Kolom ${i + 1}`}
                                                            </th>
                                                        ),
                                                    )}
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y">
                                                {preview.sample_rows.map(
                                                    (r, ri) => (
                                                        <tr key={ri}>
                                                            {preview.headers.map(
                                                                (_, ci) => (
                                                                    <td
                                                                        key={ci}
                                                                        className="px-2.5 py-1.5 whitespace-nowrap"
                                                                    >
                                                                        {r[
                                                                            ci
                                                                        ] ?? ''}
                                                                    </td>
                                                                ),
                                                            )}
                                                        </tr>
                                                    ),
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                )}

                                <Button
                                    type="submit"
                                    disabled={
                                        form.processing || !form.data.file
                                    }
                                >
                                    {form.processing ? (
                                        <Spinner />
                                    ) : (
                                        <Upload className="mr-1.5 size-4" />
                                    )}
                                    Proses & Gabungkan ke Rekap
                                </Button>
                            </div>
                        )}
                    </form>
                </CardContent>
            </Card>

            {/* Import History */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">
                        Riwayat Batch Impor
                    </CardTitle>
                    <CardDescription>
                        Daftar unggahan CSV fingerprint terbaru
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {imports.length === 0 ? (
                        <EmptyState
                            icon={Fingerprint}
                            title="Belum ada riwayat impor fingerprint"
                            description="Unggah file CSV mesin absensi di atas untuk mulai memetakan & mengimpor log."
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b text-left text-xs text-muted-foreground">
                                        <th className="py-2 pr-3 font-medium">
                                            Waktu
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            Cabang
                                        </th>
                                        <th className="py-2 pr-3 font-medium">
                                            File / Mesin
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Cocok
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Duplikat
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            PIN Asing
                                        </th>
                                        <th className="py-2 pr-3 text-right font-medium">
                                            Konflik
                                        </th>
                                        <th className="py-2 text-right font-medium">
                                            Aksi
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {imports.map((imp) => (
                                        <tr key={imp.id}>
                                            <td className="py-2.5 pr-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                                                {formatDateTimeId(
                                                    imp.created_at,
                                                )}
                                                <div>
                                                    oleh {imp.uploader_name}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                <Badge variant="outline">
                                                    {imp.branch_code}
                                                </Badge>
                                            </td>
                                            <td className="py-2.5 pr-3">
                                                <div className="max-w-[200px] truncate text-xs font-medium">
                                                    {imp.file_name ?? '-'}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground uppercase">
                                                    {imp.source_device}
                                                </div>
                                            </td>
                                            <td className="py-2.5 pr-3 text-right font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
                                                {imp.matched_rows}
                                            </td>
                                            <td className="py-2.5 pr-3 text-right text-muted-foreground tabular-nums">
                                                {imp.duplicate_rows}
                                            </td>
                                            <td className="py-2.5 pr-3 text-right text-amber-600 tabular-nums dark:text-amber-400">
                                                {imp.unmatched_rows}
                                            </td>
                                            <td className="py-2.5 pr-3 text-right text-destructive tabular-nums">
                                                {imp.error_summary?.conflicts ??
                                                    0}
                                            </td>
                                            <td className="py-2.5 text-right">
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() =>
                                                        openLogs(imp)
                                                    }
                                                >
                                                    <Eye className="mr-1 size-3.5" />
                                                    Log
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            <Dialog open={logsOpen} onOpenChange={setLogsOpen}>
                <DialogContent className="max-w-2xl">
                    <DialogHeader>
                        <DialogTitle>
                            Log Scan Mentah — {activeBatchTitle}
                        </DialogTitle>
                    </DialogHeader>
                    {logsLoading ? (
                        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                            <Spinner /> Memuat log...
                        </div>
                    ) : logs.length === 0 ? (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            Tidak ada baris log baru di batch ini (semua
                            duplikat atau error).
                        </p>
                    ) : (
                        <div className="max-h-96 overflow-y-auto">
                            <table className="w-full text-xs">
                                <thead className="sticky top-0 bg-background">
                                    <tr className="border-b text-left text-muted-foreground">
                                        <th className="py-2 pr-2 font-medium">
                                            PIN
                                        </th>
                                        <th className="py-2 pr-2 font-medium">
                                            Karyawan
                                        </th>
                                        <th className="py-2 pr-2 font-medium">
                                            Waktu Scan
                                        </th>
                                        <th className="py-2 pr-2 font-medium">
                                            Tipe
                                        </th>
                                        <th className="py-2 font-medium">
                                            Status
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {logs.map((l) => (
                                        <tr key={l.id}>
                                            <td className="py-1.5 pr-2 font-mono">
                                                {l.fingerprint_pin}
                                            </td>
                                            <td className="py-1.5 pr-2">
                                                {l.employee_name ?? '-'}
                                            </td>
                                            <td className="py-1.5 pr-2 tabular-nums">
                                                {l.punched_at}
                                            </td>
                                            <td className="py-1.5 pr-2 uppercase">
                                                {l.punch_type}
                                            </td>
                                            <td className="py-1.5">
                                                <Badge
                                                    variant={
                                                        l.match_status ===
                                                        'matched'
                                                            ? 'secondary'
                                                            : l.match_status ===
                                                                'conflict'
                                                              ? 'destructive'
                                                              : 'outline'
                                                    }
                                                >
                                                    {l.match_status}
                                                </Badge>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
