@extends('layouts.app')
@section('title', 'Official API Integrations Hub')
@section('page_title', 'Meta, WhatsApp Cloud & Google Ads API Integrations')

@section('content')
<div class="alert alert-info small">
    <strong>Official Integrations Only:</strong> All tokens and secrets are encrypted at rest via Laravel <code>Crypt</code>.
    Click <strong>Test Live Connection</strong> to verify credentials against official Meta Graph API v21.0 or Google Ads API v18.
    Webhook Endpoints: <code>{{ url('/api/v1/webhooks/meta') }}</code> · <code>{{ url('/api/v1/webhooks/whatsapp') }}</code> · <code>{{ url('/api/v1/public/enquiries') }}</code>
</div>

<div class="row g-4 mb-4">
    <div class="col-lg-5">
        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">Configure Platform Integration</h5>
            <form method="POST" action="{{ route('integrations.store') }}" class="row g-2">
                @csrf
                <div class="col-12">
                    <label class="form-label small fw-semibold">Platform *</label>
                    <select name="provider" class="form-select" required>
                        <option value="whatsapp_cloud">WhatsApp Business Cloud API (Meta)</option>
                        <option value="meta_marketing">Meta Marketing API (FB & IG Ads)</option>
                        <option value="meta_lead_ads">Meta Lead Ads Webhooks (FB & IG)</option>
                        <option value="google_ads">Google Ads API (OAuth 2.0)</option>
                    </select>
                </div>
                <div class="col-12">
                    <label class="form-label small fw-semibold">Display Name *</label>
                    <input type="text" name="display_name" class="form-control" placeholder="Zippy Official WhatsApp Cloud" required>
                </div>
                <div class="col-12">
                    <label class="form-label small fw-semibold">Meta / WhatsApp Access Token</label>
                    <input type="password" name="access_token" class="form-control" autocomplete="new-password">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">WA Phone Number ID</label>
                    <input type="text" name="phone_number_id" class="form-control">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Meta Ad Account ID</label>
                    <input type="text" name="ad_account_id" class="form-control" placeholder="act_123456">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Webhook App Secret</label>
                    <input type="password" name="webhook_secret" class="form-control" autocomplete="new-password">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Webhook Verify Token</label>
                    <input type="text" name="verify_token" class="form-control">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Google Client ID</label>
                    <input type="text" name="client_id" class="form-control">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Google Client Secret</label>
                    <input type="password" name="client_secret" class="form-control" autocomplete="new-password">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Google Refresh Token</label>
                    <input type="password" name="refresh_token" class="form-control" autocomplete="new-password">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Google Developer Token</label>
                    <input type="password" name="developer_token" class="form-control" autocomplete="new-password">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Google Customer ID</label>
                    <input type="text" name="customer_id" class="form-control" placeholder="123-456-7890">
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Token Expires At</label>
                    <input type="date" name="token_expires_at" class="form-control">
                </div>
                <div class="col-12 mt-2">
                    <button type="submit" class="btn btn-primary w-100">Save Encrypted Credentials</button>
                </div>
            </form>
        </div>
    </div>

    <div class="col-lg-7">
        <div class="zippy-card bg-body p-4 mb-4">
            <h5 class="fw-bold mb-3">Configured API Connectors</h5>
            @forelse($integrations as $int)
                <div class="border rounded-3 p-3 mb-2 d-flex justify-content-between align-items-center gap-2">
                    <div>
                        <div class="fw-bold">{{ $int->display_name }} <span class="badge bg-secondary">{{ $int->provider }}</span></div>
                        <div class="small text-secondary">
                            Status: {!! $int->is_active ? '<span class="text-success fw-semibold">Verified Active</span>' : '<span class="text-warning fw-semibold">Unverified / Inactive</span>' !!}
                            @if($int->token_expires_at) · Expires {{ $int->token_expires_at->format('d M Y') }} @endif
                        </div>
                        @if($int->last_error)
                            <div class="small text-danger mt-1">Last Error: {{ $int->last_error }}</div>
                        @endif
                    </div>
                    <form method="POST" action="{{ route('integrations.test', $int) }}">
                        @csrf
                        <button type="submit" class="btn btn-sm btn-outline-primary">Test Live Connection</button>
                    </form>
                </div>
            @empty
                <div class="text-secondary small">No integrations configured yet.</div>
            @endforelse
        </div>

        <div class="zippy-card bg-body p-4">
            <h6 class="fw-bold mb-3">Recent Webhook Activity Logs</h6>
            <div class="table-responsive">
                <table class="table table-sm align-middle mb-0">
                    <thead><tr><th>Time</th><th>Provider</th><th>Event</th><th>Sig</th><th>Status</th></tr></thead>
                    <tbody>
                        @forelse($webhookLogs as $wlog)
                            <tr>
                                <td class="small text-secondary">{{ $wlog->received_at?->format('d M H:i:s') }}</td>
                                <td class="small">{{ $wlog->provider }}</td>
                                <td class="small">{{ $wlog->event_type }}</td>
                                <td>{!! $wlog->signature_valid ? '<span class="badge bg-success">Valid</span>' : '<span class="badge bg-danger">Invalid</span>' !!}</td>
                                <td class="small">{{ $wlog->processing_status }}</td>
                            </tr>
                        @empty
                            <tr><td colspan="5" class="text-center text-secondary py-3">No webhook requests logged yet.</td></tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</div>
@endsection
