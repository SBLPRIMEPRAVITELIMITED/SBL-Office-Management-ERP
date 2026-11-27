<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProjectRequirement extends Model
{
    protected $fillable = [
        'developer_assignment_id',
        'lead_id',
        'developer_id',
        'customer_name',
        'customer_phone',
        'business_division_name',
        'project_name',
        'project_description',
        'required_features_json',
        'technology_preferences',
        'expected_budget',
        'delivery_timeline',
        'additional_requirements',
        'developer_notes',
        'proposed_price',
        'proposal_document_path',
        'submitted_to_sales_at',
    ];

    protected function casts(): array
    {
        return [
            'required_features_json' => 'array',
            'expected_budget' => 'decimal:2',
            'proposed_price' => 'decimal:2',
            'submitted_to_sales_at' => 'datetime',
        ];
    }

    public function assignment(): BelongsTo
    {
        return $this->belongsTo(DeveloperAssignment::class, 'developer_assignment_id');
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function developer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'developer_id');
    }

    public function proposals(): HasMany
    {
        return $this->hasMany(ProjectProposal::class)->latest('version');
    }
}
