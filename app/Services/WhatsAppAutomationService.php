<?php

namespace App\Services;

use App\Models\BusinessDivision;
use App\Models\BusinessModel;
use App\Models\CustomerConsent;
use App\Models\Lead;
use App\Models\WhatsappConversation;
use App\Models\WhatsappMessage;
use App\Services\Integrations\WhatsAppCloudClient;

class WhatsAppAutomationService
{
    public function __construct(
        private readonly LeadCaptureService $leadCapture,
        private readonly WhatsAppCloudClient $waClient,
        private readonly CallingSlaService $callingSla,
        private readonly AuditLogger $audit,
    ) {}

    public function handleInboundMessage(array $incoming): array
    {
        $fromPhone = LeadCaptureService::normalizePhone($incoming['from']);
        $wamid = $incoming['wamid'] ?? null;
        $text = trim((string) ($incoming['text'] ?? ''));
        $interactiveId = $incoming['interactive_id'] ?? null;
        $profileName = $incoming['profile_name'] ?? 'WhatsApp Customer';

        // Idempotency guard on wamid
        if ($wamid && WhatsappMessage::where('wamid', $wamid)->exists()) {
            return ['status' => 'duplicate_ignored'];
        }

        $captured = $this->leadCapture->capture([
            'customer_name' => $profileName,
            'phone' => $fromPhone,
            'source_code' => 'whatsapp',
            'utm_campaign' => $incoming['referral_campaign'] ?? null,
            'source_reference' => $incoming['referral_source_id'] ?? 'WhatsApp Inbound',
        ]);

        /** @var Lead $lead */
        $lead = $captured['lead'];

        $conversation = WhatsappConversation::firstOrCreate(
            ['lead_id' => $lead->id, 'wa_phone_number' => $fromPhone],
            [
                'wa_profile_name' => $profileName,
                'language' => $lead->preferred_language ?: 'en',
                'bot_state' => 'welcome',
                'status' => 'active',
            ]
        );

        $conversation->update([
            'wa_profile_name' => $profileName,
            'last_customer_message_at' => now(),
            'service_window_expires_at' => now()->addHours(24),
        ]);

        WhatsappMessage::create([
            'whatsapp_conversation_id' => $conversation->id,
            'lead_id' => $lead->id,
            'direction' => 'inbound',
            'wamid' => $wamid,
            'message_type' => $interactiveId ? 'interactive_reply' : 'text',
            'body_text' => $text !== '' ? $text : (string) $interactiveId,
            'payload_json' => $incoming,
            'delivery_status' => 'delivered',
            'sent_at' => now(),
        ]);

        // Handle opt-out keywords immediately
        if (in_array(strtoupper($text), ['STOP', 'UNSUBSCRIBE', 'OPT OUT'], true)) {
            $lead->update(['consent_status' => 'opted_out', 'lead_status' => 'do_not_contact']);
            CustomerConsent::create([
                'lead_id' => $lead->id,
                'phone_e164' => $lead->phone_e164,
                'channel' => 'whatsapp',
                'consent_type' => 'whatsapp',
                'status' => 'revoked',
                'source_reference' => 'Customer replied STOP',
                'recorded_at' => now(),
            ]);

            return ['status' => 'opted_out', 'lead_id' => $lead->id];
        }

        $this->advanceStateMachine($conversation, $lead, $text, $interactiveId);

        return ['status' => 'processed', 'lead_id' => $lead->id, 'bot_state' => $conversation->fresh()->bot_state];
    }

