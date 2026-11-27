@extends('layouts.app')
@section('title', 'Sales Telecaller Dashboard — 10-Min SLA')
@section('page_title', 'STEP 04 — 10-Minute Sales Calling Dashboard')

@section('content')
<div class="row g-3 mb-4">
    <div class="col-6 col-md-3 col-xl">
        <div class="zippy-card bg-body p-3">
            <div class="small text-secondary">Due Within 10 Min</div>
            <div class="fs-3 fw-bold text-warning">{{ $counts['pending_calls'] }}</div>
        </div>
    </div>
    <div class="col-6 col-md-3 col-xl">
        <div class="zippy-card bg-body p-3 border-danger">
            <div class="small text-danger fw-semibold">Overdue Calls</div>
            <div class="fs-3 fw-bold text-danger">{{ $counts['overdue_calls'] }}</div>
        </div>
    </div>
    <div class="col-6 col-md-3 col-xl">
        <div class="zippy-card bg-body p-3">
            <div class="small text-secondary">Completed Calls</div>
            <div class="fs-3 fw-bold text-success">{{ $counts['completed_calls'] }}</div>
        </div>
    </div>
    <div class="col-6 col-md-3 col-xl">
        <div class="zippy-card bg-body p-3">
            <div class="small text-secondary">Interested</div>
            <div class="fs-3 fw-bold text-primary">{{ $counts['interested'] }}</div>
        </div>
    </div>
    <div class="col-6 col-md-3 col-xl">
        <div class="zippy-card bg-body p-3">
            <div class="small text-secondary">Callbacks / Not Int.</div>
            <div class="fs-4 fw-bold">{{ $counts['callbacks'] }} / {{ $counts['not_interested'] }}</div>
        </div>
    </div>
</div>

{{-- Overdue Calls Escalation Panel --}}
@if($overdueCalls->isNotEmpty())
    <div class="zippy-card bg-danger-subtle border-danger p-3 mb-4">
        <h5 class="fw-bold text-danger mb-3"><i class="bi bi-exclamation-octagon-fill me-1"></i> Overdue Calls (Missed 10-Minute SLA)</h5>
        <div class="table-responsive">
            <table class="table table-sm align-middle mb-0">
                <thead>
                    <tr>
                        <th>Lead</th>
                        <th>Customer & Phone</th>
                        <th>Division / Model</th>
                        <th>Due Time</th>
                        <th>Assigned Telecaller</th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
                    @foreach($overdueCalls as $task)
                        <tr>
                            <td class="fw-bold">{{ $task->lead->lead_code }}</td>
                            <td>{{ $task->lead->customer_name }} ({{ $task->lead->phone_e164 }})</td>
                            <td>{{ $task->lead->division?->name }} / {{ $task->lead->businessModel?->name }}</td>
                            <td class="text-danger fw-semibold">{{ $task->due_at->format('h:i A') }}</td>
                            <td>{{ $task->telecaller?->name ?? 'Unassigned' }}</td>
                            <td class="text-end">
                                <a href="{{ route('telecaller.lead', $task->lead) }}" class="btn btn-sm btn-danger">Call Immediately</a>
                            </td>
                        </tr>
                    @endforeach
                </tbody>
            </table>
        </div>
    </div>
@endif

