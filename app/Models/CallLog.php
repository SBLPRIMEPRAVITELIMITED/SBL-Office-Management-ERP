<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CallLog extends Model
{
    protected $fillable = [
        'calling_task_id',
        'lead_id',
        'telecaller_id',
        'outcome',
        'is_project_interested',
        'is_price_acceptable',
        'expected_budget',
        'developer_discussion_required',
        'additional_requirements',
        'notes',
        'recording_path',
        'started_at',
        'ended_at',
        'duration_seconds',
    ];

    protected function casts(): array
    {
        return [
            'is_project_interested' => 'boolean',
            'is_price_acceptable' => 'boolean',
            'expected_budget' => 'decimal:2',
            'developer_discussion_required' => 'boolean',
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }

    public function callingTask(): BelongsTo
    {
        return $this->belongsTo(CallingTask::class);
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function telecaller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'telecaller_id');
    }
}
