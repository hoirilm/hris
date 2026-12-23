import { Head } from '@inertiajs/react';
import { Database, Layers } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type Props = {
    title: string;
    phase: string;
    summary: string;
    tablesReady: string[];
};

export default function RoadmapModule({ title, phase, summary, tablesReady }: Props) {
    return (
        <>
            <Head title={title} />
            <div className="flex flex-1 flex-col gap-5 p-4 md:p-6">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
                        <Badge variant="secondary">{phase}</Badge>
                    </div>
                    <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{summary}</p>
                </div>

                <Card className="max-w-2xl">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Database className="size-4" />
                            Fondasi Database Sudah Siap di PostgreSQL
                        </CardTitle>
                        <CardDescription>Seluruh tabel modul ini telah dimigrasi dan siap digunakan saat masuk {phase}.</CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-2">
                        {tablesReady.map((tbl) => (
                            <Badge key={tbl} variant="outline" className="font-mono text-xs">
                                <Layers className="mr-1 size-3" />
                                {tbl}
                            </Badge>
                        ))}
                    </CardContent>
                </Card>
            </div>
        </>
    );
}
