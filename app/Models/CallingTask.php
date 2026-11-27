<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CallingTask extends Model
{
    protected $fillable = [
        'lead_id',
        'assigned_telecaller_id',
        'qualified_at',
        'due_at',
        'call_started_at',
        'call_completed_at',
        'status',
        'is_overdue',
        'escalated_to_manager_id',
        'escalated_at',
        'priority',
    ];

    protected function casts(): array
    {
        return [
            'qualified_at' => 'datetime',
            'due_at' => 'datetime',
            'call_started_at' => 'datetime',
            'call_completed_at' => 'datetime',
            'escalated_at' => 'datetime',
            'is_overdue' => 'boolean',
        ];
    }

    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function telecaller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_telecaller_id');
    }

    public function escalatedManager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'escalated_to_manager_id');
    }

    public function callLogs(): HasMany
    {
        return $this->hasMany(CallLog::class);
    }

    public function remainingSeconds(): int
    {
        if (in_array($this->status, ['completed', 'cancelled'], true)) {
            return 0;
        }

        return (int) now()->diffInSeconds($this->due_at, false);
    }
}
