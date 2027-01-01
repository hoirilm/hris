# Changelog

Semua perubahan penting pada proyek **KaryaHR** akan didokumentasikan di file ini.

Format mengacu pada [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/) dan penomoran versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).

## [1.0.0] - 2027-01-01

Rilis produksi pertama **KaryaHR** — sistem HRIS Indonesia berbasis Laravel 13, Inertia React 19, TypeScript, Tailwind CSS 4, dan shadcn/ui.

### Ditambahkan

- **Fondasi & Autentikasi**
  - Scaffold aplikasi dengan Laravel Fortify (termasuk verifikasi email & 2FA), Inertia React 19, Tailwind CSS 4, shadcn/ui, dan dukungan PWA (navigasi bawah mobile & optimasi sentuh).
  - Sistem peran & otorisasi berbasis role: `super_admin`, `hr_admin`, `payroll_finance`, `branch_admin`, `manager`, dan `employee`.
  - Pencarian global, *nav action badges*, dan pemisahan dasbor analitik untuk peran HR, Finance, dan karyawan.
  - Pengelolaan foto profil (unggah & hapus avatar terproteksi lewat *signed URL*) serta ubah kata sandi.
- **Organisasi & Data Karyawan**
  - Modul Organisasi lengkap (CRUD cabang, departemen, jabatan, jadwal kerja, hari libur) dilengkapi modal pratinjau anggota dan filter karyawan per jabatan.
  - Pengaturan Cabang & GPS dengan pemilihan lokasi peta interaktif (Leaflet) untuk koordinat dan radius absensi.
  - Profil karyawan bergaya Talenta: tab info keluarga, pendidikan, BPJS detail, NPWP, rekening bank, riwayat kehadiran/lembur/cuti, data keuangan (kasbon/pinjaman), berkas dokumen, dan inventaris aset karyawan.
  - Sinkronisasi alur tambah dan ubah data karyawan.
  - Seeder 20 akun karyawan realistis yang mencakup seluruh peran beserta foto profil.
- **Kehadiran, Cuti, Lembur & Fingerprint**
  - Absensi hybrid WFO/WFA dengan validasi radius GPS, mini map (Leaflet), swafoto privat, dan dukungan impor log mesin fingerprint (CSV).
  - Manajemen cuti & izin dengan kuota, saldo *carry-over*, deteksi konflik delegasi, pembatalan, kartu ringkas dengan ikon per jenis cuti, dan lampiran surat dokter.
  - Pengajuan dan verifikasi lembur dengan bukti lampiran, *lockForUpdate*, deteksi tumpang tindih & *overnight*, batas durasi, serta persetujuan durasi parsial (`approved_minutes`).
  - Rekap cabang, status *Belum Absen*, ekspor CSV harian/bulanan, filter bulan berbahasa Indonesia, aksi massal setuju/tolak, dan modal pratinjau lampiran (`AttachmentPreviewDialog`).
- **Reimbursement**
  - Pengajuan klaim biaya dengan kategori & plafon otomatis (bulanan/tahunan), validasi tanggal transaksi (`before_or_equal:today`), dan bukti struk terproteksi.
  - Verifikasi & persetujuan berjenjang (atasan & finance), persetujuan nominal parsial (`approved_amount`), pilihan pencairan (`separate` atau `payroll`), catatan wajib saat tolak, dan aksi massal.
  - Panel pencairan & laporan: 4 kartu KPI, ringkasan kuota kompak dengan ikon kategori, ekspor CSV aman dari *formula injection*, dan CSV transfer bank.
  - Integrasi komponen `is_taxable` ke perhitungan payroll dan pembalikan otomatis klaim `paid` bila run payroll dibuka ulang.
- **Kasbon & Pinjaman Karyawan**
  - Pengajuan kasbon/pinjaman dengan jadwal cicilan otomatis, metrik ringkasan, pemeriksaan kelayakan finansial, dan pembatalan pengajuan pending.
- **Payroll & Kepatuhan Pajak**
  - Kalkulasi payroll lengkap dengan metode pajak `gross`, `gross_up`, dan `nett`, tarif dinamis BPJS & bracket TER PPh 21 (dapat diubah tervalidasi JSON).
  - Dukungan jenis run reguler, THR, bonus (termasuk *bulk bonus fill*), serta *multi-correction runs*.
  - Alur persetujuan berjenjang sebelum finalisasi, stepper yang dirapikan, penguncian run, dan idempotensi saat run dibuka ulang.
  - Template CSV ekspor bank (KlikBCA Bisnis, Mandiri MCM/Kopra, BNI, BRI) serta rekap pajak & BPJS (Coretax/e-Bupot 21, SIPP BPJS TK, Edabu BPJS Kes).
  - Cetak slip gaji yang diperbaiki, laporan ringkasan payroll berbentuk dokumen utuh, pengiriman email slip gaji melalui antrean (`QUEUE_CONNECTION=database`), dan Bukti Potong tahunan 1721-A1.
