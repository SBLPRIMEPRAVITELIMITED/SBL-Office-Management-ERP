<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Quotation extends Model
{
    protected $fillable = [
        'quotation_number',
        'lead_id',
        'project_proposal_id',
        'sales_executive_id',
        'proposed_amount',
        'final_amount',
        'discount_amount',
        'negotiation_status',
        'customer_approval_status',
        'final_sales_status',
        'notes',
        'valid_until',
    ];

    protected function casts(): array
    {
        return [
            'proposed_amount' => 'decimal:2',
            'final_amount' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'valid_until' => 'date',
        ];
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function proposal(): BelongsTo
    {
        return $this->belongsTo(ProjectProposal::class, 'project_proposal_id');
    }

    public function salesExecutive(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sales_executive_id');
    }
}
