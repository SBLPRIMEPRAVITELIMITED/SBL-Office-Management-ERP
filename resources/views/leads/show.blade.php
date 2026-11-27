@extends('layouts.app')
@section('title', $lead->lead_code.' — Lead Timeline')
@section('page_title', 'Lead Details: '.$lead->lead_code)

@section('content')
<div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
    <div>
        <h3 class="fw-bold mb-1">{{ $lead->customer_name }} <span class="badge bg-primary">{{ $lead->lead_code }}</span></h3>
        <div class="text-secondary">
            {{ $lead->phone_e164 }} · {{ $lead->email ?? 'No email' }} · Division: <strong>{{ $lead->division?->name ?? 'Pending' }}</strong>
            @if($lead->businessModel) · Model: <strong>{{ $lead->businessModel->name }}</strong> @endif
        </div>
    </div>
    <div class="d-flex gap-2">
        @if(auth()->user()->hasAnyRole(['ceo', 'sales_manager', 'sales_telecaller']))
            <a href="{{ route('telecaller.lead', $lead) }}" class="btn btn-outline-warning">Telecaller View</a>
        @endif
        @if(auth()->user()->hasAnyRole(['ceo', 'sales_manager', 'sales_executive']))
            <a href="{{ route('sales.lead', $lead) }}" class="btn btn-outline-success">Sales Finalization</a>
        @endif
        @if($lead->developerAssignment && auth()->user()->hasAnyRole(['ceo', 'sales_manager', 'developer']))
            <a href="{{ route('developer.assignment', $lead->developerAssignment) }}" class="btn btn-outline-primary">Developer View</a>
        @endif
    </div>
</div>

<div class="row g-4">
    <div class="col-lg-5">
        <div class="zippy-card bg-body p-4 mb-4">
            <h5 class="fw-bold mb-3">Lead Summary & Attribution</h5>
            <dl class="row mb-0 small">
                <dt class="col-5 text-secondary">Current Status</dt>
                <dd class="col-7"><span class="badge bg-primary-subtle text-primary">{{ strtoupper(str_replace('_', ' ', $lead->lead_status)) }}</span></dd>

                <dt class="col-5 text-secondary">Source / Campaign</dt>
                <dd class="col-7">{{ $lead->source?->name }} / {{ $lead->campaign?->name ?? 'Direct' }}</dd>

                <dt class="col-5 text-secondary">Language</dt>
                <dd class="col-7">{{ strtoupper($lead->preferred_language) }}</dd>

                <dt class="col-5 text-secondary">Expected Budget</dt>
                <dd class="col-7">{{ $lead->expected_budget_range ?? ($lead->expected_budget_amount ? '₹'.number_format((float)$lead->expected_budget_amount) : '-') }}</dd>

                <dt class="col-5 text-secondary">Dev Discussion</dt>
                <dd class="col-7">{!! $lead->developer_discussion_required ? '<span class="badge bg-warning text-dark">YES - Requested</span>' : 'No' !!}</dd>

                <dt class="col-5 text-secondary">Consent Status</dt>
                <dd class="col-7"><span class="badge bg-success-subtle text-success">{{ strtoupper($lead->consent_status) }}</span></dd>

                <dt class="col-5 text-secondary">Requirements</dt>
                <dd class="col-7">{{ $lead->requirements_summary ?? 'Pending capture' }}</dd>
            </dl>
        </div>

        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">WhatsApp Conversation History</h5>
            @forelse($lead->whatsappMessages as $msg)
                <div class="p-2 rounded-3 mb-2 {{ $msg->direction === 'inbound' ? 'bg-body-tertiary' : 'bg-primary-subtle' }}">
                    <div class="d-flex justify-content-between small text-secondary mb-1">
                        <strong>{{ $msg->direction === 'inbound' ? $lead->customer_name : 'Zippy WhatsApp Bot' }}</strong>
                        <span>{{ $msg->sent_at?->format('d M H:i') }} ({{ $msg->delivery_status }})</span>
                    </div>
                    <div class="small" style="white-space: pre-line;">{{ $msg->body_text }}</div>
                    @if($msg->error_message)
                        <div class="text-danger small mt-1"><i class="bi bi-exclamation-circle"></i> {{ $msg->error_message }}</div>
                    @endif
                </div>
            @empty
                <div class="text-secondary small">No WhatsApp messages recorded for this lead yet.</div>
            @endforelse
        </div>
    </div>

    <div class="col-lg-7">
        <div class="zippy-card bg-body p-4 mb-4">
            <h5 class="fw-bold mb-3">Complete Chronological Activity History</h5>
            <div class="list-group list-group-flush">
                @forelse($lead->activities as $act)
                    <div class="list-group-item px-0">
                        <div class="d-flex justify-content-between">
                            <strong>{{ $act->title }}</strong>
                            <small class="text-secondary">{{ $act->occurred_at?->format('d M Y h:i A') }}</small>
                        </div>
                        @if($act->description)
                            <div class="small text-secondary mt-1">{{ $act->description }}</div>
                        @endif
                        @if($act->actor)
                            <div class="small text-primary mt-1">By {{ $act->actor->name }}</div>
                        @endif
                    </div>
                @empty
                    <div class="text-secondary small">No activity events yet.</div>
                @endforelse
            </div>
        </div>

        @if($lead->developerAssignment?->requirement)
            @php $req = $lead->developerAssignment->requirement; @endphp
            <div class="zippy-card bg-body p-4">
                <h5 class="fw-bold mb-3">Developer Requirements & Proposal</h5>
                <p class="mb-1"><strong>Project Name:</strong> {{ $req->project_name }}</p>
                <p class="mb-1"><strong>Proposed Price:</strong> ₹{{ number_format((float)$req->proposed_price, 2) }} | <strong>Timeline:</strong> {{ $req->delivery_timeline }}</p>
                <p class="mb-0 text-secondary small">{{ $req->project_description }}</p>
            </div>
        @endif
    </div>
</div>
@endsection
