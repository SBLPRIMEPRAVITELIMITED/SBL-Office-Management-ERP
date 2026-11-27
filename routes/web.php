<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\CeoController;
use App\Http\Controllers\DeveloperController;
use App\Http\Controllers\FinanceController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\IntegrationController;
use App\Http\Controllers\LeadController;
use App\Http\Controllers\MarketingController;
use App\Http\Controllers\SalesController;
use App\Http\Controllers\TelecallerController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => auth()->check() ? redirect()->route('home') : redirect()->route('login'));

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.submit');
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');
    Route::post('/theme/toggle', [AuthController::class, 'toggleTheme'])->name('theme.toggle');
    Route::post('/notifications/{id}/read', [AuthController::class, 'markNotificationRead'])->name('notifications.read');

    // Company App Home Page (contains "Leads & Sales Management" box card)
    Route::get('/home', [HomeController::class, 'companyHome'])->name('home');

    // Leads & Sales Management 7-Step Automation Hub
    Route::get('/leads-sales', [HomeController::class, 'leadsAutomationHub'])->name('leads.automation');

    // Centralized CRM Leads
    Route::get('/leads', [LeadController::class, 'index'])->name('leads.index');
    Route::post('/leads', [LeadController::class, 'store'])->name('leads.store');
    Route::get('/leads/{lead}', [LeadController::class, 'show'])->name('leads.show');

    // Step 01: Digital Marketing Dashboard
    Route::middleware('role:digital_marketing_manager,digital_marketing_employee')->prefix('marketing')->name('marketing.')->group(function () {
        Route::get('/dashboard', [MarketingController::class, 'dashboard'])->name('dashboard');
        Route::post('/campaigns', [MarketingController::class, 'storeCampaign'])->name('campaigns.store');
        Route::post('/accounts/{account}/sync', [MarketingController::class, 'syncAccount'])->name('accounts.sync');
    });

    // Step 04: 10-Minute Sales Calling SLA & Telecaller Dashboard
    Route::middleware('role:sales_telecaller,sales_manager')->prefix('telecaller')->name('telecaller.')->group(function () {
        Route::get('/dashboard', [TelecallerController::class, 'dashboard'])->name('dashboard');
        Route::get('/queue.json', [TelecallerController::class, 'queueJson'])->name('queue.json');
        Route::get('/leads/{lead}', [TelecallerController::class, 'showLead'])->name('lead');
        Route::post('/tasks/{task}/start', [TelecallerController::class, 'startCall'])->name('tasks.start');
        Route::post('/tasks/{task}/complete', [TelecallerController::class, 'completeCall'])->name('tasks.complete');
    });

    // Step 05 & Final: Sales Executive Dashboard & Project Finalization
    Route::middleware('role:sales_executive,sales_manager')->prefix('sales')->name('sales.')->group(function () {
        Route::get('/dashboard', [SalesController::class, 'dashboard'])->name('dashboard');
        Route::get('/leads/{lead}', [SalesController::class, 'showLead'])->name('lead');
        Route::post('/leads/{lead}/finalize', [SalesController::class, 'finalize'])->name('finalize');
        Route::get('/projects', [SalesController::class, 'projects'])->name('projects');
    });

    // Step 06: Developer Discussion & Requirements Management Dashboard
    Route::middleware('role:developer,sales_manager')->prefix('developer')->name('developer.')->group(function () {
        Route::get('/dashboard', [DeveloperController::class, 'dashboard'])->name('dashboard');
        Route::get('/assignments/{assignment}', [DeveloperController::class, 'showAssignment'])->name('assignment');
        Route::post('/assignments/{assignment}/status', [DeveloperController::class, 'updateStatus'])->name('assignment.status');
        Route::post('/assignments/{assignment}/discussions', [DeveloperController::class, 'addDiscussion'])->name('assignment.discussions');
        Route::post('/assignments/{assignment}/requirements', [DeveloperController::class, 'submitRequirements'])->name('assignment.requirements');
    });

    // Finance Dashboard
    Route::middleware('role:finance_employee')->prefix('finance')->name('finance.')->group(function () {
        Route::get('/dashboard', [FinanceController::class, 'dashboard'])->name('dashboard');
        Route::post('/payments', [FinanceController::class, 'recordPayment'])->name('payments.store');
    });

    // API Integrations Hub (CEO & Marketing Manager)
    Route::middleware('role:digital_marketing_manager')->prefix('integrations')->name('integrations.')->group(function () {
        Route::get('/', [IntegrationController::class, 'index'])->name('index');
        Route::post('/', [IntegrationController::class, 'store'])->name('store');
        Route::post('/{integration}/test', [IntegrationController::class, 'testConnection'])->name('test');
    });

    // CEO Administration & Command Center
    Route::middleware('role:ceo')->prefix('ceo')->name('ceo.')->group(function () {
        Route::get('/dashboard', [CeoController::class, 'dashboard'])->name('dashboard');
        Route::get('/divisions', [CeoController::class, 'divisions'])->name('divisions');
        Route::post('/divisions', [CeoController::class, 'storeDivision'])->name('divisions.store');
        Route::post('/divisions/{division}/toggle', [CeoController::class, 'toggleDivision'])->name('divisions.toggle');
        Route::post('/business-models', [CeoController::class, 'storeBusinessModel'])->name('models.store');
        Route::get('/employees', [CeoController::class, 'employees'])->name('employees');
        Route::post('/employees', [CeoController::class, 'storeEmployee'])->name('employees.store');
        Route::post('/employees/{user}/toggle', [CeoController::class, 'toggleEmployee'])->name('employees.toggle');
        Route::get('/audit-logs', [CeoController::class, 'auditLogs'])->name('audit');
    });
});
