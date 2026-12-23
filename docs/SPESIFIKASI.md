# Spesifikasi Sistem HRIS Internal (Laravel 13 + PostgreSQL 16)

Dokumen ini mengunci ruang lingkup, arsitektur keamanan, aturan bisnis, dan pilihan teknologi sebelum masuk ke tahap pembuatan kode.

## 1. Tujuan & Profil Pengguna
- **Jenis aplikasi**: HRIS internal untuk **1 perusahaan dengan banyak cabang** (estimasi hingga ~100 karyawan per cabang, siap tumbuh ke 1.000+ karyawan).
- **Pola kerja**: Kantoran reguler dengan opsi **hybrid (WFO dan WFA)**. Tidak memuat modul shift pabrik yang rumit.
- **Prinsip UX**: Seluruh fitur disatukan dalam **6 menu utama** agar ringkas, cepat dipelajari, dan nyaman dibuka dari laptop maupun HP (sebagai *PWA*, web yang bisa dipasang ke layar utama HP).

## 2. Lingkungan & Tech Stack
Hasil pengecekan mesin lokal saat spesifikasi dikunci:
- **PHP**: `8.4.27` (Laravel Herd) — memenuhi syarat minimum Laravel 13 (`>= PHP 8.3`).
- **Composer**: `2.10.3`.
- **Database**: **PostgreSQL `16.14`** lokal (aktif di port `5432`).
- **Node.js**: `v22.23.4`.
- **Framework Backend**: **Laravel 13**.
- **Rekomendasi Frontend (Starter Kit resmi Laravel 13)**:
  - **Opsi A (Paling Cepat & Ringan Dirawat)**: **Livewire 4 + Tailwind CSS 4 + Flux UI** (mayoritas kode PHP/Blade, cocok untuk tim backend Laravel).
  - **Opsi B (Interaktif Modern SPA)**: **Inertia + React 19 (TypeScript) + Tailwind CSS 4 + shadcn/ui** (pengalaman terasa seperti aplikasi desktop/mobile cepat).
  - Autentikasi bawaan: **Laravel Fortify** (login, reset password, *2FA*, dan dukungan *Passkeys*).

## 3. Peta 6 Menu Utama

| Menu | Karyawan (ESS) | Atasan (Manager) | HR & Finance | Admin / Direksi |
| :--- | :--- | :--- | :--- | :--- |
| **Beranda** | Clock-In/Out cepat, sisa cuti, status pengajuan | + Antrean approval tim | + Ringkasan kehadiran & status payroll | + Ringkasan lintas semua cabang |
| **Kehadiran** | Riwayat absen, ajukan cuti/izin & lembur | + Approve cuti/lembur tim | + Rekap cabang, kalender libur, **Impor CSV Fingerprint** | Akses penuh semua cabang |
| **Karyawan** | Direktori kontak & bagan organisasi | Profil tim yang dipimpin | Kelola profil, cabang, kontrak, dokumen | Akses penuh + status akun |
| **Payroll** | Lihat & unduh slip gaji pribadi | Lihat & unduh slip gaji pribadi | Hitung gaji, **Kasbon**, **Bonus/THR**, BPJS, PPh 21, export bank | + Finalisasi & buka kunci (dengan alasan) |
| **Reimbursement** | Ajukan klaim & unggah struk | Approve tahap 1 tim | Verifikasi struk, setujui, tandai dibayar | Akses penuh & laporan plafon |
| **Pengaturan** | *(disembunyikan)* | *(disembunyikan)* | Cabang & GPS, jam kerja, libur, rumus telat/tunjangan | + Hak akses, tarif BPJS/TER, **Audit Log** |

## 4. Hak Akses (RBAC + Cakupan Cabang)
Peran dapat dipisah agar data sensitif tidak bocor antar bagian:
1. **`super_admin`**: Akses penuh seluruh modul, pengaturan keamanan, dan audit log.
2. **`hr_admin`**: Data karyawan, kontrak, absensi, cuti, lembur, impor fingerprint (tidak wajib melihat nominal gaji).
3. **`payroll_finance`**: Akses penuh payroll, kasbon, THR, PPh 21, BPJS, pencairan reimbursement, dan export bank.
4. **`branch_admin`**: Sama seperti `hr_admin`, tetapi **dibatasi hanya cabang** yang ditugaskan (`user_branch_scopes`).
5. **`manager`**: Karyawan biasa + menyetujui tahap 1 cuti, lembur, dan klaim milik bawahan langsungnya.
6. **`employee`**: Hanya membaca dan mengajukan data miliknya sendiri.