- **API v1 (ESS & MSS) & Dokumentasi**
  - 32 endpoint REST API v1 terproteksi Laravel Sanctum untuk kebutuhan mobile/ESS & MSS: autentikasi (`/auth/login`, `/auth/me`, `/auth/refresh`, `/auth/password`, `/auth/avatar`, `/auth/logout`, `/auth/logout-all`), kehadiran, cuti, lembur, persetujuan tim, reimbursement, slip gaji *owner-only*, 1721-A1 (`/bupot-1721a1/{year}`), kasbon, dan unduh/pratinjau lampiran privat (`/attachments/{public_id}?inline=1`).
  - *Sliding token expiration* (TTL 30 hari, diperpanjang otomatis bila sisa masa berlaku < 23 hari) dan endpoint rotasi token eksplisit (`POST /auth/refresh`).
  - Dokumentasi lengkap di `docs/API_V1.md` serta koleksi Postman v2.1 & environment di `docs/postman/`.
- **Audit Log & Keamanan**
  - Pencatatan audit log dilengkapi dialog detail JSON (*before* vs *after*, alasan, *user-agent*), sumber pemicu (`source`: web/mobile), dan koordinat (`latitude`, `longitude`).
  - Hardening keamanan aplikasi, konfigurasi *trusted proxies*, keamanan header HTTP (`X-Frame-Options` & `Content-Security-Policy` `frame-ancestors 'self'` khusus pratinjau PDF inline), serta proteksi akses lampiran privat.

### Diubah

- Kartu statistik/KPI di seluruh halaman dibuat responsif 2 kolom pada tampilan mobile web agar tidak menumpuk vertikal.
- Desain kartu ringkasan kuota cuti & reimbursement diperbarui menjadi lebih ringkas dengan ikon representatif.
- Perbaikan tata letak modal tambah/edit cabang, pratinjau bukti struk lebih lebar, dan pemisah kartu info di pengaturan cabang.
- Pembaruan dokumentasi `docs/API_V1.md` dan koleksi Postman `docs/postman/KaryaHR_API_v1.postman_collection.json` agar selaras 100% dengan 32 endpoint API v1.

### Diperbaiki

- Pembalikan status reimbursement `paid` ketika payroll run dibuka kembali agar perhitungan ulang tetap idempoten (`b455a31`).
- Pratinjau bukti struk berformat PDF di modal persetujuan agar tampil inline dengan aman (fallback buka di tab baru / unduh tetap tersedia).
- Pengecekan `expires_at` pada middleware `EnsureActiveApiUser` dan `AuthController` (`instanceof CarbonInterface` / `is_string`) agar tidak error ketika token diuji dengan `Sanctum::actingAs()`.

### Keamanan

- Penegakan *owner-only* pada slip gaji dan Bukti Potong 1721-A1 di web maupun API v1.
- Pencabutan otomatis token API untuk akun dengan `is_active = false`.
- Sanitasi CSV ekspor untuk mencegah *formula injection*.
- Validasi MIME & otorisasi kepemilikan/atasan/HR pada seluruh lampiran privat dan pembatasan `inline=1` hanya untuk gambar dan PDF.

### Catatan Teknis & Deployment

- **Stack:** PHP `^8.3`, Laravel `^13.17`, Inertia Laravel `^3.0`, Fortify `^1.45.0`, Sanctum `^4.5`, React `^19.2.0`, Tailwind CSS `^4.0.0`, TypeScript `^5.7.2`, Leaflet `^1.9.4`.
- **Database:** Jalankan `php artisan migrate --force` (23 file migrasi).
- **Queue Worker:** Jalankan worker untuk `QUEUE_CONNECTION=database` agar pengiriman email slip gaji berjalan.
- **Asset Frontend:** Jalankan `npm run build` saat deployment (folder `/public/build` tidak disimpan di repository).
- **Catatan:** Rilis `v1.0.0` tidak memiliki perubahan *breaking* dari *baseline* sebelumnya; rilis ini menandai versi stabil pertama yang siap digunakan.

[1.0.0]: https://github.com/hoirilm/hris/releases/tag/v1.0.0
