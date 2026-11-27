@extends('layouts.app')
@section('title', 'Developer Dashboard')
@section('page_title', 'STEP 06 — Developer Discussion & Requirements Dashboard')

@section('content')
<div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
    <div>
        <h4 class="fw-bold mb-1">Developer Discussion Requests</h4>
        <p class="text-secondary mb-0">Customers who requested technical discussion during telecalling appear here with full WhatsApp & call history.</p>
    </div>
</div>

<div class="mb-3 d-flex flex-wrap gap-2">
    <a href="{{ route('developer.dashboard') }}" class="btn btn-sm {{ !request('status') ? 'btn-primary' : 'btn-outline-secondary' }}">All ({{ $assignments->count() }})</a>
    @foreach($statuses as $key => $label)
        <a href="{{ route('developer.dashboard', ['status' => $key]) }}" class="btn btn-sm {{ request('status') === $key ? 'btn-primary' : 'btn-outline-secondary' }}">
            {{ $label }}
        </a>
    @endforeach
</div>

<div class="zippy-card bg-body p-3">
    <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
            <thead>
                <tr>
                    <th>Lead ID</th>
                    <th>Customer & Phone</th>
                    <th>Division / Project Model</th>
                    <th>Expected Budget</th>
                    <th>Assigned Dev</th>
                    <th>10-Stage Status</th>
                    <th>Proposal Price</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>
                @forelse($assignments as $item)
                    <tr>
                        <td class="fw-semibold">{{ $item->lead->lead_code }}</td>
                        <td>
                            <div class="fw-semibold">{{ $item->lead->customer_name }}</div>
                            <div class="small text-primary">{{ $item->lead->phone_e164 }}</div>
                        </td>
                        <td>
                            <div>{{ $item->lead->division?->name ?? '-' }}</div>
                            <div class="small text-secondary">{{ $item->lead->businessModel?->name ?? '-' }}</div>
                        </td>
                        <td>{{ $item->lead->expected_budget_range ?? ($item->lead->expected_budget_amount ? '₹'.number_format((float)$item->lead->expected_budget_amount) : '-') }}</td>
                        <td>{{ $item->developer?->name ?? 'Unassigned' }}</td>
                        <td><span class="badge bg-info-subtle text-info">{{ $statuses[$item->status] ?? $item->status }}</span></td>
                        <td>
                            @if($item->requirement?->proposed_price)
                                <strong class="text-success">₹{{ number_format((float)$item->requirement->proposed_price, 2) }}</strong>
                            @else
                                <span class="text-secondary small">Pending</span>
                            @endif
                        </td>
                        <td class="text-end">
                            <a href="{{ route('developer.assignment', $item) }}" class="btn btn-sm btn-primary">Open Discussion</a>
                        </td>
                    </tr>
                @empty
                    <tr><td colspan="8" class="text-center text-secondary py-4">No developer discussion requests found.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>
</div>
@endsection
