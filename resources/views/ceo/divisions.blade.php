@extends('layouts.app')
@section('title', 'Business Divisions Configuration')
@section('page_title', 'CEO Admin — Configurable Business Divisions & Project Models')

@section('content')
<div class="row g-4">
    <div class="col-lg-4">
        <div class="zippy-card bg-body p-4 mb-4">
            <h5 class="fw-bold mb-3">Add New Business Division</h5>
            <form method="POST" action="{{ route('ceo.divisions.store') }}" class="row g-2">
                @csrf
                <div class="col-12">
                    <label class="form-label small fw-semibold">Division Name *</label>
                    <input type="text" name="name" class="form-control" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Code *</label>
                    <input type="text" name="code" class="form-control" placeholder="REAL_ESTATE" required>
                </div>
                <div class="col-md-6">
                    <label class="form-label small fw-semibold">Calling SLA (Min) *</label>
                    <input type="number" name="default_sla_minutes" value="10" class="form-control" required>
                </div>
                <div class="col-12">
                    <label class="form-label small fw-semibold">Budget Tiers (one per line)</label>
                    <textarea name="budget_ranges_text" rows="3" class="form-control" placeholder="₹25,000 - ₹50,000&#10;₹50,000 - ₹1,50,000"></textarea>
                </div>
                <div class="col-12">
                    <div class="form-check">
                        <input class="form-check-input" type="checkbox" name="requires_developer_option" value="1" id="reqDevCheck" checked>
                        <label class="form-check-label small" for="reqDevCheck">Enable Developer Discussion Workflow</label>
                    </div>
                </div>
                <div class="col-12">
                    <button type="submit" class="btn btn-primary w-100">Create Division</button>
                </div>
            </form>
        </div>

        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">Add Project Category / Model</h5>
            <form method="POST" action="{{ route('ceo.models.store') }}" class="row g-2">
                @csrf
                <div class="col-12">
                    <label class="form-label small fw-semibold">Parent Division *</label>
                    <select name="business_division_id" class="form-select" required>
                        @foreach($divisions as $div)
                            <option value="{{ $div->id }}">{{ $div->name }}</option>
                        @endforeach
                    </select>
                </div>
                <div class="col-12">
                    <label class="form-label small fw-semibold">Category / Product Name *</label>
                    <input type="text" name="name" class="form-control" required>
                </div>
                <div class="col-12">
                    <button type="submit" class="btn btn-dark w-100">Add Model / Product</button>
                </div>
            </form>
        </div>
    </div>

    <div class="col-lg-8">
        @foreach($divisions as $div)
            <div class="zippy-card bg-body p-4 mb-3">
                <div class="d-flex justify-content-between align-items-center mb-2">
                    <div>
                        <h5 class="fw-bold mb-0">{{ $div->name }} <code class="small">{{ $div->code }}</code></h5>
                        <div class="small text-secondary">SLA: {{ $div->default_sla_minutes }} min · Dev Option: {{ $div->requires_developer_option ? 'Enabled' : 'Optional' }}</div>
                    </div>
                    <form method="POST" action="{{ route('ceo.divisions.toggle', $div) }}">
                        @csrf
                        <button class="btn btn-sm {{ $div->is_active ? 'btn-outline-danger' : 'btn-outline-success' }}">
                            {{ $div->is_active ? 'Disable' : 'Enable' }}
                        </button>
                    </form>
                </div>
                <div class="d-flex flex-wrap gap-2 mt-2">
                    @foreach($div->models as $model)
                        <span class="badge bg-primary-subtle text-primary fs-6 fw-normal">{{ $model->name }}</span>
                    @endforeach
                </div>
            </div>
        @endforeach
    </div>
</div>
@endsection