*Catatan: Satu akun bisa memegang kombinasi peran (misalnya `hr_admin` sekaligus `payroll_finance` pada perusahaan kecil/menengah).*

## 5. Aturan Bisnis Inti

### A. Cabang, Jam Kerja & Kehadiran Hybrid
- Setiap cabang memiliki `timezone` (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`), koordinat `latitude`/`longitude`, dan `geofence_radius_m` (default 150 m).
- Jam kerja standar kantoran (default Senin sampai Jumat, `08:30–17:30`, istirahat 60 menit, toleransi terlambat yang bisa diatur per cabang).
- **Clock-In/Out Web & HP**:
  - Mode **WFO**: server menghitung jarak (*Haversine*) terhadap titik cabang. Di luar radius ditolak atau ditandai `needs_review` (tergantung pengaturan cabang).
  - Mode **WFA**: wajib centang/pilih mode WFA, lokasi dicatat tanpa blokir radius kantor.
  - **Selfie opsional**: dapat diwajibkan per cabang/per mode. Disimpan di penyimpanan privat.
  - Waktu selalu memakai **jam server**, bukan jam HP karyawan.
- **Cadangan Mesin Fingerprint (Import CSV/Excel)**:
  - Setiap karyawan punya `fingerprint_pin` unik per cabang (atau global).
  - HR mengunggah file ekspor dari mesin (ZKTeco, Fingerspot, Solution, dll.) melalui layar pemetaan kolom sederhana.
  - Semua baris mentah disimpan dulu di `fingerprint_logs` dengan *hash unik* (`dedupe_key`) sehingga mengunggah file yang sama dua kali **tidak pernah menggandakan data**.
  - Aturan penggabungan: scan paling awal hari itu menjadi `clock_in`, scan paling akhir menjadi `clock_out`. Jika absen web sudah ada dan valid, sistem memberi tanda konflik agar HR memilih sumber yang benar.

### B. Cuti, Izin & Lembur
- Kuota cuti tahunan dihitung per tahun (`leave_balances`), mendukung *carry-over* (sisa cuti yang dibawa ke tahun berikutnya sesuai kebijakan).
- Cuti sakit dan izin khusus (menikah, melahirkan, duka) tidak memotong kuota tahunan.
- Alur persetujuan 2 tahap (Atasan langsung -> HR), dapat dikonfigurasi menjadi 1 tahap untuk cabang kecil.
- Saat cuti disetujui: saldo terpotong otomatis di dalam transaksi database dan tanggal terkait otomatis bertanda `leave` pada rekap kehadiran.
- Lembur yang disetujui otomatis masuk sebagai kandidat perhitungan `overtime_pay` pada periode payroll bulan tersebut.

### C. Payroll Standar Kantor Indonesia
Seluruh tarif resmi disimpan di database dengan tanggal berlaku (`effective_from`), **bukan ditulis permanen di kode**.
- **Komponen Penerimaan**:
  - Gaji pokok (`base_salary`) dan tunjangan tetap (`fixed_allowance`).
  - Tunjangan kehadiran tidak tetap: uang makan harian dan uang transport harian (dikalikan jumlah hari hadir efektif sesuai aturan).
  - Upah lembur (mengacu jam lembur yang disetujui).
  - Bonus, insentif, dan **THR** (dapat dijalankan sebagai `payroll_run` terpisah bertipe `thr` atau digabung ke periode reguler).
  - Reimbursement (bisa dibayar terpisah lewat batch Finance atau digabung ke slip gaji).
- **Komponen Potongan**:
  - **Potongan keterlambatan**: dapat dipilih modenya di pengaturan (`per_minute`, `tiered`, `flat_per_occurrence`, atau `none`), dengan opsi batas toleransi menit (`grace_minutes`).
  - **Potongan alpa (tidak hadir tanpa keterangan)**: prorata gaji harian (default pembagi hari kerja atau 21/25 sesuai pengaturan).
  - **Kasbon / Pinjaman karyawan**: dicatat sebagai kontrak pinjaman (`employee_loans`) + jadwal cicilan bulanan (`loan_installments`). Saat payroll dijalankan, cicilan jatuh tempo otomatis masuk potongan dan berubah jadi `paid` hanya saat payroll difinalisasi/dibayar.
  - **BPJS Kesehatan**: 4% perusahaan, 1% karyawan (batas upah saat ini `Rp12.000.000`).
  - **BPJS Ketenagakerjaan**:
    - JHT: 3,7% perusahaan, 2% karyawan.
    - JP: 2% perusahaan, 1% karyawan (batas upah resmi per 1 Maret 2026: **`Rp11.086.300`**).
    - JKK: dapat diatur sesuai tingkat risiko perusahaan (default kantoran `0,24%`).
    - JKM: `0,30%` perusahaan.
  - **PPh 21 (PP 58/2023 & PMK 168/2023)**:
    - Masa **Januari sampai November**: memakai tabel **TER Bulanan (Kategori A/B/C)** berdasarkan status PTKP awal tahun.
    - Masa **Desember** (atau karyawan berhenti kerja tengah tahun): **rekonsiliasi setahun penuh** menggunakan tarif progresif Pasal 17 UU PPh dikurangi PPh 21 yang sudah dipotong Januari sampai November.
- **Immutability (Data Historis Tidak Berubah)**:
  - Saat `payroll_run` berstatus `finalized` atau `paid`, semua rincian disimpan sebagai snapshot tetap di `payroll_items` dan `payroll_item_lines`. Kenaikan gaji di bulan berikutnya **tidak akan mengubah** slip gaji bulan lalu.
  - Pembukaan kembali (*reopen*) hanya bisa dilakukan oleh `super_admin` dengan alasan wajib yang tercatat di `audit_logs`.

### D. Reimbursement
- Memiliki kategori dan batas plafon per periode (`reimbursement_categories`).
- Alur status: `draft` -> `pending_manager` -> `pending_finance` -> `approved` -> `paid` (atau `rejected`).
- Lampiran struk wajib untuk nominal di atas batas tertentu (bisa diatur).

## 6. Standar Keamanan & Integritas Data
- **Enkripsi kolom sensitif**: `nik`, `npwp`, `bank_account_number` dienkripsi di aplikasi menggunakan Laravel `encrypted` cast. Untuk cek duplikasi/pencarian tanpa membuka enkripsi, simpan kolom hash (`nik_hash` memakai HMAC-SHA256).
- **Penyimpanan file privat**: Foto selfie, surat dokter, KTP/kontrak, dan struk tidak ditaruh di folder publik (`public/`). Akses file melalui endpoint Laravel yang mengecek hak akses terlebih dahulu (signed/authorized response).
- **Audit trail tidak dapat diubah**: Tabel `audit_logs` bersifat *append-only* (tanpa fitur edit/hapus) mencatat login gagal, perubahan gaji, finalisasi payroll, unduhan ekspor bank, dan perubahan hak akses.
- **Keamanan web standar**: Proteksi CSRF aktif, password di-hash (Argon2id/bcrypt), pembatasan percobaan login (*rate limiting*), validasi seluruh input di server (*Form Request*), serta seluruh mutasi keuangan/cuti dijalankan dalam `DB::transaction()`.
- **Backup database**: Jadwal backup PostgreSQL lokal harian (`pg_dump`) dengan retensi dan uji restore berkala.

## 7. Rencana Tahap Implementasi
1. **Tahap 1 (Fondasi)**: Inisialisasi Laravel 13, migrasi PostgreSQL dari `docs/schema.sql`, seeder tarif BPJS & PPh 21 TER 2026, autentikasi Fortify + RBAC + cakupan cabang, modul **Karyawan** & **Pengaturan Cabang**.
2. **Tahap 2 (Operasional Harian)**: Modul **Kehadiran** (Clock-In/Out GPS/WFA + selfie + **Impor CSV Fingerprint**), **Cuti & Izin**, **Lembur**, dan **Reimbursement**.
3. **Tahap 3 (Payroll & Keuangan)**: Mesin hitung **Payroll** (tunjangan harian, denda telat, alpa, kasbon otomatis, BPJS, PPh 21 TER + rekonsiliasi Desember, **THR**), slip gaji PDF, ekspor CSV transfer bank, serta laporan audit.
