<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Project extends Model
{
    protected $fillable = [
        'project_code',
        'lead_id',
        'business_division_id',
        'quotation_id',
        'sales_executive_id',
        'developer_id',
        'project_name',
        'confirmed_amount',
        'advance_payment_status',
        'handover_status',
        'confirmed_at',
        'handed_over_at',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'confirmed_amount' => 'decimal:2',
            'confirmed_at' => 'datetime',
            'handed_over_at' => 'datetime',
        ];
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function division(): BelongsTo
    {
        return $this->belongsTo(BusinessDivision::class, 'business_division_id');
    }

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(Quotation::class);
    }

    public function salesExecutive(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sales_executive_id');
    }

    public function developer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'developer_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class)->latest('paid_at');
    }
}
