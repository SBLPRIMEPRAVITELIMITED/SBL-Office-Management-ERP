<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Lead;
use App\Models\LeadActivity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

class AuditLogger
{
    public function logAudit(string $action, ?Model $subject = null, array $oldValues = [], array $newValues = [], ?int $userId = null): AuditLog
    {
        return AuditLog::create([
            'user_id' => $userId ?? Auth::id(),
            'action' => $action,
            'auditable_type' => $subject ? $subject::class : null,
            'auditable_id' => $subject?->getKey(),
            'old_values_json' => $oldValues ?: null,
            'new_values_json' => $newValues ?: null,
            'ip_address' => request()?->ip(),
            'user_agent' => request()?->userAgent(),
            'created_at' => now(),
        ]);
    }

    public function logLeadActivity(Lead $lead, string $type, string $title, ?string $description = null, array $metadata = [], ?int $actorUserId = null): LeadActivity
    {
        return LeadActivity::create([
            'lead_id' => $lead->id,
            'actor_user_id' => $actorUserId ?? Auth::id(),
            'activity_type' => $type,
            'title' => $title,
            'description' => $description,
            'metadata_json' => $metadata ?: null,
            'occurred_at' => now(),
        ]);
    }
}
