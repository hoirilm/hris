import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import {
    attendanceStatusLabel,
    formatDateId,
    formatMinutes,
} from '@/lib/format';
import type { AttendanceRow } from '@/pages/kehadiran/types';

const dayLabels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

function cellTone(row: AttendanceRow | undefined, isWeekend: boolean): string {
    if (!row) {
        return isWeekend
            ? 'bg-muted/35 text-muted-foreground/60 border-transparent'
            : 'bg-muted/20 text-muted-foreground border-border/60';
    }
    if (row.needs_review) {
        return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/22 dark:text-amber-200 dark:border-amber-400/50';
    }
    switch (row.status) {
        case 'present':
            return 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/22 dark:text-emerald-200 dark:border-emerald-400/40';
        case 'wfa':
            return 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-500/22 dark:text-sky-200 dark:border-sky-400/40';
        case 'late':
            return 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/22 dark:text-amber-200 dark:border-amber-400/40';
        case 'leave':
        case 'sick':
            return 'bg-violet-100 text-violet-900 border-violet-300 dark:bg-violet-500/22 dark:text-violet-200 dark:border-violet-400/40';
        case 'absent':
        case 'incomplete':
            return 'bg-rose-100 text-rose-900 border-rose-300 dark:bg-rose-500/22 dark:text-rose-200 dark:border-rose-400/40';
        default:
            return 'bg-muted/40 text-muted-foreground border-border/60';
    }
}

export function AttendanceHeatmap({
    month,
    records,
}: {
    month: string;
    records: AttendanceRow[];
}) {
    const [selectedDate, setSelectedDate] = useState<string | null>(null);

    const { cells, byDate } = useMemo(() => {
        const [yStr, mStr] = month.split('-');
        const year = Number(yStr);
        const monthIdx = Number(mStr) - 1;
        const firstDay = new Date(year, monthIdx, 1);
        const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
        // Convert JS getDay() (0=Sun..6=Sat) to ISO offset (0=Mon..6=Sun)
        const leadingBlanks = (firstDay.getDay() + 6) % 7;

        const map = new Map<string, AttendanceRow>();
        records.forEach((r) => map.set(r.work_date, r));

        const grid: Array<{
            date: string | null;
            day: number;
            isWeekend: boolean;
        }> = [];
        for (let i = 0; i < leadingBlanks; i++) {
            grid.push({ date: null, day: 0, isWeekend: false });
        }
        for (let d = 1; d <= daysInMonth; d++) {
            const iso = `${yStr}-${mStr.padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const dow = new Date(year, monthIdx, d).getDay();
            grid.push({ date: iso, day: d, isWeekend: dow === 0 || dow === 6 });
        }
        return { cells: grid, byDate: map };
    }, [month, records]);

    const selectedRecord = selectedDate ? byDate.get(selectedDate) : null;

    return (
        <div className="space-y-4">
            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-muted-foreground">
                {dayLabels.map((d) => (
                    <div key={d} className="py-1">
                        {d}
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
                {cells.map((cell, idx) => {
                    if (!cell.date) {
                        return <div key={`blank-${idx}`} />;
                    }
                    const row = byDate.get(cell.date);
                    const isSelected = selectedDate === cell.date;
                    return (
                        <button
                            key={cell.date}
                            type="button"
                            onClick={() =>
                                setSelectedDate(isSelected ? null : cell.date)
                            }
                            title={
                                row
                                    ? `${formatDateId(cell.date)}: ${attendanceStatusLabel[row.status] ?? row.status}`
                                    : formatDateId(cell.date)
                            }
                            className={`flex aspect-square flex-col items-center justify-center rounded-xl border text-xs font-medium tabular-nums transition-all hover:scale-[1.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${cellTone(row, cell.isWeekend)} ${
                                isSelected ? 'ring-2 ring-primary' : ''
                            }`}
                        >
                            <span>{cell.day}</span>
                            {row && (
                                <span className="mt-0.5 text-[9px] leading-none font-semibold uppercase opacity-80">
                                    {row.needs_review
                                        ? 'REV'
                                        : row.status === 'present'
                                          ? 'OK'
                                          : row.status === 'wfa'
                                            ? 'WFA'
                                            : row.status === 'late'
                                              ? 'TLT'
                                              : row.status === 'leave'
                                                ? 'CTI'
                                                : row.status === 'sick'
                                                  ? 'SKT'
                                                  : '!'}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm bg-emerald-400" />
                    Hadir
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm bg-sky-400" />
                    WFA
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm bg-amber-400" />
                    Telat / Review
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm bg-violet-400" />
                    Cuti / Sakit
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-2.5 rounded-sm bg-rose-400" />
                    Alpa / Belum Lengkap
                </span>
            </div>

            {selectedDate && (
                <div className="rounded-xl border bg-muted/35 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">
                            {formatDateId(selectedDate)}
                        </span>
                        {selectedRecord ? (
                            <Badge variant="outline">
                                {attendanceStatusLabel[selectedRecord.status] ??
                                    selectedRecord.status}
                            </Badge>
                        ) : (
                            <Badge variant="outline">Tidak ada catatan</Badge>
                        )}
                    </div>
                    {selectedRecord && (
                        <div className="mt-1.5 text-xs text-muted-foreground">
                            Mode {selectedRecord.work_mode.toUpperCase()} ·
                            Masuk {selectedRecord.clock_in_at ?? '-'} · Pulang{' '}
                            {selectedRecord.clock_out_at ?? '-'} · Durasi{' '}
                            {formatMinutes(selectedRecord.work_minutes)}
                            {selectedRecord.late_minutes > 0
                                ? ` · Telat ${selectedRecord.late_minutes} mnt`
                                : ''}
                            {selectedRecord.notes
                                ? ` · ${selectedRecord.notes}`
                                : ''}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
