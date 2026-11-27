<?php

namespace App\Services;

use App\Models\DeveloperAssignment;
use App\Models\DeveloperDiscussion;
use App\Models\Lead;
use App\Models\LeadAssignment;
use App\Models\ProjectProposal;
use App\Models\ProjectRequirement;
use App\Models\User;
use App\Notifications\ZippyAlertNotification;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;

class DeveloperWorkflowService
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function requestDeveloperDiscussion(Lead $lead, ?User $triggeredBy = null): DeveloperAssignment
    {
        return DB::transaction(function () use ($lead, $triggeredBy) {
            $existing = DeveloperAssignment::where('lead_id', $lead->id)->latest('id')->first();
            if ($existing) {
                return $existing;
            }

            $developer = User::where('is_active', true)
                ->whereHas('roles', fn ($q) => $q->where('slug', 'developer'))
                ->whereHas('employee', fn ($q) => $q->where('is_available_for_dev', true))
                ->withCount(['developerAssignments' => fn ($q) => $q->whereNotIn('status', ['project_won', 'project_lost'])])
                ->orderBy('developer_assignments_count')
                ->first()
                ?? User::where('is_active', true)->whereHas('roles', fn ($q) => $q->where('slug', 'developer'))->first();

            $assignment = DeveloperAssignment::create([
                'lead_id' => $lead->id,
                'developer_id' => $developer?->id,
                'assigned_by_user_id' => $triggeredBy?->id,
                'status' => $developer ? 'assigned' : 'new_discussion_request',
                'priority' => 1,
                'assigned_at' => $developer ? now() : null,
            ]);

            $lead->update([
                'developer_discussion_required' => true,
                'assigned_developer_id' => $developer?->id,
                'lead_status' => 'developer_discussion_requested',
            ]);

            if ($developer) {
                LeadAssignment::create([
                    'lead_id' => $lead->id,
                    'assigned_to_user_id' => $developer->id,
                    'assigned_by_user_id' => $triggeredBy?->id,
                    'role_context' => 'developer',
                    'status' => 'active',
                    'notes' => 'Customer requested developer discussion.',
                    'assigned_at' => now(),
                ]);

                $developer->notify(new ZippyAlertNotification(
                    'developer_discussion',
                    "Developer Discussion Requested: {$lead->customer_name}",
                    "{$lead->lead_code} ({$lead->division?->name} / {$lead->businessModel?->name}) requested technical discussion.",
                    route('developer.assignment', $assignment),
                    ['lead_id' => $lead->id, 'developer_assignment_id' => $assignment->id]
                ));
            }

            $this->audit->logLeadActivity(
                $lead,
                'developer_discussion_requested',
                'Developer discussion requested',
                $developer ? "Assigned to developer {$developer->name}." : 'Queued in Developer Dashboard.',
                ['developer_assignment_id' => $assignment->id],
                $triggeredBy?->id
            );

            return $assignment;
        });
    }

    public function updateStatus(DeveloperAssignment $assignment, string $status, User $actor): DeveloperAssignment
    {
        if (! array_key_exists($status, DeveloperAssignment::STATUSES)) {
            throw new \InvalidArgumentException("Invalid developer status: {$status}");
        }

        $old = $assignment->status;
        $assignment->update([
            'status' => $status,
            'completed_at' => in_array($status, ['requirements_completed', 'project_won', 'project_lost'], true) ? now() : $assignment->completed_at,
        ]);

        if ($status === 'proposal_sent') {
            $assignment->lead->update(['lead_status' => 'proposal_sent']);
        }

        $this->audit->logLeadActivity(
            $assignment->lead,
            'developer_status_changed',
            'Developer status updated: '.DeveloperAssignment::STATUSES[$status],
            "Changed from {$old} to {$status} by {$actor->name}.",
            ['developer_assignment_id' => $assignment->id],
            $actor->id
        );

        return $assignment->fresh();
    }

    public function addDiscussion(DeveloperAssignment $assignment, User $developer, array $data): DeveloperDiscussion
    {
        $discussion = DeveloperDiscussion::create([
            'developer_assignment_id' => $assignment->id,
            'lead_id' => $assignment->lead_id,
            'developer_id' => $developer->id,
            'discussion_channel' => $data['discussion_channel'] ?? 'phone',
            'summary' => $data['summary'],
            'technical_notes' => $data['technical_notes'] ?? null,
            'discussed_at' => now(),
        ]);

        $this->audit->logLeadActivity(
            $assignment->lead,
            'developer_discussion_logged',
            'Developer discussion note added',
            $data['summary'],
            ['discussion_id' => $discussion->id],
            $developer->id
        );

        return $discussion;
    }

    public function submitRequirementsAndProposal(
        DeveloperAssignment $assignment,
        User $developer,
        array $data,
        ?UploadedFile $proposalDocument = null
    ): ProjectRequirement {
        return DB::transaction(function () use ($assignment, $developer, $data, $proposalDocument) {
            $lead = $assignment->lead;
            $docPath = $assignment->requirement?->proposal_document_path;
            if ($proposalDocument) {
                $docPath = $proposalDocument->store('proposals', 'local');
            }

            $features = $data['required_features'] ?? [];
            if (is_string($features)) {
                $features = array_values(array_filter(array_map('trim', explode("\n", $features))));
            }

            $requirement = ProjectRequirement::updateOrCreate(
                ['developer_assignment_id' => $assignment->id],
                [
                    'lead_id' => $lead->id,
                    'developer_id' => $developer->id,
                    'customer_name' => $data['customer_name'] ?? $lead->customer_name,
                    'customer_phone' => $data['customer_phone'] ?? $lead->phone_e164,
                    'business_division_name' => $data['business_division_name'] ?? ($lead->division?->name ?? 'General'),
                    'project_name' => $data['project_name'],
                    'project_description' => $data['project_description'],
                    'required_features_json' => $features,
                    'technology_preferences' => $data['technology_preferences'] ?? null,
                    'expected_budget' => $data['expected_budget'] ?? $lead->expected_budget_amount,
                    'delivery_timeline' => $data['delivery_timeline'] ?? null,
                    'additional_requirements' => $data['additional_requirements'] ?? null,
                    'developer_notes' => $data['developer_notes'] ?? null,
                    'proposed_price' => $data['proposed_price'] ?? null,
                    'proposal_document_path' => $docPath,
                    'submitted_to_sales_at' => now(),
                ]
            );

            $nextVersion = ($requirement->proposals()->max('version') ?? 0) + 1;
            if (! empty($data['proposed_price'])) {
                ProjectProposal::create([
                    'project_requirement_id' => $requirement->id,
                    'lead_id' => $lead->id,
                    'created_by_user_id' => $developer->id,
                    'version' => $nextVersion,
                    'title' => $data['project_name'].' - Technical Proposal v'.$nextVersion,
                    'scope_summary' => $data['project_description'],
                    'proposed_amount' => $data['proposed_price'],
                    'currency' => 'INR',
                    'document_path' => $docPath,
                    'status' => 'submitted',
                    'sent_at' => now(),
                ]);
            }

            $assignment->update([
                'status' => ! empty($data['proposed_price']) ? 'proposal_sent' : 'requirements_completed',
                'completed_at' => now(),
            ]);

            $lead->update([
                'lead_status' => 'proposal_sent',
            ]);

            if ($lead->salesExecutive) {
                $lead->salesExecutive->notify(new ZippyAlertNotification(
                    'requirements_submitted',
                    "Developer Submitted Scope: {$data['project_name']}",
                    'Proposed price: ₹'.number_format((float) ($data['proposed_price'] ?? 0), 2).'. Ready for final customer negotiation.',
                    route('sales.lead', $lead),
                    ['lead_id' => $lead->id, 'project_requirement_id' => $requirement->id]
                ));
            }

            $this->audit->logLeadActivity(
                $lead,
                'requirements_submitted',
                "Requirements & proposal submitted: {$data['project_name']}",
                'Proposed Price: ₹'.number_format((float) ($data['proposed_price'] ?? 0), 2).'. Timeline: '.($data['delivery_timeline'] ?? 'TBD'),
                ['project_requirement_id' => $requirement->id],
                $developer->id
            );

            return $requirement;
        });
    }
}
