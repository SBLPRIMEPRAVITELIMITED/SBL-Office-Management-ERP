<?php
declare(strict_types=1);

/**
 * SBL Office Management ERP — Core PHP 8.3+ Front Controller
 * Handles all /api/* REST endpoints; routes browser requests to login.php / index.php.
 */

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../app/Core/Database.php';
require_once __DIR__ . '/../app/Core/Response.php';
require_once __DIR__ . '/../app/Core/Router.php';

require_once __DIR__ . '/../app/Services/WebsiteLeadStore.php';
require_once __DIR__ . '/../app/Services/WhatsApp/bootstrap.php';
foreach (glob(__DIR__ . '/../app/Controllers/*.php') ?: [] as $controllerFile) {
    require_once $controllerFile;
}

use App\Controllers\AccountantController;
use App\Controllers\AuthController;
use App\Controllers\CeoController;
use App\Controllers\DeveloperController;
use App\Controllers\ExistingClientsController;
use App\Controllers\FinanceController;
use App\Controllers\HomeController;
use App\Controllers\IntegrationsController;
use App\Controllers\ItDevelopersController;
use App\Controllers\LeadsController;
use App\Controllers\ManagerController;
use App\Controllers\MarketingController;
use App\Controllers\PublicEnquiriesController;
use App\Controllers\SalesController;
use App\Controllers\StartupClientMaintenanceController;
use App\Controllers\StartupProductsController;
use App\Controllers\TelecallerController;
use App\Controllers\WebhooksController;
use App\Controllers\WhatsAppApiController;
use App\Core\Response;
use App\Core\Router;

$uri = $_SERVER['REQUEST_URI'] ?? '/';
$path = parse_url($uri, PHP_URL_PATH) ?: '/';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if (!str_starts_with($path, '/api')) {
    if (!empty($_SESSION['sbl_ceo_user'])) {
        header('Location: /index.php');
    } else {
        header('Location: /login.php');
    }
    exit;
}

$router = new Router();

$router->get('/api/health', static function (): void {
    Response::ok(['status' => 'ok', 'runtime' => 'PHP ' . PHP_VERSION]);
});

// Auth
$router->post('/api/auth/login', [AuthController::class, 'login']);
$router->get('/api/auth/me', [AuthController::class, 'me']);
$router->post('/api/auth/logout', [AuthController::class, 'logout']);

// Home & CEO
$router->get('/api/home/summary', [HomeController::class, 'summary']);
$router->get('/api/ceo/dashboard', [CeoController::class, 'dashboard']);
$router->get('/api/ceo/employees', [CeoController::class, 'employees']);
$router->get('/api/ceo/audit-logs', [CeoController::class, 'auditLogs']);

// Marketing & Leads
$router->get('/api/marketing/campaigns', [MarketingController::class, 'index']);
$router->post('/api/marketing/campaigns', [MarketingController::class, 'store']);
$router->get('/api/leads', [LeadsController::class, 'index']);
$router->get('/api/leads/:id', [LeadsController::class, 'show']);
$router->post('/api/leads', [LeadsController::class, 'store']);

// Telecaller, Sales, Delivery & Manager
$router->get('/api/telecaller/tasks', [TelecallerController::class, 'tasks']);
$router->get('/api/sales/pipeline', [SalesController::class, 'pipeline']);
$router->get('/api/developer/projects', [DeveloperController::class, 'index']);
$router->get('/api/it-developers/tracks', [ItDevelopersController::class, 'tracks']);
$router->get('/api/manager/dashboard', [ManagerController::class, 'dashboard']);

// Public Website Instant Form & Ads Lead Intake (key-protected server-to-server)
$router->get('/api/v1/public/enquiries/status', [PublicEnquiriesController::class, 'status']);
$router->post('/api/webhooks/website-lead', [PublicEnquiriesController::class, 'store']);
$router->post('/api/webhooks/website', [PublicEnquiriesController::class, 'store']);
$router->post('/api/v1/public/enquiries', [PublicEnquiriesController::class, 'store']);
$router->post('/api/v1/public/leads', [PublicEnquiriesController::class, 'store']);

// AMC, Startup Products, Finance & Integrations
$router->get('/api/existing-clients', [ExistingClientsController::class, 'index']);
$router->get('/api/startup-products/dashboard', [StartupProductsController::class, 'dashboard']);
$router->get('/api/startup-client-maintenance/dashboard', [StartupClientMaintenanceController::class, 'dashboard']);
$router->get('/api/accountant/summary', [AccountantController::class, 'summary']);
$router->get('/api/finance/dashboard', [FinanceController::class, 'dashboard']);
$router->get('/api/integrations', [IntegrationsController::class, 'index']);
$router->post('/api/webhooks/:provider', [WebhooksController::class, 'receive']);

// WhatsApp Business API Management (v1 external ERP endpoints + Meta webhooks)
$router->get('/api/v1/whatsapp/health', [WhatsAppApiController::class, 'health']);
$router->post('/api/v1/whatsapp/messages/send', [WhatsAppApiController::class, 'sendMessage']);
$router->post('/api/v1/whatsapp/messages/schedule', [WhatsAppApiController::class, 'scheduleMessage']);
$router->get('/api/v1/whatsapp/messages/:id', [WhatsAppApiController::class, 'getMessage']);
$router->get('/api/v1/whatsapp/messages', [WhatsAppApiController::class, 'listMessages']);
$router->get('/api/v1/whatsapp/templates', [WhatsAppApiController::class, 'listTemplates']);
$router->post('/api/v1/whatsapp/contacts/opt-out', [WhatsAppApiController::class, 'setOptOut']);
$router->post('/api/v1/whatsapp/contacts/opt-in', [WhatsAppApiController::class, 'setOptIn']);
$router->get('/api/v1/whatsapp/usage', [WhatsAppApiController::class, 'usage']);
$router->get('/api/v1/whatsapp/webhook', [WhatsAppApiController::class, 'verifyWebhook']);
$router->post('/api/v1/whatsapp/webhook', [WhatsAppApiController::class, 'receiveWebhook']);

$router->dispatch($method, $path);
