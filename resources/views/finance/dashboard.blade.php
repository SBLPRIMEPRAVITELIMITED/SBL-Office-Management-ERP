@extends('layouts.app')
@section('title', 'Finance & Revenue Dashboard')
@section('page_title', 'Finance & Payments Ledger')

@section('content')
<div class="row g-3 mb-4">
    <div class="col-md-3"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Confirmed Revenue</div><div class="fs-4 fw-bold text-success">₹{{ number_format($totals['confirmed_revenue'], 2) }}</div></div></div>
    <div class="col-md-3"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Received Payments</div><div class="fs-4 fw-bold text-primary">₹{{ number_format($totals['received_payments'], 2) }}</div></div></div>
    <div class="col-md-3"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Pending Receivables</div><div class="fs-4 fw-bold text-warning">₹{{ number_format($totals['pending_receivables'], 2) }}</div></div></div>
    <div class="col-md-3"><div class="zippy-card bg-body p-3"><div class="small text-secondary">Marketing Ad Spend</div><div class="fs-4 fw-bold text-danger">₹{{ number_format($totals['marketing_spend'], 2) }}</div></div></div>
</div>

<div class="row g-4">
    <div class="col-lg-4">
        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">Record Project Payment</h5>
            <form method="POST" action="{{ route('finance.payments.store') }}" class="row g-2">
                @csrf
                <div class="col-12">
                    <label class="form-label small fw-semibold">Project *</label>
                    <select name="project_id" class="form-select" required>
                        @foreach($projects as $proj)
                            <option value="{{ $proj->id }}">{{ $proj->project_code }} — {{ $proj->project_name }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="col-6">
                    <label class="form-label small fw-semibold">Type</label>
                    <select name="payment_type" class="form-select">
                        <option value="advance">Advance</option>
                        <option value="milestone">Milestone</option>
                        <option value="final">Final</option>
                    </select>
                </div>
                <div class="col-6">
                    <label class="form-label small fw-semibold">Amount (INR) *</label>
                    <input type="number" step="0.01" name="amount" class="form-control" required>
                </div>
                <div class="col-6">
                    <label class="form-label small fw-semibold">Method *</label>
                    <input type="text" name="payment_method" value="UPI / NEFT" class="form-control" required>
                </div>
                <div class="col-6">
                    <label class="form-label small fw-semibold">Reference #</label>
                    <input type="text" name="reference_number" class="form-control">
                </div>
                <div class="col-12 mt-2"><button type="submit" class="btn btn-success w-100">Record Payment</button></div>
            </form>
        </div>
    </div>

    <div class="col-lg-8">
        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">Recent Payment Transactions</h5>
            <div class="table-responsive">
                <table class="table table-hover align-middle mb-0">
                    <thead>
                        <tr><th>Date</th><th>Project</th><th>Type</th><th>Amount</th><th>Method / Ref</th></tr>
                    </thead>
                    <tbody>
                        @forelse($payments as $pay)
                            <tr>
                                <td class="small text-secondary">{{ $pay->paid_at?->format('d M Y') }}</td>
                                <td>{{ $pay->project?->project_code }}</td>
                                <td><span class="badge bg-info-subtle text-info">{{ strtoupper($pay->payment_type) }}</span></td>
                                <td class="fw-bold text-success">₹{{ number_format((float)$pay->amount, 2) }}</td>
                                <td class="small">{{ $pay->payment_method }} · {{ $pay->reference_number ?? '-' }}</td>
                            </tr>
                        @empty
                            <tr><td colspan="5" class="text-center text-secondary py-3">No payments recorded yet.</td></tr>
                        @endforelse
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</div>
@endsection
