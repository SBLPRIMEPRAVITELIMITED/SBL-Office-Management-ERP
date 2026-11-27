@extends('layouts.app')
@section('title', 'CEO Command Center')
@section('page_title', 'CEO Command Center — ZIPPY ENTERPRISES PRIVATE LIMITED')

@section('content')
<div class="row g-3 mb-4">
    <div class="col-6 col-md-4 col-xl-2"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Total Leads</div><div class="fs-4 fw-bold">{{ $stats['total_leads'] }}</div></div></div>
    <div class="col-6 col-md-4 col-xl-2"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Today Leads</div><div class="fs-4 fw-bold text-primary">{{ $stats['today_leads'] }}</div></div></div>
    <div class="col-6 col-md-4 col-xl-2"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Interested Leads</div><div class="fs-4 fw-bold text-info">{{ $stats['interested_leads'] }}</div></div></div>
    <div class="col-6 col-md-4 col-xl-2"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Dev Discussions</div><div class="fs-4 fw-bold text-warning">{{ $stats['dev_discussion_requests'] }}</div></div></div>
    <div class="col-6 col-md-4 col-xl-2"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Won / Lost</div><div class="fs-4 fw-bold"><span class="text-success">{{ $stats['projects_won'] }}</span> / <span class="text-danger">{{ $stats['projects_lost'] }}</span></div></div></div>
    <div class="col-6 col-md-4 col-xl-2"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Conversion Rate</div><div class="fs-4 fw-bold">{{ $stats['conversion_rate'] }}%</div></div></div>
</div>

<div class="row g-3 mb-4">
    <div class="col-md-4">
        <div class="zippy-card bg-body p-3">
            <div class="small text-secondary">Expected Pipeline Revenue</div>
            <div class="fs-3 fw-bold text-primary">₹{{ number_format($stats['expected_revenue'], 2) }}</div>
        </div>
    </div>
    <div class="col-md-4">
        <div class="zippy-card bg-body p-3 border-success">
            <div class="small text-secondary">Confirmed Sales Revenue</div>
            <div class="fs-3 fw-bold text-success">₹{{ number_format($stats['confirmed_revenue'], 2) }}</div>
        </div>
    </div>
    <div class="col-md-4">
        <div class="zippy-card bg-body p-3">
            <div class="small text-secondary">Total Marketing Spend</div>
            <div class="fs-3 fw-bold text-warning">₹{{ number_format($stats['marketing_expenses'], 2) }}</div>
        </div>
    </div>
</div>

<div class="row g-4 mb-4">
    <div class="col-lg-6">
        <div class="zippy-card bg-body p-4 h-100">
            <h6 class="fw-bold mb-3">Leads by Acquisition Channel</h6>
            <canvas id="channelChart" height="190"></canvas>
        </div>
    </div>
    <div class="col-lg-6">
        <div class="zippy-card bg-body p-4 h-100">
            <h6 class="fw-bold mb-3">Business Division Pipeline Breakdown</h6>
            <canvas id="divisionChart" height="190"></canvas>
        </div>
    </div>
</div>

<div class="zippy-card bg-body p-4">
    <h5 class="fw-bold mb-3">Recent Confirmed Projects</h5>
    <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
            <thead>
                <tr>
                    <th>Code</th>
                    <th>Project Name</th>
                    <th>Division</th>
                    <th>Customer</th>
                    <th>Sales Exec / Dev</th>
                    <th>Confirmed Value</th>
                </tr>
            </thead>
            <tbody>
                @forelse($recentProjects as $proj)
                    <tr>
                        <td class="fw-bold">{{ $proj->project_code }}</td>
                        <td>{{ $proj->project_name }}</td>
                        <td>{{ $proj->division?->name }}</td>
                        <td>{{ $proj->lead?->customer_name }}</td>
                        <td class="small">{{ $proj->salesExecutive?->name }} / {{ $proj->developer?->name ?? '-' }}</td>
                        <td class="fw-bold text-success">₹{{ number_format((float)$proj->confirmed_amount, 2) }}</td>
                    </tr>
                @empty
                    <tr><td colspan="6" class="text-center text-secondary py-3">No confirmed projects yet.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>
</div>
@endsection

@push('scripts')
<script>
new Chart(document.getElementById('channelChart'), {
    type: 'doughnut',
    data: {
        labels: ['WhatsApp', 'Facebook', 'Instagram', 'Google Ads', 'Website'],
        datasets: [{
            data: [
                {{ $stats['whatsapp_leads'] }},
                {{ $stats['facebook_leads'] }},
                {{ $stats['instagram_leads'] }},
                {{ $stats['google_leads'] }},
                {{ $stats['website_leads'] }}
            ],
            backgroundColor: ['#198754', '#0d6efd', '#d63384', '#ffc107', '#6c757d']
        }]
    }
});

new Chart(document.getElementById('divisionChart'), {
    type: 'bar',
    data: {
        labels: {!! json_encode($divisionBreakdown->pluck('name')) !!},
        datasets: [{
            label: 'Total Leads',
            data: {!! json_encode($divisionBreakdown->pluck('leads_count')) !!},
            backgroundColor: '#0d6efd'
        }]
    }
});
</script>
@endpush
