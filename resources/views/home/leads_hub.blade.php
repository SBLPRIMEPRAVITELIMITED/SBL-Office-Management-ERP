@extends('layouts.app')
@section('title', 'Leads & Sales Management — Zippy Automation Hub')
@section('page_title', 'Leads & Sales Management — Automation Pipeline')

@section('content')
<div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
    <div>
        <h3 class="fw-bold mb-1">End-to-End Business Automation Workflow</h3>
        <p class="text-secondary mb-0">Centralized pipeline from Digital Marketing click to Developer Discussion & Project Confirmation.</p>
    </div>
    <a href="{{ route('leads.index') }}" class="btn btn-primary">
        <i class="bi bi-plus-circle me-1"></i> Open All Leads / Add Lead
    </a>
</div>

{{-- 7-Step Workflow Strip --}}
<div class="row g-3 mb-4">
    <div class="col-md-6 col-xl-3">
        <div class="zippy-card bg-body p-3 h-100">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-primary">STEP 01</span>
                <i class="bi bi-megaphone text-primary fs-4"></i>
            </div>
            <h6 class="fw-bold">Digital Marketing</h6>
            <div class="small text-secondary mb-2">FB Ads, IG Reels, Google Ads, Websites</div>
            <div class="fs-4 fw-bold">{{ $pipeline['step1_campaigns'] }} <span class="fs-6 fw-normal text-secondary">Active Campaigns</span></div>
        </div>
    </div>
    <div class="col-md-6 col-xl-3">
        <div class="zippy-card bg-body p-3 h-100">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-info text-dark">STEP 02</span>
                <i class="bi bi-inbox text-info fs-4"></i>
            </div>
            <h6 class="fw-bold">Customer Enquiry Capture</h6>
            <div class="small text-secondary mb-2">WhatsApp, Web Forms, Meta Lead Ads</div>
            <div class="fs-4 fw-bold">{{ $pipeline['step2_leads'] }} <span class="fs-6 fw-normal text-secondary">Total CRM Leads</span></div>
        </div>
    </div>
    <div class="col-md-6 col-xl-3">
        <div class="zippy-card bg-body p-3 h-100">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-success">STEP 03</span>
                <i class="bi bi-whatsapp text-success fs-4"></i>
            </div>
            <h6 class="fw-bold">WhatsApp AI Automation</h6>
            <div class="small text-secondary mb-2">Division &rarr; Project &rarr; Req &rarr; Budget</div>
            <div class="fs-4 fw-bold">{{ $pipeline['step3_whatsapp_qualified'] }} <span class="fs-6 fw-normal text-secondary">Qualified</span></div>
        </div>
    </div>
    <div class="col-md-6 col-xl-3">
        <div class="zippy-card bg-body p-3 h-100">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-warning text-dark">STEP 04</span>
                <i class="bi bi-stopwatch text-warning fs-4"></i>
            </div>
            <h6 class="fw-bold">10-Minute Sales Calling</h6>
            <div class="small text-secondary mb-2">Telecaller auto-task + SLA escalation</div>
            <div class="fs-4 fw-bold">
                {{ $pipeline['step4_calling_pending'] }}
                @if($pipeline['step4_calling_overdue'] > 0)
                    <span class="badge bg-danger fs-6">{{ $pipeline['step4_calling_overdue'] }} Overdue</span>
                @endif
            </div>
        </div>
    </div>
    <div class="col-md-4">
        <div class="zippy-card bg-body p-3 h-100">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-secondary">STEP 05</span>
                <i class="bi bi-briefcase text-primary fs-4"></i>
            </div>
            <h6 class="fw-bold">Sales Executive Dashboard</h6>
            <div class="small text-secondary mb-2">Interest, Price, Requirements & Dev Status</div>
            <div class="fs-4 fw-bold">{{ $pipeline['step5_sales_interested'] }} <span class="fs-6 fw-normal text-secondary">Active Pipeline</span></div>
        </div>
    </div>
    <div class="col-md-4">
        <div class="zippy-card bg-body p-3 h-100">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-dark">STEP 06</span>
                <i class="bi bi-code-slash text-indigo fs-4"></i>
            </div>
            <h6 class="fw-bold">Developer Dashboard</h6>
            <div class="small text-secondary mb-2">Requirements &rarr; Discussion &rarr; Proposal</div>
            <div class="fs-4 fw-bold">{{ $pipeline['step6_dev_requests'] }} <span class="fs-6 fw-normal text-secondary">Open Discussions</span></div>
        </div>
    </div>
    <div class="col-md-4">
        <div class="zippy-card bg-body p-3 h-100 border-success">
            <div class="d-flex justify-content-between align-items-center mb-2">
                <span class="badge bg-success">FINAL</span>
                <i class="bi bi-trophy text-success fs-4"></i>
            </div>
            <h6 class="fw-bold">Project Confirmation & Handover</h6>
            <div class="small text-secondary mb-2">Customer Confirmed &rarr; Project Won</div>
            <div class="fs-4 fw-bold text-success">{{ $pipeline['final_projects_won'] }} <span class="fs-6 fw-normal text-secondary">Won Projects</span></div>
        </div>
    </div>
</div>

{{-- Recent Leads Table --}}
<div class="zippy-card bg-body p-4">
    <div class="d-flex justify-content-between align-items-center mb-3">
        <h5 class="fw-bold mb-0">Recent Centralized CRM Leads</h5>
        <a href="{{ route('leads.index') }}" class="btn btn-sm btn-outline-primary">View All Leads</a>
    </div>
    <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
            <thead>
                <tr>
                    <th>Lead ID</th>
                    <th>Customer</th>
                    <th>Division / Model</th>
                    <th>Source / Campaign</th>
                    <th>Budget</th>
                    <th>Status</th>
                    <th>Dev Discussion</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>
                @forelse($recentLeads as $lead)
                    <tr>
                        <td class="fw-semibold">{{ $lead->lead_code }}</td>
                        <td>
                            <div class="fw-semibold">{{ $lead->customer_name }}</div>
                            <div class="small text-secondary">{{ $lead->phone_e164 }}</div>
                        </td>
                        <td>
                            <div>{{ $lead->division?->name ?? 'Pending' }}</div>
                            <div class="small text-secondary">{{ $lead->businessModel?->name ?? '-' }}</div>
                        </td>
                        <td>
                            <span class="badge bg-light text-dark border">{{ $lead->source?->name }}</span>
                            @if($lead->campaign)
                                <div class="small text-secondary">{{ $lead->campaign->name }}</div>
                            @endif
                        </td>
                        <td>{{ $lead->expected_budget_range ?? ($lead->expected_budget_amount ? '₹'.number_format((float)$lead->expected_budget_amount) : '-') }}</td>
                        <td><span class="badge bg-primary-subtle text-primary">{{ str_replace('_', ' ', strtoupper($lead->lead_status)) }}</span></td>
                        <td>
                            @if($lead->developer_discussion_required)
                                <span class="badge bg-warning text-dark">YES - Dev Requested</span>
                            @else
                                <span class="text-secondary small">No</span>
                            @endif
                        </td>
                        <td class="text-end">
                            <a href="{{ route('leads.show', $lead) }}" class="btn btn-sm btn-outline-secondary">Details</a>
                        </td>
                    </tr>
                @empty
                    <tr>
                        <td colspan="8" class="text-center text-secondary py-4">
                            No customer enquiries captured yet. Leads from WhatsApp, Meta Lead Ads, Google Ads, Website Forms, or Manual CRM Entry will appear here automatically.
                        </td>
                    </tr>
                @endforelse
            </tbody>
        </table>
    </div>
</div>
@endsection
