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
    kk: 'Kartu Keluarga (KK)',
    npwp: 'NPWP',
    ijazah: 'Ijazah / Transkrip',
    pkwt: 'Kontrak PKWT',
    pkwtt: 'SK PKWTT',
    sk: 'Surat Keputusan (SK)',
    bpjs: 'Kartu BPJS',
    sim: 'SIM',
    certificate: 'Sertifikat',
    other: 'Lainnya',
};

export const familyRelationshipLabel: Record<string, string> = {
    spouse: 'Suami / Istri',
    child: 'Anak',
    parent: 'Orang Tua',
    sibling: 'Saudara Kandung',
    other: 'Lainnya',
};

export const educationDegreeLabel: Record<string, string> = {
    sd: 'SD',
    smp: 'SMP',
    sma: 'SMA / SMK',
    d1: 'D1',
    d2: 'D2',
    d3: 'D3',
    d4: 'D4',
    s1: 'S1',
    s2: 'S2',
    s3: 'S3',
    other: 'Lainnya',
};

export const assetCategoryLabel: Record<string, string> = {
    laptop: 'Laptop',
    phone: 'HP / Tablet',
    monitor: 'Monitor',
    peripheral: 'Aksesoris IT',
    vehicle: 'Kendaraan',
    access_card: 'Kartu Akses',
    uniform: 'Seragam',
    other: 'Lainnya',
};

export const assetConditionLabel: Record<string, string> = {
    good: 'Baik',
    fair: 'Cukup',
    damaged: 'Rusak',
    lost: 'Hilang',
};

export const assetStatusLabel: Record<string, string> = {
    borrowed: 'Dipinjam',
    returned: 'Dikembalikan',
    damaged: 'Rusak',
    lost: 'Hilang',
};

export const npwpTypeLabel: Record<string, string> = {
    personal: 'Pribadi',
    joint: 'Gabung Suami/Istri',
    none: 'Belum Punya NPWP',
};

export const reimbursementStatusLabel: Record<string, string> = {
    pending_manager: 'Menunggu Atasan',
    pending_finance: 'Menunggu Finance',
    approved: 'Disetujui (Siap Cair)',
    paid: 'Dibayar',
    rejected: 'Ditolak',
    cancelled: 'Dibatalkan',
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
