<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class DeveloperAssignment extends Model
{
    public const STATUSES = [
        'new_discussion_request' => 'New Discussion Request',
        'assigned' => 'Assigned',
        'contacting_customer' => 'Contacting Customer',
        'requirement_collection' => 'Requirement Collection',
        'requirements_completed' => 'Requirements Completed',
        'proposal_preparation' => 'Proposal Preparation',
        'proposal_sent' => 'Proposal Sent',
        'customer_confirmation_pending' => 'Customer Confirmation Pending',
        'project_won' => 'Project Won',
        'project_lost' => 'Project Lost',
    ];

    protected $fillable = [
        'lead_id',
        'developer_id',
        'assigned_by_user_id',
        'status',
        'priority',
        'assigned_at',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'assigned_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function developer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'developer_id');
    }

    public function discussions(): HasMany
    {
        return $this->hasMany(DeveloperDiscussion::class)->latest('discussed_at');
    }

    public function requirement(): HasOne
    {
        return $this->hasOne(ProjectRequirement::class);
    }
}
