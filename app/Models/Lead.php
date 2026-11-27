<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Lead extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'lead_code',
        'customer_name',
        'phone_raw',
        'phone_e164',
        'email',
        'preferred_language',
        'business_division_id',
        'business_model_id',
        'service_id',
        'lead_source_id',
        'campaign_id',
        'external_lead_id',
        'gclid',
        'requirements_summary',
        'expected_budget_range',
        'expected_budget_amount',
        'preferred_contact_time',
        'qualification_status',
        'lead_status',
        'developer_discussion_required',
        'assigned_telecaller_id',
        'assigned_sales_exec_id',
        'assigned_developer_id',
        'consent_status',
        'enquired_at',
        'qualified_at',
    ];

    protected function casts(): array
    {
        return [
            'expected_budget_amount' => 'decimal:2',
            'developer_discussion_required' => 'boolean',
            'enquired_at' => 'datetime',
            'qualified_at' => 'datetime',
        ];
    }

    public function division(): BelongsTo
    {
        return $this->belongsTo(BusinessDivision::class, 'business_division_id');
    }

    public function businessModel(): BelongsTo
    {
        return $this->belongsTo(BusinessModel::class);
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }

    public function source(): BelongsTo
    {
        return $this->belongsTo(LeadSource::class, 'lead_source_id');
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }

    public function telecaller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_telecaller_id');
    }

    public function salesExecutive(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_sales_exec_id');
    }

    public function developer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_developer_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(LeadAssignment::class)->latest('assigned_at');
    }

    public function activities(): HasMany
    {
        return $this->hasMany(LeadActivity::class)->latest('occurred_at');
    }

    public function consents(): HasMany
    {
        return $this->hasMany(CustomerConsent::class)->latest('recorded_at');
    }

    public function whatsappConversations(): HasMany
    {
        return $this->hasMany(WhatsappConversation::class);
    }

    public function whatsappMessages(): HasMany
    {
        return $this->hasMany(WhatsappMessage::class)->orderBy('sent_at');
    }

    public function callingTasks(): HasMany
    {
        return $this->hasMany(CallingTask::class)->latest('qualified_at');
    }

    public function activeCallingTask(): HasOne
    {
        return $this->hasOne(CallingTask::class)->latestOfMany();
    }

    public function callLogs(): HasMany
    {
        return $this->hasMany(CallLog::class)->latest('created_at');
    }

    public function developerAssignment(): HasOne
    {
        return $this->hasOne(DeveloperAssignment::class)->latestOfMany();
    }

    public function quotations(): HasMany
    {
        return $this->hasMany(Quotation::class)->latest('created_at');
    }

    public function project(): HasOne
    {
        return $this->hasOne(Project::class);
    }
}
