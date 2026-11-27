<?php

namespace Tests\Feature;

use App\Models\ApiIntegration;
use App\Models\BusinessDivision;
use App\Models\CallingTask;
use App\Models\Campaign;
use App\Models\DeveloperAssignment;
use App\Models\Lead;
use App\Models\Project;
use App\Models\User;
use App\Models\WebhookLog;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ZippyAutomationWorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_company_home_displays_leads_and_sales_management_box_and_enforces_rbac(): void
    {
        $telecaller = User::where('email', 'telecaller@zippyenterprises.in')->firstOrFail();

        $this->actingAs($telecaller)
            ->get('/home')
            ->assertOk()
            ->assertSee('Leads & Sales Management', false);

        $this->actingAs($telecaller)
            ->get('/leads-sales')
            ->assertOk()
            ->assertSee('End-to-End Business Automation Workflow');

        // Telecaller must be blocked from CEO Administration
        $this->actingAs($telecaller)
            ->get('/ceo/dashboard')
            ->assertForbidden();

        // CEO can access CEO Command Center
        $ceo = User::where('email', 'ceo@zippyenterprises.in')->firstOrFail();
        $this->actingAs($ceo)
            ->get('/ceo/dashboard')
            ->assertOk()
            ->assertSee('CEO Command Center');
    }

    public function test_public_enquiry_api_deduplicates_phone_and_creates_10_minute_calling_task(): void
    {
        config()->set('services.zippy.public_api_key', 'test-zippy-key');
        $division = BusinessDivision::where('code', 'IT_SERVICES')->firstOrFail();
        $campaign = Campaign::create([
            'platform' => 'google_ads',
            'name' => 'Google Search IT Services',
            'utm_campaign' => 'google_it_nov',
            'budget' => 25000,
            'status' => 'active',
        ]);

        // Reject missing API key
        $this->postJson('/api/v1/public/enquiries', [])->assertStatus(401);

        $payload = [
            'customer_name' => 'Ramesh Babu',
            'phone' => '9876543210',
            'email' => 'ramesh@example.com',
            'preferred_language' => 'te',
            'business_division_id' => $division->id,
            'utm_campaign' => 'google_it_nov',
            'gclid' => 'GCLID_TEST_123',
            'requirements_summary' => 'Need ecommerce website and mobile app',
            'expected_budget_amount' => 120000,
            'consent_granted' => true,
        ];

        $first = $this->withHeader('X-Zippy-Api-Key', 'test-zippy-key')
            ->postJson('/api/v1/public/enquiries', $payload);

        $first->assertStatus(201)->assertJsonPath('duplicate_merged', false);

        // Duplicate submission with +91 prefix merges into same active lead
        $payload['phone'] = '+91 98765-43210';
        $second = $this->withHeader('X-Zippy-Api-Key', 'test-zippy-key')
            ->postJson('/api/v1/public/enquiries', $payload);

        $second->assertStatus(200)
            ->assertJsonPath('duplicate_merged', true)
            ->assertJsonPath('lead_code', $first->json('lead_code'));

        $this->assertDatabaseCount('leads', 1);
        $this->assertDatabaseCount('calling_tasks', 1);
        $this->assertEquals(1, $campaign->fresh()->leads_count);
    }

    public function test_whatsapp_webhook_verifies_signature_completes_guided_flow_and_runs_end_to_end_to_project_won(): void
    {
        $outSeq = 0;
        Http::fake(function () use (&$outSeq) {
            $outSeq++;

            return Http::response([
                'messaging_product' => 'whatsapp',
                'messages' => [['id' => 'wamid.outbound.'.$outSeq]],
            ], 200);
        });

        // Configure active WhatsApp integration with encrypted secrets
        $integration = new ApiIntegration([
            'provider' => 'whatsapp_cloud',
            'display_name' => 'Zippy Official WhatsApp',
            'is_active' => true,
        ]);
        $integration->setCredentials([
            'phone_number_id' => '123456789012345',
            'access_token' => 'test-wa-token',
        ]);
        $integration->setWebhookSecret('zippy-meta-app-secret');
        $integration->setVerifyToken('zippy-verify-token');
        $integration->save();

        // 1. Verify GET webhook handshake
        $this->get('/api/v1/webhooks/whatsapp?hub_mode=subscribe&hub_verify_token=zippy-verify-token&hub_challenge=CHALLENGE_OK')
            ->assertOk()
            ->assertSee('CHALLENGE_OK');

        // 2. Reject invalid HMAC signature
        $this->postJson('/api/v1/webhooks/whatsapp', ['entry' => []], ['X-Hub-Signature-256' => 'sha256=invalid'])
            ->assertStatus(401);

        $division = BusinessDivision::where('code', 'IT_SERVICES')->firstOrFail();
        $model = $division->models()->firstOrFail();

        $sendWa = function (string $wamid, string $text = '', ?string $interactiveId = null) {
            $msg = [
                'from' => '919123456789',
                'id' => $wamid,
                'timestamp' => (string) time(),
                'type' => $interactiveId ? 'interactive' : 'text',
            ];
            if ($interactiveId) {
                $msg['interactive'] = ['type' => 'list_reply', 'list_reply' => ['id' => $interactiveId, 'title' => $text ?: $interactiveId]];
            } else {
                $msg['text'] = ['body' => $text];
            }

            $body = json_encode([
                'entry' => [[
                    'changes' => [[
                        'value' => [
                            'contacts' => [['wa_id' => '919123456789', 'profile' => ['name' => 'Srinivas Rao']]],
                            'messages' => [$msg],
                        ],
                    ]],
                ]],
            ], JSON_THROW_ON_ERROR);

            $sig = 'sha256='.hash_hmac('sha256', $body, 'zippy-meta-app-secret');

            $this->call('POST', '/api/v1/webhooks/whatsapp', [], [], [], [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_HUB_SIGNATURE_256' => $sig,
            ], $body)->assertOk();
        };

        // Step-by-step guided WhatsApp qualification
        $sendWa('wamid.1', 'Hi I saw your Instagram reel');
        $sendWa('wamid.2', 'IT Services', 'div_'.$division->id);
        $sendWa('wamid.3', 'Web Development', 'model_'.$model->id);
        $sendWa('wamid.4', 'Need an enterprise B2B portal with WhatsApp notifications');
        $sendWa('wamid.5', '₹1,50,000 - ₹5,00,000', 'budget_2');
        $sendWa('wamid.6', 'Yes, Call Me Now', 'sales_yes');

        $failedWebhookErrors = WebhookLog::where('signature_valid', true)
            ->where('processing_status', 'failed')
            ->pluck('error_message')
            ->implode(' | ');
        $this->assertSame('', $failedWebhookErrors, "Webhook failures: {$failedWebhookErrors}");

        $lead = Lead::firstOrFail();
        $this->assertEquals('qualified', $lead->qualification_status);
        $this->assertEquals('calling_pending', $lead->lead_status);
        $this->assertDatabaseHas('whatsapp_messages', [
            'lead_id' => $lead->id,
            'direction' => 'outbound',
            'delivery_status' => 'sent',
        ]);

        // Assert exact 10-minute final auto-reply was dispatched
        $this->assertTrue(
            $lead->whatsappMessages()->where('body_text', 'like', '%within 10 minutes%')->exists()
        );

        // 3. Assert 10-Minute CallingTask was created immediately
        $task = CallingTask::where('lead_id', $lead->id)->firstOrFail();
        $this->assertEquals('pending', $task->status);
        $this->assertTrue($task->due_at->greaterThan(now()->addMinutes(8)));

        // 4. Telecaller logs call and marks Developer Discussion Required = YES
        $telecaller = User::where('email', 'telecaller@zippyenterprises.in')->firstOrFail();
        $this->actingAs($telecaller)->post("/telecaller/tasks/{$task->id}/start")->assertRedirect();
        $this->actingAs($telecaller)->post("/telecaller/tasks/{$task->id}/complete", [
            'outcome' => 'highly_interested',
            'is_project_interested' => 1,
            'is_price_acceptable' => 1,
            'expected_budget' => 250000,
            'developer_discussion_required' => 1,
            'additional_requirements' => 'Wants admin panel + Android PWA',
            'notes' => 'Customer wants to speak with developer right away.',
        ])->assertRedirect('/telecaller/dashboard');

        $lead->refresh();
        $this->assertTrue($lead->developer_discussion_required);
        $this->assertEquals('developer_discussion_requested', $lead->lead_status);

        $devAssignment = DeveloperAssignment::where('lead_id', $lead->id)->firstOrFail();

        // 5. Developer updates status, logs discussion, and submits requirements + proposed price
        $developer = User::where('email', 'developer@zippyenterprises.in')->firstOrFail();
        $this->actingAs($developer)->post("/developer/assignments/{$devAssignment->id}/status", [
            'status' => 'requirement_collection',
        ])->assertRedirect();

        $this->actingAs($developer)->post("/developer/assignments/{$devAssignment->id}/discussions", [
            'discussion_channel' => 'phone',
            'summary' => 'Discussed Laravel backend + Bootstrap 5 PWA + WhatsApp Cloud integration.',
        ])->assertRedirect();

        $this->actingAs($developer)->post("/developer/assignments/{$devAssignment->id}/requirements", [
            'customer_name' => $lead->customer_name,
            'customer_phone' => $lead->phone_e164,
            'business_division_name' => $division->name,
            'project_name' => 'Srinivas B2B Enterprise Portal',
            'project_description' => 'Full B2B portal with automated WhatsApp CRM.',
            'required_features' => "Auth & RBAC\nWhatsApp Bot\nAdmin Dashboard",
            'technology_preferences' => 'PHP 8.4 Laravel + MySQL 8',
            'expected_budget' => 250000,
            'delivery_timeline' => '6 Weeks',
            'proposed_price' => 240000,
            'developer_notes' => 'Feasible in 6 weeks.',
        ])->assertRedirect();

        $this->assertEquals('proposal_sent', $lead->fresh()->lead_status);

        // 6. Sales Executive finalizes as Project Won & records advance -> creates Project & notifies CEO
        $salesExec = User::where('email', 'sales.exec@zippyenterprises.in')->firstOrFail();
        $this->actingAs($salesExec)->post("/sales/leads/{$lead->id}/finalize", [
            'project_name' => 'Srinivas B2B Enterprise Portal',
            'proposed_amount' => 240000,
            'final_amount' => 230000,
            'negotiation_status' => 'agreed',
            'customer_approval_status' => 'approved',
            'final_sales_status' => 'project_won',
            'advance_payment_status' => 'partial',
            'handover_status' => 'handed_over',
            'advance_amount' => 75000,
            'payment_method' => 'NEFT',
            'payment_reference' => 'UTR998877',
            'notes' => 'Confirmed with advance payment.',
        ])->assertRedirect();

        $this->assertEquals('project_won', $lead->fresh()->lead_status);
        $project = Project::where('lead_id', $lead->id)->firstOrFail();
        $this->assertEquals('230000.00', $project->confirmed_amount);
        $this->assertDatabaseHas('payments', [
            'project_id' => $project->id,
            'amount' => 75000,
        ]);

        // CEO received Project Won notification
        $ceo = User::where('email', 'ceo@zippyenterprises.in')->firstOrFail();
        $this->assertTrue($ceo->notifications()->where('data->category', 'project_won')->exists());
    }

    public function test_calling_sla_command_escalates_overdue_task_to_sales_manager(): void
    {
        $lead = Lead::create([
            'lead_code' => 'ZIP-2026-999999',
            'customer_name' => 'Overdue Test Customer',
            'phone_raw' => '9988776655',
            'phone_e164' => '+919988776655',
            'lead_source_id' => 1,
            'lead_status' => 'calling_pending',
            'qualified_at' => now()->subMinutes(15),
        ]);

        $task = CallingTask::create([
            'lead_id' => $lead->id,
            'qualified_at' => now()->subMinutes(15),
            'due_at' => now()->subMinutes(5),
            'status' => 'pending',
            'is_overdue' => false,
        ]);

        $this->artisan('zippy:check-calling-sla')->assertExitCode(0);

        $this->assertEquals('overdue', $task->fresh()->status);
        $this->assertTrue($task->fresh()->is_overdue);
        $this->assertEquals('calling_overdue', $lead->fresh()->lead_status);

        $manager = User::where('email', 'sales.manager@zippyenterprises.in')->firstOrFail();
        $this->assertTrue($manager->notifications()->where('data->category', 'sla_escalation')->exists());
    }

    public function test_all_dashboards_and_detail_views_render_cleanly_without_errors(): void
    {
        $division = BusinessDivision::where('code', 'IT_SERVICES')->firstOrFail();
        $lead = Lead::create([
            'lead_code' => 'ZIP-2026-888888',
            'customer_name' => 'UI Smoke Customer',
            'phone_raw' => '9876500001',
            'phone_e164' => '+919876500001',
            'business_division_id' => $division->id,
            'lead_source_id' => 1,
            'lead_status' => 'developer_discussion_requested',
            'developer_discussion_required' => true,
            'qualified_at' => now(),
        ]);

        CallingTask::create([
            'lead_id' => $lead->id,
            'qualified_at' => now(),
            'due_at' => now()->addMinutes(10),
            'status' => 'pending',
        ]);

        $assignment = DeveloperAssignment::create([
            'lead_id' => $lead->id,
            'status' => 'new_discussion_request',
        ]);

        $ceo = User::where('email', 'ceo@zippyenterprises.in')->firstOrFail();

        $routes = [
            '/home',
            '/leads-sales',
            '/leads',
            "/leads/{$lead->id}",
            '/marketing/dashboard',
            '/telecaller/dashboard',
            '/telecaller/queue.json',
            "/telecaller/leads/{$lead->id}",
            '/sales/dashboard',
            "/sales/leads/{$lead->id}",
            '/sales/projects',
            '/developer/dashboard',
            "/developer/assignments/{$assignment->id}",
            '/finance/dashboard',
            '/integrations',
            '/ceo/dashboard',
            '/ceo/divisions',
            '/ceo/employees',
            '/ceo/audit-logs',
        ];

        foreach ($routes as $uri) {
            $this->actingAs($ceo)->get($uri)->assertOk();
        }
    }
}
