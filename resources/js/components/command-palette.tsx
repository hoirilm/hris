import { router, usePage } from '@inertiajs/react';
import {
    Bell,
    Building2,
    CalendarDays,
    CheckSquare,
    Clock,
    Fingerprint,
    LayoutGrid,
    MapPin,
    Moon,
    Network,
    Receipt,
    Search,
    ShieldCheck,
    Sun,
    UserPlus,
    Users,
    Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useAppearance } from '@/hooks/use-appearance';

type EmployeeHit = {
    public_id: string;
    full_name: string;
    nip: string;
    branch_code: string | null;
    position: string | null;
    href: string;
};

type CommandItem = {
    id: string;
    group: string;
    label: string;
    subtitle?: string;
    badge?: string;
    icon: React.ComponentType<{ className?: string }>;
    action: () => void;
};

export function CommandPalette({
    open,
    onOpenChange,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const { auth } = usePage().props;
    const perms = auth?.user?.permissions;
    const { resolvedAppearance, updateAppearance } = useAppearance();
    const isDark = resolvedAppearance === 'dark';

    const [query, setQuery] = useState('');
    const [employees, setEmployees] = useState<EmployeeHit[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                onOpenChange(!open);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onOpenChange]);

    useEffect(() => {
        if (open) {
            setQuery('');
            setEmployees([]);
            setActiveIndex(0);
            window.setTimeout(() => inputRef.current?.focus(), 20);
        }
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const trimmed = query.trim();
        if (trimmed.length < 2) {
            setEmployees([]);
            setLoading(false);
            return;
        }

        const ctrl = new AbortController();
        setLoading(true);
        const timer = window.setTimeout(async () => {
            try {
                const res = await fetch(
                    `/cari?q=${encodeURIComponent(trimmed)}`,
                    {
                        headers: { Accept: 'application/json' },
                        signal: ctrl.signal,
                    },
                );
                if (res.ok) {
                    const data = (await res.json()) as {
                        employees?: EmployeeHit[];
                    };
                    setEmployees(data.employees ?? []);
                    setActiveIndex(0);
                }
            } catch {
                // aborted or network error
            } finally {
                setLoading(false);
            }
        }, 180);

        return () => {
            window.clearTimeout(timer);
            ctrl.abort();
        };
    }, [query, open]);

    const go = (href: string) => {
        onOpenChange(false);
        router.visit(href);
    };

    const navCommands = useMemo<CommandItem[]>(() => {
        const items: CommandItem[] = [
            {
                id: 'nav-beranda',
                group: 'Navigasi',
                label: 'Beranda',
                subtitle: 'Ringkasan harian & KPI',
                icon: LayoutGrid,
                action: () => go('/beranda'),
            },
            {
                id: 'nav-kehadiran',
                group: 'Navigasi',
                label: 'Absen Saya (Clock-In / Out)',
                subtitle: 'Kehadiran hari ini & riwayat',
                icon: Clock,
                action: () => go('/kehadiran'),
            },
            {
                id: 'nav-cuti',
                group: 'Navigasi',
                label: 'Cuti & Izin',
                subtitle: 'Saldo & pengajuan cuti',
                icon: CalendarDays,
                action: () => go('/kehadiran?tab=cuti'),
            },
            {
                id: 'nav-karyawan',
                group: 'Navigasi',
                label: 'Direktori Karyawan',
                subtitle: 'Daftar, filter, export CSV',
                icon: Users,
                action: () => go('/karyawan'),
            },
            {
                id: 'nav-bagan',
                group: 'Navigasi',
                label: 'Bagan Organisasi',
                subtitle: 'Struktur hierarki interaktif',
                icon: Network,
                action: () => go('/karyawan/bagan'),
            },
            {
                id: 'nav-reimburse',
                group: 'Navigasi',
                label: 'Reimbursement',
                subtitle: 'Klaim & bukti transaksi',
                icon: Receipt,
                action: () => go('/reimbursement'),
            },
            {
                id: 'nav-payroll',
                group: 'Navigasi',
                label: 'Payroll',
                subtitle: 'Slip gaji & proses payroll',
                icon: Wallet,
                action: () => go('/payroll'),
            },
            {
                id: 'nav-perusahaan',
                group: 'Navigasi',
                label: 'Perusahaan',
                subtitle: 'Pengumuman, dokumen, polling, tugas & SP',
                icon: Building2,
                action: () => go('/perusahaan'),
            },
            {
                id: 'nav-notifikasi',
                group: 'Navigasi',
                label: 'Pusat Notifikasi',
                subtitle: 'Riwayat & filter pemberitahuan',
                icon: Bell,
                action: () => go('/notifikasi'),
            },
        ];

        if (perms?.approve_team) {
            items.push({
                id: 'nav-approvals',
                group: 'Navigasi',
                label: 'Antrean Persetujuan',
                subtitle: 'Approve cuti & lembur tim',
                icon: CheckSquare,
                action: () => go('/kehadiran?tab=persetujuan'),
            });
        }
        if (perms?.manage_attendance) {
            items.push({
                id: 'nav-fp',
                group: 'Aksi Cepat',
                label: 'Impor CSV Fingerprint',
                subtitle: 'Unggah & sinkron log mesin',
                icon: Fingerprint,
                action: () => go('/kehadiran?tab=fingerprint'),
            });
        }
        if (perms?.manage_employees) {
            items.push({
                id: 'act-add-emp',
                group: 'Aksi Cepat',
                label: 'Tambah Karyawan Baru',
                subtitle: 'Formulir wizard 4 tahap',
                icon: UserPlus,
                action: () => go('/karyawan/tambah'),
            });
        }
        if (perms?.manage_settings) {
            items.push(
                {
                    id: 'nav-cabang',
                    group: 'Pengaturan',
                    label: 'Cabang & Titik GPS',
                    subtitle: 'Geofence & aturan selfie',
                    icon: MapPin,
                    action: () => go('/pengaturan/cabang'),
                },
                {
                    id: 'nav-org',
                    group: 'Pengaturan',
                    label: 'Master Organisasi',
                    subtitle: 'Departemen & jabatan',
                    icon: Network,
                    action: () => go('/pengaturan/organisasi'),
                },
            );
        }
        if (perms?.view_audit_logs) {
            items.push({
                id: 'nav-audit',
                group: 'Pengaturan',
                label: 'Audit Log Keamanan',
                subtitle: 'Jejak aktivitas append-only',
                icon: ShieldCheck,
                action: () => go('/pengaturan/audit-log'),
            });
        }

        items.push({
            id: 'act-theme',
            group: 'Preferensi',
            label: isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap',
            subtitle: 'Ubah tema tampilan aplikasi',
            icon: isDark ? Sun : Moon,
            action: () => {
                updateAppearance(isDark ? 'light' : 'dark');
                onOpenChange(false);
            },
        });

        return items;
    }, [perms, isDark]);

    const filteredCommands = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (!needle) return navCommands;
        return navCommands.filter(
            (item) =>
                item.label.toLowerCase().includes(needle) ||
                (item.subtitle?.toLowerCase().includes(needle) ?? false) ||
                item.group.toLowerCase().includes(needle),
        );
    }, [navCommands, query]);

    const combined = useMemo<CommandItem[]>(() => {
        const empItems: CommandItem[] = employees.map((emp) => ({
            id: `emp-${emp.public_id}`,
            group: 'Karyawan',
            label: emp.full_name,
            subtitle: `${emp.nip}${emp.position ? ` · ${emp.position}` : ''}`,
            badge: emp.branch_code ?? undefined,
            icon: Users,
            action: () => go(emp.href),
        }));
        return [...empItems, ...filteredCommands];
    }, [employees, filteredCommands]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((prev) =>
                combined.length === 0 ? 0 : (prev + 1) % combined.length,
            );
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((prev) =>
                combined.length === 0
                    ? 0
                    : (prev - 1 + combined.length) % combined.length,
            );
        } else if (e.key === 'Enter' && combined[activeIndex]) {
            e.preventDefault();
            combined[activeIndex].action();
        }
    };

    const grouped = useMemo(() => {
        const map = new Map<
            string,
            Array<{ item: CommandItem; idx: number }>
        >();
        combined.forEach((item, idx) => {
            const list = map.get(item.group) ?? [];
            list.push({ item, idx });
            map.set(item.group, list);
        });
        return Array.from(map.entries());
    }, [combined]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className="max-w-lg gap-0 overflow-hidden p-0"
                aria-describedby={undefined}
            >
                <DialogTitle className="sr-only">
                    Pencarian Cepat & Aksi
                </DialogTitle>
                <div className="flex items-center gap-2.5 border-b py-3 pr-11 pl-4">
                    <Search className="size-4 shrink-0 text-muted-foreground" />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setActiveIndex(0);
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder="Cari karyawan (nama / NIP / PIN) atau lompat ke menu..."
                        className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                        aria-label="Pencarian cepat"
                    />
                    <kbd className="hidden shrink-0 rounded-md border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                        ESC
                    </kbd>
                </div>

                <div className="max-h-[380px] overflow-y-auto p-2">
                    {loading && (
                        <div className="px-3 py-2 text-xs text-muted-foreground">
                            Mencari karyawan...
                        </div>
                    )}

                    {!loading && combined.length === 0 ? (
                        <div className="px-3 py-10 text-center text-sm text-muted-foreground">
                            Tidak ditemukan hasil untuk &ldquo;{query}&rdquo;.
                        </div>
                    ) : (
                        grouped.map(([groupName, entries]) => (
                            <div key={groupName} className="mb-2 last:mb-0">
                                <div className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                    {groupName}
                                </div>
                                {entries.map(({ item, idx }) => {
                                    const Icon = item.icon;
                                    const active = idx === activeIndex;
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onMouseEnter={() =>
                                                setActiveIndex(idx)
                                            }
                                            onClick={item.action}
                                            className={`flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors ${
                                                active
                                                    ? 'bg-accent text-accent-foreground'
                                                    : 'text-foreground hover:bg-muted/70'
                                            }`}
                                        >
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <Icon className="size-4 shrink-0 text-muted-foreground" />
                                                <div className="min-w-0">
                                                    <div className="truncate font-medium">
                                                        {item.label}
                                                    </div>
                                                    {item.subtitle && (
                                                        <div className="truncate text-xs text-muted-foreground">
                                                            {item.subtitle}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            {item.badge && (
                                                <Badge
                                                    variant="outline"
                                                    className="shrink-0 text-[10px]"
                                                >
                                                    {item.badge}
                                                </Badge>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        ))
                    )}
                </div>

                <div className="flex items-center justify-between border-t bg-muted/30 px-4 py-2 text-[11px] text-muted-foreground">
                    <span>↑↓ navigasi · Enter buka</span>
                    <span>⌘K / Ctrl+K kapan saja</span>
                </div>
            </DialogContent>
        </Dialog>
    );
}
