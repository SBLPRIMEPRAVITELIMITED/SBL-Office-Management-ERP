<?php

namespace App\Http\Controllers;

use App\Models\CallingTask;
use App\Models\Lead;
use App\Models\Project;
use App\Services\SalesFinalizationService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class SalesController extends Controller
{
    public function dashboard(): View
    {
        $pipelineLeads = Lead::with([
            'division',
            'businessModel',
            'source',
            'developerAssignment.requirement',
            'quotations',
            'project',
        ])
            ->whereIn('lead_status', [
                'interested',
                'highly_interested',
                'developer_discussion_requested',
                'developer_assigned',
                'proposal_sent',
                'negotiation',
                'project_won',
                'project_lost',
            ])
            ->latest('updated_at')
            ->get();

        $overdueEscalations = CallingTask::with(['lead.division', 'telecaller'])
            ->where('status', 'overdue')
            ->latest('due_at')
            ->get();

        $projects = Project::with(['lead', 'division', 'salesExecutive', 'developer'])
            ->latest('confirmed_at')
            ->get();

        return view('sales.dashboard', compact('pipelineLeads', 'overdueEscalations', 'projects'));
    }

    public function showLead(Lead $lead): View
    {
        $lead->load([
            'division',
            'businessModel',
            'source',
            'campaign',
            'whatsappMessages',
            'callLogs.telecaller',
            'developerAssignment.discussions.developer',
            'developerAssignment.requirement.proposals',
            'quotations.salesExecutive',
            'project.payments',
        ]);

        return view('sales.lead', compact('lead'));
    }

    public function finalize(Lead $lead, Request $request, SalesFinalizationService $sales): RedirectResponse
    {
        $validated = $request->validate([
            'project_name' => ['nullable', 'string', 'max:200'],
            'proposed_amount' => ['nullable', 'numeric', 'min:0'],
            'final_amount' => ['required', 'numeric', 'min:0'],
            'negotiation_status' => ['required', 'in:initial,negotiating,agreed,rejected'],
            'customer_approval_status' => ['required', 'in:pending,approved,rejected'],
            'final_sales_status' => ['required', 'in:project_won,project_pending,price_negotiation,customer_rejected,followup_required'],
            'advance_payment_status' => ['nullable', 'in:unpaid,partial,paid'],
            'handover_status' => ['nullable', 'in:pending_handover,handed_over,in_delivery,completed'],
            'advance_amount' => ['nullable', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'string', 'max:50'],
            'payment_reference' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string'],
        ]);

        $quotation = $sales->finalize($lead, $request->user(), $validated);

        return back()->with('success', "Quotation {$quotation->quotation_number} saved (Status: {$quotation->final_sales_status}).");
    }

    public function projects(): View
    {
        $projects = Project::with(['lead', 'division', 'salesExecutive', 'developer', 'payments'])
            ->latest('confirmed_at')
            ->paginate(20);

        return view('sales.projects', compact('projects'));
    }
}
