@extends('layouts.app')
@section('title', 'Sales Executive Dashboard')
@section('page_title', 'STEP 05 — Sales Executive & Finalization Dashboard')

@section('content')
@if($overdueEscalations->isNotEmpty())
    <div class="alert alert-danger d-flex justify-content-between align-items-center">
        <div>
            <strong><i class="bi bi-bell-fill me-1"></i> {{ $overdueEscalations->count() }} Escalated Overdue Calling Task(s)</strong> require Sales Manager attention.
        </div>
        <a href="{{ route('telecaller.dashboard') }}" class="btn btn-sm btn-danger">View Telecaller Queue</a>
    </div>
@endif

<div class="zippy-card bg-body p-4 mb-4">
    <div class="d-flex justify-content-between align-items-center mb-3">
        <h5 class="fw-bold mb-0">Sales Pipeline (Interest, Price, Requirements & Developer Discussion Status)</h5>
        <a href="{{ route('sales.projects') }}" class="btn btn-sm btn-outline-success">View Confirmed Projects ({{ $projects->count() }})</a>
    </div>
    <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
            <thead>
                <tr>
                    <th>Lead</th>
                    <th>Customer</th>
                    <th>Division / Project</th>
                    <th>Expected / Proposed Price</th>
                    <th>Developer Discussion Status</th>
                    <th>Lead Status</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>
                @forelse($pipelineLeads as $lead)
                    <tr>
                        <td class="fw-semibold">{{ $lead->lead_code }}</td>
                        <td>
                            <div class="fw-semibold">{{ $lead->customer_name }}</div>
                            <div class="small text-secondary">{{ $lead->phone_e164 }}</div>
                        </td>
                        <td>
                            <div>{{ $lead->division?->name }}</div>
                            <div class="small text-secondary">{{ $lead->businessModel?->name ?? '-' }}</div>
                        </td>
                        <td>
                            <div>Exp: {{ $lead->expected_budget_amount ? '₹'.number_format((float)$lead->expected_budget_amount) : ($lead->expected_budget_range ?? '-') }}</div>
                            @if($lead->developerAssignment?->requirement?->proposed_price)
                                <div class="small text-success fw-semibold">Dev Proposed: ₹{{ number_format((float)$lead->developerAssignment->requirement->proposed_price) }}</div>
                            @endif
                        </td>
                        <td>
                            @if($lead->developer_discussion_required)
                                <span class="badge bg-warning text-dark">YES — {{ strtoupper(str_replace('_', ' ', $lead->developerAssignment?->status ?? 'requested')) }}</span>
                            @else
                                <span class="badge bg-secondary-subtle text-secondary">Not Required</span>
                            @endif
                        </td>
                        <td><span class="badge bg-primary-subtle text-primary">{{ strtoupper(str_replace('_', ' ', $lead->lead_status)) }}</span></td>
                        <td class="text-end">
                            <a href="{{ route('sales.lead', $lead) }}" class="btn btn-sm btn-success">Manage Quote & Finalize</a>
                        </td>
                    </tr>
                @empty
                    <tr><td colspan="7" class="text-center text-secondary py-4">No interested or developer-reviewed leads in the sales pipeline yet.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>
</div>
@endsection
