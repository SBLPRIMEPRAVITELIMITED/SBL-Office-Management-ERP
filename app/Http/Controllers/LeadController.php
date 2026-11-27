<?php

namespace App\Http\Controllers;

use App\Models\BusinessDivision;
use App\Models\Campaign;
use App\Models\Lead;
use App\Models\LeadSource;
use App\Services\CallingSlaService;
use App\Services\LeadCaptureService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class LeadController extends Controller
{
    public function index(Request $request): View
    {
        $query = Lead::with(['division', 'businessModel', 'source', 'campaign', 'telecaller', 'salesExecutive', 'developer'])
            ->latest('enquired_at');

        if ($search = $request->string('q')->trim()->toString()) {
            $query->where(function ($q) use ($search) {
                $q->where('lead_code', 'like', "%{$search}%")
                    ->orWhere('customer_name', 'like', "%{$search}%")
                    ->orWhere('phone_e164', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($divisionId = $request->integer('division_id')) {
            $query->where('business_division_id', $divisionId);
        }

        if ($sourceId = $request->integer('source_id')) {
            $query->where('lead_source_id', $sourceId);
        }

        if ($status = $request->string('status')->trim()->toString()) {
            $query->where('lead_status', $status);
        }

        if ($request->boolean('dev_only')) {
            $query->where('developer_discussion_required', true);
        }

        $leads = $query->paginate(20)->withQueryString();
        $divisions = BusinessDivision::with('models')->where('is_active', true)->orderBy('sort_order')->get();
        $sources = LeadSource::where('is_active', true)->get();
        $campaigns = Campaign::orderBy('name')->get();

        return view('leads.index', compact('leads', 'divisions', 'sources', 'campaigns'));
    }

    public function store(Request $request, LeadCaptureService $capture, CallingSlaService $callingSla): RedirectResponse
    {
        $validated = $request->validate([
            'customer_name' => ['required', 'string', 'max:160'],
            'phone' => ['required', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:160'],
            'preferred_language' => ['required', 'in:en,te,hi'],
            'business_division_id' => ['required', 'exists:business_divisions,id'],
            'business_model_id' => ['nullable', 'exists:business_models,id'],
            'source_code' => ['required', 'exists:lead_sources,code'],
            'campaign_id' => ['nullable', 'exists:campaigns,id'],
            'requirements_summary' => ['nullable', 'string'],
            'expected_budget_range' => ['nullable', 'string', 'max:120'],
            'expected_budget_amount' => ['nullable', 'numeric', 'min:0'],
            'trigger_10min_sla' => ['nullable', 'boolean'],
        ]);

        $result = $capture->capture($validated + [
            'qualification_status' => $request->boolean('trigger_10min_sla') ? 'qualified' : 'new',
            'lead_status' => 'new',
        ]);

        if ($request->boolean('trigger_10min_sla')) {
            $result['lead']->update(['qualified_at' => now()]);
            $callingSla->createTenMinuteTask($result['lead']);
        }

        $msg = $result['created']
            ? "Lead {$result['lead']->lead_code} created successfully."
            : "Existing active lead {$result['lead']->lead_code} matched and updated (duplicate prevented).";

        return redirect()->route('leads.show', $result['lead'])->with('success', $msg);
    }

    public function show(Lead $lead): View
    {
        $lead->load([
            'division',
            'businessModel',
            'service',
            'source',
            'campaign',
            'telecaller',
            'salesExecutive',
            'developer',
            'activities.actor',
            'whatsappMessages',
            'callingTasks.callLogs.telecaller',
            'developerAssignment.discussions.developer',
            'developerAssignment.requirement.proposals',
            'quotations.salesExecutive',
            'project.payments',
            'consents',
        ]);

        return view('leads.show', compact('lead'));
    }
}
