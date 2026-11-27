<?php

namespace App\Http\Controllers;

use App\Models\DeveloperAssignment;
use App\Services\DeveloperWorkflowService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class DeveloperController extends Controller
{
    public function dashboard(Request $request): View
    {
        $user = $request->user();
        $isManagerOrCeo = $user->hasAnyRole(['ceo', 'sales_manager']);

        $query = DeveloperAssignment::with([
            'lead.division',
            'lead.businessModel',
            'lead.source',
            'lead.callLogs',
            'developer',
            'requirement',
        ])->latest('id');

        if (! $isManagerOrCeo) {
            $query->where(function ($q) use ($user) {
                $q->where('developer_id', $user->id)->orWhereNull('developer_id');
            });
        }

        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('status', $status);
        }

        $assignments = $query->get();
        $statuses = DeveloperAssignment::STATUSES;

        return view('developer.dashboard', compact('assignments', 'statuses'));
    }

    public function showAssignment(DeveloperAssignment $assignment): View
    {
        $assignment->load([
            'lead.division',
            'lead.businessModel',
            'lead.source',
            'lead.campaign',
            'lead.whatsappMessages',
            'lead.callLogs.telecaller',
            'discussions.developer',
            'requirement.proposals',
            'developer',
        ]);

        $statuses = DeveloperAssignment::STATUSES;

        return view('developer.assignment', compact('assignment', 'statuses'));
    }

    public function updateStatus(DeveloperAssignment $assignment, Request $request, DeveloperWorkflowService $service): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:'.implode(',', array_keys(DeveloperAssignment::STATUSES))],
        ]);

        $service->updateStatus($assignment, $validated['status'], $request->user());

        return back()->with('success', 'Developer discussion status updated.');
    }

    public function addDiscussion(DeveloperAssignment $assignment, Request $request, DeveloperWorkflowService $service): RedirectResponse
    {
        $validated = $request->validate([
            'discussion_channel' => ['required', 'in:phone,video,whatsapp,in_person'],
            'summary' => ['required', 'string'],
            'technical_notes' => ['nullable', 'string'],
        ]);

        $service->addDiscussion($assignment, $request->user(), $validated);

        return back()->with('success', 'Discussion entry logged.');
    }

    public function submitRequirements(DeveloperAssignment $assignment, Request $request, DeveloperWorkflowService $service): RedirectResponse
    {
        $validated = $request->validate([
            'customer_name' => ['required', 'string', 'max:160'],
            'customer_phone' => ['required', 'string', 'max:40'],
            'business_division_name' => ['required', 'string', 'max:150'],
            'project_name' => ['required', 'string', 'max:200'],
            'project_description' => ['required', 'string'],
            'required_features' => ['nullable', 'string'],
            'technology_preferences' => ['nullable', 'string', 'max:255'],
            'expected_budget' => ['nullable', 'numeric', 'min:0'],
            'delivery_timeline' => ['nullable', 'string', 'max:120'],
            'additional_requirements' => ['nullable', 'string'],
            'developer_notes' => ['nullable', 'string'],
            'proposed_price' => ['required', 'numeric', 'min:0'],
            'proposal_document' => ['nullable', 'file', 'mimes:pdf,doc,docx', 'max:10240'],
        ]);

        $service->submitRequirementsAndProposal(
            $assignment,
            $request->user(),
            $validated,
            $request->file('proposal_document')
        );

        return back()->with('success', 'Project requirements and proposal submitted to Sales Team.');
    }
}
