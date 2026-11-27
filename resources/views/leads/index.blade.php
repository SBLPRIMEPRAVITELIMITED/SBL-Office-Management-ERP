@extends('layouts.app')
@section('title', 'Centralized CRM Leads')
@section('page_title', 'Centralized CRM Leads')

@section('content')
<div class="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
    <h4 class="fw-bold mb-0">All Leads Across Business Divisions</h4>
    <button class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#newLeadModal">
        <i class="bi bi-person-plus-fill me-1"></i> Manual CRM Lead Entry
    </button>
</div>

<form method="GET" class="zippy-card bg-body p-3 mb-4">
    <div class="row g-2 align-items-end">
        <div class="col-md-3">
            <label class="form-label small fw-semibold">Search</label>
            <input type="text" name="q" value="{{ request('q') }}" class="form-control" placeholder="Lead ID, Name, Phone, Email">
        </div>
        <div class="col-md-3">
            <label class="form-label small fw-semibold">Business Division</label>
            <select name="division_id" class="form-select">
                <option value="">All Divisions</option>
                @foreach($divisions as $div)
                    <option value="{{ $div->id }}" @selected(request('division_id') == $div->id)>{{ $div->name }}</option>
                @endforeach
            </select>
        </div>
        <div class="col-md-2">
            <label class="form-label small fw-semibold">Source</label>
            <select name="source_id" class="form-select">
                <option value="">All Sources</option>
                @foreach($sources as $src)
                    <option value="{{ $src->id }}" @selected(request('source_id') == $src->id)>{{ $src->name }}</option>
                @endforeach
            </select>
        </div>
        <div class="col-md-2">
            <label class="form-label small fw-semibold">Status</label>
            <select name="status" class="form-select">
                <option value="">All Statuses</option>
                @foreach(['new','whatsapp_qualified','calling_pending','calling_overdue','interested','highly_interested','callback_required','developer_discussion_requested','proposal_sent','negotiation','project_won','project_lost','not_interested','do_not_contact'] as $st)
                    <option value="{{ $st }}" @selected(request('status') === $st)>{{ strtoupper(str_replace('_', ' ', $st)) }}</option>
                @endforeach
            </select>
        </div>
        <div class="col-md-2 d-flex gap-2">
            <button class="btn btn-dark w-100" type="submit">Filter</button>
            <a href="{{ route('leads.index') }}" class="btn btn-outline-secondary">Reset</a>
        </div>
    </div>
</form>

<div class="zippy-card bg-body p-3">
    <div class="table-responsive">
        <table class="table table-hover align-middle">
            <thead>
                <tr>
                    <th>Lead ID</th>
                    <th>Customer</th>
                    <th>Division & Model</th>
                    <th>Source / Campaign</th>
                    <th>Status</th>
                    <th>Assigned Team</th>
                    <th>Enquired</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>
                @forelse($leads as $lead)
                    <tr>
                        <td class="fw-semibold">{{ $lead->lead_code }}</td>
                        <td>
                            <div class="fw-semibold">{{ $lead->customer_name }}</div>
                            <div class="small text-secondary">{{ $lead->phone_e164 }} · {{ strtoupper($lead->preferred_language) }}</div>
                        </td>
                        <td>
                            <div>{{ $lead->division?->name ?? 'Unassigned' }}</div>
                            <div class="small text-secondary">{{ $lead->businessModel?->name ?? '-' }}</div>
                        </td>
                        <td>
                            <span class="badge bg-light text-dark border">{{ $lead->source?->name }}</span>
                            <div class="small text-secondary">{{ $lead->campaign?->name ?? 'Direct' }}</div>
                        </td>
                        <td>
                            <span class="badge bg-primary-subtle text-primary">{{ strtoupper(str_replace('_', ' ', $lead->lead_status)) }}</span>
                            @if($lead->developer_discussion_required)
                                <div class="mt-1"><span class="badge bg-warning text-dark">Dev Discussion Requested</span></div>
                            @endif
                        </td>
                        <td class="small">
                            <div>Tel: {{ $lead->telecaller?->name ?? '-' }}</div>
                            <div>Sales: {{ $lead->salesExecutive?->name ?? '-' }}</div>
                            <div>Dev: {{ $lead->developer?->name ?? '-' }}</div>
                        </td>
                        <td class="small text-secondary">{{ $lead->enquired_at?->format('d M Y H:i') }}</td>
                        <td class="text-end">
                            <a href="{{ route('leads.show', $lead) }}" class="btn btn-sm btn-outline-primary">Timeline</a>
                        </td>
                    </tr>
                @empty
                    <tr><td colspan="8" class="text-center text-secondary py-4">No matching leads found.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>
    {{ $leads->links() }}
</div>

{{-- Manual Lead Modal --}}
<div class="modal fade" id="newLeadModal" tabindex="-1">
    <div class="modal-dialog modal-lg">
        <form method="POST" action="{{ route('leads.store') }}" class="modal-content">
            @csrf
            <div class="modal-header">
                <h5 class="modal-title fw-bold">Manual CRM Enquiry Entry</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body row g-3">
                <div class="col-md-6">
                    <label class="form-label">Customer Name *</label>
                    <input type="text" name="customer_name" class="form-control" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label">WhatsApp / Phone Number *</label>
                    <input type="text" name="phone" class="form-control" placeholder="+919876543210" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Email</label>
                    <input type="email" name="email" class="form-control">
                </div>
                <div class="col-md-6">
                    <label class="form-label">Preferred Language</label>
                    <select name="preferred_language" class="form-select">
                        <option value="en">English</option>
                        <option value="te">Telugu</option>
                        <option value="hi">Hindi</option>
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Business Division *</label>
                    <select name="business_division_id" id="manualDivisionSelect" class="form-select" required>
                        @foreach($divisions as $div)
                            <option value="{{ $div->id }}">{{ $div->name }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Project Category / Model</label>
                    <select name="business_model_id" id="manualModelSelect" class="form-select">
                        <option value="">Select Category</option>
                        @foreach($divisions as $div)
                            @foreach($div->models as $model)
                                <option value="{{ $model->id }}" data-division="{{ $div->id }}">{{ $div->name }} — {{ $model->name }}</option>
                            @endforeach
                        @endforeach
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Lead Source *</label>
                    <select name="source_code" class="form-select">
                        @foreach($sources as $src)
                            <option value="{{ $src->code }}" @selected($src->code === 'manual')>{{ $src->name }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Campaign Attribution</label>
                    <select name="campaign_id" class="form-select">
                        <option value="">None / Direct</option>
                        @foreach($campaigns as $camp)
                            <option value="{{ $camp->id }}">{{ $camp->name }} ({{ strtoupper($camp->platform) }})</option>
                        @endforeach
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Expected Budget (INR)</label>
                    <input type="number" step="0.01" name="expected_budget_amount" class="form-control">
                </div>
                <div class="col-md-6 d-flex align-items-end">
                    <div class="form-check mb-2">
                        <input class="form-check-input" type="checkbox" name="trigger_10min_sla" value="1" id="slaCheck" checked>
                        <label class="form-check-label fw-semibold" for="slaCheck">Trigger 10-Minute Calling SLA Immediately</label>
                    </div>
                </div>
                <div class="col-12">
                    <label class="form-label">Project / Customer Requirements</label>
                    <textarea name="requirements_summary" rows="3" class="form-control"></textarea>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="submit" class="btn btn-primary">Save Lead</button>
            </div>
        </form>
    </div>
</div>
@endsection
