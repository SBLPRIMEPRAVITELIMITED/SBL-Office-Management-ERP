<?php

namespace App\Http\Controllers;

use App\Models\BusinessDivision;
use App\Models\Campaign;
use App\Models\Lead;
use App\Models\MarketingAccount;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\Integrations\GoogleAdsClient;
use App\Services\Integrations\MetaClient;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;
use Throwable;

class MarketingController extends Controller
{
    public function dashboard(): View
    {
        $campaigns = Campaign::with(['division', 'assignedEmployee', 'marketingAccount'])
            ->latest('id')
            ->get();

        $stats = [
            'total_spend' => (float) $campaigns->sum('spend'),
            'total_impressions' => (int) $campaigns->sum('impressions'),
            'total_clicks' => (int) $campaigns->sum('clicks'),
            'total_leads' => Lead::count(),
            'whatsapp_leads' => Lead::whereHas('source', fn ($q) => $q->where('code', 'whatsapp'))->count(),
            'website_leads' => Lead::whereHas('source', fn ($q) => $q->where('code', 'website_form'))->count(),
            'meta_leads' => Lead::whereHas('source', fn ($q) => $q->whereIn('code', ['facebook_lead_ad', 'instagram_lead_ad']))->count(),
            'google_leads' => Lead::whereHas('source', fn ($q) => $q->where('code', 'google_ads'))->count(),
        ];

        $accounts = MarketingAccount::with('integration')->get();
        $divisions = BusinessDivision::where('is_active', true)->orderBy('sort_order')->get();
        $marketingEmployees = User::whereHas('roles', fn ($q) => $q->whereIn('slug', ['digital_marketing_manager', 'digital_marketing_employee']))->get();

        return view('marketing.dashboard', compact('campaigns', 'stats', 'accounts', 'divisions', 'marketingEmployees'));
    }

    public function storeCampaign(Request $request, AuditLogger $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:200'],
            'platform' => ['required', 'in:facebook,instagram,google_ads,website,whatsapp'],
            'business_division_id' => ['nullable', 'exists:business_divisions,id'],
            'assigned_employee_id' => ['nullable', 'exists:users,id'],
            'utm_campaign' => ['nullable', 'string', 'max:150'],
            'external_campaign_id' => ['nullable', 'string', 'max:120'],
            'budget' => ['required', 'numeric', 'min:0'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
        ]);

        $campaign = Campaign::create($validated + ['status' => 'active']);
        $audit->logAudit('campaign.created', $campaign, [], $validated);

        return back()->with('success', "Campaign '{$campaign->name}' created.");
    }

    public function syncAccount(MarketingAccount $account, MetaClient $meta, GoogleAdsClient $google): RedirectResponse
    {
        if (! $account->integration || ! $account->integration->is_active) {
            return back()->with('error', "Cannot sync '{$account->account_name}': no active API integration connected. Configure real OAuth credentials in API Integrations first.");
        }

        try {
            $synced = match ($account->platform) {
                'meta' => $meta->syncCampaignsAndInsights($account->integration, $account),
                'google_ads' => $google->syncCampaigns($account->integration, $account),
                default => throw new \RuntimeException("Unsupported sync platform: {$account->platform}"),
            };

            return back()->with('success', "Synced {$synced} live campaigns from {$account->account_name}.");
        } catch (Throwable $e) {
            return back()->with('error', 'Live API sync failed: '.$e->getMessage());
        }
    }
}
