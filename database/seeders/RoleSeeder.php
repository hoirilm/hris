<?php

namespace Database\Seeders;

use App\Models\Role;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        $roles = [
            [
                'slug' => Role::SUPER_ADMIN,
                'name' => 'Super Admin',
                'description' => 'Akses penuh seluruh modul, pengaturan keamanan, tarif pajak/BPJS, dan audit log.',
            ],
            [
                'slug' => Role::HR_ADMIN,
                'name' => 'HR Admin',
                'description' => 'Mengelola karyawan, kontrak, absensi, cuti, lembur, dan impor fingerprint semua cabang.',
            ],
            [
                'slug' => Role::PAYROLL_FINANCE,
                'name' => 'Payroll & Finance',
                'description' => 'Mengelola penggajian, kasbon, THR, PPh 21, BPJS, pencairan reimbursement, dan ekspor bank.',
            ],
            [
                'slug' => Role::BRANCH_ADMIN,
                'name' => 'Admin Cabang',
                'description' => 'Mengelola karyawan dan operasional kehadiran khusus pada cabang yang ditugaskan.',
            ],
            [
                'slug' => Role::MANAGER,
                'name' => 'Atasan (Manager)',
                'description' => 'Menyetujui tahap 1 pengajuan cuti, lembur, dan reimbursement bawahan langsung.',
            ],
            [
                'slug' => Role::EMPLOYEE,
                'name' => 'Karyawan',
                'description' => 'Akses mandiri untuk absensi, cuti, lembur, klaim, dan slip gaji pribadi.',
            ],
        ];

        foreach ($roles as $role) {
            Role::query()->updateOrCreate(['slug' => $role['slug']], $role);
        }
    }
}
