import { Pencil, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { formatRupiah } from '@/lib/format';
import { type Category } from './types';

type Props = {
    categories: Category[];
    onAdd: () => void;
    onEdit: (cat: Category) => void;
};

export function CategoriesPanel({ categories, onAdd, onEdit }: Props) {
    return (
        <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <CardTitle className="text-base">
                        Master Kategori & Plafon
                    </CardTitle>
                    <CardDescription>
                        Mengatur batas klaim bulanan/tahunan, kewajiban unggah
                        struk, serta status objek PPh 21 saat digabung ke
                        payroll.
                    </CardDescription>
                </div>
                <Button size="sm" onClick={onAdd}>
                    <Plus className="size-4" />
                    Tambah Kategori
                </Button>
            </CardHeader>
            <CardContent>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b text-left text-xs text-muted-foreground">
                                <th className="py-2 pr-3 font-medium">
                                    Kategori
                                </th>
                                <th className="py-2 pr-3 font-medium">Kode</th>
                                <th className="py-2 pr-3 text-right font-medium">
                                    Plafon Bulanan
                                </th>
                                <th className="py-2 pr-3 text-right font-medium">
                                    Plafon Tahunan
                                </th>
                                <th className="py-2 pr-3 font-medium">
                                    Aturan
                                </th>
                                <th className="py-2 pr-3 font-medium">
                                    Status
                                </th>
                                <th className="py-2 text-right font-medium">
                                    Aksi
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/70">
                            {categories.map((cat) => (
                                <tr key={cat.id}>
                                    <td className="py-2.5 pr-3 font-medium">
                                        {cat.name}
                                    </td>
                                    <td className="py-2.5 pr-3 font-mono text-xs text-muted-foreground">
                                        {cat.code}
                                    </td>
                                    <td className="py-2.5 pr-3 text-right tabular-nums">
                                        {cat.monthly_limit !== null
                                            ? formatRupiah(cat.monthly_limit)
                                            : 'Bebas'}
                                    </td>
                                    <td className="py-2.5 pr-3 text-right tabular-nums">
                                        {cat.annual_limit !== null
                                            ? formatRupiah(cat.annual_limit)
                                            : 'Bebas'}
                                    </td>
                                    <td className="py-2.5 pr-3">
                                        <div className="flex flex-wrap gap-1.5">
                                            {cat.requires_receipt && (
                                                <Badge variant="outline">
                                                    Wajib Struk
                                                </Badge>
                                            )}
                                            <Badge
                                                variant={
                                                    cat.is_taxable
                                                        ? 'warning'
                                                        : 'outline'
                                                }
                                            >
                                                {cat.is_taxable
                                                    ? 'Kena PPh 21'
                                                    : 'Non-Pajak'}
                                            </Badge>
                                        </div>
                                    </td>
                                    <td className="py-2.5 pr-3">
                                        <Badge
                                            variant={
                                                cat.is_active
                                                    ? 'success'
                                                    : 'outline'
                                            }
                                        >
                                            {cat.is_active
                                                ? 'Aktif'
                                                : 'Nonaktif'}
                                        </Badge>
                                    </td>
                                    <td className="py-2.5 text-right">
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => onEdit(cat)}
                                        >
                                            <Pencil className="size-3.5" />
                                            Ubah
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </CardContent>
        </Card>
    );
}
