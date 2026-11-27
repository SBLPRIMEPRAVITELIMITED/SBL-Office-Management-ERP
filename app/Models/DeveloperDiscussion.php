<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DeveloperDiscussion extends Model
{
    protected $fillable = [
        'developer_assignment_id',
        'lead_id',
        'developer_id',
        'discussion_channel',
        'summary',
        'technical_notes',
        'discussed_at',
    ];

    protected function casts(): array
    {
        return ['discussed_at' => 'datetime'];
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
}
