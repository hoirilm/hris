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
