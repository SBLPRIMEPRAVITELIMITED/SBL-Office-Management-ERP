@extends('layouts.app')
@section('title', 'Confirmed Projects & Handover')
@section('page_title', 'FINAL — Confirmed Projects & Delivery Handover')

@section('content')
<div class="zippy-card bg-body p-4">
    <h5 class="fw-bold mb-3">Confirmed Projects (Project Won Records)</h5>
    <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
            <thead>
                <tr>
                    <th>Project Code</th>
                    <th>Project & Customer</th>
                    <th>Division</th>
                    <th>Sales Exec / Dev</th>
                    <th>Confirmed Value</th>
                    <th>Advance Status</th>
                    <th>Handover Status</th>
                    <th>Confirmed At</th>
                </tr>
            </thead>
            <tbody>
                @forelse($projects as $project)
                    <tr>
                        <td class="fw-bold">{{ $project->project_code }}</td>
                        <td>
                            <div class="fw-semibold">{{ $project->project_name }}</div>
                            <div class="small text-secondary">{{ $project->lead?->customer_name }} ({{ $project->lead?->phone_e164 }})</div>
                        </td>
                        <td>{{ $project->division?->name }}</td>
                        <td class="small">Sales: {{ $project->salesExecutive?->name }}<br>Dev: {{ $project->developer?->name ?? '-' }}</td>
                        <td class="fw-bold text-success">₹{{ number_format((float)$project->confirmed_amount, 2) }}</td>
                        <td><span class="badge bg-info-subtle text-info">{{ strtoupper($project->advance_payment_status) }}</span></td>
                        <td><span class="badge bg-success-subtle text-success">{{ strtoupper(str_replace('_', ' ', $project->handover_status)) }}</span></td>
                        <td class="small text-secondary">{{ $project->confirmed_at?->format('d M Y') }}</td>
                    </tr>
                @empty
                    <tr><td colspan="8" class="text-center text-secondary py-4">No confirmed projects yet.</td></tr>
                @endforelse
            </tbody>
        </table>
    </div>
    {{ $projects->links() }}
</div>
@endsection
