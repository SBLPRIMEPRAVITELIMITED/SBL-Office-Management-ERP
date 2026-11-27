<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Service extends Model
{
    protected $fillable = [
        'business_division_id',
        'business_model_id',
        'name',
        'slug',
        'base_price',
        'currency',
        'description',
        'i18n_labels_json',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'base_price' => 'decimal:2',
            'i18n_labels_json' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function division(): BelongsTo
    {
        return $this->belongsTo(BusinessDivision::class, 'business_division_id');
    }

    public function businessModel(): BelongsTo
    {
        return $this->belongsTo(BusinessModel::class);
    }
}
