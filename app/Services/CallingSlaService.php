<?php

namespace App\Services;

use App\Models\CallingTask;
use App\Models\CallLog;
use App\Models\CustomerConsent;
use App\Models\Lead;
use App\Models\LeadAssignment;
use App\Models\SalesFollowup;
use App\Models\User;
use App\Notifications\ZippyAlertNotification;
use Illuminate\Support\Facades\DB;

class CallingSlaService
{
    public function __construct(
        private readonly AuditLogger $audit,
        private readonly DeveloperWorkflowService $developerWorkflow,
    ) {}

    public function createTenMinuteTask(Lead $lead): CallingTask
    {
        return DB::transaction(function () use ($lead) {
            $existing = CallingTask::where('lead_id', $lead->id)
                ->whereIn('status', ['pending', 'in_progress', 'overdue'])
                ->first();
            if ($existing) {
                return $existing;
            }

            $slaMinutes = $lead->division?->default_sla_minutes ?? 10;
            $telecaller = $this->pickAvailableTelecaller();
            $qualifiedAt = $lead->qualified_at ?? now();
            $dueAt = $qualifiedAt->copy()->addMinutes($slaMinutes);

            $task = CallingTask::create([
                'lead_id' => $lead->id,
                'assigned_telecaller_id' => $telecaller?->id,
                'qualified_at' => $qualifiedAt,
                'due_at' => $dueAt,
                'status' => 'pending',
                'is_overdue' => false,
                'priority' => 1,
            ]);

            $lead->update([
                'assigned_telecaller_id' => $telecaller?->id,
                'lead_status' => 'calling_pending',
            ]);

            if ($telecaller) {
                LeadAssignment::create([
                    'lead_id' => $lead->id,
                    'assigned_to_user_id' => $telecaller->id,
                    'role_context' => 'telecaller',
                    'status' => 'active',
                    'notes' => "Auto-assigned for {$slaMinutes}-minute SLA call.",
                    'assigned_at' => now(),
                ]);

                $telecaller->notify(new ZippyAlertNotification(
                    'calling_sla',
                    "10-Min Call Task: {$lead->customer_name}",
                    "{$lead->lead_code} ({$lead->division?->name}) must be called before {$dueAt->format('h:i A')}.",
                    route('telecaller.lead', $lead),
                    ['lead_id' => $lead->id, 'calling_task_id' => $task->id]
                ));
            }

            $this->audit->logLeadActivity(
                $lead,
                'calling_task_created',
                "10-minute calling SLA created (Due {$dueAt->format('h:i A')})",
                $telecaller ? "Assigned to {$telecaller->name}." : 'Awaiting telecaller assignment.'
            );

            return $task;
        });
    }

    public function startCall(CallingTask $task, User $actor): CallingTask
    {
        if (! $task->call_started_at) {
            $task->update([
                'call_started_at' => now(),
                'status' => 'in_progress',
            ]);

            $this->audit->logLeadActivity(
                $task->lead,
                'call_started',
                'Sales call initiated',
                "Started by {$actor->name}.",
                ['calling_task_id' => $task->id],
                $actor->id
            );
        }

        return $task->fresh();
    }

