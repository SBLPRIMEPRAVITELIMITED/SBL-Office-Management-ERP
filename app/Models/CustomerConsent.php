<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CustomerConsent extends Model
{
    protected $fillable = [
        'lead_id',
        'phone_e164',
        'channel',
        'consent_type',
        'status',
        'source_reference',
        'recorded_at',
        'ip_address',
    ];

    protected function casts(): array
    {
        return ['recorded_at' => 'datetime'];
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }
}
