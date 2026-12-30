import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    Download,
    Eye,
    EyeOff,
    FileUp,
    Lock,
    Pencil,
    Plus,
    Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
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
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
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
import {
    docTypeLabel,
    employmentStatusLabel,
    formatDateId,
    formatRupiah,
    getXsrfToken,
    workModeLabel,
} from '@/lib/format';

type Props = {
    employee: {
        public_id: string;
        nip: string;
        fingerprint_pin: string | null;
        full_name: string;
        work_email: string;
        phone: string | null;
        nik_masked: string | null;
        npwp_masked: string | null;
        bank_name: string | null;
        bank_account_holder: string | null;
        bank_account_masked: string | null;
        employment_status: string | null;
        work_mode: string;
        join_date: string | null;
        contract_end_date: string | null;
        ptkp_status: string | null;
        bpjs_kes_active: boolean | null;
        bpjs_tk_active: boolean | null;
        is_active: boolean;
        branch: {
            code: string;
            name: string;
            city: string | null;
            timezone: string;
        } | null;
        department: { name: string } | null;
        job_position: { name: string; level_name: string } | null;
        manager: { public_id: string; full_name: string; nip: string } | null;
    };
    compensations: Array<{
        id: number;
        effective_from: string | null;
        effective_to: string | null;
        base_salary: number;
        fixed_allowance: number;
        daily_meal_allowance: number;
        daily_transport_allow: number;
        notes: string | null;
    }>;
    documents: Array<{
        id: number;
        doc_type: string;
        title: string;
        expires_at: string | null;
        file_name: string | null;
        size_bytes: number | null;
        download_url: string | null;
    }>;
    abilities: {
        edit: boolean;
        view_private: boolean;
        view_compensation: boolean;
        edit_compensation: boolean;
        upload_document: boolean;
    };
};

