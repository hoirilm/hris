<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('companies', function (Blueprint $table) {
            $table->id();
            $table->string('name', 180);
            $table->string('legal_name', 200)->nullable();
            $table->string('npwp', 32)->nullable();
            $table->string('bpjs_tk_code', 40)->nullable();
            $table->string('bpjs_kes_code', 40)->nullable();
            $table->text('address')->nullable();
            $table->string('phone', 40)->nullable();
            $table->string('email', 150)->nullable();
            $table->timestampsTz();
        });

        Schema::create('branches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('code', 24);
            $table->string('name', 120);
            $table->text('address')->nullable();
            $table->string('city', 80)->nullable();
            $table->string('timezone', 40)->default('Asia/Jakarta');
            $table->double('latitude')->nullable();
            $table->double('longitude')->nullable();
            $table->integer('geofence_radius_m')->default(150);
            $table->boolean('require_selfie_wfo')->default(false);
            $table->boolean('require_selfie_wfa')->default(false);
            $table->boolean('is_head_office')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
            $table->unique(['company_id', 'code']);
        });
        DB::statement('ALTER TABLE branches ADD CONSTRAINT chk_branches_radius_positive CHECK (geofence_radius_m > 0)');

        Schema::create('departments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('code', 24);
            $table->string('name', 120);
            $table->unsignedBigInteger('head_employee_id')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestampsTz();
            $table->unique(['company_id', 'code']);
        });

        Schema::create('job_positions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->string('code', 32);
            $table->string('name', 120);
            $table->smallInteger('level_rank')->default(1);
            $table->string('level_name', 40)->default('Staff');
            $table->timestampsTz();
            $table->unique(['company_id', 'code']);
        });

        Schema::create('work_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->cascadeOnDelete();
            $table->string('name', 100);
            $table->time('start_time')->default('08:30:00');
            $table->time('end_time')->default('17:30:00');
            $table->smallInteger('break_minutes')->default(60);
            $table->smallInteger('late_grace_minutes')->default(0);
            $table->boolean('is_default')->default(false);
            $table->timestampsTz();
        });
        DB::statement("ALTER TABLE work_schedules ADD COLUMN work_days SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5}'");

        Schema::create('holidays', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_id')->constrained('companies')->cascadeOnDelete();
            $table->foreignId('branch_id')->nullable()->constrained('branches')->cascadeOnDelete();
            $table->date('holiday_date');
            $table->string('name', 150);
            $table->boolean('is_joint_leave')->default(false);
            $table->timestampsTz();
        });
        DB::statement('CREATE UNIQUE INDEX uq_holidays_scope ON holidays (company_id, COALESCE(branch_id, 0), holiday_date)');
    }

    public function down(): void
    {
        Schema::dropIfExists('holidays');
        Schema::dropIfExists('work_schedules');
        Schema::dropIfExists('job_positions');
        Schema::dropIfExists('departments');
        Schema::dropIfExists('branches');
        Schema::dropIfExists('companies');
    }
};
