export function formatRupiah(amount: number | null | undefined): string {
    if (amount === null || amount === undefined) {
        return '-';
    }
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(amount);
}

export function formatDateId(dateStr: string | null | undefined): string {
    if (!dateStr) {
        return '-';
    }
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) {
        return dateStr;
    }
    return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(d);
}

export function formatDateTimeId(dateStr: string | null | undefined): string {
    if (!dateStr) {
        return '-';
    }
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) {
        return dateStr;
    }
    return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(d);
}

export const employmentStatusLabel: Record<string, string> = {
    pkwtt: 'Tetap (PKWTT)',
    pkwt: 'Kontrak (PKWT)',
    probation: 'Probation',
    intern: 'Magang',
};

export const workModeLabel: Record<string, string> = {
    wfo: 'WFO',
    hybrid: 'Hybrid',
    wfa: 'WFA',
};

export const docTypeLabel: Record<string, string> = {
    ktp: 'KTP',
    npwp: 'NPWP',
    pkwt: 'Kontrak PKWT',
    pkwtt: 'SK PKWTT',
    bpjs: 'Kartu BPJS',
    certificate: 'Sertifikat',
    other: 'Lainnya',
};

export const attendanceStatusLabel: Record<string, string> = {
    present: 'Hadir',
    late: 'Terlambat',
    wfa: 'WFA',
    leave: 'Cuti / Izin',
    sick: 'Sakit',
    holiday: 'Libur',
    absent: 'Alpa',
    incomplete: 'Belum Lengkap',
};

export const attendanceSourceLabel: Record<string, string> = {
    web: 'Web',
    mobile_pwa: 'HP / PWA',
    fingerprint: 'Fingerprint',
    manual: 'Manual HR',
};

export const approvalStatusLabel: Record<string, string> = {
    pending_manager: 'Menunggu Atasan',
    pending_hr: 'Menunggu HR',
    approved: 'Disetujui',
    rejected: 'Ditolak',
    cancelled: 'Dibatalkan',
};

export function formatPeriodId(periodKey: string | null | undefined): string {
    if (!periodKey || !/^\d{4}-\d{2}$/.test(periodKey)) {
        return periodKey ?? '-';
    }
    const [year, month] = periodKey.split('-').map(Number);
    const d = new Date(year, month - 1, 1);
    return new Intl.DateTimeFormat('id-ID', {
        month: 'short',
        year: 'numeric',
    }).format(d);
}

export function formatMinutes(minutes: number | null | undefined): string {
    if (!minutes || minutes <= 0) {
        return '-';
    }
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hrs === 0) {
        return `${mins} mnt`;
    }
    return mins === 0 ? `${hrs} jam` : `${hrs} jam ${mins} mnt`;
}

export function getXsrfToken(): string {
    if (typeof document === 'undefined') {
        return '';
    }
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}
