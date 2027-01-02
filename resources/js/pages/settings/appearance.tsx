import { Head } from '@inertiajs/react';
import AppearanceTabs from '@/components/appearance-tabs';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { edit as editAppearance } from '@/routes/appearance';
import { edit as editProfile } from '@/routes/profile';

export default function Appearance() {
    return (
        <>
            <Head title="Tema Tampilan" />

            <Card>
                <CardHeader className="pb-4">
                    <CardTitle className="text-base">Tema Tampilan</CardTitle>
                    <CardDescription>
                        Pilih tampilan terang, gelap (Soft Slate Dimmed), atau
                        ikuti pengaturan sistem perangkat Anda.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <AppearanceTabs />
                </CardContent>
            </Card>
        </>
    );
}

Appearance.layout = {
    breadcrumbs: [
        { title: 'Beranda', href: '/beranda' },
        { title: 'Pengaturan', href: editProfile() },
        { title: 'Tema Tampilan', href: editAppearance() },
    ],
};