{{-- Live 10-Minute Countdown Calling Queue --}}
<div class="zippy-card bg-body p-4 mb-4">
    <h5 class="fw-bold mb-3"><i class="bi bi-stopwatch-fill text-warning me-1"></i> Active 10-Minute Calling Queue</h5>
    <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
            <thead>
                <tr>
                    <th>Countdown</th>
                    <th>Lead</th>
                    <th>Customer</th>
                    <th>Division / Project</th>
                    <th>Budget</th>
                    <th>Source</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>
                @forelse($dueWithin10Min as $task)
                    <tr>
                        <td>
                            <span class="badge bg-warning text-dark fs-6 js-sla-countdown" data-due="{{ $task->due_at->toIso8601String() }}">
                                Calculating...
                            </span>
                        </td>
                        <td class="fw-semibold">{{ $task->lead->lead_code }}</td>
                        <td>
                            <div class="fw-semibold">{{ $task->lead->customer_name }}</div>
                            <div class="small text-secondary">{{ $task->lead->phone_e164 }}</div>
                        </td>
                        <td>
                            <div>{{ $task->lead->division?->name ?? '-' }}</div>
                            <div class="small text-secondary">{{ $task->lead->businessModel?->name ?? '-' }}</div>
                        </td>
                        <td>{{ $task->lead->expected_budget_range ?? ($task->lead->expected_budget_amount ? '₹'.number_format((float)$task->lead->expected_budget_amount) : '-') }}</td>
                        <td><span class="badge bg-light text-dark border">{{ $task->lead->source?->name }}</span></td>
                        <td class="text-end">
                            <a href="{{ route('telecaller.lead', $task->lead) }}" class="btn btn-sm btn-primary">Open & Call</a>
                        </td>
                    </tr>
                @empty
                    <tr><td colspan="7" class="text-center text-secondary py-4">No calls currently waiting inside the 10-minute SLA queue.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>
</div>

<div class="row g-4">
    <div class="col-lg-6">
        <div class="zippy-card bg-body p-4 h-100">
            <h6 class="fw-bold mb-3">Interested & Developer-Requested Leads</h6>
            @forelse($interestedLeads as $lead)
                <div class="d-flex justify-content-between align-items-center border-bottom py-2">
                    <div>
                        <div class="fw-semibold">{{ $lead->customer_name }} <small class="text-secondary">({{ $lead->lead_code }})</small></div>
                        <div class="small text-secondary">{{ $lead->division?->name }} · {{ strtoupper(str_replace('_', ' ', $lead->lead_status)) }}</div>
                    </div>
                    <a href="{{ route('telecaller.lead', $lead) }}" class="btn btn-sm btn-outline-primary">View</a>
                </div>
            @empty
                <div class="text-secondary small">No interested leads yet.</div>
            @endforelse
        </div>
    </div>
    <div class="col-lg-6">
        <div class="zippy-card bg-body p-4 h-100">
            <h6 class="fw-bold mb-3">Callback Requests & Recent Completed Calls</h6>
            @forelse($completedCalls as $done)
                <div class="d-flex justify-content-between align-items-center border-bottom py-2">
                    <div>
                        <div class="fw-semibold">{{ $done->lead->customer_name }}</div>
                        <div class="small text-secondary">Called at {{ $done->call_completed_at?->format('d M h:i A') }}</div>
                    </div>
                    <a href="{{ route('telecaller.lead', $done->lead) }}" class="btn btn-sm btn-outline-secondary">Log</a>
                </div>
            @empty
                <div class="text-secondary small">No completed calls logged yet.</div>
            @endforelse
        </div>
    </div>
</div>
@endsection

@push('scripts')
<script>
    function refreshCountdowns() {
        const now = Date.now();
        document.querySelectorAll('.js-sla-countdown').forEach((el) => {
            const dueMs = Date.parse(el.dataset.due);
            const diffSec = Math.floor((dueMs - now) / 1000);
            if (diffSec <= 0) {
                el.className = 'badge bg-danger fs-6 sla-pulse js-sla-countdown';
                el.textContent = 'OVERDUE';
                return;
            }
            const mins = String(Math.floor(diffSec / 60)).padStart(2, '0');
            const secs = String(diffSec % 60).padStart(2, '0');
            el.textContent = `${mins}:${secs} left`;
            if (diffSec <= 120) {
                el.className = 'badge bg-danger fs-6 js-sla-countdown';
            }
        });
    }
    refreshCountdowns();
    setInterval(refreshCountdowns, 1000);
</script>
@endpush
