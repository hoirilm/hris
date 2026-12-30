import { Head, Link, useForm, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    Briefcase,
    Check,
    Lock,
    User,
    Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import InputError from '@/components/input-error';
import { RupiahInput } from '@/components/rupiah-input';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import { npwpTypeLabel } from '@/lib/format';

type OptionItem = {
    id: number;
    code?: string;
    name?: string;
    full_name?: string;
    nip?: string;
};

type EmployeeEdit = {
    public_id: string;
    branch_id: number;
    department_id: number | null;
    job_position_id: number | null;
    manager_id: number | null;
    nip: string;
    fingerprint_pin: string | null;
    full_name: string;
    work_email: string;
    phone: string | null;
    gender: string | null;
    birth_date: string | null;
    marital_status: string | null;
    address: string | null;
    nik_masked: string | null;
    npwp_masked: string | null;
    npwp_type: string | null;
    bank_name: string | null;
    bank_branch: string | null;
    bank_account_holder: string | null;
    bank_account_masked: string | null;
    employment_status: string;
    work_mode: string;
    join_date: string | null;
    contract_end_date: string | null;
    resign_date: string | null;
    ptkp_status: string;
    bpjs_kes_active: boolean;
    bpjs_kes_number: string | null;
    bpjs_kes_faskes: string | null;
    bpjs_kes_family_count: number | null;
    bpjs_tk_active: boolean;
    bpjs_tk_number: string | null;
    bpjs_tk_npp: string | null;
    bpjs_tk_jht_active: boolean | null;
    bpjs_tk_jp_active: boolean | null;
    bpjs_tk_jkk_active: boolean | null;
    bpjs_tk_jkm_active: boolean | null;
    is_active: boolean;
};

type Props = {
    employee: EmployeeEdit | null;
    options: {
        branches: OptionItem[];
        departments: OptionItem[];
        positions: OptionItem[];
        managers: OptionItem[];
    };
};

type StepMeta = {
    id: string;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    fields: string[];
};

export default function KaryawanForm({ employee, options }: Props) {
    const isEdit = employee !== null;
    const { auth } = usePage().props;
    const canSetComp = !isEdit && auth.user.permissions?.view_compensation;

    const steps = useMemo<StepMeta[]>(() => {
        const list: StepMeta[] = [
            {
                id: 'identity',
                title: 'Identitas',
                description: 'Nama, email, NIP & kontak dasar',
                icon: User,
                fields: [
                    'full_name',
                    'work_email',
                    'nip',
                    'fingerprint_pin',
                    'phone',
                ],
            },
            {
                id: 'placement',
                title: 'Penempatan',
                description: 'Cabang, jabatan, atasan & kontrak',
                icon: Briefcase,
                fields: [
                    'branch_id',
                    'department_id',
                    'job_position_id',
                    'manager_id',
                    'work_mode',
                    'employment_status',
                    'join_date',
                    'contract_end_date',
                    'resign_date',
                ],
            },
            {
                id: 'sensitive',
                title: 'Pajak & BPJS',
                description: 'NIK, NPWP, PTKP & rekening bank',
                icon: Lock,
                fields: [
                    'nik',
                    'npwp',
                    'npwp_type',
                    'ptkp_status',
                    'bank_name',
                    'bank_branch',
                    'bank_account_holder',
                    'bank_account_number',
                    'bpjs_kes_number',
                    'bpjs_kes_faskes',
                    'bpjs_kes_family_count',
                    'bpjs_tk_number',
                    'bpjs_tk_npp',
                ],
            },
        ];

        if (canSetComp) {
            list.push({
                id: 'compensation',
                title: 'Kompensasi',
                description: 'Gaji pokok & tunjangan awal',
                icon: Wallet,
                fields: [
                    'base_salary',
                    'fixed_allowance',
                    'daily_meal_allowance',
                    'daily_transport_allow',
                ],
            });
        }

        return list;
    }, [canSetComp]);

    const [stepIdx, setStepIdx] = useState(0);
    const [localErrors, setLocalErrors] = useState<Record<string, string>>({});

    const form = useForm({
        branch_id: employee
            ? String(employee.branch_id)
            : String(options.branches[0]?.id ?? ''),
        department_id: employee?.department_id
            ? String(employee.department_id)
            : '',
        job_position_id: employee?.job_position_id
            ? String(employee.job_position_id)
            : '',
        manager_id: employee?.manager_id ? String(employee.manager_id) : '',
        nip: employee?.nip ?? '',
        fingerprint_pin: employee?.fingerprint_pin ?? '',
        full_name: employee?.full_name ?? '',
        work_email: employee?.work_email ?? '',
        phone: employee?.phone ?? '',
        gender: employee?.gender ?? '',
        birth_date: employee?.birth_date ?? '',
        marital_status: employee?.marital_status ?? '',
        address: employee?.address ?? '',
        nik: '',
        npwp: '',
        npwp_type: employee?.npwp_type ?? 'personal',
        bank_name: employee?.bank_name ?? '',
        bank_branch: employee?.bank_branch ?? '',
        bank_account_holder: employee?.bank_account_holder ?? '',
        bank_account_number: '',
        employment_status: employee?.employment_status ?? 'pkwtt',
        work_mode: employee?.work_mode ?? 'hybrid',
        join_date: employee?.join_date ?? new Date().toISOString().slice(0, 10),
        contract_end_date: employee?.contract_end_date ?? '',
        resign_date: employee?.resign_date ?? '',
        ptkp_status: employee?.ptkp_status ?? 'TK/0',
        bpjs_kes_active: employee?.bpjs_kes_active ?? true,
        bpjs_kes_number: employee?.bpjs_kes_number ?? '',
        bpjs_kes_faskes: employee?.bpjs_kes_faskes ?? '',
        bpjs_kes_family_count: String(employee?.bpjs_kes_family_count ?? 0),
        bpjs_tk_active: employee?.bpjs_tk_active ?? true,
        bpjs_tk_number: employee?.bpjs_tk_number ?? '',
        bpjs_tk_npp: employee?.bpjs_tk_npp ?? '',
        bpjs_tk_jht_active: employee?.bpjs_tk_jht_active ?? true,
        bpjs_tk_jp_active: employee?.bpjs_tk_jp_active ?? true,
        bpjs_tk_jkk_active: employee?.bpjs_tk_jkk_active ?? true,
        bpjs_tk_jkm_active: employee?.bpjs_tk_jkm_active ?? true,
        is_active: employee?.is_active ?? true,
        base_salary: '',
        fixed_allowance: '0',
        daily_meal_allowance: '35000',
        daily_transport_allow: '25000',
    });

    const getError = (field: string): string | undefined =>
        localErrors[field] ??
        (form.errors as Record<string, string | undefined>)[field];

    const validateStep = (idx: number): boolean => {
        const errs: Record<string, string> = {};
        if (idx === 0) {
            if (!form.data.full_name.trim()) {
                errs.full_name = 'Nama lengkap wajib diisi.';
            }
            if (
                !form.data.work_email.trim() ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.data.work_email)
            ) {
                errs.work_email = 'Masukkan alamat email kerja yang valid.';
            }
            if (!form.data.nip.trim()) {
                errs.nip = 'NIP wajib diisi.';
            }
        } else if (idx === 1) {
            if (!form.data.branch_id) {
                errs.branch_id = 'Pilih cabang penempatan.';
            }
            if (!form.data.join_date) {
                errs.join_date = 'Tanggal bergabung wajib diisi.';
            }
            if (
                form.data.contract_end_date &&
                form.data.contract_end_date < form.data.join_date
            ) {
                errs.contract_end_date =
                    'Tanggal akhir kontrak tidak boleh lebih awal dari tanggal bergabung.';
            }
        } else if (idx === 2) {
            if (form.data.nik && !/^\d{16}$/.test(form.data.nik)) {
                errs.nik = 'NIK harus terdiri dari tepat 16 digit angka.';
            }
        }
        setLocalErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const goNext = () => {
        if (!validateStep(stepIdx)) return;
        setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    };

    const goBack = () => {
        setLocalErrors({});
        setStepIdx((prev) => Math.max(0, prev - 1));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (stepIdx < steps.length - 1) {
            goNext();
            return;
        }
        if (!validateStep(stepIdx)) return;

        const opts = {
            onError: (serverErrors: Record<string, string>) => {
                const errorKeys = Object.keys(serverErrors);
                const firstBadStep = steps.findIndex((s) =>
                    s.fields.some((f) => errorKeys.includes(f)),
                );
                if (firstBadStep !== -1) {
                    setStepIdx(firstBadStep);
                }
            },
        };

        if (isEdit && employee) {
            form.transform((d) => ({
                ...d,
                bpjs_kes_family_count: Number(d.bpjs_kes_family_count || 0),
            }));
            form.put(`/karyawan/${employee.public_id}`, opts);
        } else {
            form.transform((d) => ({
                ...d,
                bpjs_kes_family_count: Number(d.bpjs_kes_family_count || 0),
            }));
            form.post('/karyawan', opts);
        }
    };

    const currentStep = steps[stepIdx];
    const stepHasServerError = (s: StepMeta) =>
        s.fields.some((f) =>
            Boolean((form.errors as Record<string, string | undefined>)[f]),
        );

    return (
        <>
            <Head
                title={
                    isEdit ? `Ubah ${employee?.full_name}` : 'Tambah Karyawan'
                }
            />
            <form
                onSubmit={handleSubmit}
                className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-6"
            >
                <div className="flex flex-col gap-1">
                    <h1 className="text-2xl font-semibold tracking-tight">
                        {isEdit ? 'Ubah Data Karyawan' : 'Tambah Karyawan Baru'}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Formulir bertahap — NIK, NPWP, dan rekening bank
                        dienkripsi otomatis (AES-256) sebelum disimpan.
                    </p>
                </div>

                {/* Clickable Stepper Progress */}
                <ol
                    className={`grid gap-2 sm:grid-cols-2 ${steps.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4'}`}
                    aria-label="Tahapan formulir karyawan"
                >
                    {steps.map((step, i) => {
                        const Icon = step.icon;
                        const active = i === stepIdx;
                        const completed = i < stepIdx;
                        const hasErr = stepHasServerError(step);
                        return (
                            <li key={step.id}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (
                                            i <= stepIdx ||
                                            validateStep(stepIdx)
                                        ) {
                                            setStepIdx(i);
                                        }
                                    }}
                                    className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all ${
                                        active
                                            ? 'border-primary bg-primary/8 shadow-xs'
                                            : hasErr
                                              ? 'border-destructive/60 bg-destructive/5'
                                              : 'border-border/80 bg-card hover:border-primary/40'
                                    }`}
                                >
                                    <span
                                        className={`flex size-8 shrink-0 items-center justify-center rounded-xl text-xs font-semibold ${
                                            hasErr
                                                ? 'bg-destructive text-white'
                                                : active
                                                  ? 'bg-primary text-primary-foreground'
                                                  : completed
                                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                    : 'bg-muted text-muted-foreground'
                                        }`}
                                    >
                                        {hasErr ? (
                                            <AlertCircle className="size-4" />
                                        ) : completed ? (
                                            <Check className="size-4" />
                                        ) : (
                                            <Icon className="size-4" />
                                        )}
                                    </span>
                                    <span className="min-w-0">
                                        <span className="block truncate text-sm font-semibold">
                                            {i + 1}. {step.title}
                                        </span>
                                        <span className="block truncate text-[11px] text-muted-foreground">
                                            {step.description}
                                        </span>
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ol>

                {/* Step 1: Identitas */}
                {currentStep.id === 'identity' && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                Identitas & Kontak Utama
                            </CardTitle>
                            <CardDescription>
                                Informasi dasar yang tampil di direktori dan
                                bagan organisasi.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="full_name">
                                    Nama Lengkap *
                                </Label>
                                <Input
                                    id="full_name"
                                    value={form.data.full_name}
                                    onChange={(e) => {
                                        form.setData(
                                            'full_name',
                                            e.target.value,
                                        );
                                        setLocalErrors((p) => ({
                                            ...p,
                                            full_name: '',
                                        }));
                                    }}
                                    placeholder="Nama sesuai KTP"
                                />
                                <InputError message={getError('full_name')} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="work_email">
                                    Email Kerja *
                                </Label>
                                <Input
                                    id="work_email"
                                    type="email"
                                    value={form.data.work_email}
                                    onChange={(e) => {
                                        form.setData(
                                            'work_email',
                                            e.target.value,
                                        );
                                        setLocalErrors((p) => ({
                                            ...p,
                                            work_email: '',
                                        }));
                                    }}
                                    placeholder="nama@perusahaan.co.id"
                                />
                                <InputError message={getError('work_email')} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="nip">NIP *</Label>
                                <Input
                                    id="nip"
                                    value={form.data.nip}
                                    onChange={(e) => {
                                        form.setData('nip', e.target.value);
                                        setLocalErrors((p) => ({
                                            ...p,
                                            nip: '',
                                        }));
                                    }}
                                    placeholder="EMP-013"
                                />
                                <InputError message={getError('nip')} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="fingerprint_pin">
                                    PIN Mesin Fingerprint
                                </Label>
                                <Input
                                    id="fingerprint_pin"
                                    value={form.data.fingerprint_pin}
                                    onChange={(e) =>
                                        form.setData(
                                            'fingerprint_pin',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="Opsional (unik per cabang)"
                                />
                                <InputError
                                    message={getError('fingerprint_pin')}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="phone">No. HP / WhatsApp</Label>
                                <Input
                                    id="phone"
                                    value={form.data.phone}
                                    onChange={(e) =>
                                        form.setData('phone', e.target.value)
                                    }
                                    placeholder="0812xxxxxxxx"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label>Jenis Kelamin</Label>
                                <Select
                                    value={form.data.gender || 'none'}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'gender',
                                            v === 'none' ? '' : v,
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            Belum diisi
                                        </SelectItem>
                                        <SelectItem value="male">
                                            Laki-laki
                                        </SelectItem>
                                        <SelectItem value="female">
                                            Perempuan
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="birth_date">
                                    Tanggal Lahir
                                </Label>
                                <Input
                                    id="birth_date"
                                    type="date"
                                    value={form.data.birth_date}
                                    onChange={(e) =>
                                        form.setData(
                                            'birth_date',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label>Status Pernikahan</Label>
                                <Select
                                    value={form.data.marital_status || 'none'}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'marital_status',
                                            v === 'none' ? '' : v,
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            Belum diisi
                                        </SelectItem>
                                        <SelectItem value="single">
                                            Belum Menikah
                                        </SelectItem>
                                        <SelectItem value="married">
                                            Menikah
                                        </SelectItem>
                                        <SelectItem value="divorced">
                                            Cerai Hidup
                                        </SelectItem>
                                        <SelectItem value="widowed">
                                            Cerai Mati
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2 sm:col-span-2">
                                <Label htmlFor="address">Alamat Domisili</Label>
                                <Input
                                    id="address"
                                    value={form.data.address}
                                    onChange={(e) =>
                                        form.setData('address', e.target.value)
                                    }
                                    placeholder="Alamat tempat tinggal saat ini"
                                />
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Step 2: Penempatan & Kontrak */}
                {currentStep.id === 'placement' && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                Penempatan Cabang, Jabatan & Kontrak
                            </CardTitle>
                            <CardDescription>
                                Menentukan geofence absensi, hierarki approval,
                                serta pengingat akhir kontrak.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label>Cabang *</Label>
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
                                        {options.branches.map((b) => (
                                            <SelectItem
                                                key={b.id}
                                                value={String(b.id)}
                                            >
                                                {b.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={getError('branch_id')} />
                            </div>
                            <div className="grid gap-2">
                                <Label>Departemen</Label>
                                <Select
                                    value={form.data.department_id || 'none'}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'department_id',
                                            v === 'none' ? '' : v,
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih departemen" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            Tidak ada
                                        </SelectItem>
                                        {options.departments.map((d) => (
                                            <SelectItem
                                                key={d.id}
                                                value={String(d.id)}
                                            >
                                                {d.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label>Jabatan</Label>
                                <Select
                                    value={form.data.job_position_id || 'none'}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'job_position_id',
                                            v === 'none' ? '' : v,
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih jabatan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            Tidak ada
                                        </SelectItem>
                                        {options.positions.map((p) => (
                                            <SelectItem
                                                key={p.id}
                                                value={String(p.id)}
                                            >
                                                {p.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label>Atasan Langsung</Label>
                                <Select
                                    value={form.data.manager_id || 'none'}
                                    onValueChange={(v) =>
                                        form.setData(
                                            'manager_id',
                                            v === 'none' ? '' : v,
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih atasan" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">
                                            Tidak ada
                                        </SelectItem>
                                        {options.managers.map((m) => (
                                            <SelectItem
                                                key={m.id}
                                                value={String(m.id)}
                                            >
                                                {m.full_name} ({m.nip})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label>Mode Kerja *</Label>
                                <Select
                                    value={form.data.work_mode}
                                    onValueChange={(v) =>
                                        form.setData('work_mode', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="wfo">
                                            WFO (Kantor)
                                        </SelectItem>
                                        <SelectItem value="hybrid">
                                            Hybrid
                                        </SelectItem>
                                        <SelectItem value="wfa">
                                            WFA (Remote)
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label>Status Karyawan *</Label>
                                <Select
                                    value={form.data.employment_status}
                                    onValueChange={(v) =>
                                        form.setData('employment_status', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="pkwtt">
                                            Tetap (PKWTT)
                                        </SelectItem>
                                        <SelectItem value="pkwt">
                                            Kontrak (PKWT)
                                        </SelectItem>
                                        <SelectItem value="probation">
                                            Probation
                                        </SelectItem>
                                        <SelectItem value="intern">
                                            Magang
                                        </SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="join_date">
                                    Tanggal Bergabung *
                                </Label>
                                <Input
                                    id="join_date"
                                    type="date"
                                    value={form.data.join_date}
                                    onChange={(e) =>
                                        form.setData(
                                            'join_date',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError message={getError('join_date')} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="contract_end_date">
                                    Berakhir Kontrak (Opsional)
                                </Label>
                                <Input
                                    id="contract_end_date"
                                    type="date"
                                    value={form.data.contract_end_date}
                                    onChange={(e) =>
                                        form.setData(
                                            'contract_end_date',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError
                                    message={getError('contract_end_date')}
                                />
                            </div>
                            {isEdit && (
                                <div className="grid gap-2">
                                    <Label htmlFor="resign_date">
                                        Tanggal Resign (Opsional)
                                    </Label>
                                    <Input
                                        id="resign_date"
                                        type="date"
                                        value={form.data.resign_date}
                                        onChange={(e) =>
                                            form.setData(
                                                'resign_date',
                                                e.target.value,
                                            )
                                        }
                                    />
                                    <InputError
                                        message={getError('resign_date')}
                                    />
                                </div>
                            )}
                        </CardContent>
                    </Card>
                )}

                {/* Step 3: Pajak, BPJS & Sensitif */}
                {currentStep.id === 'sensitive' && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Lock className="size-4 text-primary" />
                                Data Sensitif, Pajak & Rekening
                            </CardTitle>
                            <CardDescription>
                                {isEdit
                                    ? 'Kosongkan kolom NIK, NPWP, atau No. Rekening jika tidak ingin mengubah data tersimpan.'
                                    : 'Disimpan terenkripsi (AES-256) dengan blind index HMAC-SHA256 untuk cek duplikasi NIK.'}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="nik">
                                    NIK (16 digit){' '}
                                    {employee?.nik_masked
                                        ? `· saat ini ${employee.nik_masked}`
                                        : ''}
                                </Label>
                                <Input
                                    id="nik"
                                    value={form.data.nik}
                                    onChange={(e) => {
                                        form.setData('nik', e.target.value);
                                        setLocalErrors((p) => ({
                                            ...p,
                                            nik: '',
                                        }));
                                    }}
                                    placeholder="3171xxxxxxxxxxxx"
                                    maxLength={16}
                                />
                                <InputError message={getError('nik')} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="npwp">
                                    NPWP{' '}
                                    {employee?.npwp_masked
                                        ? `· saat ini ${employee.npwp_masked}`
                                        : ''}
                                </Label>
                                <Input
                                    id="npwp"
                                    value={form.data.npwp}
                                    onChange={(e) =>
                                        form.setData('npwp', e.target.value)
                                    }
                                />
                                <InputError message={getError('npwp')} />
                            </div>
                            <div className="grid gap-2">
                                <Label>Jenis NPWP</Label>
                                <Select
                                    value={form.data.npwp_type || 'personal'}
                                    onValueChange={(v) =>
                                        form.setData('npwp_type', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {Object.entries(npwpTypeLabel).map(
                                            ([k, v]) => (
                                                <SelectItem key={k} value={k}>
                                                    {v}
                                                </SelectItem>
                                            ),
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label>Status PTKP *</Label>
                                <Select
                                    value={form.data.ptkp_status}
                                    onValueChange={(v) =>
                                        form.setData('ptkp_status', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {[
                                            'TK/0',
                                            'TK/1',
                                            'TK/2',
                                            'TK/3',
                                            'K/0',
                                            'K/1',
                                            'K/2',
                                            'K/3',
                                        ].map((p) => (
                                            <SelectItem key={p} value={p}>
                                                {p}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="bank_name">Nama Bank</Label>
                                <Input
                                    id="bank_name"
                                    value={form.data.bank_name}
                                    onChange={(e) =>
                                        form.setData(
                                            'bank_name',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="BCA / Mandiri / BNI / BRI"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="bank_branch">
                                    Kantor Cabang Bank
                                </Label>
                                <Input
                                    id="bank_branch"
                                    value={form.data.bank_branch}
                                    onChange={(e) =>
                                        form.setData(
                                            'bank_branch',
                                            e.target.value,
                                        )
                                    }
                                    placeholder="KCP Sudirman"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="bank_account_holder">
                                    Atas Nama Rekening
                                </Label>
                                <Input
                                    id="bank_account_holder"
                                    value={form.data.bank_account_holder}
                                    onChange={(e) =>
                                        form.setData(
                                            'bank_account_holder',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="bank_account_number">
                                    Nomor Rekening{' '}
                                    {employee?.bank_account_masked
                                        ? `· saat ini ${employee.bank_account_masked}`
                                        : ''}
                                </Label>
                                <Input
                                    id="bank_account_number"
                                    value={form.data.bank_account_number}
                                    onChange={(e) =>
                                        form.setData(
                                            'bank_account_number',
                                            e.target.value,
                                        )
                                    }
                                />
                            </div>

                            {/* Detail BPJS Kesehatan */}
                            <div className="space-y-3 rounded-xl border bg-muted/20 p-3.5 sm:col-span-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                        BPJS Kesehatan
                                    </span>
                                    <label className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            id="bpjs_kes"
                                            checked={form.data.bpjs_kes_active}
                                            onCheckedChange={(v) =>
                                                form.setData(
                                                    'bpjs_kes_active',
                                                    Boolean(v),
                                                )
                                            }
                                        />
                                        Peserta Aktif
                                    </label>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-3">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="bpjs_kes_number">
                                            No. Kartu BPJS Kes
                                        </Label>
                                        <Input
                                            id="bpjs_kes_number"
                                            value={form.data.bpjs_kes_number}
                                            onChange={(e) =>
                                                form.setData(
                                                    'bpjs_kes_number',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="000xxxxxxxxxx"
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="bpjs_kes_faskes">
                                            Faskes Tingkat 1
                                        </Label>
                                        <Input
                                            id="bpjs_kes_faskes"
                                            value={form.data.bpjs_kes_faskes}
                                            onChange={(e) =>
                                                form.setData(
                                                    'bpjs_kes_faskes',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Klinik / Puskesmas"
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="bpjs_kes_family_count">
                                            Jumlah Tanggungan
                                        </Label>
                                        <Input
                                            id="bpjs_kes_family_count"
                                            type="number"
                                            min={0}
                                            max={10}
                                            value={
                                                form.data.bpjs_kes_family_count
                                            }
                                            onChange={(e) =>
                                                form.setData(
                                                    'bpjs_kes_family_count',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Detail BPJS Ketenagakerjaan */}
                            <div className="space-y-3 rounded-xl border bg-muted/20 p-3.5 sm:col-span-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                        BPJS Ketenagakerjaan
                                    </span>
                                    <label className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            id="bpjs_tk"
                                            checked={form.data.bpjs_tk_active}
                                            onCheckedChange={(v) =>
                                                form.setData(
                                                    'bpjs_tk_active',
                                                    Boolean(v),
                                                )
                                            }
                                        />
                                        Peserta Aktif
                                    </label>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="bpjs_tk_number">
                                            No. KPJ / Peserta
                                        </Label>
                                        <Input
                                            id="bpjs_tk_number"
                                            value={form.data.bpjs_tk_number}
                                            onChange={(e) =>
                                                form.setData(
                                                    'bpjs_tk_number',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="11 digit KPJ"
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="bpjs_tk_npp">
                                            NPP Perusahaan
                                        </Label>
                                        <Input
                                            id="bpjs_tk_npp"
                                            value={form.data.bpjs_tk_npp}
                                            onChange={(e) =>
                                                form.setData(
                                                    'bpjs_tk_npp',
                                                    e.target.value,
                                                )
                                            }
                                            placeholder="Opsional"
                                        />
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-4 pt-1 text-sm">
                                    <label className="flex items-center gap-2">
                                        <Checkbox
                                            checked={
                                                form.data.bpjs_tk_jht_active
                                            }
                                            onCheckedChange={(v) =>
                                                form.setData(
                                                    'bpjs_tk_jht_active',
                                                    Boolean(v),
                                                )
                                            }
                                        />
                                        JHT
                                    </label>
                                    <label className="flex items-center gap-2">
                                        <Checkbox
                                            checked={
                                                form.data.bpjs_tk_jp_active
                                            }
                                            onCheckedChange={(v) =>
                                                form.setData(
                                                    'bpjs_tk_jp_active',
                                                    Boolean(v),
                                                )
                                            }
                                        />
                                        JP
                                    </label>
                                    <label className="flex items-center gap-2">
                                        <Checkbox
                                            checked={
                                                form.data.bpjs_tk_jkk_active
                                            }
                                            onCheckedChange={(v) =>
                                                form.setData(
                                                    'bpjs_tk_jkk_active',
                                                    Boolean(v),
                                                )
                                            }
                                        />
                                        JKK
                                    </label>
                                    <label className="flex items-center gap-2">
                                        <Checkbox
                                            checked={
                                                form.data.bpjs_tk_jkm_active
                                            }
                                            onCheckedChange={(v) =>
                                                form.setData(
                                                    'bpjs_tk_jkm_active',
                                                    Boolean(v),
                                                )
                                            }
                                        />
                                        JKM
                                    </label>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Step 4: Kompensasi Awal */}
                {currentStep.id === 'compensation' && canSetComp && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                Kompensasi Awal (Opsional)
                            </CardTitle>
                            <CardDescription>
                                Hanya terlihat oleh Super Admin dan
                                Payroll/Finance. Kosongkan jika akan diisi
                                menyusul dari halaman detail karyawan.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="base_salary">
                                    Gaji Pokok (Rp)
                                </Label>
                                <RupiahInput
                                    id="base_salary"
                                    value={form.data.base_salary}
                                    onValueChange={(v) =>
                                        form.setData('base_salary', v)
                                    }
                                    placeholder="8.000.000"
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="fixed_allowance">
                                    Tunjangan Tetap (Rp)
                                </Label>
                                <RupiahInput
                                    id="fixed_allowance"
                                    value={form.data.fixed_allowance}
                                    onValueChange={(v) =>
                                        form.setData('fixed_allowance', v)
                                    }
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="daily_meal_allowance">
                                    Uang Makan / Hari (Rp)
                                </Label>
                                <RupiahInput
                                    id="daily_meal_allowance"
                                    value={form.data.daily_meal_allowance}
                                    onValueChange={(v) =>
                                        form.setData('daily_meal_allowance', v)
                                    }
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="daily_transport_allow">
                                    Uang Transport / Hari (Rp)
                                </Label>
                                <RupiahInput
                                    id="daily_transport_allow"
                                    value={form.data.daily_transport_allow}
                                    onValueChange={(v) =>
                                        form.setData('daily_transport_allow', v)
                                    }
                                />
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* Navigation Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <Button asChild type="button" variant="ghost">
                            <Link
                                href={
                                    isEdit
                                        ? `/karyawan/${employee?.public_id}`
                                        : '/karyawan'
                                }
                            >
                                Batal
                            </Link>
                        </Button>
                        <span className="text-xs text-muted-foreground">
                            Langkah {stepIdx + 1} dari {steps.length}
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        {stepIdx > 0 && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={goBack}
                            >
                                <ArrowLeft className="size-4" />
                                Kembali
                            </Button>
                        )}
                        {stepIdx < steps.length - 1 ? (
                            <Button
                                key="wizard-next"
                                type="button"
                                onClick={goNext}
                            >
                                Lanjut
                                <ArrowRight className="size-4" />
                            </Button>
                        ) : (
                            <Button
                                key="wizard-submit"
                                type="submit"
                                disabled={form.processing}
                            >
                                {form.processing && <Spinner />}
                                {isEdit
                                    ? 'Simpan Perubahan'
                                    : 'Simpan Karyawan'}
                            </Button>
                        )}
                    </div>
                </div>
            </form>
        </>
    );
}

KaryawanForm.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Karyawan', href: '/karyawan' },
        { title: 'Formulir', href: '#' },
    ],
};
