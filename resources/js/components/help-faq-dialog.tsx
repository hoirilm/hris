import { Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    ChevronDown,
    Clock,
    HelpCircle,
    Keyboard,
    Receipt,
    Search,
    ShieldCheck,
    Users,
    Wallet,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type CategoryKey =
    | 'all'
    | 'akun'
    | 'kehadiran'
    | 'reimbursement'
    | 'payroll'
    | 'organisasi';

type FaqItem = {
    id: string;
    category: Exclude<CategoryKey, 'all'>;
    question: string;
    answer: string;
    adminOnly?: boolean;
    link?: { label: string; href: string };
    keywords?: string[];
};

const categories: Array<{
    key: CategoryKey;
    label: string;
    icon: typeof HelpCircle;
}> = [
    { key: 'all', label: 'Semua', icon: HelpCircle },
    { key: 'akun', label: 'Akun & Keamanan', icon: ShieldCheck },
    { key: 'kehadiran', label: 'Kehadiran & Cuti', icon: Clock },
    { key: 'reimbursement', label: 'Reimbursement', icon: Receipt },
    { key: 'payroll', label: 'Payroll & Pajak', icon: Wallet },
    { key: 'organisasi', label: 'Karyawan & Admin', icon: Users },
];

const faqItems: FaqItem[] = [
    // Akun & Keamanan
    {
        id: 'akun-foto',
        category: 'akun',
        question: 'Bagaimana cara mengubah foto profil atau data akun?',
        answer: 'Klik foto profil Anda di pojok kanan atas navbar, lalu pilih "Profil & Keamanan". Anda dapat mengunggah foto JPG, PNG, atau WEBP dan memotongnya 1×1 (geser & zoom) sebelum disimpan. Email kerja bersifat read-only bagi karyawan (diubah oleh HR/Admin) dan penonaktifan akun dilakukan melalui proses Offboarding. Di halaman Beranda, klik avatar untuk memperbesar foto.',
        link: { label: 'Buka Profil & Keamanan', href: '/settings/profile' },
        keywords: ['avatar', 'gambar', 'upload', 'ganti foto', 'nama'],
    },
    {
        id: 'akun-tema',
        category: 'akun',
        question: 'Di mana tombol untuk mengganti tema Terang / Gelap?',
        answer: 'Buka menu profil di pojok kanan atas navbar (atau tab "Menu" di mobile), lalu tekan "Tema Tampilan". Preferensi tema langsung diterapkan dan tersimpan otomatis di browser Anda.',
        keywords: ['dark mode', 'light mode', 'malam', 'tampilan', 'warna'],
    },
    {
        id: 'akun-2fa',
        category: 'akun',
        question: 'Mengapa disarankan mengaktifkan Autentikasi 2 Faktor (2FA)?',
        answer: '2FA menambahkan lapisan perlindungan ekstra saat login menggunakan aplikasi autentikator (seperti Google Authenticator). Fitur ini sangat dianjurkan terutama untuk akun istimewa (Super Admin, HR Admin, dan Payroll Finance).',
        link: { label: 'Atur Keamanan & 2FA', href: '/settings/security' },
        keywords: ['keamanan', 'otp', 'authenticator', 'password', 'sandi'],
    },
    {
        id: 'akun-shortcut',
        category: 'akun',
        question: 'Apakah ada pintasan keyboard untuk navigasi cepat?',
        answer: 'Tekan ⌘K (Mac) atau Ctrl+K (Windows/Linux) dari halaman mana pun untuk membuka Pencarian Cepat dan langsung melompat ke menu atau halaman yang dibutuhkan. Tekan Esc untuk menutup dialog atau panel.',
        keywords: ['shortcut', 'ctrl k', 'cmd k', 'cari', 'search'],
    },
    {
        id: 'akun-tab-beranda',
        category: 'akun',
        question: 'Apa perbedaan tab "Pribadi Saya" dan "Tim & Manajemen" di Beranda?',
        answer: 'Tab "Pribadi Saya" menampilkan ringkasan kehadiran, sisa cuti, pengajuan terbaru, serta akses cepat milik Anda pribadi. Tab "Tim & Manajemen" hanya muncul untuk peran atasan/admin guna memantau statistik tim, grafik SDM, dan item yang perlu persetujuan.',
        link: { label: 'Buka Beranda', href: '/beranda' },
        keywords: ['dashboard', 'tab', 'role', 'ringkasan'],
    },

    // Kehadiran & Cuti
    {
        id: 'hadir-gps',
        category: 'kehadiran',
        question: 'Kenapa clock-in saya ditolak karena berada di luar radius kantor?',
        answer: 'Untuk mode WFO, sistem memverifikasi titik GPS Anda terhadap radius geofence cabang yang ditetapkan HR. Pastikan izin lokasi (GPS) browser/perangkat aktif, tunggu indikator akurasi stabil, lalu coba kembali. Bila lokasi kantor berubah atau Anda bekerja dari luar kantor, pilih mode WFA (jika diizinkan) atau hubungi HR.',
        link: { label: 'Buka Kehadiran', href: '/kehadiran' },
        keywords: ['absen', 'clock in', 'clock out', 'lokasi', 'geofence', 'wfo', 'wfa'],
    },
    {
        id: 'hadir-selfie',
        category: 'kehadiran',
        question: 'Apakah foto selfie saat clock-in bisa dilihat karyawan lain?',
        answer: 'Tidak. Selfie absensi, lokasi GPS, dan jam detail clock-in bersifat privat dan hanya dapat diakses oleh Anda sendiri, atasan langsung, serta HR/Admin sesuai cakupan cabang.',
        keywords: ['privasi', 'kamera', 'foto absen', 'selfie'],
    },
    {
        id: 'hadir-cuti',
        category: 'kehadiran',
        question: 'Bagaimana alur pengajuan cuti atau izin?',
        answer: 'Masuk ke menu Kehadiran → tab Cuti & Izin, pilih jenis cuti, tentukan tanggal mulai/selesai, isi alasan (dan lampirkan surat dokter untuk izin sakit bila perlu), serta pilih rekan delegasi tugas bila tersedia. Pengajuan akan diteruskan berurutan ke Atasan Langsung dan HR. HR/Admin cabang juga dapat membatalkan cuti yang sudah disetujui melalui tab Persetujuan → Cuti Disetujui (saldo otomatis dikembalikan).',
        link: { label: 'Ajukan Cuti & Izin', href: '/kehadiran' },
        keywords: ['izin', 'sakit', 'tahunan', 'delegasi', 'approval', 'kuota'],
    },
    {
        id: 'hadir-lembur',
        category: 'kehadiran',
        question: 'Bagaimana cara mengajukan lembur dan mengecek statusnya?',
        answer: 'Buka menu Kehadiran → tab Lembur, isi tanggal, jam mulai/selesai, dan uraian pekerjaan. Anda dapat melampirkan bukti pendukung jika diperlukan. Status persetujuan (Menunggu Atasan / Menunggu HR / Disetujui / Ditolak) akan tampil langsung pada daftar riwayat Anda.',
        keywords: ['overtime', 'spl', 'jam tambahan'],
    },
    {
        id: 'hadir-fingerprint',
        category: 'kehadiran',
        question: 'Bagaimana cara impor data absensi mesin fingerprint?',
        answer: 'Pada menu Kehadiran → tab Fingerprint, admin dapat mengunggah file hasil ekspor mesin absensi. Pastikan PIN fingerprint masing-masing karyawan sudah terisi pada profil karyawan agar baris absensi otomatis terhubung.',
        adminOnly: true,
        keywords: ['mesin', 'pin', 'impor', 'import', 'csv', 'excel'],
    },

    // Reimbursement
    {
        id: 'reimb-upload',
        category: 'reimbursement',
        question: 'Format file apa yang didukung untuk bukti struk reimbursement?',
        answer: 'Sistem mendukung gambar (JPG, PNG, WEBP) dan dokumen PDF. Pastikan foto struk terbaca jelas (nama merchant, tanggal, dan nominal terlihat utuh). File PDF maupun gambar dapat langsung dipratinjau di halaman persetujuan.',
        link: { label: 'Buka Reimbursement', href: '/reimbursement' },
        keywords: ['struk', 'nota', 'pdf', 'klaim', 'upload', 'kwitansi'],
    },
    {
        id: 'reimb-alur',
        category: 'reimbursement',
        question: 'Berapa tahap persetujuan klaim reimbursement hingga cair?',
        answer: 'Klaim berjalan dalam 4 tahap: Menunggu Atasan → Menunggu Finance → Disetujui → Dibayar (Cair). Jika karyawan tidak memiliki atasan langsung dengan akun aktif, klaim langsung masuk ke antrean Finance. Klaim baru otomatis mengirim notifikasi ke approver terkait, dan setelah cair bukti bayar tampil pada detail klaim.',
        keywords: ['status', 'pencairan', 'transfer', 'finance', 'approve'],
    },
    {
        id: 'reimb-metode-bulk',
        category: 'reimbursement',
        question: 'Apa beda Transfer Terpisah dan Via Payroll, serta fitur pemeriksaan Finance?',
        answer: 'Klaim dapat dicairkan melalui Transfer Terpisah (ekspor CSV bank & tandai dibayar manual) atau Digabung ke Slip Gaji (Via Payroll — kategori kena pajak otomatis masuk perhitungan PPh 21 dan tidak dapat dibayar manual ganda). Di tab Persetujuan & Pencairan, sistem juga menandai potensi klaim duplikat dan menyediakan aksi massal (setujui/tolak/bayar sekaligus).',
        adminOnly: true,
        link: { label: 'Pencairan & Laporan', href: '/reimbursement?tab=pencairan' },
        keywords: ['payroll', 'pph21', 'duplikat', 'bulk', 'massal', 'bank', 'csv'],
    },
    {
        id: 'reimb-tolak',
        category: 'reimbursement',
        question: 'Apa yang harus dilakukan jika nominal disetujui berbeda atau klaim ditolak?',
        answer: 'Buka detail klaim untuk membaca catatan dari approver/finance (misalnya penyesuaian plafon kategori atau permintaan struk ulang). Jika ditolak, Anda dapat mengajukan klaim baru dengan dokumen yang sudah dilengkapi.',
        keywords: ['ditolak', 'revisi', 'catatan', 'plafon', 'nominal'],
    },

    // Payroll & Pajak
    {
        id: 'pay-slip',
        category: 'payroll',
        question: 'Siapa saja yang bisa melihat slip gaji saya?',
        answer: 'Slip gaji bersifat sangat rahasia. Hanya Anda sendiri, HR/Payroll Finance yang berwenang, dan Super Admin yang dapat mengaksesnya. Rekan kerja maupun atasan langsung tidak dapat melihat nominal gaji Anda.',
        link: { label: 'Buka Payroll', href: '/payroll' },
        keywords: ['rahasia', 'gaji', 'thp', 'take home pay', 'unduh', 'pdf'],
    },
    {
        id: 'pay-jenis',
        category: 'payroll',
        question: 'Apa perbedaan payroll Reguler, THR, dan Bonus?',
        answer: 'Payroll Reguler menghitung gaji pokok, tunjangan tetap/harian, lembur, potongan BPJS, cicilan kasbon, serta PPh 21 bulanan. THR dan Bonus dihitung dalam run terpisah dengan komponen pajak yang disesuaikan agar histori dan slip lebih rapi.',
        keywords: ['thr', 'bonus', 'reguler', 'run', 'periode'],
    },
    {
        id: 'pay-pajak',
        category: 'payroll',
        question: 'Bagaimana perhitungan PPh 21 TER dan Bukti Potong 1721-A1?',
        answer: 'Perhitungan PPh 21 mengikuti skema TER (Tarif Efektif Rata-rata) berdasarkan status PTKP karyawan (TK/0, K/0, dst.) dan metode pajak (Gross / Gross-Up / Net). Bukti Potong tahunan 1721-A1 tersedia pada modul Payroll untuk keperluan pelaporan SPT.',
        keywords: ['pajak', 'pph21', 'ter', 'ptkp', 'bpjs', 'jht', 'jp', 'spt', '1721'],
    },
    {
        id: 'pay-kasbon',
        category: 'payroll',
        question: 'Bagaimana cara melihat sisa cicilan kasbon?',
        answer: 'Buka menu Payroll → tab Kasbon Saya untuk memantau pokok pinjaman, angsuran bulanan, potongan otomatis di slip gaji, dan sisa saldo aktif. Pengajuan kasbon baru akan otomatis mengirim notifikasi ke Tim Finance.',
        keywords: ['pinjaman', 'cicilan', 'loan', 'potongan'],
    },
    {
        id: 'pay-kasbon-kelola',
        category: 'payroll',
        question: 'Bagaimana cara menunda cicilan atau mencatat pelunasan dini kasbon?',
        answer: 'Pada tab Kelola Kasbon, buka detail kasbon berstatus Aktif untuk memilih "Tunda Cicilan" (cicilan dipindah ke akhir tenor) atau "Pelunasan Dini" (menutup sisa saldo di luar payroll). Saat menolak pengajuan pending, catatan alasan penolakan juga dapat disertakan.',
        adminOnly: true,
        link: { label: 'Kelola Kasbon', href: '/payroll?tab=kelola_kasbon' },
        keywords: ['tunda', 'skip', 'pelunasan dini', 'lunas', 'kasbon', 'tolak'],
    },
    {
        id: 'pay-export-laporan',
        category: 'payroll',
        question: 'Bagaimana filter laporan tahunan dan ekspor Coretax/BPJS bekerja?',
        answer: 'Pada tab Laporan, gunakan filter Status Run ("Finalized & Dibayar saja") agar angka realisasi tidak tercampur dengan run Draft. Ekspor statutory (Coretax e-Bupot 21, SIPP BPJS TK, Edabu BPJS Kes) yang diunduh dari run berstatus Draft/Review otomatis diberi awalan nama file "draft-" sebagai penanda.',
        adminOnly: true,
        link: { label: 'Laporan Payroll', href: '/payroll?tab=laporan' },
        keywords: ['laporan', 'coretax', 'bpjs', 'sipp', 'edabu', 'csv', 'draft', 'finalized'],
    },
    {
        id: 'pay-override-reopen',
        category: 'payroll',
        question: 'Apakah aturan payroll bisa berbeda tiap cabang dan dibuka kembali setelah dikunci?',
        answer: 'Ya. Di tab Pengaturan, pilih Lingkup Pengaturan per cabang untuk menyimpan override khusus (atau gunakan "Reset Default" dengan dialog konfirmasi untuk kembali ke aturan perusahaan). Payroll yang sudah Finalized/Paid hanya dapat dibuka kembali (Reopen) oleh Super Admin disertai alasan wajib; kasbon yang sudah lunas dini tidak akan diaktifkan kembali secara keliru.',
        adminOnly: true,
        link: { label: 'Pengaturan Payroll', href: '/payroll?tab=pengaturan' },
        keywords: ['cabang', 'override', 'reset', 'reopen', 'buka kembali', 'approval'],
    },

    // Karyawan & Organisasi
    {
        id: 'org-direktori',
        category: 'organisasi',
        question: 'Data apa saja yang tampil untuk rekan kerja di direktori Karyawan?',
        answer: 'Untuk menjaga privasi (UU PDP), rekan kerja hanya dapat melihat informasi kolaborasi: foto profil (satu cabang), nama, NIP, email kerja (bisa disalin / kirim email), cabang beserta kota & zona waktu, departemen/jabatan/level, atasan langsung, daftar bawahan langsung (tim), mode kerja (WFO/WFA/Hybrid), status hari ini (Hadir/WFA/Cuti), dan ringkasan masa kerja. NIK, NPWP, alamat, rekening, gaji, BPJS, dan dokumen pribadi disembunyikan.',
        link: { label: 'Buka Direktori Karyawan', href: '/karyawan' },
        keywords: ['privasi', 'uu pdp', 'nik', 'npwp', 'rekening', 'bagan', 'foto'],
    },
    {
        id: 'org-onboarding',
        category: 'organisasi',
        question: 'Bagaimana cara menyelesaikan dan memverifikasi checklist onboarding?',
        answer: 'Setiap langkah onboarding di Perusahaan → Onboarding memakai mode verifikasi: (1) Otomatis Sistem (Profil & Pajak, 2FA, Aset Kerja, atau Dokumen Kontrak — otomatis hijau bila syarat di sistem terpenuhi), (2) Wajib Catatan/Tanggal untuk langkah free-text seperti pengenalan tim, (3) Wajib Bukti + Verifikasi HR (unggah PDF/gambar atau catatan untuk ditinjau HR; file bukti juga bisa diperbarui melalui tombol "Ganti File" dan file lama akan otomatis terhapus), serta (4) Khusus HR. HR dapat mengatur mode verifikasi dan tautan aksi saat membuat atau mengubah template.',
        link: { label: 'Buka Onboarding', href: '/perusahaan?tab=onboarding' },
        keywords: ['onboarding', 'checklist', 'bukti', 'verifikasi', '2fa', 'npwp', 'template'],
    },
    {
        id: 'org-cabang',
        category: 'organisasi',
        question: 'Di mana mengatur titik lokasi GPS dan radius absensi kantor?',
        answer: 'Klik foto profil di kanan atas navbar → bagian Pengaturan & Sistem → pilih "Cabang & GPS". Tambah atau edit cabang, lalu gunakan pemilih lokasi pada peta dan sesuaikan nilai radius geofence (dalam meter) sesuai area kantor.',
        adminOnly: true,
        link: { label: 'Buka Cabang & GPS', href: '/pengaturan/cabang' },
        keywords: ['geofence', 'peta', 'map', 'koordinat', 'longlat', 'meter'],
    },
    {
        id: 'org-struktur',
        category: 'organisasi',
        question: 'Bagaimana mengelola departemen, jabatan, dan melihat anggotanya?',
        answer: 'Masuk ke foto profil → Pengaturan & Sistem → "Organisasi". Anda dapat menambah atau mengedit departemen dan jabatan, serta mengklik jumlah karyawan pada baris untuk melihat daftar anggota yang tergabung di unit tersebut.',
        adminOnly: true,
        link: { label: 'Buka Organisasi', href: '/pengaturan/organisasi' },
        keywords: ['departemen', 'jabatan', 'divisi', 'anggota', 'chart'],
    },
    {
        id: 'org-kontrak',
        category: 'organisasi',
        question: 'Apa tindakan untuk karyawan yang kontrak atau probation-nya ≤ 60 hari?',
        answer: 'Pada tab "Tim & Manajemen" di Beranda maupun halaman detail karyawan, HR/Admin dapat langsung menjalankan aksi kontrak (perpanjang PKWT, angkat PKWTT, atau proses offboarding dengan checklist). Saat karyawan dinonaktifkan (baik satuan maupun massal), akun login & token API terkait ikut dinonaktifkan otomatis, dan sistem memberi peringatan bila masih ada aset, kasbon, bawahan aktif, atau jabatan kepala departemen yang terkait.',
        adminOnly: true,
        keywords: ['pkwt', 'pkwtt', 'probation', 'resign', 'offboarding', 'nonaktif'],
    },
    {
        id: 'org-audit',
        category: 'organisasi',
        question: 'Di mana memantau riwayat aktivitas penting sistem?',
        answer: 'Buka foto profil → Pengaturan & Sistem → "Audit Log" (atau tombol Audit Log Aktivitas di halaman Perusahaan). Log bersifat immutable/append-only hingga level database PostgreSQL sehingga tidak dapat diubah atau dihapus. Tersedia filter sumber, aksi (beserta pintasan prefix cepat), pelaku, entitas, rentang tanggal, ringkasan perubahan kolom di dialog detail, serta ekspor CSV teraudit (maks. 2.000 baris, otomatis tercatat sebagai event audit_log.exported).',
        adminOnly: true,
        link: { label: 'Buka Audit Log', href: '/pengaturan/audit-log' },
        keywords: ['log', 'riwayat', 'jejak', 'security', 'keamanan', 'aktivitas', 'csv'],
    },
    {
        id: 'org-perusahaan-hub',
        category: 'organisasi',
        question: 'Apa saja fitur di menu Perusahaan?',
        answer: 'Menu Perusahaan menyatukan 7 fitur kolaborasi & operasional: Pengumuman (target cabang/departemen + tanda dibaca), Dokumen (pustaka SOP/kebijakan privat dengan signed URL), Polling (dukungan anonim), Tugas (papan 4 stage, tenggat & review), Onboarding (checklist karyawan baru), Aset (inventaris stok & riwayat serah terima), serta SP & Teguran.',
        link: { label: 'Buka Perusahaan', href: '/perusahaan' },
        keywords: ['pengumuman', 'sop', 'files', 'polling', 'survei', 'tugas', 'task', 'onboarding', 'aset', 'sp', 'teguran', 'reprimand'],
    },
    {
        id: 'org-tugas-stages',
        category: 'organisasi',
        question: 'Bagaimana cara mengelola tahapan (stage) di menu Tugas?',
        answer: 'Di Perusahaan → Tugas tersedia 4 tahapan: Belum Mulai, Dikerjakan, Menunggu Review, dan Selesai. Anda dapat beralih antara tampilan Papan (Kanban 4 kolom) dan Daftar, memindahkan tugas lewat drag & drop, tombol pindah tahap (←/→), atau dropdown status. Tersedia pula filter stage, prioritas, Tugas Saya, indikator terlambat, edit tugas (ikon pensil untuk pembuat/HR), serta notifikasi otomatis saat tugas siap direview, perlu revisi, atau selesai.',
        link: { label: 'Buka Tugas', href: '/perusahaan?tab=tugas' },
        keywords: ['tugas', 'task', 'stage', 'kanban', 'papan', 'review', 'terlambat', 'drag', 'edit'],
    },
    {
        id: 'org-dokumen-privat',
        category: 'organisasi',
        question: 'Apakah dokumen perusahaan (SOP & kebijakan) aman dari akses pihak luar?',
        answer: 'Ya. Semua dokumen perusahaan, lampiran pengumuman, dan surat peringatan disimpan di private storage. Setiap unduhan divalidasi hak akses serta target cabang/departemennya dan memakai signed URL sementara 15 menit.',
        link: { label: 'Buka Dokumen Perusahaan', href: '/perusahaan?tab=dokumen' },
        keywords: ['files', 'sop', 'private storage', 'keamanan', 'template', 'handbook'],
    },
    {
        id: 'org-sp-privasi',
        category: 'organisasi',
        question: 'Siapa yang dapat melihat catatan SP & Teguran?',
        answer: 'Catatan teguran atau surat peringatan (SP1/SP2/SP3) bersifat privat: HR/Super Admin dapat menerbitkan atau mencabut, atasan langsung dapat memantau anggota timnya, dan karyawan terkait hanya melihat catatannya sendiri serta dapat menekan tombol "Konfirmasi Terima".',
        link: { label: 'Buka SP & Teguran', href: '/perusahaan?tab=sp' },
        keywords: ['reprimand', 'sp1', 'sp2', 'sp3', 'peringatan', 'kedisiplinan'],
    },
    {
        id: 'akun-notifikasi',
        category: 'akun',
        question: 'Di mana melihat antrean persetujuan dan notifikasi?',
        answer: 'Jumlah antrean persetujuan (approval) tampil sebagai angka kuning langsung di masing-masing menu navbar (Kehadiran, Payroll, Reimbursement). Ikon lonceng difokuskan khusus untuk notifikasi terbaru (pengumuman, tugas, polling, SP, serta keputusan pengajuan) — klik untuk langsung membuka halaman terkait sekaligus menandainya dibaca (sinkron dua arah dengan Pengumuman). Buka Pusat Notifikasi untuk filter tipe, tandai dibaca/belum dibaca tanpa pindah halaman, atau bersihkan yang sudah dibaca.',
        link: { label: 'Buka Pusat Notifikasi', href: '/notifikasi' },
        keywords: ['lonceng', 'bell', 'inbox', 'pemberitahuan', 'pengingat', 'belum dibaca', 'bersihkan', 'approval', 'persetujuan'],
    },
];

type Props = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    isAdmin?: boolean;
};

