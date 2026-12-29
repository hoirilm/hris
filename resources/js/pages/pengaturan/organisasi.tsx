import { Head, Link, useForm } from '@inertiajs/react';
import { Network, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';

type Props = {
    company: {
        name: string;
        legal_name: string | null;
        npwp: string | null;
        address: string | null;
        bpjs_tk_code: string | null;
        bpjs_kes_code: string | null;
    } | null;
    departments: Array<{
        id: number;
        code: string;
        name: string;
        active_employees_count: number;
    }>;
    positions: Array<{
        id: number;
        code: string;
        name: string;
        level_rank: number;
        level_name: string;
        active_employees_count: number;
    }>;
};

export default function PengaturanOrganisasi({
    company,
    departments,
    positions,
}: Props) {
    const deptForm = useForm({ code: '', name: '' });
    const posForm = useForm({
        code: '',
        name: '',
        level_rank: '1',
        level_name: 'Staff',
    });

    return (
        <>
            <Head title="Organisasi" />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h1 className="text-2xl font-semibold tracking-tight">
                            Organisasi
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Profil perusahaan, master departemen, dan jenjang
                            jabatan.
                        </p>
                    </div>
                    <Button asChild size="sm" variant="outline">
                        <Link href="/karyawan/bagan">
                            <Network className="size-4" />
                            Buka Bagan Organisasi
                        </Link>
                    </Button>
                </div>

                {company && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                {company.name}
                            </CardTitle>
                            <CardDescription>{company.address}</CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-wrap gap-3 text-sm">
                            <Badge variant="outline">
                                NPWP: {company.npwp ?? '-'}
                            </Badge>
                            <Badge variant="outline">
                                BPJS TK: {company.bpjs_tk_code ?? '-'}
                            </Badge>
                            <Badge variant="outline">
                                BPJS Kes: {company.bpjs_kes_code ?? '-'}
                            </Badge>
                        </CardContent>
                    </Card>
                )}

                <div className="grid gap-4 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                Departemen
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <form
                                className="flex gap-2"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    deptForm.post(
                                        '/pengaturan/organisasi/departemen',
                                        { onSuccess: () => deptForm.reset() },
                                    );
                                }}
                            >
                                <Input
                                    className="w-24"
                                    placeholder="KODE"
                                    value={deptForm.data.code}
                                    onChange={(e) =>
                                        deptForm.setData(
                                            'code',
                                            e.target.value.toUpperCase(),
                                        )
                                    }
                                    required
                                />
                                <Input
                                    className="flex-1"
                                    placeholder="Nama departemen baru"
                                    value={deptForm.data.name}
                                    onChange={(e) =>
                                        deptForm.setData('name', e.target.value)
                                    }
                                    required
                                />
                                <Button
                                    type="submit"
                                    size="sm"
                                    disabled={deptForm.processing}
                                >
                                    {deptForm.processing ? (
                                        <Spinner />
                                    ) : (
                                        <Plus className="size-4" />
                                    )}
                                </Button>
                            </form>
                            <div className="divide-y text-sm">
                                {departments.map((d) => (
                                    <div
                                        key={d.id}
                                        className="flex items-center justify-between py-2.5"
                                    >
                                        <div>
                                            <span className="font-medium">
                                                {d.name}
                                            </span>
                                            <span className="ml-2 text-xs text-muted-foreground">
                                                {d.code}
                                            </span>
                                        </div>
                                        <Badge variant="secondary">
                                            {d.active_employees_count} orang
                                        </Badge>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">
                                Jabatan & Level
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <form
                                className="grid grid-cols-12 gap-2"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    posForm.post(
                                        '/pengaturan/organisasi/jabatan',
                                        { onSuccess: () => posForm.reset() },
                                    );
                                }}
                            >
                                <Input
                                    className="col-span-3"
                                    placeholder="KODE"
                                    value={posForm.data.code}
                                    onChange={(e) =>
                                        posForm.setData(
                                            'code',
                                            e.target.value.toUpperCase(),
                                        )
                                    }
                                    required
                                />
                                <Input
                                    className="col-span-5"
                                    placeholder="Nama jabatan"
                                    value={posForm.data.name}
                                    onChange={(e) =>
                                        posForm.setData('name', e.target.value)
                                    }
                                    required
                                />
                                <Input
                                    className="col-span-2"
                                    type="number"
                                    min={1}
                                    max={6}
                                    value={posForm.data.level_rank}
                                    onChange={(e) =>
                                        posForm.setData(
                                            'level_rank',
                                            e.target.value,
                                        )
                                    }
                                    required
                                />
                                <Button
                                    className="col-span-2"
                                    type="submit"
                                    size="sm"
                                    disabled={posForm.processing}
                                >
                                    {posForm.processing ? (
                                        <Spinner />
                                    ) : (
                                        <Plus className="size-4" />
                                    )}
                                </Button>
                            </form>
                            <div className="divide-y text-sm">
                                {positions.map((p) => (
                                    <div
                                        key={p.id}
                                        className="flex items-center justify-between py-2.5"
                                    >
                                        <div>
                                            <span className="font-medium">
                                                {p.name}
                                            </span>
                                            <span className="ml-2 text-xs text-muted-foreground">
                                                Level {p.level_rank} ·{' '}
                                                {p.level_name}
                                            </span>
                                        </div>
                                        <Badge variant="secondary">
                                            {p.active_employees_count} orang
                                        </Badge>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </>
    );
}

PengaturanOrganisasi.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Organisasi', href: '/pengaturan/organisasi' },
    ],
};
