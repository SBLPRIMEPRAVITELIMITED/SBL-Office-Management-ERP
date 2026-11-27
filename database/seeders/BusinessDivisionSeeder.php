<?php

namespace Database\Seeders;

use App\Models\BusinessDivision;
use App\Models\BusinessModel;
use App\Models\Service;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class BusinessDivisionSeeder extends Seeder
{
    public function run(): void
    {
        $divisions = [
            [
                'code' => 'IT_SERVICES',
                'name' => 'IT Services',
                'slug' => 'it-services',
                'description' => 'Custom web, mobile app, and AI agent automation services.',
                'requires_developer_option' => true,
                'default_sla_minutes' => 10,
                'sort_order' => 1,
                'budget_ranges_json' => [
                    '₹25,000 - ₹50,000',
                    '₹50,000 - ₹1,50,000',
                    '₹1,50,000 - ₹5,00,000',
                    '₹5,00,000+',
                ],
                'i18n_labels_json' => [
                    'en' => 'IT Services',
                    'te' => 'ఐటీ సర్వీసెస్ (IT Services)',
                    'hi' => 'आईटी सेवाएँ (IT Services)',
                ],
                'models' => [
                    [
                        'code' => 'WEB_DEV',
                        'name' => 'Web Development Services',
                        'i18n' => ['en' => 'Website Development', 'te' => 'వెబ్‌సైట్ డెవలప్‌మెంట్', 'hi' => 'वेबसाइट डेवलपमेंट'],
                    ],
                    [
                        'code' => 'APP_DEV',
                        'name' => 'App Development Services',
                        'i18n' => ['en' => 'App Development', 'te' => 'యాప్ డెవలప్‌మెంట్', 'hi' => 'ऐप डेवलपमेंट'],
                    ],
                    [
                        'code' => 'AI_AGENT',
                        'name' => 'AI Agent Automation Services',
                        'i18n' => ['en' => 'AI Agent Automation', 'te' => 'ఏఐ ఏజెంట్ ఆటోమేషన్', 'hi' => 'एआई एजेंट ऑटोमेशन'],
                    ],
                ],
            ],
            [
                'code' => 'INNOVATION_HUB',
                'name' => 'Zippy Innovation Hub',
                'slug' => 'zippy-innovation-hub',
                'description' => 'Software startup ideas, founders, investors, and startup development.',
                'requires_developer_option' => true,
                'default_sla_minutes' => 10,
                'sort_order' => 2,
                'budget_ranges_json' => [
                    '₹1,00,000 - ₹3,00,000',
                    '₹3,00,000 - ₹10,00,000',
                    '₹10,00,000+ / Equity Partnership',
                ],
                'i18n_labels_json' => [
                    'en' => 'Zippy Innovation Hub',
                    'te' => 'జిప్పీ ఇన్నోవేషన్ హబ్',
                    'hi' => 'ज़िप्पी इनोवेशन हब',
                ],
                'models' => [
                    ['code' => 'STARTUP_IDEAS', 'name' => 'Software Startup Ideas', 'i18n' => ['en' => 'Software Startup Ideas', 'te' => 'సాఫ్ట్‌వేర్ స్టార్టప్ ఐడియాస్', 'hi' => 'सॉफ्टवेयर स्टार्टअप आइडियाज']],
                    ['code' => 'FOUNDERS', 'name' => 'Founders', 'i18n' => ['en' => 'Founders', 'te' => 'ఫౌండర్స్', 'hi' => 'फाउंडर्स']],
                    ['code' => 'INVESTORS', 'name' => 'Investors', 'i18n' => ['en' => 'Investors', 'te' => 'ఇన్వెస్టర్స్', 'hi' => 'इन्वेस्टर्स']],
                    ['code' => 'STARTUP_DEV', 'name' => 'Startup Development Opportunities', 'i18n' => ['en' => 'Startup Development', 'te' => 'స్టార్టప్ డెవలప్‌మెంట్', 'hi' => 'स्टार्टअप डेवलपमेंट']],
                ],
            ],
            [
                'code' => 'DSA_LOAN',
                'name' => 'Zippy DSA Loan Services',
                'slug' => 'zippy-dsa-loan-services',
                'description' => 'Direct Selling Agent loan enquiries, requirements, and customer follow-ups.',
                'requires_developer_option' => false,
                'default_sla_minutes' => 10,
                'sort_order' => 3,
                'budget_ranges_json' => [
                    '₹1,00,000 - ₹5,00,000',
                    '₹5,00,000 - ₹25,00,000',
                    '₹25,00,000 - ₹1,00,00,000',
                    '₹1 Crore+',
                ],
                'i18n_labels_json' => [
                    'en' => 'Zippy DSA Loan Services',
                    'te' => 'జిప్పీ డీఎస్‌ఏ లోన్ సర్వీసెస్',
                    'hi' => 'ज़िप्पी डीएसए लोन सेवाएँ',
                ],
                'models' => [
                    ['code' => 'LOAN_ENQUIRY', 'name' => 'Loan Enquiries', 'i18n' => ['en' => 'Loan Enquiries', 'te' => 'లోన్ ఎంక్వైరీస్', 'hi' => 'लोन पूछताछ']],
                    ['code' => 'LOAN_REQ', 'name' => 'Customer Requirements', 'i18n' => ['en' => 'Customer Requirements', 'te' => 'కస్టమర్ అవసరాలు', 'hi' => 'ग्राहक आवश्यकताएँ']],
                    ['code' => 'LOAN_FOLLOWUP', 'name' => 'Loan Follow-ups', 'i18n' => ['en' => 'Loan Follow-ups', 'te' => 'లోన్ ఫాలో-అప్స్', 'hi' => 'लोन फॉलो-अप']],
                ],
            ],
            [
                'code' => 'RICE_EXPORTER',
                'name' => 'Zippy Rice Exporter',
                'slug' => 'zippy-rice-exporter',
                'description' => 'Raw rice, boiled rice, wholesale and international export enquiries.',
                'requires_developer_option' => false,
                'default_sla_minutes' => 10,
                'sort_order' => 4,
                'budget_ranges_json' => [
                    '₹1,00,000 - ₹5,00,000',
                    '₹5,00,000 - ₹20,00,000',
                    '₹20,00,000+ / Container Export',
                ],
                'i18n_labels_json' => [
                    'en' => 'Zippy Rice Exporter',
                    'te' => 'జిప్పీ రైస్ ఎక్స్‌పోర్టర్',
                    'hi' => 'ज़िप्पी राइस एक्सपोर्टर',
                ],
                'models' => [
                    ['code' => 'RAW_RICE', 'name' => 'Raw Rice', 'i18n' => ['en' => 'Raw Rice', 'te' => 'రా రైస్ (ముడి బియ్యం)', 'hi' => 'कच्चा चावल (Raw Rice)']],
                    ['code' => 'BOILED_RICE', 'name' => 'Boiled Rice', 'i18n' => ['en' => 'Boiled Rice', 'te' => 'బాయిల్డ్ రైస్', 'hi' => 'उबला चावल (Boiled Rice)']],
                    ['code' => 'WHOLESALE_RICE', 'name' => 'Wholesale Enquiries', 'i18n' => ['en' => 'Wholesale Enquiries', 'te' => 'హోల్‌సేల్ ఎంక్వైరీస్', 'hi' => 'थोक पूछताछ']],
                    ['code' => 'EXPORT_RICE', 'name' => 'Export Enquiries', 'i18n' => ['en' => 'Export Enquiries', 'te' => 'ఎక్స్‌పోర్ట్ ఎంక్వైరీస్', 'hi' => 'निर्यात पूछताछ']],
                ],
            ],
            [
                'code' => 'SOFTWARE_PRODUCTS',
                'name' => 'Software Products',
                'slug' => 'software-products',
                'description' => 'Ready-to-deploy proprietary enterprise software products by Zippy.',
                'requires_developer_option' => true,
                'default_sla_minutes' => 10,
                'sort_order' => 5,
                'budget_ranges_json' => [
                    '₹15,000 - ₹45,000',
                    '₹45,000 - ₹1,20,000',
                    '₹1,20,000+ (Enterprise)',
                ],
                'i18n_labels_json' => [
                    'en' => 'Software Products',
                    'te' => 'సాఫ్ట్‌వేర్ ప్రొడక్ట్స్',
                    'hi' => 'सॉफ्टवेयर प्रोडक्ट्स',
                ],
                'models' => [
                    ['code' => 'LOAN_CONNECTOR', 'name' => 'Loan Connector', 'i18n' => ['en' => 'Loan Connector', 'te' => 'లోన్ కనెక్టర్', 'hi' => 'लोन कनेक्टर']],
                    ['code' => 'DSA_LOAN_SW', 'name' => 'DSA Loan Management Software', 'i18n' => ['en' => 'DSA Loan Software', 'te' => 'డీఎస్‌ఏ లోన్ సాఫ్ట్‌వేర్', 'hi' => 'डीएसए लोन सॉफ्टवेयर']],
                    ['code' => 'RICE_MILL_SW', 'name' => 'Rice Mill Management Software', 'i18n' => ['en' => 'Rice Mill Software', 'te' => 'రైస్ మిల్ సాఫ్ట్‌వేర్', 'hi' => 'राइस मिल सॉफ्टवेयर']],
                    ['code' => 'CONSTRUCTION_SW', 'name' => 'Construction Management Software', 'i18n' => ['en' => 'Construction Software', 'te' => 'కన్‌స్ట్రక్షన్ సాఫ్ట్‌వేర్', 'hi' => 'कंस्ट्रक्शन सॉफ्टवेयर']],
                ],
            ],
        ];

        foreach ($divisions as $index => $divData) {
            $models = $divData['models'];
            unset($divData['models']);

            $division = BusinessDivision::updateOrCreate(['code' => $divData['code']], $divData);

            foreach ($models as $mIndex => $modelData) {
                $model = BusinessModel::updateOrCreate(
                    [
                        'business_division_id' => $division->id,
                        'slug' => Str::slug($modelData['name']),
                    ],
                    [
                        'code' => $modelData['code'],
                        'name' => $modelData['name'],
                        'i18n_labels_json' => $modelData['i18n'],
                        'sort_order' => $mIndex + 1,
                        'is_active' => true,
                    ]
                );

                Service::updateOrCreate(
                    [
                        'business_division_id' => $division->id,
                        'slug' => Str::slug($modelData['name']).'-standard',
                    ],
                    [
                        'business_model_id' => $model->id,
                        'name' => $modelData['name'].' - Standard Package',
                        'currency' => 'INR',
                        'i18n_labels_json' => $modelData['i18n'],
                        'is_active' => true,
                    ]
                );
            }
        }
    }
}