    private function advanceStateMachine(WhatsappConversation $conversation, Lead $lead, string $text, ?string $interactiveId): void
    {
        $lang = $this->detectLanguageChoice($text, $interactiveId) ?? $conversation->language ?? 'en';
        if ($lang !== $conversation->language) {
            $conversation->update(['language' => $lang]);
            $lead->update(['preferred_language' => $lang]);
        }

        $choice = $interactiveId ?: $text;

        switch ($conversation->bot_state) {
            case 'welcome':
                $this->sendDivisionMenu($conversation, $lead, $lang);
                $conversation->update(['bot_state' => 'awaiting_division']);
                $lead->update(['qualification_status' => 'bot_in_progress']);
                break;

            case 'awaiting_division':
                $division = $this->resolveDivision($choice);
                if (! $division) {
                    $this->sendDivisionMenu($conversation, $lead, $lang);
                    break;
                }
                $lead->update(['business_division_id' => $division->id]);
                $this->sendModelMenu($conversation, $lead, $division, $lang);
                $conversation->update(['bot_state' => 'awaiting_model']);
                break;

            case 'awaiting_model':
                $division = $lead->division ?? BusinessDivision::find($lead->business_division_id);
                $model = $this->resolveModel($division, $choice);
                if (! $model) {
                    if ($division) {
                        $this->sendModelMenu($conversation, $lead, $division, $lang);
                    }
                    break;
                }
                $lead->update(['business_model_id' => $model->id]);
                $this->waClient->sendText($conversation, $lead, $this->msg($lang, 'ask_requirements'));
                $conversation->update(['bot_state' => 'awaiting_requirements']);
                break;

            case 'awaiting_requirements':
                if ($text === '') {
                    $this->waClient->sendText($conversation, $lead, $this->msg($lang, 'ask_requirements'));
                    break;
                }
                $lead->update(['requirements_summary' => $text]);
                $this->sendBudgetMenu($conversation, $lead, $lang);
                $conversation->update(['bot_state' => 'awaiting_budget']);
                break;

            case 'awaiting_budget':
                $budget = $this->resolveBudget($lead, $choice);
                $lead->update([
                    'expected_budget_range' => $budget,
                    'expected_budget_amount' => $this->extractNumericBudget($budget),
                ]);
                $this->waClient->sendInteractiveButtons(
                    $conversation,
                    $lead,
                    $this->msg($lang, 'ask_sales_discuss'),
                    [
                        ['id' => 'sales_yes', 'title' => $this->msg($lang, 'btn_yes_now')],
                        ['id' => 'sales_later', 'title' => $this->msg($lang, 'btn_schedule')],
                    ]
                );
                $conversation->update(['bot_state' => 'awaiting_sales_confirm']);
                break;

            case 'awaiting_sales_confirm':
                $preferredTime = $interactiveId === 'sales_yes' ? 'Immediate (Within 10 minutes)' : ($text ?: 'As soon as possible');
                $lead->update([
                    'preferred_contact_time' => $preferredTime,
                    'qualification_status' => 'qualified',
                    'lead_status' => 'whatsapp_qualified',
                    'qualified_at' => now(),
                ]);
                $conversation->update(['bot_state' => 'completed', 'status' => 'completed']);

                $this->waClient->sendText($conversation, $lead, $this->msg($lang, 'final_10min_reply'));

                $this->audit->logLeadActivity(
                    $lead,
                    'whatsapp_qualified',
                    'WhatsApp AI qualification completed',
                    "Selected {$lead->division?->name} / {$lead->businessModel?->name}. Budget: {$lead->expected_budget_range}."
                );

                // Immediately create the 10-minute SLA telecaller task
                $this->callingSla->createTenMinuteTask($lead->fresh());
                break;

            case 'completed':
                $this->waClient->sendText($conversation, $lead, $this->msg($lang, 'already_registered'));
                break;
        }
    }

    private function sendDivisionMenu(WhatsappConversation $conversation, Lead $lead, string $lang): void
    {
        $divisions = BusinessDivision::where('is_active', true)->orderBy('sort_order')->get();
        $rows = [];
        foreach ($divisions as $idx => $div) {
            $rows[] = [
                'id' => 'div_'.$div->id,
                'title' => ($idx + 1).'. '.$div->localizedName($lang),
                'description' => mb_substr((string) $div->description, 0, 70),
            ];
        }

        $this->waClient->sendInteractiveList(
            $conversation,
            $lead,
            $this->msg($lang, 'welcome_division'),
            $this->msg($lang, 'btn_select_service'),
            'Zippy Divisions',
            $rows
        );
    }

    private function sendModelMenu(WhatsappConversation $conversation, Lead $lead, BusinessDivision $division, string $lang): void
    {
        $models = $division->models()->where('is_active', true)->orderBy('sort_order')->get();
        $rows = [];
        foreach ($models as $idx => $model) {
            $rows[] = [
                'id' => 'model_'.$model->id,
                'title' => ($idx + 1).'. '.$model->localizedName($lang),
                'description' => $division->localizedName($lang),
            ];
        }

        $this->waClient->sendInteractiveList(
            $conversation,
            $lead,
            $this->msg($lang, 'ask_project'),
            $this->msg($lang, 'btn_select_project'),
            mb_substr($division->name, 0, 24),
            $rows
        );
    }