export function HelpFaqDialog({ open, onOpenChange, isAdmin = false }: Props) {
    const [query, setQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState<CategoryKey>('all');
    const [openId, setOpenId] = useState<string | null>('akun-foto');

    const visibleItems = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return faqItems.filter((item) => {
            if (item.adminOnly && !isAdmin) return false;
            if (activeCategory !== 'all' && item.category !== activeCategory) {
                return false;
            }
            if (!needle) return true;
            return (
                item.question.toLowerCase().includes(needle) ||
                item.answer.toLowerCase().includes(needle) ||
                (item.keywords ?? []).some((k) =>
                    k.toLowerCase().includes(needle),
                )
            );
        });
    }, [activeCategory, isAdmin, query]);

    const handleOpenChange = (next: boolean) => {
        onOpenChange(next);
        if (!next) {
            setQuery('');
            setActiveCategory('all');
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleOpenChange}>
            <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
                <DialogHeader className="border-b border-border px-6 pt-6 pb-4">
                    <div className="flex items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                            <HelpCircle className="size-4" />
                        </span>
                        <div>
                            <DialogTitle className="text-base font-semibold">
                                Pusat Bantuan & FAQ
                            </DialogTitle>
                            <DialogDescription className="text-xs">
                                Panduan penggunaan fitur, alur persetujuan, dan
                                privasi data KaryaHR.
                            </DialogDescription>
                        </div>
                    </div>

                    <div className="relative mt-4">
                        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Cari pertanyaan (mis. 2FA, GPS, struk PDF, PPh 21, kasbon)..."
                            className="h-9 pr-8 pl-9 text-sm"
                        />
                        {query && (
                            <button
                                type="button"
                                onClick={() => setQuery('')}
                                aria-label="Hapus pencarian"
                                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                            >
                                <X className="size-3.5" />
                            </button>
                        )}
                    </div>

                    <div className="mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
                        {categories.map((cat) => {
                            const Icon = cat.icon;
                            const active = activeCategory === cat.key;
                            return (
                                <button
                                    key={cat.key}
                                    type="button"
                                    onClick={() => setActiveCategory(cat.key)}
                                    className={cn(
                                        'inline-flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-xs font-medium transition-colors',
                                        active
                                            ? 'border-primary text-foreground'
                                            : 'border-transparent text-muted-foreground hover:text-foreground',
                                    )}
                                >
                                    <Icon className="size-3.5" />
                                    <span>{cat.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </DialogHeader>

                <div className="flex-1 overflow-y-auto px-6 py-2">
                    {visibleItems.length === 0 ? (
                        <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                            <Search className="size-8 text-muted-foreground/50" />
                            <p className="text-sm font-medium text-foreground">
                                Tidak ada topik yang cocok
                            </p>
                            <p className="max-w-xs text-xs text-muted-foreground">
                                Coba kata kunci lain atau pilih kategori "Semua"
                                untuk melihat seluruh panduan.
                            </p>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="mt-2"
                                onClick={() => {
                                    setQuery('');
                                    setActiveCategory('all');
                                }}
                            >
                                Reset Pencarian
                            </Button>
                        </div>
                    ) : (
                        <div className="divide-y divide-border">
                            {visibleItems.map((item) => {
                                const isOpen = openId === item.id;
                                return (
                                    <div key={item.id} className="py-1">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setOpenId(
                                                    isOpen ? null : item.id,
                                                )
                                            }
                                            aria-expanded={isOpen}
                                            className="flex w-full items-center justify-between gap-3 py-3 text-left text-sm font-medium text-foreground transition-colors hover:text-primary"
                                        >
                                            <span className="flex flex-wrap items-center gap-2">
                                                <span>{item.question}</span>
                                                {item.adminOnly && (
                                                    <Badge
                                                        variant="secondary"
                                                        className="px-1.5 py-0 text-[10px] font-medium"
                                                    >
                                                        Admin/HR
                                                    </Badge>
                                                )}
                                            </span>
                                            <ChevronDown
                                                className={cn(
                                                    'size-4 shrink-0 text-muted-foreground transition-transform duration-150',
                                                    isOpen && 'rotate-180',
                                                )}
                                            />
                                        </button>
                                        {isOpen && (
                                            <div className="space-y-2.5 pr-6 pb-3.5 text-xs leading-relaxed text-muted-foreground">
                                                <p>{item.answer}</p>
                                                {item.link && (
                                                    <Link
                                                        href={item.link.href}
                                                        onClick={() =>
                                                            handleOpenChange(
                                                                false,
                                                            )
                                                        }
                                                        className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                                                    >
                                                        <span>
                                                            {item.link.label}
                                                        </span>
                                                        <ArrowUpRight className="size-3.5" />
                                                    </Link>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/30 px-6 py-3 text-[11px] text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1.5">
                            <Keyboard className="size-3.5" />
                            <span>Pintasan:</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                                ⌘K
                            </kbd>
                            <span>Cari cepat</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <kbd className="rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                                Esc
                            </kbd>
                            <span>Tutup</span>
                        </span>
                    </div>
                    <span className="tabular-nums">
                        {visibleItems.length} topik
                    </span>
                </div>
            </DialogContent>
        </Dialog>
    );
}
