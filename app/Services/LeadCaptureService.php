<?php

namespace App\Services;

use App\Models\BusinessDivision;
use App\Models\Campaign;
use App\Models\CustomerConsent;
use App\Models\Lead;
use App\Models\LeadSource;
use Illuminate\Support\Facades\DB;

class LeadCaptureService
{
    public function __construct(private readonly AuditLogger $audit) {}

    public static function normalizePhone(string $rawPhone): string
    {
        $trimmed = trim($rawPhone);
        $hasPlus = str_starts_with($trimmed, '+');
        $digits = preg_replace('/\D+/', '', $trimmed) ?? '';

        if ($digits === '') {
            return $trimmed;
        }

        if ($hasPlus) {
            return '+'.$digits;
        }

        if (strlen($digits) === 10) {
            return '+91'.$digits;
        }

        if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
            return '+'.$digits;
        }

        return '+'.$digits;
    }

    /**
     * Capture or deduplicate a lead from WhatsApp, Meta Lead Ads, Google Ads, Websites, or Manual entry.
     *
     * @return array{lead: Lead, created: bool}
     */
    public function capture(array $data): array
    {
        return DB::transaction(function () use ($data) {
            $phoneE164 = self::normalizePhone($data['phone']);
            $sourceCode = $data['source_code'] ?? 'website_form';
            $source = LeadSource::where('code', $sourceCode)->firstOrFail();

            $divisionId = $data['business_division_id'] ?? null;
            if (! $divisionId && ! empty($data['division_code'])) {
                $divisionId = BusinessDivision::where('code', $data['division_code'])->value('id');
            }

            $campaign = null;
            if (! empty($data['campaign_id'])) {
                $campaign = Campaign::find($data['campaign_id']);
            } elseif (! empty($data['utm_campaign'])) {
                $campaign = Campaign::where('utm_campaign', $data['utm_campaign'])->first();
            } elseif (! empty($data['external_campaign_id'])) {
                $campaign = Campaign::where('external_campaign_id', $data['external_campaign_id'])->first();
            }

            // Duplicate check 1: Exact external lead ID from Meta/WhatsApp
            if (! empty($data['external_lead_id'])) {
                $existingByExternal = Lead::where('external_lead_id', $data['external_lead_id'])->first();
                if ($existingByExternal) {
                    $this->audit->logLeadActivity(
                        $existingByExternal,
                        'duplicate_enquiry_merged',
                        'Duplicate external enquiry matched',
                        "Matched existing lead via external ID {$data['external_lead_id']} from {$source->name}."
                    );

                    return ['lead' => $existingByExternal, 'created' => false];
                }
            }

            // Duplicate check 2: Open lead with same normalized phone & division (or unassigned division)
            $openStatuses = ['project_won', 'project_lost', 'not_interested', 'do_not_contact'];
            $existingLeadQuery = Lead::where('phone_e164', $phoneE164)
                ->whereNotIn('lead_status', $openStatuses);

            if ($divisionId) {
                $existingLeadQuery->where(function ($q) use ($divisionId) {
                    $q->where('business_division_id', $divisionId)
                        ->orWhereNull('business_division_id');
                });
            }

            $existingLead = $existingLeadQuery->latest('id')->first();
            if ($existingLead) {
                if (! $existingLead->business_division_id && $divisionId) {
                    $existingLead->business_division_id = $divisionId;
                }
                if (! $existingLead->campaign_id && $campaign) {
                    $existingLead->campaign_id = $campaign->id;
                }
                if (! empty($data['requirements_summary']) && empty($existingLead->requirements_summary)) {
                    $existingLead->requirements_summary = $data['requirements_summary'];
                }
                $existingLead->save();

                $this->audit->logLeadActivity(
                    $existingLead,
                    'repeat_enquiry',
                    'Repeat customer enquiry linked',
                    "New enquiry from {$source->name} merged into active lead {$existingLead->lead_code}.",
                    ['source' => $sourceCode, 'campaign_id' => $campaign?->id]
                );

                return ['lead' => $existingLead, 'created' => false];
            }

            $lead = Lead::create([
                'lead_code' => $this->generateLeadCode(),
                'customer_name' => $data['customer_name'] ?: 'WhatsApp Customer',
                'phone_raw' => $data['phone'],
                'phone_e164' => $phoneE164,
                'email' => $data['email'] ?? null,
                'preferred_language' => $data['preferred_language'] ?? 'en',
                'business_division_id' => $divisionId,
                'business_model_id' => $data['business_model_id'] ?? null,
                'service_id' => $data['service_id'] ?? null,
                'lead_source_id' => $source->id,
                'campaign_id' => $campaign?->id,
                'external_lead_id' => $data['external_lead_id'] ?? null,
                'gclid' => $data['gclid'] ?? null,
                'requirements_summary' => $data['requirements_summary'] ?? null,
                'expected_budget_range' => $data['expected_budget_range'] ?? null,
                'expected_budget_amount' => $data['expected_budget_amount'] ?? null,
                'preferred_contact_time' => $data['preferred_contact_time'] ?? null,
                'qualification_status' => $data['qualification_status'] ?? 'new',
                'lead_status' => $data['lead_status'] ?? 'new',
                'consent_status' => $data['consent_status'] ?? 'opted_in',
                'enquired_at' => now(),
            ]);

            CustomerConsent::create([
                'lead_id' => $lead->id,
                'phone_e164' => $phoneE164,
                'channel' => $source->channel_type,
                'consent_type' => 'marketing',
                'status' => ($data['consent_status'] ?? 'opted_in') === 'opted_out' ? 'revoked' : 'granted',
                'source_reference' => $data['source_reference'] ?? $source->name,
                'recorded_at' => now(),
                'ip_address' => request()?->ip(),
            ]);

            if ($campaign) {
                $campaign->increment('leads_count');
            }

            $this->audit->logLeadActivity(
                $lead,
                'lead_created',
                "Lead captured via {$source->name}",
                $campaign ? "Attributed to campaign: {$campaign->name}" : null,
                ['source_code' => $sourceCode]
            );

            return ['lead' => $lead, 'created' => true];
        });
    }

    private function generateLeadCode(): string
    {
        $year = now()->format('Y');
        $nextNumber = (Lead::withTrashed()->max('id') ?? 0) + 1;

        return sprintf('ZIP-%s-%06d', $year, $nextNumber);
    }
}
