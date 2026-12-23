import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { Lock } from 'lucide-react';
import InputError from '@/components/input-error';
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

type OptionItem = { id: number; code?: string; name?: string; full_name?: string; nip?: string };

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
    bank_name: string | null;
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
    bpjs_tk_active: boolean;
    bpjs_tk_number: string | null;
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

export default function KaryawanForm({ employee, options }: Props) {
    const isEdit = employee !== null;
    const { auth } = usePage().props;
    const canSetComp = !isEdit && auth.user.permissions?.view_compensation;

    const form = useForm({
        branch_id: employee ? String(employee.branch_id) : String(options.branches[0]?.id ?? ''),
        department_id: employee?.department_id ? String(employee.department_id) : '',
        job_position_id: employee?.job_position_id ? String(employee.job_position_id) : '',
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
        bank_name: employee?.bank_name ?? '',
        bank_account_holder: employee?.bank_account_holder ?? '',
        bank_account_number: '',
        employment_status: employee?.employment_status ?? 'pkwtt',
        work_mode: employee?.work_mode ?? 'hybrid',
        join_date: employee?.join_date ?? new Date().toISOString().slice(0, 10),
        contract_end_date: employee?.contract_end_date ?? '',
        ptkp_status: employee?.ptkp_status ?? 'TK/0',
        bpjs_kes_active: employee?.bpjs_kes_active ?? true,
        bpjs_kes_number: employee?.bpjs_kes_number ?? '',
        bpjs_tk_active: employee?.bpjs_tk_active ?? true,
        bpjs_tk_number: employee?.bpjs_tk_number ?? '',
        is_active: employee?.is_active ?? true,
        base_salary: '',
        fixed_allowance: '0',
        daily_meal_allowance: '35000',
        daily_transport_allow: '25000',
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (isEdit && employee) {
            form.put(`/karyawan/${employee.public_id}`);
        } else {
            form.post('/karyawan');
        }
    };

    return (
        <>
            <Head title={isEdit ? `Ubah ${employee?.full_name}` : 'Tambah Karyawan'} />
            <form onSubmit={handleSubmit} className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 md:p-6">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">
                        {isEdit ? 'Ubah Data Karyawan' : 'Tambah Karyawan Baru'}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Kolom NIK, NPWP, dan nomor rekening dienkripsi otomatis sebelum masuk ke database.
                    </p>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle className="text-base">Identitas & Penempatan</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4 sm:grid-cols-2">
                        <div className="grid gap-2">
                            <Label htmlFor="full_name">Nama Lengkap *</Label>
                            <Input id="full_name" value={form.data.full_name} onChange={(e) => form.setData('full_name', e.target.value)} required />
                            <InputError message={form.errors.full_name} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="work_email">Email Kerja *</Label>
                            <Input id="work_email" type="email" value={form.data.work_email} onChange={(e) => form.setData('work_email', e.target.value)} required />
                            <InputError message={form.errors.work_email} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="nip">NIP *</Label>
                            <Input id="nip" value={form.data.nip} onChange={(e) => form.setData('nip', e.target.value)} placeholder="EMP-013" required />
                            <InputError message={form.errors.nip} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="fingerprint_pin">PIN Mesin Fingerprint</Label>
                            <Input id="fingerprint_pin" value={form.data.fingerprint_pin} onChange={(e) => form.setData('fingerprint_pin', e.target.value)} placeholder="Opsional (unik per cabang)" />
                            <InputError message={form.errors.fingerprint_pin} />
                        </div>
                        <div className="grid gap-2">
                            <Label>Cabang *</Label>
                            <Select value={form.data.branch_id} onValueChange={(v) => form.setData('branch_id', v)}>
                                <SelectTrigger><SelectValue placeholder="Pilih cabang" /></SelectTrigger>
                                <SelectContent>
                                    {options.branches.map((b) => (
                                        <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <InputError message={form.errors.branch_id} />
                        </div>
                        <div className="grid gap-2">
                            <Label>Departemen</Label>
                            <Select value={form.data.department_id || 'none'} onValueChange={(v) => form.setData('department_id', v === 'none' ? '' : v)}>
                                <SelectTrigger><SelectValue placeholder="Pilih departemen" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Tidak ada</SelectItem>
                                    {options.departments.map((d) => (
                                        <SelectItem key={d.id} value={String(d.id)}>{d.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label>Jabatan</Label>
                            <Select value={form.data.job_position_id || 'none'} onValueChange={(v) => form.setData('job_position_id', v === 'none' ? '' : v)}>
                                <SelectTrigger><SelectValue placeholder="Pilih jabatan" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Tidak ada</SelectItem>
                                    {options.positions.map((p) => (
                                        <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label>Atasan Langsung</Label>
                            <Select value={form.data.manager_id || 'none'} onValueChange={(v) => form.setData('manager_id', v === 'none' ? '' : v)}>
                                <SelectTrigger><SelectValue placeholder="Pilih atasan" /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="none">Tidak ada</SelectItem>
                                    {options.managers.map((m) => (
                                        <SelectItem key={m.id} value={String(m.id)}>{m.full_name} ({m.nip})</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="phone">No. HP / WhatsApp</Label>
                            <Input id="phone" value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label>Mode Kerja *</Label>
                            <Select value={form.data.work_mode} onValueChange={(v) => form.setData('work_mode', v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="wfo">WFO (Kantor)</SelectItem>
                                    <SelectItem value="hybrid">Hybrid</SelectItem>
                                    <SelectItem value="wfa">WFA (Remote)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label>Status Karyawan *</Label>
                            <Select value={form.data.employment_status} onValueChange={(v) => form.setData('employment_status', v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="pkwtt">Tetap (PKWTT)</SelectItem>
                                    <SelectItem value="pkwt">Kontrak (PKWT)</SelectItem>
                                    <SelectItem value="probation">Probation</SelectItem>
                                    <SelectItem value="intern">Magang</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="join_date">Tanggal Bergabung *</Label>
                            <Input id="join_date" type="date" value={form.data.join_date} onChange={(e) => form.setData('join_date', e.target.value)} required />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="contract_end_date">Berakhir Kontrak (Opsional)</Label>
                            <Input id="contract_end_date" type="date" value={form.data.contract_end_date} onChange={(e) => form.setData('contract_end_date', e.target.value)} />
                            <InputError message={form.errors.contract_end_date} />
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Lock className="size-4" />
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
                                NIK (16 digit) {employee?.nik_masked ? `· saat ini ${employee.nik_masked}` : ''}
                            </Label>
                            <Input id="nik" value={form.data.nik} onChange={(e) => form.setData('nik', e.target.value)} placeholder="3171xxxxxxxxxxxx" maxLength={16} />
                            <InputError message={form.errors.nik} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="npwp">
                                NPWP {employee?.npwp_masked ? `· saat ini ${employee.npwp_masked}` : ''}
                            </Label>
                            <Input id="npwp" value={form.data.npwp} onChange={(e) => form.setData('npwp', e.target.value)} />
                            <InputError message={form.errors.npwp} />
                        </div>
                        <div className="grid gap-2">
                            <Label>Status PTKP *</Label>
                            <Select value={form.data.ptkp_status} onValueChange={(v) => form.setData('ptkp_status', v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {['TK/0', 'TK/1', 'TK/2', 'TK/3', 'K/0', 'K/1', 'K/2', 'K/3'].map((p) => (
                                        <SelectItem key={p} value={p}>{p}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="bank_name">Nama Bank</Label>
                            <Input id="bank_name" value={form.data.bank_name} onChange={(e) => form.setData('bank_name', e.target.value)} placeholder="BCA / Mandiri / BNI / BRI" />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="bank_account_holder">Atas Nama Rekening</Label>
                            <Input id="bank_account_holder" value={form.data.bank_account_holder} onChange={(e) => form.setData('bank_account_holder', e.target.value)} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="bank_account_number">
                                Nomor Rekening {employee?.bank_account_masked ? `· saat ini ${employee.bank_account_masked}` : ''}
                            </Label>
                            <Input id="bank_account_number" value={form.data.bank_account_number} onChange={(e) => form.setData('bank_account_number', e.target.value)} />
                        </div>
                        <div className="flex items-center space-x-2">
                            <Checkbox id="bpjs_kes" checked={form.data.bpjs_kes_active} onCheckedChange={(v) => form.setData('bpjs_kes_active', Boolean(v))} />
                            <Label htmlFor="bpjs_kes">Peserta BPJS Kesehatan</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                            <Checkbox id="bpjs_tk" checked={form.data.bpjs_tk_active} onCheckedChange={(v) => form.setData('bpjs_tk_active', Boolean(v))} />
                            <Label htmlFor="bpjs_tk">Peserta BPJS Ketenagakerjaan</Label>
                        </div>
                    </CardContent>
                </Card>

                {canSetComp && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Kompensasi Awal (Opsional)</CardTitle>
                            <CardDescription>Hanya terlihat oleh Super Admin dan Payroll/Finance.</CardDescription>
                        </CardHeader>
                        <CardContent className="grid gap-4 sm:grid-cols-2">
                            <div className="grid gap-2">
                                <Label htmlFor="base_salary">Gaji Pokok (Rp)</Label>
                                <Input id="base_salary" type="number" min={0} value={form.data.base_salary} onChange={(e) => form.setData('base_salary', e.target.value)} placeholder="8000000" />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="fixed_allowance">Tunjangan Tetap (Rp)</Label>
                                <Input id="fixed_allowance" type="number" min={0} value={form.data.fixed_allowance} onChange={(e) => form.setData('fixed_allowance', e.target.value)} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="daily_meal_allowance">Uang Makan / Hari (Rp)</Label>
                                <Input id="daily_meal_allowance" type="number" min={0} value={form.data.daily_meal_allowance} onChange={(e) => form.setData('daily_meal_allowance', e.target.value)} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="daily_transport_allow">Uang Transport / Hari (Rp)</Label>
                                <Input id="daily_transport_allow" type="number" min={0} value={form.data.daily_transport_allow} onChange={(e) => form.setData('daily_transport_allow', e.target.value)} />
                            </div>
                        </CardContent>
                    </Card>
                )}

                <div className="flex items-center justify-end gap-3">
                    <Button asChild variant="outline">
                        <Link href={isEdit ? `/karyawan/${employee?.public_id}` : '/karyawan'}>Batal</Link>
                    </Button>
                    <Button type="submit" disabled={form.processing}>
                        {form.processing && <Spinner />}
                        {isEdit ? 'Simpan Perubahan' : 'Simpan Karyawan'}
                    </Button>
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
