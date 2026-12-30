<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employees', function (Blueprint $table): void {
            $table->string('bpjs_kes_faskes', 120)->nullable()->after('bpjs_kes_number');
            $table->smallInteger('bpjs_kes_family_count')->default(0)->after('bpjs_kes_faskes');
            $table->string('bpjs_tk_npp', 60)->nullable()->after('bpjs_tk_number');
            $table->boolean('bpjs_tk_jht_active')->default(true)->after('bpjs_tk_npp');
            $table->boolean('bpjs_tk_jp_active')->default(true)->after('bpjs_tk_jht_active');
            $table->boolean('bpjs_tk_jkk_active')->default(true)->after('bpjs_tk_jp_active');
            $table->boolean('bpjs_tk_jkm_active')->default(true)->after('bpjs_tk_jkk_active');
            $table->string('npwp_type', 24)->nullable()->after('npwp_encrypted');
            $table->string('bank_branch', 120)->nullable()->after('bank_name');
        });

        Schema::create('employee_family_members', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->string('full_name', 160);
            $table->string('relationship', 24);
            $table->date('birth_date')->nullable();
            $table->text('nik_encrypted')->nullable();
            $table->string('phone', 40)->nullable();
            $table->boolean('is_emergency_contact')->default(false);
            $table->boolean('is_bpjs_dependent')->default(false);
            $table->string('notes', 255)->nullable();
            $table->timestampsTz();
            $table->index('employee_id', 'idx_emp_family_employee');
        });
        DB::statement("ALTER TABLE employee_family_members ADD CONSTRAINT chk_emp_family_rel CHECK (relationship IN ('spouse', 'child', 'parent', 'sibling', 'other'))");

        Schema::create('employee_educations', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->string('degree', 20);
            $table->string('institution', 160);
            $table->string('major', 120)->nullable();
            $table->smallInteger('start_year')->nullable();
            $table->smallInteger('end_year')->nullable();
            $table->string('gpa', 20)->nullable();
            $table->string('notes', 255)->nullable();
            $table->timestampsTz();
            $table->index('employee_id', 'idx_emp_edu_employee');
        });
        DB::statement("ALTER TABLE employee_educations ADD CONSTRAINT chk_emp_edu_degree CHECK (degree IN ('sd', 'smp', 'sma', 'd1', 'd2', 'd3', 'd4', 's1', 's2', 's3', 'other'))");

        Schema::create('employee_assets', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('employee_id')->constrained('employees')->cascadeOnDelete();
            $table->string('asset_name', 160);
            $table->string('category', 32)->default('other');
            $table->string('asset_code', 60)->nullable();
            $table->date('assigned_date');
            $table->date('returned_date')->nullable();
            $table->string('condition', 24)->default('good');
            $table->string('status', 24)->default('borrowed');
            $table->string('notes', 300)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestampsTz();
            $table->index(['employee_id', 'status'], 'idx_emp_assets_emp_status');
        });
        DB::statement("ALTER TABLE employee_assets ADD CONSTRAINT chk_emp_asset_cat CHECK (category IN ('laptop', 'phone', 'monitor', 'peripheral', 'vehicle', 'access_card', 'uniform', 'other'))");
        DB::statement("ALTER TABLE employee_assets ADD CONSTRAINT chk_emp_asset_cond CHECK (condition IN ('good', 'fair', 'damaged', 'lost'))");
        DB::statement("ALTER TABLE employee_assets ADD CONSTRAINT chk_emp_asset_status CHECK (status IN ('borrowed', 'returned', 'damaged', 'lost'))");
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_assets');
        Schema::dropIfExists('employee_educations');
        Schema::dropIfExists('employee_family_members');

        Schema::table('employees', function (Blueprint $table): void {
            $table->dropColumn([
                'bpjs_kes_faskes',
                'bpjs_kes_family_count',
                'bpjs_tk_npp',
                'bpjs_tk_jht_active',
                'bpjs_tk_jp_active',
                'bpjs_tk_jkk_active',
                'bpjs_tk_jkm_active',
                'npwp_type',
                'bank_branch',
            ]);
        });
    }
};
