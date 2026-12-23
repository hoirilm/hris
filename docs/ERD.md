# Entity Relationship Diagram (ERD) — HRIS Internal

Database: **PostgreSQL 16** (1 perusahaan, multi-cabang). Semua ID utama memakai `BIGINT` auto-increment (standar native Laravel `$table->id()`), ditambah kolom `public_id` (`UUID`) pada dokumen/slip/lampiran yang diakses lewat URL agar tidak mudah ditebak.

## 1. Diagram Relasi Utama

```mermaid
erDiagram
    companies ||--o{ branches : has
    companies ||--o{ departments : has
    companies ||--o{ work_schedules : defines
    branches ||--o{ holidays : scopes
    branches ||--o{ employees : assigns
    branches ||--o{ work_schedules : overrides
    departments ||--o{ employees : groups
    job_positions ||--o{ employees : holds
    employees ||--o{ employees : manages

    users ||--o| employees : links
    users ||--o{ user_roles : has
    roles ||--o{ user_roles : grants
    users ||--o{ user_branch_scopes : scoped_to
    branches ||--o{ user_branch_scopes : limits

    employees ||--o{ employee_documents : owns
    employees ||--o{ attendance_records : logs
    attendance_imports ||--o{ fingerprint_logs : batches
    branches ||--o{ attendance_imports : uploads
    employees ||--o{ fingerprint_logs : matches
    employees ||--o{ overtime_requests : submits

    leave_types ||--o{ leave_balances : tracks
    employees ||--o{ leave_balances : owns
    leave_types ||--o{ leave_requests : categorizes
    employees ||--o{ leave_requests : submits

    reimbursement_categories ||--o{ reimbursements : categorizes
    employees ||--o{ reimbursements : claims

    employees ||--o{ employee_compensations : earns
    employees ||--o{ employee_loans : borrows
    employee_loans ||--o{ loan_installments : splits
    payroll_runs ||--o{ payroll_items : contains
    employees ||--o{ payroll_items : receives
    payroll_items ||--o{ payroll_item_lines : details
    loan_installments |o--o| payroll_item_lines : deducted_in
    reimbursements |o--o| payroll_item_lines : settled_in

    users ||--o{ audit_logs : performs
```

## 2. Pengelompokan Tabel (Total 31 Tabel)

### A. Organisasi & Pengaturan (6 tabel)
| Tabel | Fungsi Utama | Catatan Penting |
| :--- | :--- | :--- |
| `companies` | Identitas perusahaan (nama, NPWP, alamat, kode BPJS). | Tetap 1 baris untuk internal, memudahkan bila suatu saat perlu grup usaha. |
| `branches` | Data cabang, timezone, koordinat GPS, dan radius absensi. | Dasar filter laporan & geofencing WFO. |
| `departments` | Departemen/divisi perusahaan. | Memiliki relasi opsional `head_employee_id`. |
| `job_positions` | Master jabatan & level (Staff, Lead, Manager, Head). | Memudahkan laporan struktur & grade tunjangan. |
| `work_schedules` | Jam kerja reguler default & override per cabang. | `branch_id` null berarti berlaku global perusahaan. |
| `holidays` | Kalender libur nasional & libur khusus cabang. | Dipakai hitung hari kerja efektif (cuti, alpa, uang makan). |

### B. Autentikasi, Akses & Audit (6 tabel)
| Tabel | Fungsi Utama | Catatan Penting |
| :--- | :--- | :--- |
| `users` | Akun login (email, password hash, 2FA Fortify). | Dipisah dari `employees` agar staf non-login tetap bisa masuk payroll. |
| `roles` | Daftar peran (`super_admin`, `hr_admin`, `payroll_finance`, `branch_admin`, `manager`, `employee`). | Seed bawaan saat instalasi. |
| `user_roles` | Relasi many-to-many user dan peran. | 1 user bisa punya lebih dari 1 peran. |
| `user_branch_scopes` | Pembatasan cabang yang boleh diakses admin cabang. | Kosong untuk peran pusat (`super_admin`, `hr_admin`, `payroll_finance`). |
| `attachments` | Metadata file privat (selfie, struk, surat dokter, kontrak). | Disimpan di private disk; diakses lewat policy Laravel, bukan URL publik. |
| `audit_logs` | Jejak aktivitas *append-only*. | Simpan `old_values`/`new_values` JSONB (tanpa data rahasia plaintext). |

