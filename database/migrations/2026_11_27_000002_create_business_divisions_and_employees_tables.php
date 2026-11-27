<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('business_divisions', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique();
            $table->string('name', 150);
            $table->string('slug', 150)->unique();
            $table->text('description')->nullable();
            $table->boolean('requires_developer_option')->default(true);
            $table->unsignedSmallInteger('default_sla_minutes')->default(10);
            $table->json('budget_ranges_json')->nullable();
            $table->json('i18n_labels_json')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('business_models', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_division_id')->constrained()->cascadeOnDelete();
            $table->string('code', 80);
            $table->string('name', 150);
            $table->string('slug', 150);
            $table->text('description')->nullable();
            $table->json('i18n_labels_json')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['business_division_id', 'slug']);
        });

        Schema::create('services', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_division_id')->constrained()->cascadeOnDelete();
            $table->foreignId('business_model_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 150);
            $table->string('slug', 150);
            $table->decimal('base_price', 14, 2)->nullable();
            $table->string('currency', 10)->default('INR');
            $table->text('description')->nullable();
            $table->json('i18n_labels_json')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->unique(['business_division_id', 'slug']);
        });

        Schema::create('employees', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('employee_code', 40)->unique();
            $table->string('department', 100);
            $table->string('designation', 120);
            $table->foreignId('primary_division_id')->nullable()->constrained('business_divisions')->nullOnDelete();
            $table->boolean('is_available_for_calls')->default(false);
            $table->boolean('is_available_for_dev')->default(false);
            $table->time('shift_start')->nullable();
            $table->time('shift_end')->nullable();
            $table->unsignedInteger('max_active_leads')->default(25);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employees');
        Schema::dropIfExists('services');
        Schema::dropIfExists('business_models');
        Schema::dropIfExists('business_divisions');
    }
};
