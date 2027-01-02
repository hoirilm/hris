import { Link, router, useForm } from '@inertiajs/react';
import {
    GraduationCap,
    Lock,
    Phone,
    Plus,
    ShieldAlert,
    Trash2,
    Users,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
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
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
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
import {
    educationDegreeLabel,
    familyRelationshipLabel,
    formatDateId,
} from '@/lib/format';
import type {
    EducationRow,
    EmployeeAbilities,
    EmployeeDetail,
    FamilyMemberRow,
} from './types';

const maritalLabel: Record<string, string> = {
    single: 'Belum Menikah',
    married: 'Menikah',
    divorced: 'Cerai Hidup',
    widowed: 'Cerai Mati',
};

const genderLabel: Record<string, string> = {
    male: 'Laki-laki',
    female: 'Perempuan',
};

export function GeneralInfoPanel({
    employee,
    familyMembers,
    educations,
    abilities,
    renderPiiRow,
}: {
    employee: EmployeeDetail;
    familyMembers: FamilyMemberRow[];
    educations: EducationRow[];
    abilities: EmployeeAbilities;
    renderPiiRow: (
        label: string,
        field: 'nik' | 'npwp' | 'bank_account_number',
        masked: string | null,
    ) => React.ReactNode;
}) {
    const canEditPersonal = abilities.edit_personal;
    const [familyOpen, setFamilyOpen] = useState(false);
    const [eduOpen, setEduOpen] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState<{
        kind: 'family' | 'education';
        id: number;
        label: string;
    } | null>(null);
    const [deleting, setDeleting] = useState(false);

    const familyForm = useForm({
        full_name: '',
        relationship: 'spouse',
        birth_date: '',
        nik: '',
        phone: '',
        is_emergency_contact: false,
        is_bpjs_dependent: false,
        notes: '',
    });

    const eduForm = useForm({
        degree: 's1',
        institution: '',
        major: '',
        start_year: '',
        end_year: '',
        gpa: '',
        notes: '',
    });

    const submitFamily = (e: React.FormEvent) => {
        e.preventDefault();
        familyForm.post(`/karyawan/${employee.public_id}/keluarga`, {
            preserveScroll: true,
            onSuccess: () => {
                setFamilyOpen(false);
                familyForm.reset();
            },
        });
    };

    const submitEdu = (e: React.FormEvent) => {
        e.preventDefault();
        eduForm.post(`/karyawan/${employee.public_id}/edukasi`, {
            preserveScroll: true,
            onSuccess: () => {
                setEduOpen(false);
                eduForm.reset();
            },
        });
    };

    const confirmDelete = () => {
        if (!deleteTarget) return;
        setDeleting(true);
        const url =
            deleteTarget.kind === 'family'
                ? `/karyawan/${employee.public_id}/keluarga/${deleteTarget.id}`
                : `/karyawan/${employee.public_id}/edukasi/${deleteTarget.id}`;
        router.delete(url, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    };

    return (
        <div className="space-y-5">
            {/* Kepegawaian & Identitas Pribadi */}
            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">
                            Informasi Kepegawaian
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-y-3 text-sm">
                        <span className="text-muted-foreground">
                            Email Kerja
                        </span>
                        <span className="truncate font-medium">
                            {employee.work_email}
                        </span>
                        <span className="text-muted-foreground">Cabang</span>
                        <span>{employee.branch?.name ?? '-'}</span>
                        <span className="text-muted-foreground">
                            Departemen
                        </span>
                        <span>{employee.department?.name ?? '-'}</span>
                        <span className="text-muted-foreground">Jabatan</span>
                        <span>{employee.job_position?.name ?? '-'}</span>
                        <span className="text-muted-foreground">
                            Atasan Langsung
                        </span>
                        <span>
                            {employee.manager ? (
                                <Link
                                    href={`/karyawan/${employee.manager.public_id}`}
                                    className="text-primary hover:underline"
                                >
                                    {employee.manager.full_name}
                                </Link>
                            ) : (
                                '-'
                            )}
                        </span>
                        <span className="text-muted-foreground">
                            PIN Fingerprint
                        </span>
                        <span className="font-mono">
                            {employee.fingerprint_pin ?? '-'}
                        </span>
                        <span className="text-muted-foreground">
                            Tanggal Bergabung
                        </span>
                        <span>{formatDateId(employee.join_date)}</span>
                        <span className="text-muted-foreground">
                            Berakhir Kontrak
                        </span>
                        <span>{formatDateId(employee.contract_end_date)}</span>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Lock className="size-4" />
                            Identitas Pribadi
                        </CardTitle>
                        <CardDescription>
                            NIK disimpan terenkripsi (AES-256) dan disamarkan.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 items-center gap-y-3 text-sm">
                        {renderPiiRow('NIK', 'nik', employee.nik_masked)}
                        <span className="text-muted-foreground">No. HP</span>
                        <span>{employee.phone ?? '-'}</span>
                        <span className="text-muted-foreground">
                            Jenis Kelamin
                        </span>
                        <span>
                            {employee.gender
                                ? (genderLabel[employee.gender] ??
                                  employee.gender)
                                : '-'}
                        </span>
                        <span className="text-muted-foreground">
                            Tanggal Lahir
                        </span>
                        <span>{formatDateId(employee.birth_date)}</span>
                        <span className="text-muted-foreground">
                            Status Pernikahan
                        </span>
                        <span>
                            {employee.marital_status
                                ? (maritalLabel[employee.marital_status] ??
                                  employee.marital_status)
                                : '-'}
                        </span>
                        <span className="text-muted-foreground">Alamat</span>
                        <span className="leading-relaxed">
                            {employee.address ?? '-'}
                        </span>
                    </CardContent>
                </Card>
            </div>

            {/* Info Keluarga */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Users className="size-4 text-primary" />
                            Info Keluarga & Kontak Darurat
                        </CardTitle>
                        <CardDescription>
                            Data pasangan, anak, orang tua, kontak darurat, dan
                            tanggungan BPJS.
                        </CardDescription>
                    </div>
                    {canEditPersonal && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setFamilyOpen(true)}
                        >
                            <Plus className="size-4" />
                            Tambah Keluarga
                        </Button>
                    )}
                </CardHeader>
                <CardContent>
                    {familyMembers.length === 0 ? (
                        <EmptyState
                            icon={Users}
                            title="Belum ada data keluarga"
                            description="Tambahkan anggota keluarga atau kontak darurat untuk keperluan administrasi HR dan BPJS."
                        />
                    ) : (
                        <div className="divide-y divide-border/70">
                            {familyMembers.map((m) => (
                                <div
                                    key={m.id}
                                    className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm"
                                >
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2 font-medium">
                                            <span>{m.full_name}</span>
                                            <Badge variant="outline">
                                                {familyRelationshipLabel[
                                                    m.relationship
                                                ] ?? m.relationship}
                                            </Badge>
                                            {m.is_emergency_contact && (
                                                <Badge
                                                    variant="warning"
                                                    className="gap-1 text-[11px]"
                                                >
                                                    <ShieldAlert className="size-3" />
                                                    Kontak Darurat
                                                </Badge>
                                            )}
                                            {m.is_bpjs_dependent && (
                                                <Badge
                                                    variant="info"
                                                    className="text-[11px]"
                                                >
                                                    Tanggungan BPJS
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                                            {m.birth_date && (
                                                <span>
                                                    Lahir:{' '}
                                                    {formatDateId(m.birth_date)}
                                                </span>
                                            )}
                                            {m.phone && (
                                                <span className="inline-flex items-center gap-1">
                                                    <Phone className="size-3" />
                                                    {m.phone}
                                                </span>
                                            )}
                                            {m.nik_masked && (
                                                <span className="font-mono">
                                                    NIK: {m.nik_masked}
                                                </span>
                                            )}
                                            {m.notes && <span>{m.notes}</span>}
                                        </div>
                                    </div>
                                    {canEditPersonal && (
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            className="size-8 text-muted-foreground hover:text-destructive"
                                            aria-label={`Hapus ${m.full_name}`}
                                            onClick={() =>
                                                setDeleteTarget({
                                                    kind: 'family',
                                                    id: m.id,
                                                    label: m.full_name,
                                                })
                                            }
                                        >
                                            <Trash2 className="size-4" />
                                        </Button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Info Edukasi */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <GraduationCap className="size-4 text-primary" />
                            Info Edukasi & Riwayat Pendidikan
                        </CardTitle>
                        <CardDescription>
                            Latar belakang pendidikan formal dari jenjang SMA
                            hingga perguruan tinggi.
                        </CardDescription>
                    </div>
                    {canEditPersonal && (
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEduOpen(true)}
                        >
                            <Plus className="size-4" />
                            Tambah Pendidikan
                        </Button>
                    )}
                </CardHeader>
                <CardContent>
                    {educations.length === 0 ? (
                        <EmptyState
                            icon={GraduationCap}
                            title="Belum ada riwayat pendidikan"
                            description="Tambahkan jenjang pendidikan formal karyawan."
                        />
                    ) : (
                        <div className="divide-y divide-border/70">
                            {educations.map((ed) => (
                                <div
                                    key={ed.id}
                                    className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm"
                                >
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2 font-medium">
                                            <Badge variant="outline">
                                                {educationDegreeLabel[
                                                    ed.degree
                                                ] ?? ed.degree}
                                            </Badge>
                                            <span>{ed.institution}</span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                                            {ed.major && (
                                                <span>{ed.major}</span>
                                            )}
                                            {(ed.start_year || ed.end_year) && (
                                                <span className="tabular-nums">
                                                    {ed.start_year ?? '?'} –{' '}
                                                    {ed.end_year ?? 'Sekarang'}
                                                </span>
                                            )}
                                            {ed.gpa && (
                                                <span>
                                                    IPK / Nilai: {ed.gpa}
                                                </span>
                                            )}
                                            {ed.notes && (
                                                <span>{ed.notes}</span>
                                            )}
                                        </div>
                                    </div>
                                    {canEditPersonal && (
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            className="size-8 text-muted-foreground hover:text-destructive"
                                            aria-label={`Hapus ${ed.institution}`}
                                            onClick={() =>
                                                setDeleteTarget({
                                                    kind: 'education',
                                                    id: ed.id,
                                                    label: ed.institution,
                                                })
                                            }
                                        >
                                            <Trash2 className="size-4" />
                                        </Button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Dialog Tambah Keluarga */}
            <Dialog open={familyOpen} onOpenChange={setFamilyOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Tambah Anggota Keluarga</DialogTitle>
                        <DialogDescription>
                            NIK disimpan terenkripsi dan otomatis disamarkan.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={submitFamily} className="space-y-3">
                        <div className="grid gap-1.5">
                            <Label>Nama Lengkap *</Label>
                            <Input
                                value={familyForm.data.full_name}
                                onChange={(e) =>
                                    familyForm.setData(
                                        'full_name',
                                        e.target.value,
                                    )
                                }
                                required
                            />
                            <InputError message={familyForm.errors.full_name} />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Hubungan *</Label>
                                <Select
                                    value={familyForm.data.relationship}
                                    onValueChange={(v) =>
                                        familyForm.setData('relationship', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(
                                            familyRelationshipLabel,
                                        ).map(([k, v]) => (
                                            <SelectItem key={k} value={k}>
                                                {v}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Tanggal Lahir</Label>
                                <Input
                                    type="date"
                                    value={familyForm.data.birth_date}
                                    onChange={(e) =>
                                        familyForm.setData(
                                            'birth_date',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1.5">
                                <Label>No. HP</Label>
                                <Input
                                    value={familyForm.data.phone}
                                    onChange={(e) =>
                                        familyForm.setData(
                                            'phone',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="0812..."
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>NIK (Opsional)</Label>
                                <Input
                                    value={familyForm.data.nik}
                                    onChange={(e) =>
                                        familyForm.setData(
                                            'nik',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="16 digit NIK"
                                />
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-4 pt-1">
                            <label className="flex items-center gap-2 text-sm">
                                <Checkbox
                                    checked={
                                        familyForm.data.is_emergency_contact
                                    }
                                    onCheckedChange={(v) =>
                                        familyForm.setData(
                                            'is_emergency_contact',
                                            Boolean(v),
                                        )
                                    }
                                />
                                Kontak Darurat
                            </label>
                            <label className="flex items-center gap-2 text-sm">
                                <Checkbox
                                    checked={familyForm.data.is_bpjs_dependent}
                                    onCheckedChange={(v) =>
                                        familyForm.setData(
                                            'is_bpjs_dependent',
                                            Boolean(v),
                                        )
                                    }
                                />
                                Tanggungan BPJS
                            </label>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Catatan</Label>
                            <Input
                                value={familyForm.data.notes}
                                onChange={(e) =>
                                    familyForm.setData('notes', e.target.value)
                                }
                                placeholder="Keterangan tambahan"
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setFamilyOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={familyForm.processing}
                            >
                                {familyForm.processing && <Spinner />}
                                Simpan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Dialog Tambah Edukasi */}
            <Dialog open={eduOpen} onOpenChange={setEduOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Tambah Riwayat Pendidikan</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={submitEdu} className="space-y-3">
                        <div className="grid grid-cols-3 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Jenjang *</Label>
                                <Select
                                    value={eduForm.data.degree}
                                    onValueChange={(v) =>
                                        eduForm.setData('degree', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(
                                            educationDegreeLabel,
                                        ).map(([k, v]) => (
                                            <SelectItem key={k} value={k}>
                                                {v}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="col-span-2 grid gap-1.5">
                                <Label>Institusi / Sekolah *</Label>
                                <Input
                                    value={eduForm.data.institution}
                                    onChange={(e) =>
                                        eduForm.setData(
                                            'institution',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Contoh: Universitas Indonesia"
                                    required
                                />
                                <InputError
                                    message={eduForm.errors.institution}
                                />
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Jurusan / Program Studi</Label>
                            <Input
                                value={eduForm.data.major}
                                onChange={(e) =>
                                    eduForm.setData('major', e.target.value)
                                }
                                placeholder="Contoh: Teknik Informatika"
                            />
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                            <div className="grid gap-1.5">
                                <Label>Tahun Masuk</Label>
                                <Input
                                    type="number"
                                    min={1950}
                                    max={2100}
                                    value={eduForm.data.start_year}
                                    onChange={(e) =>
                                        eduForm.setData(
                                            'start_year',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="2018"
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>Tahun Lulus</Label>
                                <Input
                                    type="number"
                                    min={1950}
                                    max={2100}
                                    value={eduForm.data.end_year}
                                    onChange={(e) =>
                                        eduForm.setData(
                                            'end_year',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="2022"
                                />
                            </div>
                            <div className="grid gap-1.5">
                                <Label>IPK / Nilai</Label>
                                <Input
                                    value={eduForm.data.gpa}
                                    onChange={(e) =>
                                        eduForm.setData('gpa', e.target.value)
                                    }
                                    placeholder="3.75"
                                />
                            </div>
                        </div>
                        <div className="grid gap-1.5">
                            <Label>Catatan</Label>
                            <Input
                                value={eduForm.data.notes}
                                onChange={(e) =>
                                    eduForm.setData('notes', e.target.value)
                                }
                                placeholder="Opsional"
                            />
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEduOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={eduForm.processing}>
                                {eduForm.processing && <Spinner />}
                                Simpan
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={deleteTarget !== null}
                onOpenChange={(o) => !o && setDeleteTarget(null)}
                title={
                    deleteTarget?.kind === 'family'
                        ? 'Hapus Anggota Keluarga?'
                        : 'Hapus Riwayat Pendidikan?'
                }
                description={`Data "${deleteTarget?.label}" akan dihapus permanen.`}
                confirmLabel="Ya, Hapus"
                loading={deleting}
                onConfirm={confirmDelete}
            />
        </div>
    );
}
