@extends('layouts.app')
@section('title', 'Sales Finalization — '.$lead->lead_code)
@section('page_title', 'FINAL — Sales Quotation & Project Confirmation: '.$lead->lead_code)

@section('content')
@php $req = $lead->developerAssignment?->requirement; @endphp

<div class="row g-4">
    <div class="col-lg-5">
        <div class="zippy-card bg-body p-4 mb-4">
            <h4 class="fw-bold mb-1">{{ $lead->customer_name }}</h4>
            <div class="text-secondary mb-3">{{ $lead->phone_e164 }} · {{ $lead->division?->name }} / {{ $lead->businessModel?->name }}</div>

            @if($lead->developer_discussion_required)
                <div class="alert alert-warning py-2 small">
                    <strong>Developer Discussion Status:</strong> {{ strtoupper(str_replace('_', ' ', $lead->developerAssignment?->status ?? 'requested')) }}
                </div>
            @endif

            @if($req)
                <h6 class="fw-bold mt-3">Developer Submitted Scope</h6>
                <p class="mb-1"><strong>Project:</strong> {{ $req->project_name }}</p>
                <p class="mb-1"><strong>Proposed Price:</strong> ₹{{ number_format((float)$req->proposed_price, 2) }}</p>
                <p class="mb-1"><strong>Timeline:</strong> {{ $req->delivery_timeline }}</p>
                <p class="small text-secondary mb-0">{{ $req->project_description }}</p>
            @else
                <p class="small text-secondary mb-0"><strong>Initial Requirements:</strong> {{ $lead->requirements_summary ?? 'Captured during telecalling.' }}</p>
            @endif
        </div>

        <div class="zippy-card bg-body p-4">
            <h6 class="fw-bold mb-3">Quotation History</h6>
            @forelse($lead->quotations as $quote)
                <div class="border-bottom py-2 small">
                    <div class="d-flex justify-content-between">
                        <strong>{{ $quote->quotation_number }}</strong>
                        <span class="badge bg-primary-subtle text-primary">{{ strtoupper(str_replace('_', ' ', $quote->final_sales_status)) }}</span>
                    </div>
                    <div>Final Amount: <strong>₹{{ number_format((float)$quote->final_amount, 2) }}</strong> (Negotiation: {{ $quote->negotiation_status }})</div>
                </div>
            @empty
                <div class="text-secondary small">No quotations issued yet.</div>
            @endforelse
        </div>
    </div>

    <div class="col-lg-7">
        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">Sales Finalization & Project Handover Form</h5>
            <form method="POST" action="{{ route('sales.finalize', $lead) }}" class="row g-3">
                @csrf
                <div class="col-12">
                    <label class="form-label small fw-semibold">Project Title</label>
                    <input type="text" name="project_name" value="{{ old('project_name', $req?->project_name ?? ($lead->businessModel?->name.' - '.$lead->customer_name)) }}" class="form-control">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Proposed Price (INR)</label>
                    <input type="number" step="0.01" name="proposed_amount" value="{{ old('proposed_amount', $req?->proposed_price ?? $lead->expected_budget_amount) }}" class="form-control">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Final Quotation Amount (INR) *</label>
                    <input type="number" step="0.01" name="final_amount" value="{{ old('final_amount', $req?->proposed_price ?? $lead->expected_budget_amount ?? 0) }}" class="form-control" required>
                </div>
                <div class="col-md-4">
                    <label class="form-label small fw-semibold">Negotiation Status *</label>
                    <select name="negotiation_status" class="form-select" required>
                        <option value="initial">Initial</option>
                        <option value="negotiating">Negotiating</option>
                        <option value="agreed">Agreed</option>
                        <option value="rejected">Rejected</option>
                    </select>
                </div>
                <div class="col-md-4">
                    <label class="form-label small fw-semibold">Customer Approval *</label>
                    <select name="customer_approval_status" class="form-select" required>
                        <option value="pending">Pending</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                    </select>
                </div>
                <div class="col-md-4">
                    <label class="form-label small fw-semibold">Final Sales Status *</label>
                    <select name="final_sales_status" class="form-select fw-bold" required>
                        <option value="project_pending">Project Pending</option>
                        <option value="price_negotiation">Price Negotiation</option>
                        <option value="followup_required">Follow-up Required</option>
                        <option value="project_won">Project Won (Create Project + Notify CEO)</option>
                        <option value="customer_rejected">Customer Rejected</option>
                    </select>
                </div>
                <div class="col-md-4">
                    <label class="form-label small fw-semibold">Advance Payment Status</label>
                    <select name="advance_payment_status" class="form-select">
                        <option value="unpaid">Unpaid</option>
                        <option value="partial">Partial Advance</option>
                        <option value="paid">Paid</option>
                    </select>
                </div>
                <div class="col-md-4">
                    <label class="form-label small fw-semibold">Advance Amount Received (INR)</label>
                    <input type="number" step="0.01" name="advance_amount" class="form-control" placeholder="0.00">
                </div>
                <div class="col-md-4">
                    <label class="form-label small fw-semibold">Project Handover Status</label>
                    <select name="handover_status" class="form-select">
                        <option value="pending_handover">Pending Handover</option>
                        <option value="handed_over">Handed Over to Delivery</option>
                        <option value="in_delivery">In Delivery</option>
                        <option value="completed">Completed</option>
                    </select>
                </div>
                <div class="col-12">
                    <label class="form-label small fw-semibold">Finalization Notes</label>
                    <textarea name="notes" rows="3" class="form-control"></textarea>
                </div>
                <div class="col-12">
                    <button type="submit" class="btn btn-success btn-lg w-100 fw-semibold">
                        <i class="bi bi-check-all me-1"></i> Save Quotation & Update Project Confirmation
                    </button>
                </div>
            </form>
        </div>
    </div>
</div>
@endsection
