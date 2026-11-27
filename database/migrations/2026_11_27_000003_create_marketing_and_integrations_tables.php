<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('api_integrations', function (Blueprint $table) {
            $table->id();
            $table->string('provider', 60); // meta_marketing, meta_lead_ads, whatsapp_cloud, google_ads, telephony
            $table->string('display_name', 150);
            $table->longText('credentials_encrypted')->nullable();
            $table->text('webhook_secret_encrypted')->nullable();
            $table->text('verify_token_encrypted')->nullable();
            $table->timestamp('token_expires_at')->nullable();
            $table->boolean('is_active')->default(false);
            $table->timestamp('last_health_check_at')->nullable();
            $table->text('last_error')->nullable();
            $table->foreignId('created_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['provider', 'is_active']);
        });

        Schema::create('marketing_accounts', function (Blueprint $table) {
            $table->id();
            $table->string('platform', 40); // meta, google_ads, whatsapp_cloud
            $table->string('account_name', 150);
            $table->string('external_account_id', 120)->nullable();
            $table->foreignId('api_integration_id')->nullable()->constrained('api_integrations')->nullOnDelete();
            $table->string('status', 30)->default('active');
            $table->json('metadata_json')->nullable();
            $table->timestamps();
        });

        Schema::create('campaigns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('marketing_account_id')->nullable()->constrained('marketing_accounts')->nullOnDelete();
            $table->foreignId('business_division_id')->nullable()->constrained('business_divisions')->nullOnDelete();
            $table->foreignId('assigned_employee_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('platform', 40); // facebook, instagram, google_ads, website, whatsapp
            $table->string('external_campaign_id', 120)->nullable()->index();
            $table->string('name', 200);
            $table->string('utm_campaign', 150)->nullable()->index();
            $table->decimal('budget', 14, 2)->default(0);
            $table->decimal('spend', 14, 2)->default(0);
            $table->unsignedBigInteger('impressions')->default(0);
            $table->unsignedBigInteger('clicks')->default(0);
            $table->unsignedInteger('leads_count')->default(0);
            $table->unsignedInteger('conversions_count')->default(0);
            $table->string('status', 30)->default('active');
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->timestamp('last_synced_at')->nullable();
            $table->timestamps();
        });

        Schema::create('webhook_logs', function (Blueprint $table) {
            $table->id();
            $table->string('provider', 60)->index();
            $table->string('event_type', 100)->nullable();
            $table->string('idempotency_key', 180)->nullable()->index();
            $table->boolean('signature_valid')->default(false);
            $table->unsignedSmallInteger('http_status')->default(200);
            $table->json('payload_json')->nullable();
            $table->string('processing_status', 40)->default('received');
            $table->text('error_message')->nullable();
            $table->timestamp('received_at')->useCurrent();
            $table->timestamps();
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 120)->index();
            $table->string('auditable_type', 150)->nullable();
            $table->unsignedBigInteger('auditable_id')->nullable();
            $table->json('old_values_json')->nullable();
            $table->json('new_values_json')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->index(['auditable_type', 'auditable_id']);
        });

        Schema::create('notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('type');
            $table->morphs('notifiable');
            $table->text('data');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('webhook_logs');
        Schema::dropIfExists('campaigns');
        Schema::dropIfExists('marketing_accounts');
        Schema::dropIfExists('api_integrations');
    }
};
