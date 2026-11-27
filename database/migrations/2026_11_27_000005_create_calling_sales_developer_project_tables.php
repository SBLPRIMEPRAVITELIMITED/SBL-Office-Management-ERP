<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('calling_tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('assigned_telecaller_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('qualified_at');
            $table->timestamp('due_at')->index();
            $table->timestamp('call_started_at')->nullable();
            $table->timestamp('call_completed_at')->nullable();
            $table->string('status', 30)->default('pending')->index(); // pending, in_progress, completed, overdue, escalated, cancelled
            $table->boolean('is_overdue')->default(false)->index();
            $table->foreignId('escalated_to_manager_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('escalated_at')->nullable();
            $table->unsignedTinyInteger('priority')->default(1);
            $table->timestamps();
        });

        Schema::create('call_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('calling_task_id')->constrained('calling_tasks')->cascadeOnDelete();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('telecaller_id')->constrained('users')->cascadeOnDelete();
            $table->string('outcome', 50); // interested, highly_interested, need_more_info, callback_required, not_interested, no_answer, invalid_number, do_not_contact
            $table->boolean('is_project_interested')->nullable();
            $table->boolean('is_price_acceptable')->nullable();
            $table->decimal('expected_budget', 14, 2)->nullable();
            $table->boolean('developer_discussion_required')->default(false);
            $table->text('additional_requirements')->nullable();
            $table->text('notes')->nullable();
            $table->string('recording_path')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->unsignedInteger('duration_seconds')->nullable();
            $table->timestamps();
        });

        Schema::create('sales_followups', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('followup_type', 40)->default('call');
            $table->timestamp('scheduled_at')->index();
            $table->timestamp('completed_at')->nullable();
            $table->string('status', 30)->default('pending');
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('developer_assignments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('developer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('assigned_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('status', 50)->default('new_discussion_request')->index();
            $table->unsignedTinyInteger('priority')->default(1);
            $table->timestamp('assigned_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('developer_discussions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('developer_assignment_id')->constrained('developer_assignments')->cascadeOnDelete();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('developer_id')->constrained('users')->cascadeOnDelete();
            $table->string('discussion_channel', 40)->default('phone');
            $table->text('summary');
            $table->text('technical_notes')->nullable();
            $table->timestamp('discussed_at')->useCurrent();
            $table->timestamps();
        });

        Schema::create('project_requirements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('developer_assignment_id')->constrained('developer_assignments')->cascadeOnDelete();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('developer_id')->constrained('users')->cascadeOnDelete();
            $table->string('customer_name', 160);
            $table->string('customer_phone', 40);
            $table->string('business_division_name', 150);
            $table->string('project_name', 200);
            $table->text('project_description');
            $table->json('required_features_json')->nullable();
            $table->string('technology_preferences', 255)->nullable();
            $table->decimal('expected_budget', 14, 2)->nullable();
            $table->string('delivery_timeline', 120)->nullable();
            $table->text('additional_requirements')->nullable();
            $table->text('developer_notes')->nullable();
            $table->decimal('proposed_price', 14, 2)->nullable();
            $table->string('proposal_document_path')->nullable();
            $table->timestamp('submitted_to_sales_at')->nullable();
            $table->timestamps();
        });

        Schema::create('project_proposals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_requirement_id')->constrained('project_requirements')->cascadeOnDelete();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('created_by_user_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedSmallInteger('version')->default(1);
            $table->string('title', 200);
            $table->text('scope_summary')->nullable();
            $table->decimal('proposed_amount', 14, 2);
            $table->string('currency', 10)->default('INR');
            $table->string('document_path')->nullable();
            $table->string('status', 40)->default('submitted');
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
        });

        Schema::create('quotations', function (Blueprint $table) {
            $table->id();
            $table->string('quotation_number', 50)->unique();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('project_proposal_id')->nullable()->constrained('project_proposals')->nullOnDelete();
            $table->foreignId('sales_executive_id')->constrained('users')->cascadeOnDelete();
            $table->decimal('proposed_amount', 14, 2);
            $table->decimal('final_amount', 14, 2);
            $table->decimal('discount_amount', 14, 2)->default(0);
            $table->string('negotiation_status', 40)->default('initial');
            $table->string('customer_approval_status', 40)->default('pending');
            $table->string('final_sales_status', 40)->default('project_pending');
            $table->text('notes')->nullable();
            $table->date('valid_until')->nullable();
            $table->timestamps();
        });

        Schema::create('projects', function (Blueprint $table) {
            $table->id();
            $table->string('project_code', 40)->unique();
            $table->foreignId('lead_id')->unique()->constrained('leads')->cascadeOnDelete();
            $table->foreignId('business_division_id')->constrained('business_divisions');
            $table->foreignId('quotation_id')->nullable()->constrained('quotations')->nullOnDelete();
            $table->foreignId('sales_executive_id')->constrained('users');
            $table->foreignId('developer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('project_name', 200);
            $table->decimal('confirmed_amount', 14, 2);
            $table->string('advance_payment_status', 30)->default('unpaid');
            $table->string('handover_status', 40)->default('pending_handover');
            $table->timestamp('confirmed_at')->useCurrent();
            $table->timestamp('handed_over_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained('projects')->cascadeOnDelete();
            $table->foreignId('lead_id')->constrained('leads')->cascadeOnDelete();
            $table->foreignId('recorded_by_user_id')->constrained('users');
            $table->string('payment_type', 30)->default('advance');
            $table->decimal('amount', 14, 2);
            $table->string('currency', 10)->default('INR');
            $table->string('payment_method', 50)->nullable();
            $table->string('reference_number', 100)->nullable();
            $table->string('status', 30)->default('verified');
            $table->timestamp('paid_at')->useCurrent();
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
        Schema::dropIfExists('projects');
        Schema::dropIfExists('quotations');
        Schema::dropIfExists('project_proposals');
        Schema::dropIfExists('project_requirements');
        Schema::dropIfExists('developer_discussions');
        Schema::dropIfExists('developer_assignments');
        Schema::dropIfExists('sales_followups');
        Schema::dropIfExists('call_logs');
        Schema::dropIfExists('calling_tasks');
    }
};