### C. Karyawan (3 tabel)
| Tabel | Fungsi Utama | Catatan Penting |
| :--- | :--- | :--- |
| `employees` | Profil lengkap, cabang, atasan, status PKWTT/PKWT, PTKP, `fingerprint_pin`. | `nik`, `npwp`, `bank_account_number` dienkripsi; `nik_hash` untuk cek unik. |
| `employee_compensations` | Riwayat gaji pokok, tunjangan tetap, uang makan & transport harian. | Menggunakan `effective_from`/`effective_to` agar riwayat gaji tidak tertimpa. |
| `employee_documents` | Arsip kontrak PKWT, KTP, NPWP, paklaring. | Terhubung ke `attachments` dan mencatat `expires_at` untuk pengingat kontrak. |

### D. Kehadiran, Fingerprint, Cuti & Lembur (7 tabel)
| Tabel | Fungsi Utama | Catatan Penting |
| :--- | :--- | :--- |
| `attendance_records` | Rekap harian final (`clock_in`, `clock_out`, telat menit, jarak GPS, sumber). | Unik `(employee_id, work_date)`. Sumber: `web`, `mobile_pwa`, `fingerprint`, `manual`. |
| `attendance_imports` | Header batch impor file CSV/Excel mesin fingerprint. | Mencatat pengunggah, nama file, jumlah baris sukses/duplikat/error. |
| `fingerprint_logs` | Data mentah hasil scan dari mesin fingerprint. | Kolom `dedupe_key` (unique) mencegah duplikasi saat impor ulang. |
| `overtime_requests` | Pengajuan & approval lembur (2 tahap opsional). | Durasi & faktor pengali terhubung ke kalkulasi payroll. |
| `leave_types` | Master jenis cuti/izin (`annual`, `sick`, `marriage`, dll.). | Menentukan apakah memotong kuota tahunan atau berbayar. |
| `leave_balances` | Saldo cuti per karyawan per tahun (kuota, carry-over, terpakai). | Unik `(employee_id, leave_type_id, year)`. |
| `leave_requests` | Pengajuan cuti/izin, delegasi, catatan persetujuan atasan & HR. | Saat disetujui penuh, saldo terpotong dalam transaksi database. |

### E. Reimbursement (2 tabel)
| Tabel | Fungsi Utama | Catatan Penting |
| :--- | :--- | :--- |
| `reimbursement_categories` | Kategori klaim & batas plafon bulanan/tahunan. | Mengontrol wajib struk dan plafon otomatis. |
| `reimbursements` | Transaksi klaim, merchant, nominal, bukti, status pencairan. | Bisa dibayar terpisah atau ditautkan ke `payroll_item_lines`. |

### F. Payroll, Aturan Pajak/BPJS & Kasbon (7 tabel)
| Tabel | Fungsi Utama | Catatan Penting |
| :--- | :--- | :--- |
| `payroll_settings` | Aturan telat, alpa, pembagi prorata, cut-off absensi, dan lembur. | Menyimpan konfigurasi per perusahaan/cabang tanpa ubah kode. |
| `statutory_rates` | Tarif & plafon resmi BPJS dan tabel PPh 21 TER/Pasal 17. | Berbasis `effective_from` (mis. plafon BPJS JP Rp11.086.300 per 1 Mar 2026). |
| `employee_loans` | Master **kasbon / pinjaman karyawan**. | Simpan pokok pinjaman, jumlah tenor, cicilan bulanan, dan sisa saldo. |
| `loan_installments` | Jadwal & status cicilan bulanan (`scheduled`, `deducted`, `skipped`, `paid`). | Terhubung ke potongan slip gaji saat payroll difinalisasi. |
| `payroll_runs` | Header proses payroll (`regular` atau `thr`), periode, tanggal bayar, status. | Status: `draft`, `review`, `finalized`, `paid`. |
| `payroll_items` & `payroll_item_lines` | Ringkasan per karyawan (THP, BPJS, PPh 21, TER%) + rincian tiap baris komponen. | **Snapshot permanen** begitu run difinalisasi agar slip historis selalu akurat. |

*(Catatan: seluruh skema terdiri dari **31 tabel** inti, bersih, dan tanpa tabel mubazir.)*

## 3. Kenapa Struktur Ini Aman & Tahan Lama
- **Riwayat gaji & slip tidak pernah rusak**: Pemisahan `employee_compensations` (berbasis tanggal berlaku) dan snapshot `payroll_item_lines` menjamin laporan pajak/slip lama tetap konsisten.
- **Anti-duplikat fingerprint**: Pemisahan `fingerprint_logs` (staging dengan `dedupe_key`) dari `attendance_records` memudahkan HR mengoreksi error impor tanpa merusak absensi web yang sudah masuk.
- **Perubahan regulasi tanpa ubah kode**: `statutory_rates` menyimpan plafon BPJS dan bracket TER dalam database dengan `effective_from`.
- **Enkripsi tanpa kehilangan validasi unik**: `nik` disimpan terenkripsi sementara `nik_hash` (HMAC-SHA256) mencegah input karyawan ganda.
