<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BusinessDivision extends Model
{
    protected $fillable = [
        'code',
        'name',
        'slug',
        'description',
        'requires_developer_option',
        'default_sla_minutes',
        'budget_ranges_json',
        'i18n_labels_json',
        'sort_order',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'requires_developer_option' => 'boolean',
            'budget_ranges_json' => 'array',
            'i18n_labels_json' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function models(): HasMany
    {
        return $this->hasMany(BusinessModel::class)->orderBy('sort_order');
    }

    public function services(): HasMany
    {
        return $this->hasMany(Service::class);
    }

    public function leads(): HasMany
    {
        return $this->hasMany(Lead::class);
    }

    public function localizedName(string $lang = 'en'): string
    {
        return $this->i18n_labels_json[$lang] ?? $this->name;
    }
}