export default function KaryawanShow({
    employee,
    compensations,
    documents,
    abilities,
}: Props) {
    const [compOpen, setCompOpen] = useState(false);
    const [docOpen, setDocOpen] = useState(false);
    const [archiveOpen, setArchiveOpen] = useState(false);
    const [revealTarget, setRevealTarget] = useState<
        'nik' | 'npwp' | 'bank_account_number' | null
    >(null);
    const [revealPassword, setRevealPassword] = useState('');
    const [revealReason, setRevealReason] = useState('');
    const [revealError, setRevealError] = useState<string | null>(null);
    const [revealing, setRevealing] = useState(false);
    const [revealed, setRevealed] = useState<
        Partial<Record<'nik' | 'npwp' | 'bank_account_number', string>>
    >({});

    useEffect(() => {
        if (Object.keys(revealed).length === 0) return;
        const timer = window.setTimeout(() => setRevealed({}), 20000);
        return () => window.clearTimeout(timer);
    }, [revealed]);

    const submitReveal = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!revealTarget) return;
        setRevealing(true);
        setRevealError(null);
        try {
            const res = await fetch(
                `/karyawan/${employee.public_id}/ungkap-pii`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-XSRF-TOKEN': getXsrfToken(),
                    },
                    body: JSON.stringify({
                        field: revealTarget,
                        password: revealPassword,
                        reason: revealReason || undefined,
                    }),
                },
            );
            const json = await res.json();
            if (!res.ok) {
                setRevealError(
                    json.errors?.password?.[0] ??
                        json.message ??
                        'Verifikasi gagal.',
                );
                return;
            }
            setRevealed((prev) => ({
                ...prev,
                [revealTarget]: json.value ?? '(kosong)',
            }));
            setRevealTarget(null);
            setRevealPassword('');
            setRevealReason('');
        } catch {
            setRevealError('Terjadi kesalahan jaringan.');
        } finally {
            setRevealing(false);
        }
    };

    const renderPiiRow = (
        label: string,
        field: 'nik' | 'npwp' | 'bank_account_number',
        masked: string | null,
    ) => {
        const unmasked = revealed[field];
        const canReveal =
            masked !== null && (abilities.edit || abilities.view_compensation);
        return (
            <>
                <span className="text-muted-foreground">{label}</span>
                <span className="flex items-center justify-between gap-2 font-mono">
                    <span className="truncate">
                        {unmasked ?? masked ?? 'Terbatas'}
                    </span>
                    {canReveal &&
                        (unmasked ? (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-9 shrink-0 sm:size-8"
                                aria-label={`Sembunyikan ${label}`}
                                onClick={() =>
                                    setRevealed((prev) => {
                                        const next = { ...prev };
                                        delete next[field];
                                        return next;
                                    })
                                }
                            >
                                <EyeOff className="size-3.5" />
                            </Button>
                        ) : (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-9 shrink-0 sm:size-8"
                                aria-label={`Tampilkan ${label}`}
                                title="Tampilkan (wajib kata sandi & tercatat di audit log)"
                                onClick={() => {
                                    setRevealError(null);
                                    setRevealPassword('');
                                    setRevealReason('');
                                    setRevealTarget(field);
                                }}
                            >
                                <Eye className="size-3.5" />
                            </Button>
                        ))}
                </span>
            </>
        );
    };

    const compForm = useForm({
        effective_from: new Date().toISOString().slice(0, 10),
        base_salary: String(compensations[0]?.base_salary ?? 0),
        fixed_allowance: String(compensations[0]?.fixed_allowance ?? 0),
        daily_meal_allowance: String(
            compensations[0]?.daily_meal_allowance ?? 35000,
        ),
        daily_transport_allow: String(
            compensations[0]?.daily_transport_allow ?? 25000,
        ),
        notes: '',
    });

    const docForm = useForm<{
        doc_type: string;
        title: string;
        expires_at: string;
        file: File | null;
    }>({
        doc_type: 'pkwt',
        title: '',
        expires_at: '',
        file: null,
    });

    const submitComp = (e: React.FormEvent) => {
        e.preventDefault();
        compForm.post(`/karyawan/${employee.public_id}/kompensasi`, {
            onSuccess: () => {
                setCompOpen(false);
                compForm.setData('notes', '');
            },
        });
    };

    const submitDoc = (e: React.FormEvent) => {
        e.preventDefault();
        docForm.post(`/karyawan/${employee.public_id}/dokumen`, {
            forceFormData: true,
            onSuccess: () => {
                setDocOpen(false);
                docForm.reset();
            },
        });
    };

    return (
        <>
            <Head title={employee.full_name} />
            <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-semibold tracking-tight">
                                {employee.full_name}
                            </h1>
                            {employee.employment_status && (
                                <Badge>
                                    {employmentStatusLabel[
                                        employee.employment_status
                                    ] ?? employee.employment_status}
                                </Badge>
                            )}
                            <Badge variant="outline">
                                {workModeLabel[employee.work_mode] ??
                                    employee.work_mode}
                            </Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {employee.nip} ·{' '}
                            {employee.job_position?.name ?? 'Tanpa jabatan'} ·{' '}
                            {employee.department?.name ?? '-'} ·{' '}
                            {employee.branch?.name ?? '-'}
                        </p>
                    </div>
                    {abilities.edit && (
                        <div className="flex items-center gap-2">
                            <Button asChild variant="outline" size="sm">
                                <Link
                                    href={`/karyawan/${employee.public_id}/ubah`}
                                >
                                    <Pencil className="mr-1.5 size-4" />
                                    Ubah Data
                                </Link>
                            </Button>
                            <Dialog
                                open={archiveOpen}
                                onOpenChange={setArchiveOpen}
                            >
                                <DialogTrigger asChild>
                                    <Button variant="destructive" size="sm">
                                        <Trash2 className="mr-1.5 size-4" />
                                        Arsipkan
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            Arsipkan karyawan ini?
                                        </DialogTitle>
                                        <DialogDescription>
                                            Data {employee.full_name} akan
                                            dinonaktifkan dari daftar aktif
                                            (soft delete) dan tetap aman untuk
                                            riwayat payroll serta audit log.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <DialogFooter>
                                        <Button
                                            variant="outline"
                                            onClick={() =>
                                                setArchiveOpen(false)
                                            }
                                        >
                                            Batal
                                        </Button>
                                        <Button
                                            variant="destructive"
                                            onClick={() =>
                                                router.delete(
                                                    `/karyawan/${employee.public_id}`,
                                                )
                                            }
                                        >
                                            Ya, Arsipkan
                                        </Button>
                                    </DialogFooter>
                                </DialogContent>
                            </Dialog>
                        </div>
                    )}
                </div>

                <div
                    className={`grid gap-4 ${abilities.view_private ? 'md:grid-cols-2' : 'grid-cols-1'}`}
                >
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                {abilities.view_private
                                    ? 'Informasi Kepegawaian'
                                    : 'Profil Direktori Tim'}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="grid grid-cols-2 gap-y-3 text-sm">
                            <span className="text-muted-foreground">
                                Email Kerja
                            </span>
                            <span className="truncate font-medium">
                                {employee.work_email}
                            </span>
                            <span className="text-muted-foreground">
                                Cabang
                            </span>
                            <span>{employee.branch?.name ?? '-'}</span>
                            <span className="text-muted-foreground">
                                Departemen
                            </span>
                            <span>{employee.department?.name ?? '-'}</span>
                            <span className="text-muted-foreground">
                                Jabatan
                            </span>
                            <span>{employee.job_position?.name ?? '-'}</span>
                            <span className="text-muted-foreground">
                                Atasan Langsung
                            </span>
                            <span>
                                {employee.manager ? (
                                    <Link
                                        href={`/karyawan/${employee.manager.public_id}`}
                                        className="hover:underline"
                                    >
                                        {employee.manager.full_name}
                                    </Link>
                                ) : (
                                    '-'
                                )}
                            </span>
                            {abilities.view_private && (
                                <>
                                    <span className="text-muted-foreground">
                                        No. HP
                                    </span>
                                    <span>{employee.phone ?? '-'}</span>
                                    <span className="text-muted-foreground">
                                        PIN Fingerprint
                                    </span>
                                    <span className="font-mono">
                                        {employee.fingerprint_pin ?? '-'}
                                    </span>
                                    <span className="text-muted-foreground">
                                        Tanggal Bergabung
                                    </span>
                                    <span>
                                        {formatDateId(employee.join_date)}
                                    </span>
                                    <span className="text-muted-foreground">
                                        Berakhir Kontrak
                                    </span>
                                    <span>
                                        {formatDateId(
                                            employee.contract_end_date,
                                        )}
                                    </span>
                                    <span className="text-muted-foreground">
                                        Status PTKP
                                    </span>
                                    <span>
                                        <Badge variant="outline">
                                            {employee.ptkp_status ?? '-'}
                                        </Badge>
                                    </span>
                                </>
                            )}
                        </CardContent>
                    </Card>

                    {abilities.view_private && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <Lock className="size-4" />
                                    Identitas Sensitif & Rekening
                                </CardTitle>
                                <CardDescription>
                                    Tersimpan terenkripsi, ditampilkan tersamar
                                    untuk keamanan.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid grid-cols-2 items-center gap-y-3 text-sm">
                                {renderPiiRow(
                                    'NIK',
                                    'nik',
                                    employee.nik_masked,
                                )}
                                {renderPiiRow(
                                    'NPWP',
                                    'npwp',
                                    employee.npwp_masked,
                                )}
                                <span className="text-muted-foreground">
                                    Bank
                                </span>
                                <span>{employee.bank_name ?? '-'}</span>
                                {renderPiiRow(
                                    'No. Rekening',
                                    'bank_account_number',
                                    employee.bank_account_masked,
                                )}
                                <span className="text-muted-foreground">
                                    BPJS Kesehatan
                                </span>
                                <span>
                                    {employee.bpjs_kes_active
                                        ? 'Aktif'
                                        : 'Nonaktif'}
                                </span>
                                <span className="text-muted-foreground">
                                    BPJS TK
                                </span>
                                <span>
                                    {employee.bpjs_tk_active
                                        ? 'Aktif'
                                        : 'Nonaktif'}
                                </span>
                            </CardContent>
                        </Card>
                    )}

                    <Dialog
                        open={revealTarget !== null}
                        onOpenChange={(o) => !o && setRevealTarget(null)}
                    >
                        <DialogContent className="max-w-md">
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    <Lock className="size-4 text-primary" />
                                    Konfirmasi Pembukaan Data Sensitif
                                </DialogTitle>
                                <DialogDescription>
                                    Akses ini akan tercatat permanen di audit
                                    log. Nilai asli otomatis disembunyikan
                                    kembali dalam 20 detik.
                                </DialogDescription>
                            </DialogHeader>
                            <form
                                onSubmit={submitReveal}
                                className="grid gap-3"
                            >
                                <div className="grid gap-1.5">
                                    <Label htmlFor="reveal-password">
                                        Kata Sandi Anda *
                                    </Label>
                                    <Input
                                        id="reveal-password"
                                        type="password"
                                        value={revealPassword}
                                        onChange={(e) =>
                                            setRevealPassword(e.target.value)
                                        }
                                        placeholder="Masukkan kata sandi akun Anda"
                                        required
                                        autoFocus
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="reveal-reason">
                                        Alasan Akses (Opsional)
                                    </Label>
                                    <Input
                                        id="reveal-reason"
                                        value={revealReason}
                                        onChange={(e) =>
                                            setRevealReason(e.target.value)
                                        }
                                        placeholder="Contoh: Verifikasi pajak / BPJS"
                                    />
                                </div>
                                {revealError && (
                                    <p className="text-xs text-destructive">
                                        {revealError}
                                    </p>
                                )}
                                <DialogFooter>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setRevealTarget(null)}
                                    >
                                        Batal
                                    </Button>
                                    <Button type="submit" disabled={revealing}>
                                        {revealing && <Spinner />}
                                        Tampilkan Data
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>

                {abilities.view_compensation && (
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div>
                                <CardTitle className="text-base">
                                    Riwayat Kompensasi
                                </CardTitle>
                                <CardDescription>
                                    Berbasis tanggal berlaku agar slip gaji lama
                                    tidak berubah.
                                </CardDescription>
                            </div>
                            {abilities.edit_compensation && (
                                <Dialog
                                    open={compOpen}
                                    onOpenChange={setCompOpen}
                                >
                                    <DialogTrigger asChild>
                                        <Button size="sm" variant="outline">
                                            <Plus className="mr-1.5 size-4" />
                                            Penyesuaian Baru
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent>
                                        <DialogHeader>
                                            <DialogTitle>
                                                Catat Penyesuaian Gaji
                                            </DialogTitle>
                                            <DialogDescription>
                                                Otomatis menutup periode lama
                                                dan mencatat jejak di audit log.
                                            </DialogDescription>
                                        </DialogHeader>
                                        <form
                                            onSubmit={submitComp}
                                            className="grid gap-3"
                                        >
                                            <div className="grid gap-1.5">
                                                <Label>Berlaku Mulai</Label>
                                                <Input
                                                    type="date"
                                                    value={
                                                        compForm.data
                                                            .effective_from
                                                    }
                                                    onChange={(e) =>
                                                        compForm.setData(
                                                            'effective_from',
                                                            e.target.value,
                                                        )
                                                    }
                                                    required
                                                />
                                            </div>
                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="grid gap-1.5">
                                                    <Label>
                                                        Gaji Pokok (Rp)
                                                    </Label>
                                                    <Input
                                                        type="number"
                                                        min={0}
                                                        value={
                                                            compForm.data
                                                                .base_salary
                                                        }
                                                        onChange={(e) =>
                                                            compForm.setData(
                                                                'base_salary',
                                                                e.target.value,
                                                            )
                                                        }
                                                        required
                                                    />
                                                </div>
                                                <div className="grid gap-1.5">
                                                    <Label>
                                                        Tunjangan Tetap
                                                    </Label>
                                                    <Input
                                                        type="number"
                                                        min={0}
                                                        value={
                                                            compForm.data
                                                                .fixed_allowance
                                                        }
                                                        onChange={(e) =>
                                                            compForm.setData(
                                                                'fixed_allowance',
                                                                e.target.value,
                                                            )
                                                        }
                                                        required
                                                    />
                                                </div>
                                                <div className="grid gap-1.5">
                                                    <Label>
                                                        Uang Makan/Hari
                                                    </Label>
                                                    <Input
                                                        type="number"
                                                        min={0}
                                                        value={
                                                            compForm.data
                                                                .daily_meal_allowance
                                                        }
                                                        onChange={(e) =>
                                                            compForm.setData(
                                                                'daily_meal_allowance',
                                                                e.target.value,
                                                            )
                                                        }
                                                        required
                                                    />
                                                </div>
                                                <div className="grid gap-1.5">
                                                    <Label>
                                                        Transport/Hari
                                                    </Label>
                                                    <Input
                                                        type="number"
                                                        min={0}
                                                        value={
                                                            compForm.data
                                                                .daily_transport_allow
                                                        }
                                                        onChange={(e) =>
                                                            compForm.setData(
                                                                'daily_transport_allow',
                                                                e.target.value,
                                                            )
                                                        }
                                                        required
                                                    />
                                                </div>
                                            </div>
                                            <div className="grid gap-1.5">
                                                <Label>Catatan / Alasan</Label>
                                                <Input
                                                    value={compForm.data.notes}
                                                    onChange={(e) =>
                                                        compForm.setData(
                                                            'notes',
                                                            e.target.value,
                                                        )
                                                    }
                                                    placeholder="Contoh: Penyesuaian tahunan 2027"
                                                />
                                            </div>
                                            <DialogFooter className="mt-2">
                                                <Button
                                                    type="submit"
                                                    disabled={
                                                        compForm.processing
                                                    }
                                                >
                                                    {compForm.processing && (
                                                        <Spinner />
                                                    )}
                                                    Simpan
                                                </Button>
                                            </DialogFooter>
                                        </form>
                                    </DialogContent>
                                </Dialog>
                            )}
                        </CardHeader>
                        <CardContent className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b text-left text-xs text-muted-foreground">
                                    <tr>
                                        <th className="py-2 pr-4">Berlaku</th>
                                        <th className="py-2 pr-4">
                                            Gaji Pokok
                                        </th>
                                        <th className="py-2 pr-4">
                                            Tunjangan Tetap
                                        </th>
                                        <th className="py-2 pr-4">
                                            Makan / Hari
                                        </th>
                                        <th className="py-2 pr-4">
                                            Transport / Hari
                                        </th>
                                        <th className="py-2">Catatan</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {compensations.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                className="py-6 text-center text-muted-foreground"
                                            >
                                                Belum ada data kompensasi.
                                            </td>
                                        </tr>
                                    ) : (
                                        compensations.map((c) => (
                                            <tr key={c.id}>
                                                <td className="py-2.5 pr-4 whitespace-nowrap">
                                                    {formatDateId(
                                                        c.effective_from,
                                                    )}{' '}
                                                    -{' '}
                                                    {c.effective_to
                                                        ? formatDateId(
                                                              c.effective_to,
                                                          )
                                                        : 'Aktif'}
                                                </td>
                                                <td className="py-2.5 pr-4 font-medium tabular-nums">
                                                    {formatRupiah(
                                                        c.base_salary,
                                                    )}
                                                </td>
                                                <td className="py-2.5 pr-4 tabular-nums">
                                                    {formatRupiah(
                                                        c.fixed_allowance,
                                                    )}
                                                </td>
                                                <td className="py-2.5 pr-4 tabular-nums">
                                                    {formatRupiah(
                                                        c.daily_meal_allowance,
                                                    )}
                                                </td>
                                                <td className="py-2.5 pr-4 tabular-nums">
                                                    {formatRupiah(
                                                        c.daily_transport_allow,
                                                    )}
                                                </td>
                                                <td className="py-2.5 text-muted-foreground">
                                                    {c.notes ?? '-'}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </CardContent>
                    </Card>
                )}

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle className="text-base">
                                Dokumen Karyawan (Privat)
                            </CardTitle>
                            <CardDescription>
                                File disimpan di disk privat dan hanya bisa
                                diunduh oleh peran berwenang.
                            </CardDescription>
                        </div>
                        {abilities.upload_document && (
                            <Dialog open={docOpen} onOpenChange={setDocOpen}>
                                <DialogTrigger asChild>
                                    <Button size="sm" variant="outline">
                                        <FileUp className="mr-1.5 size-4" />
                                        Unggah Dokumen
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader>
                                        <DialogTitle>
                                            Unggah Dokumen Privat
                                        </DialogTitle>
                                        <DialogDescription>
                                            Format PDF, JPG, atau PNG maksimal 5
                                            MB.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <form
                                        onSubmit={submitDoc}
                                        className="grid gap-3"
                                    >
                                        <div className="grid gap-1.5">
                                            <Label>Jenis Dokumen</Label>
                                            <Select
                                                value={docForm.data.doc_type}
                                                onValueChange={(v) =>
                                                    docForm.setData(
                                                        'doc_type',
                                                        v,
                                                    )
                                                }
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {Object.entries(
                                                        docTypeLabel,
                                                    ).map(([k, v]) => (
                                                        <SelectItem
                                                            key={k}
                                                            value={k}
                                                        >
                                                            {v}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>Judul Dokumen</Label>
                                            <Input
                                                value={docForm.data.title}
                                                onChange={(e) =>
                                                    docForm.setData(
                                                        'title',
                                                        e.target.value,
                                                    )
                                                }
                                                placeholder="Contoh: Kontrak PKWT 2026"
                                                required
                                            />
                                            <InputError
                                                message={docForm.errors.title}
                                            />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>
                                                Tanggal Kadaluarsa (Opsional)
                                            </Label>
                                            <Input
                                                type="date"
                                                value={docForm.data.expires_at}
                                                onChange={(e) =>
                                                    docForm.setData(
                                                        'expires_at',
                                                        e.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-1.5">
                                            <Label>Pilih File</Label>
                                            <Input
                                                type="file"
                                                accept=".pdf,.jpg,.jpeg,.png"
                                                onChange={(e) =>
                                                    docForm.setData(
                                                        'file',
                                                        e.target.files?.[0] ??
                                                            null,
                                                    )
                                                }
                                                required
                                            />
                                            <InputError
                                                message={docForm.errors.file}
                                            />
                                        </div>
                                        <DialogFooter className="mt-2">
                                            <Button
                                                type="submit"
                                                disabled={docForm.processing}
                                            >
                                                {docForm.processing && (
                                                    <Spinner />
                                                )}
                                                Unggah
                                            </Button>
                                        </DialogFooter>
                                    </form>
                                </DialogContent>
                            </Dialog>
                        )}
                    </CardHeader>
                    <CardContent>
                        {documents.length === 0 ? (
                            <p className="py-4 text-sm text-muted-foreground">
                                Belum ada dokumen tersimpan.
                            </p>
                        ) : (
                            <div className="divide-y">
                                {documents.map((d) => (
                                    <div
                                        key={d.id}
                                        className="flex items-center justify-between gap-3 py-3 text-sm"
                                    >
                                        <div>
                                            <div className="font-medium">
                                                {d.title}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {docTypeLabel[d.doc_type] ??
                                                    d.doc_type}{' '}
                                                · {d.file_name}
                                                {d.expires_at
                                                    ? ` · Berlaku s.d. ${formatDateId(d.expires_at)}`
                                                    : ''}
                                            </div>
                                        </div>
                                        {d.download_url && (
                                            <Button
                                                asChild
                                                size="sm"
                                                variant="outline"
                                            >
                                                <a href={d.download_url}>
                                                    <Download className="mr-1.5 size-4" />
                                                    Unduh
                                                </a>
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </>
    );
}

KaryawanShow.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Karyawan', href: '/karyawan' },
        { title: 'Detail', href: '#' },
    ],
};
