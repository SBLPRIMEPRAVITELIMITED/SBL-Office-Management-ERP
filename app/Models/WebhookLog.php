<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WebhookLog extends Model
{
    protected $fillable = [
        'provider',
        'event_type',
        'idempotency_key',
        'signature_valid',
        'http_status',
        'payload_json',
        'processing_status',
        'error_message',
        'received_at',
    ];

    protected function casts(): array
    {
        return [
            'signature_valid' => 'boolean',
            'payload_json' => 'array',
            'received_at' => 'datetime',
        ];
    }
}