    public function completeCall(CallingTask $task, User $actor, array $data): CallLog
    {
        return DB::transaction(function () use ($task, $actor, $data) {
            $startedAt = $task->call_started_at ?? now();
            $endedAt = now();
            $duration = max(1, (int) $startedAt->diffInSeconds($endedAt));
            $devRequired = (bool) ($data['developer_discussion_required'] ?? false);

            $task->update([
                'call_started_at' => $startedAt,
                'call_completed_at' => $endedAt,
                'status' => 'completed',
            ]);

            $log = CallLog::create([
                'calling_task_id' => $task->id,
                'lead_id' => $task->lead_id,
                'telecaller_id' => $actor->id,
                'outcome' => $data['outcome'],
                'is_project_interested' => $data['is_project_interested'] ?? null,
                'is_price_acceptable' => $data['is_price_acceptable'] ?? null,
                'expected_budget' => $data['expected_budget'] ?? null,
                'developer_discussion_required' => $devRequired,
                'additional_requirements' => $data['additional_requirements'] ?? null,
                'notes' => $data['notes'] ?? null,
                'recording_path' => $data['recording_path'] ?? null,
                'started_at' => $startedAt,
                'ended_at' => $endedAt,
                'duration_seconds' => $duration,
            ]);

            $lead = $task->lead;
            if (! empty($data['expected_budget'])) {
                $lead->expected_budget_amount = $data['expected_budget'];
            }
            $lead->developer_discussion_required = $devRequired;

            $outcome = $data['outcome'];
            if ($outcome === 'do_not_contact') {
                $lead->lead_status = 'do_not_contact';
                $lead->consent_status = 'do_not_contact';
                CustomerConsent::create([
                    'lead_id' => $lead->id,
                    'phone_e164' => $lead->phone_e164,
                    'channel' => 'calling',
                    'consent_type' => 'calling',
                    'status' => 'dnc',
                    'source_reference' => "Telecaller marked DNC ({$actor->name})",
                    'recorded_at' => now(),
                ]);
            } elseif ($outcome === 'not_interested' || $outcome === 'invalid_number') {
                $lead->lead_status = 'not_interested';
            } elseif (in_array($outcome, ['callback_required', 'need_more_info', 'no_answer'], true)) {
                $lead->lead_status = 'callback_required';
                SalesFollowup::create([
                    'lead_id' => $lead->id,
                    'user_id' => $actor->id,
                    'followup_type' => 'call',
                    'scheduled_at' => ! empty($data['callback_at']) ? $data['callback_at'] : now()->addHours(2),
                    'status' => 'pending',
                    'notes' => $data['notes'] ?? "Follow-up from call outcome: {$outcome}",
                ]);
            } else {
                $lead->lead_status = $outcome; // interested or highly_interested
            }

            // Assign a Sales Executive for interested leads
            if (in_array($outcome, ['interested', 'highly_interested'], true) && ! $lead->assigned_sales_exec_id) {
                $salesExec = $this->pickAvailableUserByRole('sales_executive');
                if ($salesExec) {
                    $lead->assigned_sales_exec_id = $salesExec->id;
                    $salesExec->notify(new ZippyAlertNotification(
                        'sales_lead_ready',
                        "Interested Lead: {$lead->customer_name}",
                        "{$lead->lead_code} marked {$outcome} by {$actor->name}. Developer discussion: ".($devRequired ? 'YES' : 'NO').'.',
                        route('sales.lead', $lead),
                        ['lead_id' => $lead->id]
                    ));
                }
            }

            $lead->save();

            $this->audit->logLeadActivity(
                $lead,
                'call_completed',
                "Call completed: {$outcome}",
                trim(($data['notes'] ?? '').($devRequired ? ' [Developer Discussion Requested]' : '')),
                ['call_log_id' => $log->id, 'developer_discussion_required' => $devRequired],
                $actor->id
            );

            if ($devRequired) {
                $this->developerWorkflow->requestDeveloperDiscussion($lead->fresh(), $actor);
            }

            return $log;
        });
    }

    public function processOverdueTasks(): int
    {
        $overdueTasks = CallingTask::with('lead')
            ->where('status', 'pending')
            ->where('is_overdue', false)
            ->where('due_at', '<', now())
            ->get();

        $manager = $this->pickAvailableUserByRole('sales_manager');
        $count = 0;

        foreach ($overdueTasks as $task) {
            $task->update([
                'is_overdue' => true,
                'status' => 'overdue',
                'escalated_to_manager_id' => $manager?->id,
                'escalated_at' => now(),
            ]);

            $task->lead->update(['lead_status' => 'calling_overdue']);

            if ($manager) {
                $manager->notify(new ZippyAlertNotification(
                    'sla_escalation',
                    "OVERDUE 10-Min SLA Escalation: {$task->lead->lead_code}",
                    "{$task->lead->customer_name} missed the 10-minute calling window (due {$task->due_at->format('h:i A')}).",
                    route('sales.dashboard'),
                    ['lead_id' => $task->lead_id, 'calling_task_id' => $task->id]
                ));
            }

            $this->audit->logLeadActivity(
                $task->lead,
                'sla_overdue_escalated',
                '10-minute SLA missed & escalated',
                $manager ? "Escalated to Sales Manager {$manager->name}." : 'Marked overdue.',
                ['calling_task_id' => $task->id]
            );

            $count++;
        }

        return $count;
    }

    private function pickAvailableTelecaller(): ?User
    {
        return User::where('is_active', true)
            ->whereHas('roles', fn ($q) => $q->where('slug', 'sales_telecaller'))
            ->whereHas('employee', fn ($q) => $q->where('is_available_for_calls', true))
            ->withCount(['callingTasks' => fn ($q) => $q->whereIn('status', ['pending', 'in_progress', 'overdue'])])
            ->orderBy('calling_tasks_count')
            ->first()
            ?? $this->pickAvailableUserByRole('sales_telecaller');
    }

    private function pickAvailableUserByRole(string $roleSlug): ?User
    {
        return User::where('is_active', true)
            ->whereHas('roles', fn ($q) => $q->where('slug', $roleSlug))
            ->orderBy('id')
            ->first();
    }
}
