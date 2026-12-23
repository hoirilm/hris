<?php

namespace App\Http\Requests\Hris;

use App\Models\Branch;
use App\Models\Company;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BranchRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->canManageSettings() ?? false;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = Company::query()->value('id');
        /** @var Branch|null $branch */
        $branch = $this->route('branch');

        return [
            'code' => [
                'required', 'string', 'max:24',
                Rule::unique('branches', 'code')->ignore($branch?->id)->where(fn ($q) => $q->where('company_id', $companyId)),
            ],
            'name' => ['required', 'string', 'max:120'],
            'city' => ['nullable', 'string', 'max:80'],
            'address' => ['nullable', 'string', 'max:500'],
            'timezone' => ['required', Rule::in(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'])],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'geofence_radius_m' => ['required', 'integer', 'min:20', 'max:5000'],
            'require_selfie_wfo' => ['boolean'],
            'require_selfie_wfa' => ['boolean'],
            'is_head_office' => ['boolean'],
            'is_active' => ['boolean'],
        ];
    }
}