    private function sendBudgetMenu(WhatsappConversation $conversation, Lead $lead, string $lang): void
    {
        $ranges = $lead->division?->budget_ranges_json ?: [
            '₹25,000 - ₹50,000',
            '₹50,000 - ₹1,50,000',
            '₹1,50,000 - ₹5,00,000',
            '₹5,00,000+',
        ];

        $rows = [];
        foreach ($ranges as $idx => $range) {
            $rows[] = [
                'id' => 'budget_'.$idx,
                'title' => $range,
                'description' => 'Approximate budget',
            ];
        }
        $rows[] = ['id' => 'budget_custom', 'title' => 'Custom Budget', 'description' => 'Reply with your own budget amount'];

        $this->waClient->sendInteractiveList(
            $conversation,
            $lead,
            $this->msg($lang, 'ask_budget'),
            $this->msg($lang, 'btn_select_budget'),
            'Project Budget',
            $rows
        );
    }

    private function resolveDivision(string $choice): ?BusinessDivision
    {
        $divisions = BusinessDivision::where('is_active', true)->orderBy('sort_order')->get();
        if (preg_match('/^div_(\d+)$/', $choice, $m)) {
            return $divisions->firstWhere('id', (int) $m[1]);
        }
        if (is_numeric($choice)) {
            return $divisions->values()->get(((int) $choice) - 1);
        }

        return $divisions->first(fn ($d) => str_contains(strtolower($d->name), strtolower($choice)));
    }

    private function resolveModel(?BusinessDivision $division, string $choice): ?BusinessModel
    {
        if (! $division) {
            return null;
        }
        $models = $division->models()->where('is_active', true)->orderBy('sort_order')->get();
        if (preg_match('/^model_(\d+)$/', $choice, $m)) {
            return $models->firstWhere('id', (int) $m[1]);
        }
        if (is_numeric($choice)) {
            return $models->values()->get(((int) $choice) - 1);
        }

        return $models->first(fn ($m) => str_contains(strtolower($m->name), strtolower($choice)));
    }

    private function resolveBudget(Lead $lead, string $choice): string
    {
        $ranges = $lead->division?->budget_ranges_json ?: [];
        if (preg_match('/^budget_(\d+)$/', $choice, $m) && isset($ranges[(int) $m[1]])) {
            return $ranges[(int) $m[1]];
        }

        return $choice;
    }

    private function extractNumericBudget(string $budgetText): ?float
    {
        $cleaned = str_replace(',', '', $budgetText);
        if (preg_match('/(\d+(?:\.\d+)?)/', $cleaned, $m)) {
            return (float) $m[1];
        }

        return null;
    }

    private function detectLanguageChoice(string $text, ?string $interactiveId): ?string
    {
        $lower = strtolower($text);
        if ($interactiveId === 'lang_te' || str_contains($lower, 'telugu') || preg_match('/[\x{0C00}-\x{0C7F}]/u', $text)) {
            return 'te';
        }
        if ($interactiveId === 'lang_hi' || str_contains($lower, 'hindi') || preg_match('/[\x{0900}-\x{097F}]/u', $text)) {
            return 'hi';
        }

        return null;
    }

