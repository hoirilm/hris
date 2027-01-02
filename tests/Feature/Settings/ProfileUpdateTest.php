<?php

namespace Tests\Feature\Settings;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Department;
use App\Models\Employee;
use App\Models\JobPosition;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ProfileUpdateTest extends TestCase
{
    use RefreshDatabase;

    private function createSuperAdmin(): User
    {
        $role = Role::query()->firstOrCreate(['slug' => 'super_admin'], ['name' => 'Super Admin']);
        $user = User::factory()->create();
        $user->roles()->sync([$role->id]);

        return $user;
    }

    public function test_profile_page_is_displayed()
    {
        $user = User::factory()->create();

        $response = $this
            ->actingAs($user)
            ->get(route('profile.edit'));

        $response->assertOk();
    }

    public function test_profile_page_returns_full_employee_summary_even_after_middleware_preload()
    {
        $company = Company::query()->firstOrCreate(['name' => 'PT Profil Summary'], ['npwp' => '01.234.567.8-901.001']);
        $branch = Branch::query()->firstOrCreate(['code' => 'SBY'], ['company_id' => $company->id, 'name' => 'Surabaya', 'timezone' => 'Asia/Jakarta', 'latitude' => -7.25, 'longitude' => 112.75, 'geofence_radius_m' => 150, 'is_active' => true]);
        $department = Department::query()->firstOrCreate(['company_id' => $company->id, 'code' => 'ENG'], ['name' => 'Engineering', 'is_active' => true]);
        $position = JobPosition::query()->firstOrCreate(['company_id' => $company->id, 'code' => 'DEV'], ['name' => 'Software Engineer', 'level_rank' => 2, 'level_name' => 'Senior']);
        $user = User::factory()->create();
        Employee::query()->create([
            'company_id' => $company->id,
            'user_id' => $user->id,
            'branch_id' => $branch->id,
            'department_id' => $department->id,
            'job_position_id' => $position->id,
            'nip' => 'PF-SUMMARY-01',
            'full_name' => 'Staff Summary',
            'work_email' => 'summary@example.com',
            'employment_status' => 'pkwtt',
            'work_mode' => 'hybrid',
            'join_date' => '2025-01-01',
            'is_active' => true,
        ]);

        $this->actingAs($user)
            ->get(route('profile.edit'))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('settings/profile')
                ->where('employeeSummary.work_mode', 'hybrid')
                ->where('employeeSummary.work_email', 'summary@example.com')
                ->where('employeeSummary.department', 'Engineering')
                ->where('employeeSummary.job_position', 'Software Engineer')
                ->where('employeeSummary.job_position_level', 'Senior')
                ->where('employeeSummary.branch.code', 'SBY'));
    }

    public function test_profile_name_can_be_updated_and_email_is_locked_for_non_super_admin()
    {
        $user = User::factory()->create();
        $originalEmail = $user->email;

        $response = $this
            ->actingAs($user)
            ->patch(route('profile.update'), [
                'name' => 'Updated Staff Name',
                'email' => 'spoofed@example.com',
            ]);

        $response
            ->assertSessionHasNoErrors()
            ->assertSessionHas('success')
            ->assertRedirect(route('profile.edit'));

        $user->refresh();

        $this->assertSame('Updated Staff Name', $user->name);
        $this->assertSame($originalEmail, $user->email);
        $this->assertNotNull($user->email_verified_at);
    }

    public function test_super_admin_can_update_email_and_resets_verification()
    {
        $admin = $this->createSuperAdmin();

        $response = $this
            ->actingAs($admin)
            ->patch(route('profile.update'), [
                'name' => 'Test Admin',
                'email' => 'Test@Example.com',
            ]);

        $response
            ->assertSessionHasNoErrors()
            ->assertSessionHas('success')
            ->assertRedirect(route('profile.edit'));

        $admin->refresh();

        $this->assertSame('Test Admin', $admin->name);
        $this->assertSame('test@example.com', $admin->email);
        $this->assertNull($admin->email_verified_at);
    }

    public function test_super_admin_email_must_be_unique_regardless_of_case()
    {
        User::factory()->create(['email' => 'taken@example.com']);
        $admin = $this->createSuperAdmin();

        $response = $this
            ->actingAs($admin)
            ->from(route('profile.edit'))
            ->patch(route('profile.update'), [
                'name' => 'Test Admin',
                'email' => 'Taken@Example.com',
            ]);

        $response
            ->assertSessionHasErrors('email')
            ->assertRedirect(route('profile.edit'));
    }

    public function test_email_verification_status_is_unchanged_when_the_email_address_is_unchanged()
    {
        $admin = $this->createSuperAdmin();

        $response = $this
            ->actingAs($admin)
            ->patch(route('profile.update'), [
                'name' => 'Test User',
                'email' => $admin->email,
            ]);

        $response
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('profile.edit'));

        $this->assertNotNull($admin->refresh()->email_verified_at);
    }

    public function test_active_employee_cannot_self_delete_account()
    {
        $company = Company::query()->firstOrCreate(['name' => 'PT Profil Test'], ['npwp' => '01.234.567.8-901.000']);
        $branch = Branch::query()->firstOrCreate(['code' => 'JKT'], ['company_id' => $company->id, 'name' => 'Jakarta', 'timezone' => 'Asia/Jakarta', 'latitude' => -6.2, 'longitude' => 106.8, 'geofence_radius_m' => 150, 'is_active' => true]);
        $user = User::factory()->create();
        Employee::query()->create([
            'company_id' => $company->id,
            'user_id' => $user->id,
            'branch_id' => $branch->id,
            'nip' => 'PF-001',
            'full_name' => 'Karyawan Aktif',
            'work_email' => $user->email,
            'employment_status' => 'pkwtt',
            'work_mode' => 'wfo',
            'join_date' => '2025-01-01',
            'is_active' => true,
        ]);

        $this->actingAs($user)
            ->from(route('profile.edit'))
            ->delete(route('profile.destroy'), ['password' => 'password'])
            ->assertSessionHasErrors('password');

        $this->assertNotNull($user->fresh());
    }

    public function test_last_super_admin_cannot_self_delete_account()
    {
        $admin = $this->createSuperAdmin();

        $this->actingAs($admin)
            ->from(route('profile.edit'))
            ->delete(route('profile.destroy'), ['password' => 'password'])
            ->assertSessionHasErrors('password');

        $this->assertNotNull($admin->fresh());
    }

    public function test_unlinked_non_admin_user_can_delete_their_account()
    {
        $user = User::factory()->create();

        $response = $this
            ->actingAs($user)
            ->delete(route('profile.destroy'), [
                'password' => 'password',
            ]);

        $response
            ->assertSessionHasNoErrors()
            ->assertRedirect(route('home'));

        $this->assertGuest();
        $this->assertNull($user->fresh());
    }

    public function test_correct_password_must_be_provided_to_delete_account()
    {
        $user = User::factory()->create();

        $response = $this
            ->actingAs($user)
            ->from(route('profile.edit'))
            ->delete(route('profile.destroy'), [
                'password' => 'wrong-password',
            ]);

        $response
            ->assertSessionHasErrors('password')
            ->assertRedirect(route('profile.edit'));

        $this->assertNotNull($user->fresh());
    }
}
