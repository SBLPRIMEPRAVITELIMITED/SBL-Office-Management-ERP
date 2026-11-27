@extends('layouts.app')
@section('title', 'Digital Marketing Dashboard')
@section('page_title', 'STEP 01 — Digital Marketing Dashboard')

@section('content')
<div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
    <div>
        <h4 class="fw-bold mb-1">Campaigns & Multi-Channel Lead Attribution</h4>
        <p class="text-secondary mb-0">Facebook Ads, Instagram Reels, Google Ads & Company Website Performance.</p>
    </div>
    <div class="d-flex gap-2">
        @if(auth()->user()->hasAnyRole(['ceo', 'digital_marketing_manager']))
            <a href="{{ route('integrations.index') }}" class="btn btn-outline-primary">
                <i class="bi bi-plug-fill me-1"></i> Connect Meta / Google APIs
            </a>
        @endif
        <button class="btn btn-primary" data-bs-toggle="modal" data-bs-target="#newCampaignModal">
            <i class="bi bi-plus-lg me-1"></i> Create Campaign
        </button>
    </div>
</div>

<div class="row g-3 mb-4">
    <div class="col-6 col-lg-3">
        <div class="zippy-card bg-body p-3">
            <div class="text-secondary small">Total Ad Spend</div>
            <div class="fs-4 fw-bold">₹{{ number_format($stats['total_spend'], 2) }}</div>
        </div>
    </div>
    <div class="col-6 col-lg-3">
        <div class="zippy-card bg-body p-3">
            <div class="text-secondary small">Impressions / Clicks</div>
            <div class="fs-4 fw-bold">{{ number_format($stats['total_impressions']) }} / {{ number_format($stats['total_clicks']) }}</div>
        </div>
    </div>
    <div class="col-6 col-lg-3">
        <div class="zippy-card bg-body p-3">
            <div class="text-secondary small">Meta + Google Leads</div>
            <div class="fs-4 fw-bold text-primary">{{ $stats['meta_leads'] }} Meta · {{ $stats['google_leads'] }} Google</div>
        </div>
    </div>
    <div class="col-6 col-lg-3">
        <div class="zippy-card bg-body p-3">
            <div class="text-secondary small">WhatsApp & Website Leads</div>
            <div class="fs-4 fw-bold text-success">{{ $stats['whatsapp_leads'] }} WA · {{ $stats['website_leads'] }} Web</div>
        </div>
    </div>
</div>

{{-- Connected Ad Accounts --}}
@if($accounts->isNotEmpty())
    <div class="zippy-card bg-body p-3 mb-4">
        <h6 class="fw-bold mb-3">Connected Ad Accounts (Official API Sync)</h6>
        <div class="d-flex flex-wrap gap-2">
            @foreach($accounts as $account)
                <form method="POST" action="{{ route('marketing.accounts.sync', $account) }}" class="d-inline-flex align-items-center gap-2 border rounded-3 px-3 py-2">
                    @csrf
                    <div>
                        <div class="fw-semibold small">{{ $account->account_name }}</div>
                        <div class="text-secondary" style="font-size: .75rem;">{{ strtoupper($account->platform) }} · ID: {{ $account->external_account_id }}</div>
                    </div>
                    <button type="submit" class="btn btn-sm btn-outline-primary">Sync Live Metrics</button>
                </form>
            @endforeach
        </div>
    </div>
@endif

<div class="zippy-card bg-body p-3">
    <h5 class="fw-bold mb-3">Campaign Performance & Employee Assignment</h5>
    <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
            <thead>
                <tr>
                    <th>Campaign</th>
                    <th>Platform</th>
                    <th>Division</th>
                    <th>Assigned To</th>
                    <th>Budget / Spend</th>
                    <th>Impressions / Clicks</th>
                    <th>Leads / Conv %</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                @forelse($campaigns as $camp)
                    <tr>
                        <td>
                            <div class="fw-semibold">{{ $camp->name }}</div>
                            <div class="small text-secondary">UTM: {{ $camp->utm_campaign ?? '-' }}</div>
                        </td>
                        <td><span class="badge bg-info-subtle text-info">{{ strtoupper($camp->platform) }}</span></td>
                        <td>{{ $camp->division?->name ?? 'All Divisions' }}</td>
                        <td>{{ $camp->assignedEmployee?->name ?? 'Unassigned' }}</td>
                        <td>₹{{ number_format((float)$camp->budget) }} / <strong>₹{{ number_format((float)$camp->spend) }}</strong></td>
                        <td>{{ number_format($camp->impressions) }} / {{ number_format($camp->clicks) }}</td>
                        <td><strong>{{ $camp->leads_count }}</strong> ({{ $camp->conversionRate() }}%)</td>
                        <td><span class="badge bg-success-subtle text-success">{{ strtoupper($camp->status) }}</span></td>
                    </tr>
                @empty
                    <tr><td colspan="8" class="text-center text-secondary py-4">No campaigns yet. Create a campaign or sync from Meta/Google Ads.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>
</div>

<div class="modal fade" id="newCampaignModal" tabindex="-1">
    <div class="modal-dialog">
        <form method="POST" action="{{ route('marketing.campaigns.store') }}" class="modal-content">
            @csrf
            <div class="modal-header">
                <h5 class="modal-title fw-bold">Create Marketing Campaign</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body row g-3">
                <div class="col-12">
                    <label class="form-label">Campaign Name *</label>
                    <input type="text" name="name" class="form-control" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Platform *</label>
                    <select name="platform" class="form-select" required>
                        <option value="facebook">Facebook Ads</option>
                        <option value="instagram">Instagram Ads / Reels</option>
                        <option value="google_ads">Google Ads</option>
                        <option value="website">Company Website</option>
                        <option value="whatsapp">WhatsApp Click-to-Chat</option>
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Target Division</label>
                    <select name="business_division_id" class="form-select">
                        <option value="">All Divisions</option>
                        @foreach($divisions as $div)
                            <option value="{{ $div->id }}">{{ $div->name }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Assign Marketing Employee</label>
                    <select name="assigned_employee_id" class="form-select">
                        <option value="">Unassigned</option>
                        @foreach($marketingEmployees as $emp)
                            <option value="{{ $emp->id }}">{{ $emp->name }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="col-md-6">
                    <label class="form-label">Budget (INR) *</label>
                    <input type="number" step="0.01" name="budget" class="form-control" value="10000" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label">UTM Campaign Tag</label>
                    <input type="text" name="utm_campaign" class="form-control" placeholder="zippy_it_reels_nov">
                </div>
                <div class="col-md-6">
                    <label class="form-label">External Campaign ID (Meta/Google)</label>
                    <input type="text" name="external_campaign_id" class="form-control">
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
                <button type="submit" class="btn btn-primary">Save Campaign</button>
            </div>
        </form>
    </div>
</div>
@endsection
