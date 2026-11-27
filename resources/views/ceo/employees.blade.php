@extends('layouts.app')
@section('title', 'Employees & Roles Management')
@section('page_title', 'CEO Admin — Employees & Role Permissions')

@section('content')
<div class="row g-4">
    <div class="col-lg-4">
        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">Add Employee Account</h5>
            <form method="POST" action="{{ route('ceo.employees.store') }}" class="row g-2">
                @csrf
                <div class="col-12"><input type="text" name="name" class="form-control" placeholder="Full Name *" required></div>
                <div class="col-12"><input type="email" name="email" class="form-control" placeholder="Work Email *" required></div>
                <div class="col-12"><input type="text" name="phone" class="form-control" placeholder="Phone (+91...)"></div>
                <div class="col-12"><input type="password" name="password" class="form-control" placeholder="Initial Password (min 8 chars) *" required></div>
                <div class="col-12">
                    <select name="role_slug" class="form-select" required>
                        @foreach($roles as $role)
                            <option value="{{ $role->slug }}">{{ $role->name }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="col-6"><input type="text" name="department" class="form-control" placeholder="Department *" required></div>
                <div class="col-6"><input type="text" name="designation" class="form-control" placeholder="Designation *" required></div>
                <div class="col-12">
                    <select name="primary_division_id" class="form-select">
                        <option value="">All Divisions</option>
                        @foreach($divisions as $div)
                            <option value="{{ $div->id }}">{{ $div->name }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="col-6 form-check ms-2">
                    <input class="form-check-input" type="checkbox" name="is_available_for_calls" value="1" id="availCall">
                    <label class="form-check-label small" for="availCall">Telecaller Queue</label>
                </div>
                <div class="col-5 form-check">
                    <input class="form-check-input" type="checkbox" name="is_available_for_dev" value="1" id="availDev">
                    <label class="form-check-label small" for="availDev">Dev Queue</label>
                </div>
                <div class="col-12 mt-2"><button type="submit" class="btn btn-primary w-100">Create Employee</button></div>
            </form>
        </div>
    </div>

    <div class="col-lg-8">
        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">Company Staff Directory</h5>
            <div class="table-responsive">
                <table class="table table-hover align-middle mb-0">
                    <thead>
                        <tr>
                            <th>Code</th>
                            <th>Employee</th>
                            <th>Role</th>
                            <th>Department</th>
                            <th>Status</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        @foreach($users as $empUser)
                            <tr>
                                <td><code>{{ $empUser->employee?->employee_code ?? '-' }}</code></td>
                                <td>
                                    <div class="fw-semibold">{{ $empUser->name }}</div>
                                    <div class="small text-secondary">{{ $empUser->email }}</div>
                                </td>
                                <td><span class="badge bg-primary-subtle text-primary">{{ $empUser->primaryRole()?->name }}</span></td>
                                <td class="small">{{ $empUser->employee?->department }} · {{ $empUser->employee?->designation }}</td>
                                <td>
                                    <span class="badge {{ $empUser->is_active ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger' }}">
                                        {{ $empUser->is_active ? 'Active' : 'Disabled' }}
                                    </span>
                                </td>
                                <td class="text-end">
                                    @if($empUser->id !== auth()->id())
                                        <form method="POST" action="{{ route('ceo.employees.toggle', $empUser) }}">
                                            @csrf
                                            <button class="btn btn-sm btn-outline-secondary">{{ $empUser->is_active ? 'Disable' : 'Activate' }}</button>
                                        </form>
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </div>
    </div>
</div>
@endsection
