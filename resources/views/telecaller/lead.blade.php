@extends('layouts.app')
@section('title', 'Call Customer — '.$lead->lead_code)
@section('page_title', 'Telecaller Call Workspace: '.$lead->lead_code)

@section('content')
<div class="row g-4">
    <div class="col-lg-5">
        <div class="zippy-card bg-body p-4 mb-4">
            <div class="d-flex justify-content-between align-items-start mb-3">
                <div>
                    <h4 class="fw-bold mb-1">{{ $lead->customer_name }}</h4>
                    <div class="text-primary fw-semibold fs-5">{{ $lead->phone_e164 }}</div>
                </div>
                <a href="{{ $clickToCallUri }}" class="btn btn-success">
                    <i class="bi bi-telephone-fill me-1"></i> Click-to-Call
                </a>
            </div>

            @if($activeTask && !$activeTask->call_started_at)
                <form method="POST" action="{{ route('telecaller.tasks.start', $activeTask) }}" class="mb-3">
                    @csrf
                    <button type="submit" class="btn btn-warning w-100 fw-semibold">
                        <i class="bi bi-play-circle-fill me-1"></i> Start Call Timer (Due: {{ $activeTask->due_at->format('h:i A') }})
                    </button>
                </form>
            @elseif($activeTask)
                <div class="alert alert-info py-2 small mb-3">
                    Call timer started at {{ $activeTask->call_started_at?->format('h:i:s A') }} · SLA Deadline: {{ $activeTask->due_at->format('h:i A') }}
                </div>
            @endif

            <dl class="row small mb-0">
                <dt class="col-5 text-secondary">Business Model</dt>
                <dd class="col-7 fw-semibold">{{ $lead->division?->name ?? '-' }}</dd>

                <dt class="col-5 text-secondary">Selected Project</dt>
                <dd class="col-7 fw-semibold">{{ $lead->businessModel?->name ?? '-' }}</dd>

                <dt class="col-5 text-secondary">Expected Budget</dt>
                <dd class="col-7">{{ $lead->expected_budget_range ?? ($lead->expected_budget_amount ? '₹'.number_format((float)$lead->expected_budget_amount) : '-') }}</dd>

                <dt class="col-5 text-secondary">Campaign Source</dt>
                <dd class="col-7">{{ $lead->source?->name }} ({{ $lead->campaign?->name ?? 'Direct' }})</dd>

                <dt class="col-5 text-secondary">Enquiry Time</dt>
                <dd class="col-7">{{ $lead->enquired_at?->format('d M Y h:i A') }}</dd>

                <dt class="col-5 text-secondary">Requirements</dt>
                <dd class="col-7">{{ $lead->requirements_summary ?? 'Ask customer on call' }}</dd>
            </dl>
        </div>

        <div class="zippy-card bg-body p-4">
            <h6 class="fw-bold mb-3"><i class="bi bi-whatsapp text-success me-1"></i> WhatsApp Conversation</h6>
            @forelse($lead->whatsappMessages as $msg)
                <div class="p-2 rounded-3 mb-2 small {{ $msg->direction === 'inbound' ? 'bg-body-tertiary' : 'bg-primary-subtle' }}">
                    <div class="fw-semibold">{{ $msg->direction === 'inbound' ? $lead->customer_name : 'Zippy Bot' }}</div>
                    <div style="white-space: pre-line;">{{ $msg->body_text }}</div>
                </div>
            @empty
                <div class="text-secondary small">No WhatsApp messages recorded.</div>
            @endforelse
        </div>
    </div>

    <div class="col-lg-7">
        <div class="zippy-card bg-body p-4">
            <h5 class="fw-bold mb-3">Call Outcome & Qualification Form</h5>
            @if($activeTask)
                <form method="POST" action="{{ route('telecaller.tasks.complete', $activeTask) }}" enctype="multipart/form-data">
                    @csrf
                    <div class="row g-3">
                        <div class="col-md-6">
                            <label class="form-label fw-semibold">Call Outcome *</label>
                            <select name="outcome" class="form-select" required>
                                <option value="interested">1. Interested</option>
                                <option value="highly_interested">2. Highly Interested</option>
                                <option value="need_more_info">3. Need More Information</option>
                                <option value="callback_required">4. Callback Required</option>
                                <option value="not_interested">5. Not Interested</option>
                                <option value="no_answer">6. No Answer</option>
                                <option value="invalid_number">7. Invalid Number</option>
                                <option value="do_not_contact">8. Do Not Contact</option>
                            </select>
                        </div>
                        <div class="col-md-6">
                            <label class="form-label fw-semibold">Customer Expected Budget (INR)</label>
                            <input type="number" step="0.01" name="expected_budget" value="{{ $lead->expected_budget_amount }}" class="form-control">
                        </div>
                        <div class="col-md-6">
                            <label class="form-label fw-semibold">Interested in Selected Project?</label>
                            <select name="is_project_interested" class="form-select">
                                <option value="1">Yes</option>
                                <option value="0">No</option>
                            </select>
                        </div>
                        <div class="col-md-6">
                            <label class="form-label fw-semibold">Proposed Price Acceptable?</label>
                            <select name="is_price_acceptable" class="form-select">
                                <option value="1">Yes</option>
                                <option value="0">Needs Negotiation / Custom Quote</option>
                            </select>
                        </div>

                        <div class="col-12">
                            <div class="p-3 rounded-3 border border-warning bg-warning-subtle">
                                <label class="form-label fw-bold text-dark mb-1">
                                    Does the customer want to discuss with our Developer? *
                                </label>
                                <select name="developer_discussion_required" class="form-select fw-semibold" required>
                                    <option value="0">NO — Handle directly via Sales Executive</option>
                                    <option value="1" @selected($lead->division?->requires_developer_option)>YES — Escalate to Developer Dashboard Now</option>
                                </select>
                            </div>
                        </div>

                        <div class="col-12">
                            <label class="form-label fw-semibold">Additional Requirements Mentioned</label>
                            <textarea name="additional_requirements" rows="3" class="form-control" placeholder="Note any extra modules, features, delivery expectations..."></textarea>
                        </div>
                        <div class="col-12">
                            <label class="form-label fw-semibold">Telecaller Notes</label>
                            <textarea name="notes" rows="2" class="form-control"></textarea>
                        </div>
                        <div class="col-md-6">
                            <label class="form-label">Callback Time (if Callback Required)</label>
                            <input type="datetime-local" name="callback_at" class="form-control">
                        </div>
                        <div class="col-md-6">
                            <label class="form-label">Manual Call Recording (Optional MP3/WAV/M4A)</label>
                            <input type="file" name="recording_file" class="form-control">
                        </div>
                        <div class="col-12">
                            <button type="submit" class="btn btn-primary btn-lg w-100 fw-semibold">
                                <i class="bi bi-check2-circle me-1"></i> Save Call Outcome & Trigger Workflow
                            </button>
                        </div>
                    </div>
                </form>
            @else
                <div class="alert alert-secondary">No calling task found for this lead.</div>
            @endif
        </div>
    </div>
</div>
@endsection
