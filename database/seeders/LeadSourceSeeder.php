<?php

namespace Database\Seeders;

use App\Models\LeadSource;
use Illuminate\Database\Seeder;

class LeadSourceSeeder extends Seeder
{
    public function run(): void
    {
        $sources = [
            ['code' => 'whatsapp', 'name' => 'WhatsApp Business', 'channel_type' => 'messaging'],
            ['code' => 'facebook_lead_ad', 'name' => 'Facebook Lead Ads', 'channel_type' => 'meta_ads'],
            ['code' => 'instagram_lead_ad', 'name' => 'Instagram Lead Ads / Reels', 'channel_type' => 'meta_ads'],
            ['code' => 'google_ads', 'name' => 'Google Ads Landing Page', 'channel_type' => 'google_ads'],
            ['code' => 'website_form', 'name' => 'Company Website Enquiry', 'channel_type' => 'website'],
            ['code' => 'manual', 'name' => 'Manual CRM Entry', 'channel_type' => 'internal'],
        ];

        foreach ($sources as $source) {
            LeadSource::updateOrCreate(['code' => $source['code']], $source + ['is_active' => true]);
        }
    }
}
