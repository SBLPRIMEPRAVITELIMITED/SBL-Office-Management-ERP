<!DOCTYPE html>
<html lang="en" data-bs-theme="{{ auth()->user()?->preferred_theme ?? 'light' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="theme-color" content="#0d6efd">
    <link rel="manifest" href="{{ asset('manifest.webmanifest') }}">
    <link rel="icon" type="image/svg+xml" href="{{ asset('images/zippy-icon.svg') }}">
    <title>@yield('title', 'Zippy Enterprises — Automation System')</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
    <style>
        :root {
            --zippy-primary: #0d6efd;
            --zippy-indigo: #4f46e5;
        }
        body { font-family: 'Inter', system-ui, -apple-system, sans-serif; }
        .zippy-sidebar {
            width: 268px;
            min-height: 100vh;
            border-right: 1px solid var(--bs-border-color);
        }
        .zippy-nav-link {
            border-radius: .6rem;
            padding: .55rem .85rem;
            color: var(--bs-body-color);
            font-weight: 500;
            font-size: .92rem;
            display: flex;
            align-items: center;
            gap: .65rem;
            text-decoration: none;
            transition: all .15s ease;
        }
        .zippy-nav-link:hover, .zippy-nav-link.active {
            background: rgba(13, 110, 253, 0.12);
            color: var(--zippy-primary);
        }
        .zippy-card {
            border: 1px solid var(--bs-border-color);
            border-radius: 1rem;
            box-shadow: 0 2px 10px rgba(15, 23, 42, .04);
        }
        .zippy-module-box {
            border: 1px solid var(--bs-border-color);
            border-radius: 1.25rem;
            transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
        }
        .zippy-module-box:hover {
            transform: translateY(-4px);
            border-color: var(--zippy-primary);
            box-shadow: 0 14px 30px rgba(13, 110, 253, .14);
        }
        .sla-pulse {
            animation: pulseBadge 1.5s infinite;
        }
        @keyframes pulseBadge {
            0%, 100% { opacity: 1; }
            50% { opacity: .65; }
        }
    </style>
    @stack('styles')
</head>
<body class="bg-body-tertiary">
@php
    $user = auth()->user();
    $hideSidebar = trim($__env->yieldContent('hide_sidebar')) === '1';
    $unreadNotifications = $user ? $user->unreadNotifications()->latest()->limit(8)->get() : collect();
@endphp

