@extends('layouts.app')
@section('title', 'Login — Zippy Enterprises Private Limited')

@section('content')
<div class="container py-5">
    <div class="row justify-content-center align-items-center min-vh-75">
        <div class="col-md-6 col-lg-5">
            <div class="zippy-card bg-body p-4 p-md-5">
                <div class="text-center mb-4">
                    <img src="{{ asset('images/zippy-icon.svg') }}" width="56" height="56" alt="Zippy" class="mb-3">
                    <h4 class="fw-bold mb-1">ZIPPY ENTERPRISES PRIVATE LIMITED</h4>
                    <p class="text-secondary small mb-0">AI Business Automation & Sales Management System</p>
                </div>

                <form method="POST" action="{{ route('login.submit') }}">
                    @csrf
                    <div class="mb-3">
                        <label class="form-label fw-semibold">Employee Email</label>
                        <input type="email" name="email" value="{{ old('email') }}" class="form-control form-control-lg" placeholder="name@zippyenterprises.in" required autofocus>
                    </div>
                    <div class="mb-3">
                        <label class="form-label fw-semibold">Password</label>
                        <input type="password" name="password" class="form-control form-control-lg" required>
                    </div>
                    <div class="form-check mb-4">
                        <input class="form-check-input" type="checkbox" name="remember" id="rememberMe">
                        <label class="form-check-label small" for="rememberMe">Keep me signed in</label>
                    </div>
                    <button type="submit" class="btn btn-primary btn-lg w-100 fw-semibold">
                        <i class="bi bi-shield-lock me-1"></i> Sign In to Company App
                    </button>
                </form>

                @if(app()->environment('local'))
                    <div class="mt-4 pt-3 border-top">
                        <div class="small text-secondary fw-semibold mb-2">Seeded Staff Accounts (Password: <code>Zippy@2026!</code>):</div>
                        <div class="row g-1 small text-secondary">
                            <div class="col-6"><code>ceo@zippyenterprises.in</code></div>
                            <div class="col-6"><code>marketing@zippyenterprises.in</code></div>
                            <div class="col-6"><code>telecaller@zippyenterprises.in</code></div>
                            <div class="col-6"><code>sales.exec@zippyenterprises.in</code></div>
                            <div class="col-6"><code>developer@zippyenterprises.in</code></div>
                            <div class="col-6"><code>finance@zippyenterprises.in</code></div>
                        </div>
                    </div>
                @endif
            </div>
        </div>
    </div>
</div>
@endsection
