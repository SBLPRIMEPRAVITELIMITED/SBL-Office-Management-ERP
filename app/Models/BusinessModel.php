<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BusinessModel extends Model
{
    protected $fillable = [
        'business_division_id',
        'code',
        'name',
        'slug',
        'description',
        'i18n_labels_json',
        'sort_order',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'i18n_labels_json' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function division(): BelongsTo
    {
        return $this->belongsTo(BusinessDivision::class, 'business_division_id');
    }

    public function services(): HasMany
    {
        return $this->hasMany(Service::class);
    }

    public function localizedName(string $lang = 'en'): string
    {
        return $this->i18n_labels_json[$lang] ?? $this->name;
    }
}