<div class="d-flex min-vh-100">
    @if($user && !$hideSidebar)
        <aside class="zippy-sidebar bg-body p-3 d-none d-lg-flex flex-column justify-content-between">
            <div>
                <a href="{{ route('home') }}" class="d-flex align-items-center gap-2 text-decoration-none mb-4 px-2">
                    <img src="{{ asset('images/zippy-icon.svg') }}" width="36" height="36" alt="Zippy">
                    <div>
                        <div class="fw-bold text-body lh-1">ZIPPY</div>
                        <small class="text-secondary" style="font-size: .7rem;">ENTERPRISES PVT LTD</small>
                    </div>
                </a>

                <div class="text-uppercase text-secondary fw-semibold px-2 mb-2" style="font-size: .72rem;">Company App</div>
                <nav class="d-flex flex-column gap-1 mb-3">
                    <a href="{{ route('home') }}" class="zippy-nav-link {{ request()->routeIs('home') ? 'active' : '' }}">
                        <i class="bi bi-grid-1x2-fill"></i> Company Home
                    </a>
                    <a href="{{ route('leads.automation') }}" class="zippy-nav-link {{ request()->routeIs('leads.automation') ? 'active' : '' }}">
                        <i class="bi bi-diagram-3-fill"></i> Leads & Sales Hub
                    </a>
                    <a href="{{ route('leads.index') }}" class="zippy-nav-link {{ request()->routeIs('leads.index', 'leads.show') ? 'active' : '' }}">
                        <i class="bi bi-people-fill"></i> Centralized CRM
                    </a>
                </nav>

                <div class="text-uppercase text-secondary fw-semibold px-2 mb-2" style="font-size: .72rem;">Department Dashboards</div>
                <nav class="d-flex flex-column gap-1 mb-3">
                    @if($user->hasAnyRole(['ceo', 'digital_marketing_manager', 'digital_marketing_employee']))
                        <a href="{{ route('marketing.dashboard') }}" class="zippy-nav-link {{ request()->routeIs('marketing.*') ? 'active' : '' }}">
                            <i class="bi bi-megaphone-fill"></i> Digital Marketing
                        </a>
                    @endif
                    @if($user->hasAnyRole(['ceo', 'sales_manager', 'sales_telecaller']))
                        <a href="{{ route('telecaller.dashboard') }}" class="zippy-nav-link {{ request()->routeIs('telecaller.*') ? 'active' : '' }}">
                            <i class="bi bi-telephone-outbound-fill"></i> 10-Min Telecaller
                        </a>
                    @endif
                    @if($user->hasAnyRole(['ceo', 'sales_manager', 'sales_executive']))
                        <a href="{{ route('sales.dashboard') }}" class="zippy-nav-link {{ request()->routeIs('sales.dashboard', 'sales.lead') ? 'active' : '' }}">
                            <i class="bi bi-briefcase-fill"></i> Sales Executive
                        </a>
                        <a href="{{ route('sales.projects') }}" class="zippy-nav-link {{ request()->routeIs('sales.projects') ? 'active' : '' }}">
                            <i class="bi bi-kanban-fill"></i> Won Projects
                        </a>
                    @endif
                    @if($user->hasAnyRole(['ceo', 'sales_manager', 'developer']))
                        <a href="{{ route('developer.dashboard') }}" class="zippy-nav-link {{ request()->routeIs('developer.*') ? 'active' : '' }}">
                            <i class="bi bi-code-slash"></i> Developer Desk
                        </a>
                    @endif
                    @if($user->hasAnyRole(['ceo', 'finance_employee']))
                        <a href="{{ route('finance.dashboard') }}" class="zippy-nav-link {{ request()->routeIs('finance.*') ? 'active' : '' }}">
                            <i class="bi bi-currency-rupee"></i> Finance & Payments
                        </a>
                    @endif
                </nav>

                @if($user->hasAnyRole(['ceo', 'digital_marketing_manager']))
                    <div class="text-uppercase text-secondary fw-semibold px-2 mb-2" style="font-size: .72rem;">Administration</div>
                    <nav class="d-flex flex-column gap-1">
                        @if($user->isCeo())
                            <a href="{{ route('ceo.dashboard') }}" class="zippy-nav-link {{ request()->routeIs('ceo.dashboard') ? 'active' : '' }}">
                                <i class="bi bi-speedometer2"></i> CEO Command Center
                            </a>
                            <a href="{{ route('ceo.divisions') }}" class="zippy-nav-link {{ request()->routeIs('ceo.divisions') ? 'active' : '' }}">
                                <i class="bi bi-building-gear"></i> Business Divisions
                            </a>
                            <a href="{{ route('ceo.employees') }}" class="zippy-nav-link {{ request()->routeIs('ceo.employees') ? 'active' : '' }}">
                                <i class="bi bi-person-badge-fill"></i> Employees & Roles
                            </a>
                            <a href="{{ route('ceo.audit') }}" class="zippy-nav-link {{ request()->routeIs('ceo.audit') ? 'active' : '' }}">
                                <i class="bi bi-shield-check"></i> Audit Logs
                            </a>
                        @endif
                        <a href="{{ route('integrations.index') }}" class="zippy-nav-link {{ request()->routeIs('integrations.*') ? 'active' : '' }}">
                            <i class="bi bi-plug-fill"></i> API Integrations
                        </a>
                    </nav>
                @endif
            </div>

            <div class="border-top pt-3 mt-3 px-2">
                <div class="small fw-semibold">{{ $user->name }}</div>
                <div class="text-secondary" style="font-size: .78rem;">{{ $user->primaryRole()?->name ?? 'Employee' }}</div>
            </div>
        </aside>
    @endif

    <div class="flex-grow-1 d-flex flex-column min-w-0">
        @if($user)
            <header class="bg-body border-bottom px-3 px-lg-4 py-2 d-flex align-items-center justify-content-between sticky-top">
                <div class="d-flex align-items-center gap-2">
                    <a href="{{ route('home') }}" class="d-flex align-items-center gap-2 text-decoration-none d-lg-none">
                        <img src="{{ asset('images/zippy-icon.svg') }}" width="28" height="28" alt="Zippy">
                    </a>
                    <span class="fw-semibold text-body">@yield('page_title', 'ZIPPY ENTERPRISES PRIVATE LIMITED')</span>
                </div>
                <div class="d-flex align-items-center gap-2">
                    <a href="{{ route('home') }}" class="btn btn-sm btn-outline-secondary" title="Company App Home">
                        <i class="bi bi-grid-1x2"></i> <span class="d-none d-sm-inline">Company Home</span>
                    </a>

                    <form method="POST" action="{{ route('theme.toggle') }}">
                        @csrf
                        <button type="submit" class="btn btn-sm btn-outline-secondary" title="Toggle Light/Dark Mode">
                            <i class="bi {{ $user->preferred_theme === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill' }}"></i>
                        </button>
                    </form>

                    <div class="dropdown">
                        <button class="btn btn-sm btn-outline-secondary position-relative" data-bs-toggle="dropdown">
                            <i class="bi bi-bell-fill"></i>
                            @if($unreadNotifications->count() > 0)
                                <span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">
                                    {{ $unreadNotifications->count() }}
                                </span>
                            @endif
                        </button>
                        <div class="dropdown-menu dropdown-menu-end p-2 shadow" style="width: 340px; max-height: 400px; overflow-y: auto;">
                            <div class="fw-semibold px-2 py-1 border-bottom mb-1">Notifications</div>
                            @forelse($unreadNotifications as $notif)
                                <div class="p-2 border-bottom small">
                                    <div class="fw-semibold">{{ $notif->data['title'] ?? 'Alert' }}</div>
                                    <div class="text-secondary mb-1">{{ $notif->data['message'] ?? '' }}</div>
                                    <div class="d-flex justify-content-between align-items-center">
                                        @if(!empty($notif->data['action_url']))
                                            <a href="{{ $notif->data['action_url'] }}" class="text-primary text-decoration-none">Open</a>
                                        @endif
                                        <form method="POST" action="{{ route('notifications.read', $notif->id) }}">
                                            @csrf
                                            <button class="btn btn-link btn-sm p-0 text-secondary">Mark read</button>
                                        </form>
                                    </div>
                                </div>
                            @empty
                                <div class="text-center text-secondary small py-3">No unread alerts.</div>
                            @endforelse
                        </div>
                    </div>

                    <form method="POST" action="{{ route('logout') }}">
                        @csrf
                        <button type="submit" class="btn btn-sm btn-outline-danger">
                            <i class="bi bi-box-arrow-right"></i> <span class="d-none d-sm-inline">Logout</span>
                        </button>
                    </form>
                </div>
            </header>
        @endif

        <main class="p-3 p-lg-4 flex-grow-1">
            @if(session('success'))
                <div class="alert alert-success alert-dismissible fade show" role="alert">
                    <i class="bi bi-check-circle-fill me-1"></i> {{ session('success') }}
                    <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
                </div>
            @endif
            @if(session('error'))
                <div class="alert alert-danger alert-dismissible fade show" role="alert">
                    <i class="bi bi-exclamation-triangle-fill me-1"></i> {{ session('error') }}
                    <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
                </div>
            @endif
            @if($errors->any())
                <div class="alert alert-danger">
                    <ul class="mb-0 ps-3">
                        @foreach($errors->all() as $error)
                            <li>{{ $error }}</li>
                        @endforeach
                    </ul>
                </div>
            @endif

            @yield('content')
        </main>
    </div>
</div>

<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
<script>
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
</script>
@stack('scripts')
</body>
</html>
