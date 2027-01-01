# KaryaHR

Aplikasi **HRIS (Human Resource Information System)** untuk kebutuhan perusahaan di Indonesia — mencakup manajemen organisasi, data karyawan, kehadiran hybrid (WFO/WFA) + impor fingerprint, cuti & lembur, reimbursement, kasbon/pinjaman, payroll (BPJS & PPh 21 TER / Pasal 17), laporan 1721-A1, audit log, serta REST API v1 untuk aplikasi mobile (ESS & MSS).

Versi stabil terbaru: **[`v1.0.0`](https://github.com/hoirilm/hris/releases/tag/v1.0.0)** — lihat riwayat perubahan di [CHANGELOG.md](CHANGELOG.md).

---

## Fitur Utama

- **Autentikasi, RBAC & PWA**
  - Laravel Fortify (verifikasi email & 2FA), 6 peran: `super_admin`, `hr_admin`, `payroll_finance`, `branch_admin`, `manager`, dan `employee`.
  - Dasbor analitik terpisah sesuai peran (HR, Finance, dan karyawan), pencarian global, badge antrean tindakan, dan dukungan PWA mobile.
  - Manajemen profil: unggah/hapus foto profil (privat via *signed URL*) dan ubah kata sandi.
- **Organisasi & Pengaturan Cabang GPS**
  - CRUD perusahaan, cabang, departemen, jabatan (dengan modal pratinjau anggota & filter karyawan per jabatan), jadwal kerja, dan hari libur.
  - Pemilihan lokasi cabang & radius geofence interaktif berbasis peta (**Leaflet**).
- **Data Karyawan (Talenta-style)**
  - Tambah & ubah data karyawan lengkap, bagan organisasi, ekspor CSV, dan aksi massal.
  - Tab profil detail: info keluarga, pendidikan, BPJS, NPWP, rekening bank, riwayat kehadiran/lembur/cuti, data kasbon/pinjaman, berkas dokumen, dan inventaris aset.
  - Ungkap PII (`nik`, dll.) terproteksi otorisasi, *rate limit*, dan tercatat di audit log.
- **Kehadiran, Cuti, Lembur & Fingerprint**
  - Clock-in/out hybrid WFO/WFA dengan validasi geofence GPS, mini map Leaflet, dan swafoto privat.
  - Impor log mesin fingerprint (CSV) dengan pratinjau sebelum simpan.
  - Cuti & izin dengan kuota, saldo *carry-over*, deteksi konflik delegasi, pembatalan, dan lampiran surat dokter.
  - Pengajuan & verifikasi lembur dengan bukti lampiran, deteksi tumpang tindih, dan persetujuan durasi parsial (`approved_minutes`).
  - Rekap cabang, status *Belum Absen*, ekspor CSV harian/bulanan, aksi massal setuju/tolak, dan modal pratinjau lampiran.
- **Reimbursement & Kasbon**
  - Kategori & plafon otomatis (bulanan/tahunan), validasi tanggal transaksi (`before_or_equal:today`), dan bukti struk terproteksi (pratinjau gambar & PDF inline aman).
  - Persetujuan berjenjang (atasan & finance), persetujuan nominal parsial (`approved_amount`), pilihan pencairan terpisah atau via payroll (`is_taxable`), catatan wajib saat tolak, dan ekspor CSV aman *formula injection* + CSV bank.
  - Pengajuan kasbon/pinjaman karyawan, jadwal cicilan otomatis, penundaan cicilan, dan pelunasan dini.
- **Payroll & Kepatuhan Pajak**
  - Kalkulasi metode pajak `gross`, `gross_up`, dan `nett` dengan tarif BPJS & bracket TER PPh 21 dinamis.
  - Jenis run: reguler, THR, bonus (*bulk bonus fill*), dan *multi-correction runs*.
  - Alur persetujuan berjenjang sebelum finalisasi, penguncian run, dan idempotensi saat run dibuka kembali (termasuk pembalikan status reimbursement `paid`).
  - Template ekspor CSV bank (**KlikBCA Bisnis**, **Mandiri MCM/Kopra**, **BNI**, **BRI**) serta rekap pajak & BPJS (**Coretax/e-Bupot 21**, **SIPP BPJS TK**, **Edabu BPJS Kes**).
  - Cetak slip gaji, laporan ringkasan dokumen utuh, pengiriman email slip gaji via antrean, dan Bukti Potong tahunan **1721-A1**.
- **REST API v1 (ESS & MSS)**
  - 32 endpoint terproteksi **Laravel Sanctum** dengan *sliding expiration* (TTL 30 hari, auto-perpanjang bila sisa < 23 hari) dan rotasi token eksplisit (`POST /auth/refresh`).
  - Slip gaji dan 1721-A1 terkunci *owner-only*; lampiran privat mendukung `?inline=1` untuk gambar dan PDF.
- **Audit Log & Keamanan**
  - Pencatatan aktivitas lengkap dengan dialog detail JSON (*before* vs *after*, alasan, *user-agent*), sumber pemicu (`source`: web/mobile), dan koordinat (`latitude`, `longitude`).
  - Header keamanan HTTP (`X-Frame-Options` & `Content-Security-Policy`), *trusted proxies*, *rate limiting*, dan sanitasi CSV ekspor.

---

## Tech Stack

| Layer | Teknologi |
| :--- | :--- |
| Backend | PHP `^8.3`, Laravel `^13.17`, Inertia Laravel `^3.0`, Laravel Fortify `^1.45.0`, Laravel Sanctum `^4.5` |
| Frontend | React `^19.2.0`, `@inertiajs/react` `^3.0.0`, TypeScript `^5.7.2`, Tailwind CSS `^4.0.0`, shadcn/ui (Radix UI), Leaflet `^1.9.4`, Lucide React |
| Build & Tooling | Vite (`vite-plus`), Laravel Wayfinder, Laravel Pint, PHPStan (Larastan), PHPUnit 12 |
| Database | SQLite (default `.env.example` untuk dev/test) atau PostgreSQL (produksi) |
| Queue | `QUEUE_CONNECTION=database` |

---

## Prasyarat

- PHP `>= 8.3` beserta ekstensi standar Laravel (`pdo`, `mbstring`, `openssl`, `fileinfo`, dll.)
- Composer
- Node.js & npm
- SQLite atau PostgreSQL

---

## Instalasi Lokal

```bash
# 1. Clone repository
git clone https://github.com/hoirilm/hris.git
cd hris

# 2. Install dependensi backend & frontend
composer install
npm install

# 3. Salin environment & generate app key
cp .env.example .env
php artisan key:generate

# 4. Jalankan migrasi & seed data demo (20 akun karyawan realistis)
php artisan migrate --seed

# 5. Build asset frontend (atau gunakan dev server pada langkah 6)
npm run build
```

Untuk menjalankan server pengembangan lengkap (backend, queue worker, log, dan Vite secara bersamaan):

```bash
composer dev
```

Aplikasi dapat diakses di `http://localhost:8000` (sesuaikan dengan `APP_URL` di `.env`).

---

## Akun Demo (Seed Data)

Seeder membuat 20 akun karyawan realistis untuk perusahaan contoh **PT Nusantara Digital Mandiri** di 3 cabang (Jakarta, Bandung, Surabaya). Seluruh akun demo lokal menggunakan kata sandi: `password123`.

| Peran | Email | Cabang |
| :--- | :--- | :--- |
| Super Admin | `admin@nusantaradigital.test` | Kantor Pusat Jakarta |
| HR Admin | `hr@nusantaradigital.test` | Kantor Pusat Jakarta |
| Payroll / Finance | `finance@nusantaradigital.test` | Kantor Pusat Jakarta |
| Manager | `raka@nusantaradigital.test` | Kantor Pusat Jakarta |
| Branch Admin | `admin.bdg@nusantaradigital.test` | Cabang Bandung |
| Branch Admin | `admin.sby@nusantaradigital.test` | Cabang Surabaya |
| Karyawan | `nadia@nusantaradigital.test` | Kantor Pusat Jakarta |

> **Catatan:** Akun dan kata sandi di atas hanya untuk pengembangan/pengujian lokal. Jangan gunakan data seed demo di lingkungan produksi.

---

## Perintah Pengembangan & Pengujian

```bash
# Menjalankan seluruh test suite (PHPUnit)
php artisan test

# Cek formatting PHP (Laravel Pint)
composer lint:check
composer lint          # auto-fix

# Static analysis PHP (PHPStan / Larastan)
composer types:check

# Cek tipe TypeScript & build frontend
npm run types:check
npm run build

# Menjalankan pengecekan CI lengkap (lint, types, test)
composer ci:check
```

---

## Struktur Modul & Dokumentasi

| Path | Keterangan |
| :--- | :--- |
| [routes/web.php](routes/web.php) | Rute web Inertia (karyawan, organisasi, kehadiran, reimbursement, payroll, lampiran, audit log) |
| [routes/api.php](routes/api.php) | 32 endpoint REST API v1 (ESS & MSS) |
| [docs/API_V1.md](docs/API_V1.md) | Dokumentasi lengkap REST API v1 |
| [docs/postman/](docs/postman/) | Koleksi Postman v2.1 (`KaryaHR_API_v1.postman_collection.json`) & environment lokal |
| [docs/SPESIFIKASI.md](docs/SPESIFIKASI.md) | Spesifikasi bisnis & modul KaryaHR |
| [docs/ERD.md](docs/ERD.md) | Diagram relasi entitas (ERD) |
| [docs/schema.sql](docs/schema.sql) | Referensi skema database |
| [CHANGELOG.md](CHANGELOG.md) | Riwayat rilis & perubahan versi |

---

## Catatan Deployment Produksi

- Atur variabel lingkungan produksi (`APP_ENV=production`, `APP_DEBUG=false`, `APP_URL`, koneksi database, dan konfigurasi `MAIL_*`).
- Jalankan `php artisan migrate --force` (terdiri dari 23 file migrasi).
- Jalankan `npm run build` saat deployment (folder `/public/build` tidak disimpan di repository).
- Jalankan **queue worker** untuk `QUEUE_CONNECTION=database` agar pengiriman email slip gaji berjalan:
  ```bash
  php artisan queue:work --tries=3
  ```
- Jika berada di belakang reverse proxy / load balancer, pastikan konfigurasi *trusted proxies* sesuai infrastruktur Anda.

---

## Lisensi

Proyek ini dirilis dengan lisensi **MIT**.
