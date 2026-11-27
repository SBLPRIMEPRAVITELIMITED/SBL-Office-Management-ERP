<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Crypt;

class ApiIntegration extends Model
{
    protected $fillable = [
        'provider',
        'display_name',
        'credentials_encrypted',
        'webhook_secret_encrypted',
        'verify_token_encrypted',
        'token_expires_at',
        'is_active',
        'last_health_check_at',
        'last_error',
        'created_by_user_id',
    ];

    protected $hidden = [
        'credentials_encrypted',
        'webhook_secret_encrypted',
        'verify_token_encrypted',
    ];

    protected function casts(): array
    {
        return [
            'token_expires_at' => 'datetime',
            'last_health_check_at' => 'datetime',
            'is_active' => 'boolean',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function setCredentials(array $credentials): void
    {
        $this->credentials_encrypted = Crypt::encryptString(json_encode($credentials, JSON_THROW_ON_ERROR));
    }

    public function getCredentials(): array
    {
        if (! $this->credentials_encrypted) {
            return [];
        }

        return json_decode(Crypt::decryptString($this->credentials_encrypted), true, 512, JSON_THROW_ON_ERROR);
    }

    public function setWebhookSecret(?string $secret): void
    {
        $this->webhook_secret_encrypted = $secret ? Crypt::encryptString($secret) : null;
    }

    public function getWebhookSecret(): ?string
    {
        return $this->webhook_secret_encrypted ? Crypt::decryptString($this->webhook_secret_encrypted) : null;
    }

    public function setVerifyToken(?string $token): void
    {
        $this->verify_token_encrypted = $token ? Crypt::encryptString($token) : null;
    }

    public function getVerifyToken(): ?string
    {
        return $this->verify_token_encrypted ? Crypt::decryptString($this->verify_token_encrypted) : null;
    }
}
