<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Campaign extends Model
{
    protected $fillable = [
        'marketing_account_id',
        'business_division_id',
        'assigned_employee_id',
        'platform',
        'external_campaign_id',
        'name',
        'utm_campaign',
        'budget',
        'spend',
        'impressions',
        'clicks',
        'leads_count',
        'conversions_count',
        'status',
        'start_date',
        'end_date',
        'last_synced_at',
    ];

    protected function casts(): array
    {
        return [
            'budget' => 'decimal:2',
            'spend' => 'decimal:2',
            'start_date' => 'date',
            'end_date' => 'date',
            'last_synced_at' => 'datetime',
        ];
    }

    public function marketingAccount(): BelongsTo
    {
        return $this->belongsTo(MarketingAccount::class);
    }

    public function division(): BelongsTo
    {
        return $this->belongsTo(BusinessDivision::class, 'business_division_id');
    }

    public function assignedEmployee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_employee_id');
    }

    public function leads(): HasMany
    {
        return $this->hasMany(Lead::class);
    }

    public function conversionRate(): float
    {
        if ($this->leads_count === 0) {
            return 0.0;
        }

        return round(($this->conversions_count / $this->leads_count) * 100, 2);
    }
}
