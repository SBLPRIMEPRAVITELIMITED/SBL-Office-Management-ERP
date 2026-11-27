<?php

namespace App\Services;

use App\Models\Lead;
use App\Models\Payment;
use App\Models\Project;
use App\Models\Quotation;
use App\Models\User;
use App\Notifications\ZippyAlertNotification;
use Illuminate\Support\Facades\DB;

class SalesFinalizationService
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function finalize(Lead $lead, User $salesExecutive, array $data): Quotation
    {
        return DB::transaction(function () use ($lead, $salesExecutive, $data) {
            $proposal = $lead->developerAssignment?->requirement?->proposals()->first();
            $proposedAmount = (float) ($data['proposed_amount'] ?? $proposal?->proposed_amount ?? $lead->expected_budget_amount ?? 0);
            $finalAmount = (float) $data['final_amount'];
            $discount = max(0, $proposedAmount - $finalAmount);

            $quotation = Quotation::create([
                'quotation_number' => $this->generateQuotationNumber(),
                'lead_id' => $lead->id,
                'project_proposal_id' => $proposal?->id,
                'sales_executive_id' => $salesExecutive->id,
                'proposed_amount' => $proposedAmount,
                'final_amount' => $finalAmount,
                'discount_amount' => $discount,
                'negotiation_status' => $data['negotiation_status'] ?? 'initial',
                'customer_approval_status' => $data['customer_approval_status'] ?? 'pending',
                'final_sales_status' => $data['final_sales_status'],
                'notes' => $data['notes'] ?? null,
                'valid_until' => $data['valid_until'] ?? now()->addDays(15)->toDateString(),
            ]);

            $finalStatus = $data['final_sales_status'];
            $lead->assigned_sales_exec_id = $salesExecutive->id;

            if ($finalStatus === 'project_won') {
                $lead->lead_status = 'project_won';
                $lead->save();

                if ($lead->developerAssignment) {
                    $lead->developerAssignment->update(['status' => 'project_won']);
                }
                if ($lead->campaign) {
                    $lead->campaign->increment('conversions_count');
                }

                $projectName = $data['project_name']
                    ?? $lead->developerAssignment?->requirement?->project_name
                    ?? ($lead->businessModel?->name ?? 'Zippy Project').' - '.$lead->customer_name;

                $project = Project::updateOrCreate(
                    ['lead_id' => $lead->id],
                    [
                        'project_code' => $this->generateProjectCode(),
                        'business_division_id' => $lead->business_division_id,
                        'quotation_id' => $quotation->id,
                        'sales_executive_id' => $salesExecutive->id,
                        'developer_id' => $lead->assigned_developer_id,
                        'project_name' => $projectName,
                        'confirmed_amount' => $finalAmount,
                        'advance_payment_status' => $data['advance_payment_status'] ?? 'unpaid',
                        'handover_status' => $data['handover_status'] ?? 'pending_handover',
                        'confirmed_at' => now(),
                        'handed_over_at' => ($data['handover_status'] ?? '') === 'handed_over' ? now() : null,
                        'notes' => $data['notes'] ?? null,
                    ]
                );

                if (! empty($data['advance_amount']) && (float) $data['advance_amount'] > 0) {
                    Payment::create([
                        'project_id' => $project->id,
                        'lead_id' => $lead->id,
                        'recorded_by_user_id' => $salesExecutive->id,
                        'payment_type' => 'advance',
                        'amount' => (float) $data['advance_amount'],
                        'currency' => 'INR',
                        'payment_method' => $data['payment_method'] ?? 'bank_transfer',
                        'reference_number' => $data['payment_reference'] ?? null,
                        'status' => 'verified',
                        'paid_at' => now(),
                    ]);
                }

                $this->notifyCeoProjectWon($project, $salesExecutive);

                $this->audit->logLeadActivity(
                    $lead,
                    'project_won',
                    "Project Won: {$project->project_code}",
                    "Confirmed at ₹".number_format($finalAmount, 2)." by {$salesExecutive->name}.",
                    ['project_id' => $project->id, 'quotation_id' => $quotation->id],
                    $salesExecutive->id
                );
            } else {
                $statusMap = [
                    'project_pending' => 'proposal_sent',
                    'price_negotiation' => 'negotiation',
                    'customer_rejected' => 'project_lost',
                    'followup_required' => 'negotiation',
                ];
                $lead->lead_status = $statusMap[$finalStatus] ?? 'negotiation';
                $lead->save();

                if ($finalStatus === 'customer_rejected' && $lead->developerAssignment) {
                    $lead->developerAssignment->update(['status' => 'project_lost']);
                }

                $this->audit->logLeadActivity(
                    $lead,
                    'quotation_updated',
                    "Sales status updated: {$finalStatus}",
                    "Quotation {$quotation->quotation_number} for ₹".number_format($finalAmount, 2),
                    ['quotation_id' => $quotation->id],
                    $salesExecutive->id
                );
            }

            return $quotation;
        });
    }

    private function notifyCeoProjectWon(Project $project, User $salesExecutive): void
    {
        $ceos = User::where('is_active', true)
            ->whereHas('roles', fn ($q) => $q->where('slug', 'ceo'))
            ->get();

        foreach ($ceos as $ceo) {
            $ceo->notify(new ZippyAlertNotification(
                'project_won',
                "New Project Won: {$project->project_name}",
                "{$project->project_code} confirmed for ₹".number_format((float) $project->confirmed_amount, 2)." by {$salesExecutive->name}.",
                route('ceo.dashboard'),
                ['project_id' => $project->id]
            ));
        }
    }

    private function generateQuotationNumber(): string
    {
        return sprintf('QT-%s-%05d', now()->format('Y'), (Quotation::max('id') ?? 0) + 1);
    }

    private function generateProjectCode(): string
    {
        return sprintf('PRJ-%s-%04d', now()->format('Y'), (Project::max('id') ?? 0) + 1);
    }
}