    private function msg(string $lang, string $key): string
    {
        $dictionary = [
            'en' => [
                'welcome_division' => "Welcome to Zippy Enterprises Private Limited!\n\nThank you for contacting us.\nWhich business service are you interested in?",
                'ask_project' => 'Which project or service category are you interested in?',
                'ask_requirements' => 'Please briefly explain your project requirements.',
                'ask_budget' => 'What is your approximate project budget?',
                'ask_sales_discuss' => 'Would you like to discuss this project with our sales team? (Reply with your preferred time or choose below)',
                'btn_select_service' => 'Select Service',
                'btn_select_project' => 'Select Project',
                'btn_select_budget' => 'Select Budget',
                'btn_yes_now' => 'Yes, Call Me Now',
                'btn_schedule' => 'Preferred Time',
                'final_10min_reply' => "Thank you for your interest in Zippy Enterprises Private Limited.\n\nYour enquiry has been successfully registered.\n\nOur Sales Team will contact you within 10 minutes to discuss your project requirements and pricing.\n\nThank you!",
                'already_registered' => 'Your enquiry is already registered! Our team will reach out shortly.',
            ],
            'te' => [
                'welcome_division' => "జిప్పీ ఎంటర్‌ప్రైజెస్ ప్రైవేట్ లిమిటెడ్‌కు స్వాగతం!\n\nమమ్మల్ని సంప్రదించినందుకు ధన్యవాదాలు.\nమీకు ఏ బిజినెస్ సర్వీస్ కావాలి?",
                'ask_project' => 'మీకు ఏ ప్రాజెక్ట్ మోడల్ / సర్వీస్ కావాలి?',
                'ask_requirements' => 'దయచేసి మీ ప్రాజెక్ట్ అవసరాలను సంక్షిప్తంగా వివరించండి.',
                'ask_budget' => 'మీ అంచనా ప్రాజెక్ట్ బడ్జెట్ ఎంత?',
                'ask_sales_discuss' => 'మా సేల్స్ టీమ్‌తో మీ ప్రాజెక్ట్ గురించి మాట్లాడాలనుకుంటున్నారా?',
                'btn_select_service' => 'సర్వీస్ ఎంచుకోండి',
                'btn_select_project' => 'ప్రాజెక్ట్ ఎంచుకోండి',
                'btn_select_budget' => 'బడ్జెట్ ఎంచుకోండి',
                'btn_yes_now' => 'అవును, ఇప్పుడే కాల్ చేయండి',
                'btn_schedule' => 'సమయం సూచించండి',
                'final_10min_reply' => "జిప్పీ ఎంటర్‌ప్రైజెస్ ప్రైవేట్ లిమిటెడ్ పట్ల మీ ఆసక్తికి ధన్యవాదాలు.\n\nమీ ఎంక్వైరీ విజయవంతంగా నమోదు చేయబడింది.\n\nమీ ప్రాజెక్ట్ అవసరాలు మరియు ధర గురించి మాట్లాడటానికి మా సేల్స్ టీమ్ 10 నిమిషాల్లో మిమ్మల్ని సంప్రదిస్తుంది.\n\nధన్యవాదాలు!",
                'already_registered' => 'మీ ఎంక్వైరీ ఇప్పటికే నమోదైంది! మా సేల్స్ టీమ్ త్వరలో సంప్రదిస్తుంది.',
            ],
            'hi' => [
                'welcome_division' => "ज़िप्पी एंटरप्राइजेज प्राइवेट लिमिटेड में आपका स्वागत है!\n\nसंपर्क करने के लिए धन्यवाद।\nआप किस बिजनेस सेवा में रुचि रखते हैं?",
                'ask_project' => 'आप किस प्रोजेक्ट मॉडल या सेवा में रुचि रखते हैं?',
                'ask_requirements' => 'कृपया अपनी प्रोजेक्ट आवश्यकताओं के बारे में संक्षेप में बताएं।',
                'ask_budget' => 'आपका अनुमानित प्रोजेक्ट बजट क्या है?',
                'ask_sales_discuss' => 'क्या आप हमारी सेल्स टीम से इस प्रोजेक्ट पर बात करना चाहेंगे?',
                'btn_select_service' => 'सेवा चुनें',
                'btn_select_project' => 'प्रोजेक्ट चुनें',
                'btn_select_budget' => 'बजट चुनें',
                'btn_yes_now' => 'हाँ, अभी कॉल करें',
                'btn_schedule' => 'समय बताएं',
                'final_10min_reply' => "ज़िप्पी एंटरप्राइजेज प्राइवेट लिमिटेड में रुचि दिखाने के लिए धन्यवाद।\n\nआपकी पूछताछ सफलतापूर्वक दर्ज कर ली गई है।\n\nहमारी सेल्स टीम प्रोजेक्ट आवश्यकताओं और मूल्य पर चर्चा करने के लिए 10 मिनट के भीतर आपसे संपर्क करेगी।\n\nधन्यवाद!",
                'already_registered' => 'आपकी पूछताछ पहले से दर्ज है! हमारी टीम शीघ्र ही संपर्क करेगी।',
            ],
        ];

        return $dictionary[$lang][$key] ?? $dictionary['en'][$key];
    }
}
