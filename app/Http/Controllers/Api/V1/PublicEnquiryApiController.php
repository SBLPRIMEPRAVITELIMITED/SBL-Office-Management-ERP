<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\CallingSlaService;
use App\Services\LeadCaptureService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicEnquiryApiController extends Controller
{
    public function store(Request $request, LeadCaptureService $capture, CallingSlaService $callingSla): JsonResponse
    {
        $configuredKey = config('services.zippy.public_api_key');
        if ($configuredKey && ! hash_equals($configuredKey, (string) $request->header('X-Zippy-Api-Key'))) {
            return response()->json(['error' => 'Unauthorized API key'], 401);
        }

        $validated = $request->validate([
            'customer_name' => ['required', 'string', 'max:160'],
            'phone' => ['required', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:160'],
            'preferred_language' => ['nullable', 'in:en,te,hi'],
            'division_code' => ['nullable', 'string', 'max:50'],
            'business_division_id' => ['nullable', 'exists:business_divisions,id'],
            'business_model_id' => ['nullable', 'exists:business_models,id'],
            'source_code' => ['nullable', 'in:website_form,google_ads,facebook_lead_ad,instagram_lead_ad'],
            'utm_campaign' => ['nullable', 'string', 'max:150'],
            'gclid' => ['nullable', 'string', 'max:180'],
            'requirements_summary' => ['nullable', 'string'],
            'expected_budget_range' => ['nullable', 'string', 'max:120'],
            'expected_budget_amount' => ['nullable', 'numeric', 'min:0'],
            'consent_granted' => ['required', 'accepted'],
        ]);

        $sourceCode = $validated['source_code'] ?? (! empty($validated['gclid']) ? 'google_ads' : 'website_form');
        $result = $capture->capture($validated + [
            'source_code' => $sourceCode,
            'qualification_status' => 'qualified',
            'lead_status' => 'new',
            'consent_status' => 'opted_in',
            'source_reference' => $request->headers->get('referer') ?? 'Website Enquiry API',
        ]);

        $lead = $result['lead'];
        if (! $lead->qualified_at) {
            $lead->update(['qualified_at' => now()]);
        }

        $task = $callingSla->createTenMinuteTask($lead);

        return response()->json([
            'status' => 'registered',
            'lead_code' => $lead->lead_code,
            'duplicate_merged' => ! $result['created'],
            'calling_due_at' => $task->due_at->toIso8601String(),
            'message' => 'Your enquiry has been registered. Our Sales Team will contact you within 10 minutes.',
        ], $result['created'] ? 201 : 200);
    }
}
