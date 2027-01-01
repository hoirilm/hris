# API v1 Reference — KaryaHR (ESS & MSS untuk Flutter / Mobile)

Base URL: `/api/v1`  
Autentikasi: **Laravel Sanctum** (`Authorization: Bearer <token>`)  
Header wajib: `Accept: application/json`

Semua endpoint memakai **`app/Services/*`** yang sama dengan aplikasi Web Inertia, sehingga aturan geofence, saldo cuti, plafon reimbursement, kasbon, keamanan upload, dan `audit_logs` identik 100%.

---

## 1. Autentikasi

| Method | Endpoint | Rate Limit | Keterangan |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | `10/menit` | Body: `{ email, password, device_name }`. Mengembalikan Bearer token (kedaluwarsa 30 hari) + profil & koordinat cabang. |
| `GET` | `/auth/me` | `120/menit` | Ambil profil user, role, permission, & cabang aktif, plus `token_expires_at`. |
| `POST` | `/auth/refresh` | `20/menit` | Rotasi token perangkat saat ini: token lama dicabut, token baru (30 hari) diterbitkan. Respons: `{ token, token_type, expires_at, user }`. |
| `POST` | `/auth/password` | `10/menit` | Body: `{ current_password, password, password_confirmation, revoke_other_sessions? }` (min. 8 karakter). Default mencabut sesi perangkat lain. |
| `POST` | `/auth/avatar` | `20/menit` | `multipart/form-data`: `avatar` (JPG/PNG/WebP, maks. 2 MB). Disimpan privat, diakses lewat *signed URL*. |
| `DELETE` | `/auth/avatar` | `20/menit` | Hapus foto profil (kembali ke avatar inisial). |
| `POST` | `/auth/logout` | `120/menit` | Cabut token perangkat saat ini. |
| `POST` | `/auth/logout-all` | `120/menit` | Cabut seluruh token perangkat user. |

**Sliding expiration:** setiap request terautentikasi memperpanjang token ke +30 hari bila sisa masa berlakunya kurang dari 23 hari, sehingga pengguna aktif tidak perlu login ulang. Gunakan `/auth/refresh` bila ingin merotasi token secara eksplisit.

*Catatan: akun dengan `is_active = false` otomatis ditolak (`403`) dan tokennya dicabut oleh middleware `EnsureActiveApiUser`.*

---

## 2. Kehadiran (ESS)

| Method | Endpoint | Keterangan |
| :--- | :--- | :--- |
| `GET` | `/attendance/today` | Jam server, jadwal kerja cabang, & catatan absensi hari ini. |
| `GET` | `/attendance/history?month=YYYY-MM` | Riwayat absensi bulanan pribadi. |
| `POST` | `/attendance/clock-in` | `multipart/form-data`: `work_mode` (`wfo`/`wfa`), `lat`, `lng`, `selfie` (opsional/wajib per cabang), `notes`, **`is_mock_location`** (`true/false` dari deteksi Flutter). |
| `POST` | `/attendance/clock-out` | `multipart/form-data`: `lat`, `lng`, `selfie`, `notes`, **`is_mock_location`**. |

Jika `is_mock_location = true`, absensi tetap tercatat tetapi otomatis ditandai `needs_review = true` dan dicatat di `audit_logs` (`attendance.mock_gps_detected`).

---

## 3. Cuti, Izin & Lembur (ESS)

| Method | Endpoint | Keterangan |
| :--- | :--- | :--- |
| `GET` | `/leaves` | Saldo cuti tahunan, daftar jenis cuti, kandidat delegasi, & riwayat pengajuan pribadi. |
| `POST` | `/leaves` | `multipart/form-data`: `leave_type_id`, `start_date`, `end_date`, `reason`, `delegate_employee_id`, `attachment`. |
| `POST` | `/leaves/{id}/cancel` | Batalkan pengajuan yang masih pending. |
| `GET` | `/overtimes` | Riwayat lembur pribadi. |
| `POST` | `/overtimes` | Body: `{ work_date, start_time (HH:mm), end_time (HH:mm), reason }`. |
| `POST` | `/overtimes/{id}/cancel` | Batalkan lembur pending. |

---

## 4. Persetujuan Tim (MSS)

| Method | Endpoint | Keterangan |
| :--- | :--- | :--- |
| `GET` | `/approvals` | Antrean pending `leaves`, `overtimes`, dan `reimbursements` sesuai peran & cakupan cabang. |
| `POST` | `/approvals/leaves/{id}` | Body: `{ decision: "approve" \| "reject", decision_note? }`. |
| `POST` | `/approvals/overtimes/{id}` | Body: `{ decision: "approve" \| "reject", decision_note?, approved_minutes? }`. `approved_minutes` (1–720) tidak boleh melebihi durasi pengajuan. |
| `POST` | `/approvals/reimbursements/{public_id}` | Body: `{ decision: "approve" \| "reject", payout_method? ("separate" \| "payroll"), approved_amount?, decision_note? }`. `approved_amount` untuk persetujuan parsial. |

---

## 5. Reimbursement, Slip Gaji & Kasbon (ESS)

| Method | Endpoint | Keterangan |
| :--- | :--- | :--- |
| `GET` | `/reimbursements` | Kategori + pemakaian plafon bulanan/tahunan + riwayat klaim pribadi (link struk berupa *signed URL* sementara). |
| `POST` | `/reimbursements` | `multipart/form-data`: `category_id`, `transaction_date` (tidak boleh melebihi hari ini), `merchant`, `amount`, `description`, `payout_method?`, `receipt`. |
| `POST` | `/reimbursements/{public_id}/cancel` | Batalkan klaim pending. |
| `GET` | `/payslips` | Daftar slip gaji pribadi yang sudah `finalized` / `paid`. |
| `GET` | `/payslips/{public_id}` | Detail komponen slip gaji (terkunci **strictly owner-only**). |
| `GET` | `/bupot-1721a1/{year}` | Bukti Potong PPh 21 tahunan (1721-A1) milik sendiri untuk tahun `{year}`. |
| `GET` | `/loans` | Daftar kasbon/pinjaman & jadwal cicilan pribadi. |
| `POST` | `/loans` | Body: `{ loan_type: "kasbon" \| "loan", principal_amount, tenor_months, start_period (YYYY-MM), reason }`. |
| `POST` | `/loans/{id}/cancel` | Batalkan pengajuan kasbon pending. |

---

## 6. Lampiran Privat

| Method | Endpoint | Keterangan |
| :--- | :--- | :--- |
| `GET` | `/attachments/{public_id}?inline=1` | Unduh / pratinjau lampiran privat (struk, selfie, surat dokter, bukti lembur) dengan otorisasi per pemilik/atasan/HR. `inline=1` hanya berlaku untuk gambar dan PDF. |
