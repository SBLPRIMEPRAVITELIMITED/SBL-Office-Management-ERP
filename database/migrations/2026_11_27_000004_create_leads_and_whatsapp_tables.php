<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('lead_sources', function (Blueprint $table) {
            $table->id();
            $table->string('code', 60)->unique();
            $table->string('name', 120);
            $table->string('channel_type', 60);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('leads', function (Blueprint $table) {
            $table->id();
            $table->string('lead_code', 40)->unique();
            $table->string('customer_name', 160);
            $table->string('phone_raw', 40);
            $table->string('phone_e164', 25)->index();
            $table->string('email', 160)->nullable();
            $table->string('preferred_language', 10)->default('en');
            $table->foreignId('business_division_id')->nullable()->constrained('business_divisions')->nullOnDelete();
            $table->foreignId('business_model_id')->nullable()->constrained('business_models')->nullOnDelete();
            $table->foreignId('service_id')->nullable()->constrained('services')->nullOnDelete();
            $table->foreignId('lead_source_id')->constrained('lead_sources');
            $table->foreignId('campaign_id')->nullable()->constrained('campaigns')->nullOnDelete();
            $table->string('external_lead_id', 160)->nullable()->index();
            $table->string('gclid', 180)->nullable();
            $table->text('requirements_summary')->nullable();
            $table->string('expected_budget_range', 120)->nullable();
            $table->decimal('expected_budget_amount', 14, 2)->nullable();
            $table->string('preferred_contact_time', 120)->nullable();
            $table->string('qualification_status', 40)->default('new')->index();
            $table->string('lead_status', 50)->default('new')->index();
            $table->boolean('developer_discussion_required')->default(false)->index();
            $table->foreignId('assigned_telecaller_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_sales_exec_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_developer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('consent_status', 30)->default('opted_in');
            $table->timestamp('enquired_at')->useCurrent();
            $table->timestamp('qualified_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['phone_e164', 'business_division_id']);
        });

        Schema::create('lead_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('assigned_to_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assigned_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('role_context', 40); // telecaller, sales_executive, developer
            $table->string('status', 30)->default('active');
            $table->text('notes')->nullable();
            $table->timestamp('assigned_at')->useCurrent();
            $table->timestamps();
        });

        Schema::create('lead_activities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('actor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('activity_type', 60)->index();
            $table->string('title', 200);
            $table->text('description')->nullable();
            $table->json('metadata_json')->nullable();
            $table->timestamp('occurred_at')->useCurrent();
            $table->timestamps();
        });

        Schema::create('customer_consents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->string('phone_e164', 25)->index();
            $table->string('channel', 40); // whatsapp, web_form, meta_lead_ad, manual
            $table->string('consent_type', 40); // marketing, whatsapp, calling
            $table->string('status', 30)->default('granted'); // granted, revoked, dnc
            $table->string('source_reference', 200)->nullable();
            $table->timestamp('recorded_at')->useCurrent();
            $table->string('ip_address', 45)->nullable();
            $table->timestamps();
        });

        Schema::create('whatsapp_conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->string('wa_phone_number', 25)->index();
            $table->string('wa_profile_name', 160)->nullable();
            $table->string('language', 10)->default('en');
            $table->string('bot_state', 50)->default('welcome');
            $table->json('state_payload_json')->nullable();
            $table->timestamp('last_customer_message_at')->nullable();
            $table->timestamp('service_window_expires_at')->nullable();
            $table->string('status', 30)->default('active');
            $table->timestamps();
        });

        Schema::create('whatsapp_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('whatsapp_conversation_id')->constrained('whatsapp_conversations')->cascadeOnDelete();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->string('direction', 16); // inbound, outbound
            $table->string('wamid', 180)->nullable()->unique();
            $table->string('message_type', 40)->default('text');
            $table->string('template_name', 120)->nullable();
            $table->text('body_text')->nullable();
            $table->json('payload_json')->nullable();
            $table->string('delivery_status', 30)->default('sent');
            $table->text('error_message')->nullable();
            $table->timestamp('sent_at')->useCurrent();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('whatsapp_messages');
        Schema::dropIfExists('whatsapp_conversations');
        Schema::dropIfExists('customer_consents');
        Schema::dropIfExists('lead_activities');
        Schema::dropIfExists('lead_assignments');
        Schema::dropIfExists('leads');
        Schema::dropIfExists('lead_sources');
    }
};
