<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WhatsappConversation extends Model
{
    protected $fillable = [
        'lead_id',
        'wa_phone_number',
        'wa_profile_name',
        'language',
        'bot_state',
        'state_payload_json',
        'last_customer_message_at',
        'service_window_expires_at',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'state_payload_json' => 'array',
            'last_customer_message_at' => 'datetime',
            'service_window_expires_at' => 'datetime',
        ];
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(WhatsappMessage::class)->orderBy('sent_at');
    }

    public function isWithinCustomerServiceWindow(): bool
    {
        return $this->service_window_expires_at !== null && $this->service_window_expires_at->isFuture();
    }
}
