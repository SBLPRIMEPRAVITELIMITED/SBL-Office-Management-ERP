@extends('layouts.app')
@section('title', 'Developer Discussion — '.$assignment->lead->lead_code)
@section('page_title', 'Developer Workspace: '.$assignment->lead->lead_code)

@section('content')
@php $lead = $assignment->lead; $req = $assignment->requirement; @endphp

<div class="row g-4">
    <div class="col-lg-5">
        <div class="zippy-card bg-body p-4 mb-4">
            <div class="d-flex justify-content-between align-items-start mb-3">
                <div>
                    <h4 class="fw-bold mb-1">{{ $lead->customer_name }}</h4>
                    <div class="text-primary fw-semibold">{{ $lead->phone_e164 }}</div>
                </div>
                <span class="badge bg-warning text-dark">Dev Discussion Requested</span>
            </div>

            <form method="POST" action="{{ route('developer.assignment.status', $assignment) }}" class="d-flex gap-2 mb-3">
                @csrf
                <select name="status" class="form-select form-select-sm">
                    @foreach($statuses as $key => $label)
                        <option value="{{ $key }}" @selected($assignment->status === $key)>{{ $label }}</option>
                    @endforeach
                </select>
                <button class="btn btn-sm btn-dark" type="submit">Update Status</button>
            </form>

            <dl class="row small mb-0">
                <dt class="col-5 text-secondary">Business Model</dt>
                <dd class="col-7 fw-semibold">{{ $lead->division?->name }}</dd>

                <dt class="col-5 text-secondary">Project Category</dt>
                <dd class="col-7 fw-semibold">{{ $lead->businessModel?->name ?? '-' }}</dd>

                <dt class="col-5 text-secondary">Expected Budget</dt>
                <dd class="col-7">{{ $lead->expected_budget_range ?? ($lead->expected_budget_amount ? '₹'.number_format((float)$lead->expected_budget_amount) : '-') }}</dd>

                <dt class="col-5 text-secondary">Customer Req.</dt>
                <dd class="col-7">{{ $lead->requirements_summary ?? '-' }}</dd>
            </dl>
        </div>

        <div class="zippy-card bg-body p-4 mb-4">
            <h6 class="fw-bold mb-2">Telecaller Notes & Call Logs</h6>
            @forelse($lead->callLogs as $call)
                <div class="border-bottom py-2 small">
                    <div class="fw-semibold">{{ strtoupper(str_replace('_', ' ', $call->outcome)) }} · By {{ $call->telecaller?->name }}</div>
                    <div class="text-secondary">{{ $call->notes ?? '-' }}</div>
                    @if($call->additional_requirements)
                        <div class="mt-1"><strong>Extra Req:</strong> {{ $call->additional_requirements }}</div>
                    @endif
                </div>
            @empty
                <div class="text-secondary small">No call logs recorded.</div>
            @endforelse
        </div>

        <div class="zippy-card bg-body p-4">
            <h6 class="fw-bold mb-2"><i class="bi bi-whatsapp text-success me-1"></i> WhatsApp Transcript</h6>
            @forelse($lead->whatsappMessages as $msg)
                <div class="p-2 rounded-3 mb-2 small {{ $msg->direction === 'inbound' ? 'bg-body-tertiary' : 'bg-primary-subtle' }}">
                    <strong>{{ $msg->direction === 'inbound' ? $lead->customer_name : 'Zippy Bot' }}:</strong>
                    <span style="white-space: pre-line;">{{ $msg->body_text }}</span>
                </div>
            @empty
                <div class="text-secondary small">No WhatsApp messages.</div>
            @endforelse
        </div>
    </div>

    <div class="col-lg-7">
        <div class="zippy-card bg-body p-4 mb-4">
            <h5 class="fw-bold mb-3">Log Customer Technical Discussion</h5>
            <form method="POST" action="{{ route('developer.assignment.discussions', $assignment) }}" class="row g-2 mb-3">
                @csrf
                <div class="col-md-4">
                    <select name="discussion_channel" class="form-select">
                        <option value="phone">Phone Call</option>
                        <option value="video">Video Meet</option>
                        <option value="whatsapp">WhatsApp</option>
                        <option value="in_person">In Person</option>
                    </select>
                </div>
                <div class="col-md-8">
                    <input type="text" name="summary" class="form-control" placeholder="Discussion summary..." required>
                </div>
                <div class="col-12">
                    <textarea name="technical_notes" rows="2" class="form-control" placeholder="Technical architecture, integrations, scope notes..."></textarea>
                </div>
                <div class="col-12">
                    <button type="submit" class="btn btn-outline-primary btn-sm">Add Discussion Record</button>
                </div>
            </form>

            @foreach($assignment->discussions as $disc)
                <div class="border-top pt-2 mt-2 small">
                    <div class="d-flex justify-content-between">
                        <strong>{{ strtoupper($disc->discussion_channel) }} · {{ $disc->developer?->name }}</strong>
                        <span class="text-secondary">{{ $disc->discussed_at?->format('d M Y h:i A') }}</span>
                    </div>
                    <div>{{ $disc->summary }}</div>
                    @if($disc->technical_notes)
                        <div class="text-secondary">{{ $disc->technical_notes }}</div>
                    @endif
                </div>
            @endforeach
        </div>

        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">Project Requirements & Proposal Submission</h5>
            <form method="POST" action="{{ route('developer.assignment.requirements', $assignment) }}" enctype="multipart/form-data" class="row g-3">
                @csrf
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Customer Name *</label>
                    <input type="text" name="customer_name" value="{{ old('customer_name', $req?->customer_name ?? $lead->customer_name) }}" class="form-control" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Customer Phone *</label>
                    <input type="text" name="customer_phone" value="{{ old('customer_phone', $req?->customer_phone ?? $lead->phone_e164) }}" class="form-control" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Business Division *</label>
                    <input type="text" name="business_division_name" value="{{ old('business_division_name', $req?->business_division_name ?? $lead->division?->name) }}" class="form-control" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Project Name *</label>
                    <input type="text" name="project_name" value="{{ old('project_name', $req?->project_name ?? ($lead->businessModel?->name.' - '.$lead->customer_name)) }}" class="form-control" required>
                </div>
                <div class="col-12">
                    <label class="form-label small fw-semibold">Project Description *</label>
                    <textarea name="project_description" rows="3" class="form-control" required>{{ old('project_description', $req?->project_description ?? $lead->requirements_summary) }}</textarea>
                </div>
                <div class="col-12">
                    <label class="form-label small fw-semibold">Required Features (one per line)</label>
                    <textarea name="required_features" rows="3" class="form-control">{{ old('required_features', $req?->required_features_json ? implode("\n", $req->required_features_json) : '') }}</textarea>
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Technology Preferences</label>
                    <input type="text" name="technology_preferences" value="{{ old('technology_preferences', $req?->technology_preferences) }}" class="form-control" placeholder="Laravel, Flutter, AI Agents, MySQL">
                </div>
                <div class="col-md-3">
                    <label class="form-label small fw-semibold">Expected Budget</label>
                    <input type="number" step="0.01" name="expected_budget" value="{{ old('expected_budget', $req?->expected_budget ?? $lead->expected_budget_amount) }}" class="form-control">
                </div>
                <div class="col-md-3">
                    <label class="form-label small fw-semibold">Delivery Timeline</label>
                    <input type="text" name="delivery_timeline" value="{{ old('delivery_timeline', $req?->delivery_timeline) }}" class="form-control" placeholder="4 Weeks">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Proposed Price (INR) *</label>
                    <input type="number" step="0.01" name="proposed_price" value="{{ old('proposed_price', $req?->proposed_price) }}" class="form-control" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Proposal Document (PDF/DOCX)</label>
                    <input type="file" name="proposal_document" class="form-control">
                </div>
                <div class="col-12">
                    <label class="form-label small fw-semibold">Additional Requirements & Developer Notes</label>
                    <textarea name="developer_notes" rows="2" class="form-control">{{ old('developer_notes', $req?->developer_notes) }}</textarea>
                </div>
                <div class="col-12">
                    <button type="submit" class="btn btn-success btn-lg w-100 fw-semibold">
                        <i class="bi bi-send-check-fill me-1"></i> Submit Requirements & Proposal to Sales Team
                    </button>
                </div>
            </form>
        </div>
    </div>
</div>
@endsection
