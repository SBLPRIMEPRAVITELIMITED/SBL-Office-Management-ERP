@extends('layouts.app')
@section('title', 'Company App Home — Zippy Enterprises Private Limited')
@section('page_title', 'Zippy Enterprises — Company App Home')
@section('hide_sidebar', '1')

@section('content')
<div class="container py-4">
    <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3">
        <div>
            <span class="badge bg-primary-subtle text-primary mb-2">ZIPPY ENTERPRISES PRIVATE LIMITED</span>
            <h2 class="fw-bold mb-1">Welcome, {{ $user->name }}</h2>
            <p class="text-secondary mb-0">Role: <strong>{{ $user->primaryRole()?->name ?? 'Employee' }}</strong> · Select an application module below.</p>
        </div>
        <div class="d-flex gap-2">
            <a href="{{ route('leads.automation') }}" class="btn btn-primary">
                <i class="bi bi-box-arrow-in-right me-1"></i> Open Leads & Sales Management
            </a>
        </div>
    </div>

    {{-- Main Company App Module Boxes --}}
    <div class="row g-4">
        {{-- PRIMARY REQUESTED MODULE BOX: Leads and Sales Management --}}
        <div class="col-lg-6">
            <a href="{{ route('leads.automation') }}" class="text-decoration-none text-body">
                <div class="zippy-module-box bg-body p-4 h-100 position-relative border-primary border-2">
                    <div class="d-flex justify-content-between align-items-start mb-3">
                        <div class="rounded-4 bg-primary text-white d-flex align-items-center justify-content-center" style="width: 56px; height: 56px;">
                            <i class="bi bi-diagram-3-fill fs-3"></i>
                        </div>
                        <span class="badge bg-success-subtle text-success fs-6">Active Automation Suite</span>
                    </div>
                    <h4 class="fw-bold mb-2">Leads & Sales Management</h4>
                    <p class="text-secondary mb-3">
                        Complete 7-step AI automation: Meta/Google Ads &rarr; Enquiry Capture &rarr; WhatsApp AI Bot &rarr;
                        10-Minute Sales Calling &rarr; Sales Executive &rarr; Developer Dashboard &rarr; Project Handover.
                    </p>
                    <div class="row g-2 text-center mb-3">
                        <div class="col-3">
                            <div class="p-2 rounded-3 bg-body-tertiary">
                                <div class="fw-bold fs-5">{{ $summary['today_leads'] }}</div>
                                <div class="text-secondary" style="font-size: .72rem;">Today Leads</div>
                            </div>
                        </div>
                        <div class="col-3">
                            <div class="p-2 rounded-3 bg-body-tertiary">
                                <div class="fw-bold fs-5 text-warning">{{ $summary['calls_due_10m'] }}</div>
                                <div class="text-secondary" style="font-size: .72rem;">10m Calls</div>
                            </div>
                        </div>
                        <div class="col-3">
                            <div class="p-2 rounded-3 bg-body-tertiary">
                                <div class="fw-bold fs-5 text-info">{{ $summary['dev_discussions'] }}</div>
                                <div class="text-secondary" style="font-size: .72rem;">Dev Queue</div>
                            </div>
                        </div>
                        <div class="col-3">
                            <div class="p-2 rounded-3 bg-body-tertiary">
                                <div class="fw-bold fs-5 text-success">{{ $summary['active_projects'] }}</div>
                                <div class="text-secondary" style="font-size: .72rem;">Projects Won</div>
                            </div>
                        </div>
                    </div>
                    <div class="d-flex justify-content-between align-items-center pt-2 border-top">
                        <span class="text-primary fw-semibold">Enter Leads & Sales Management <i class="bi bi-arrow-right"></i></span>
                        @if($summary['overdue_calls'] > 0)
                            <span class="badge bg-danger sla-pulse">{{ $summary['overdue_calls'] }} Overdue SLA</span>
                        @endif
                    </div>
                </div>
            </a>
        </div>

        {{-- Role Workspace Direct Box --}}
        <div class="col-lg-6">
            <a href="{{ route($roleDashboardRoute) }}" class="text-decoration-none text-body">
                <div class="zippy-module-box bg-body p-4 h-100">
                    <div class="d-flex justify-content-between align-items-start mb-3">
                        <div class="rounded-4 bg-indigo text-white d-flex align-items-center justify-content-center" style="width: 56px; height: 56px; background:#4f46e5;">
                            <i class="bi bi-person-workspace fs-3"></i>
                        </div>
                        <span class="badge bg-secondary-subtle text-secondary">{{ $user->primaryRole()?->name }}</span>
                    </div>
                    <h4 class="fw-bold mb-2">My Department Workspace</h4>
                    <p class="text-secondary mb-4">
                        Jump straight to your assigned role dashboard, pending queue, and live action items.
                    </p>
                    <div class="d-flex justify-content-between align-items-center pt-3 border-top">
                        <span class="fw-semibold text-primary">Open My Dashboard <i class="bi bi-arrow-right"></i></span>
                    </div>
                </div>
            </a>
        </div>

        @foreach($extraModules as $module)
            <div class="col-md-4">
                <a href="{{ route($module['route']) }}" class="text-decoration-none text-body">
                    <div class="zippy-module-box bg-body p-4 h-100">
                        <div class="d-flex align-items-center gap-3 mb-2">
                            <i class="bi {{ $module['icon'] }} fs-3 text-primary"></i>
                            <h5 class="fw-bold mb-0">{{ $module['title'] }}</h5>
                        </div>
                        <p class="text-secondary small mb-2">{{ $module['description'] }}</p>
                        <span class="badge {{ $module['badge_class'] ?? 'bg-primary-subtle text-primary' }}">{{ $module['badge'] }}</span>
                    </div>
                </a>
            </div>
        @endforeach
    </div>
</div>
@endsection
