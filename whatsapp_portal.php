<?php
declare(strict_types=1);

define('SBL_WA_APP', true);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/app/Core/Database.php';
require_once __DIR__ . '/app/Services/WhatsApp/bootstrap.php';

sbl_require_ceo();

$menuItems = [
    'dashboard'     => ['WhatsApp Dashboard', 'bi-speedometer2'],
    'accounts'      => ['Client WhatsApp Accounts', 'bi-building'],
    'numbers'       => ['Business Number Management', 'bi-telephone-fill'],
    'credentials'   => ['API Credentials', 'bi-key-fill'],
    'api_keys'      => ['Client API Keys', 'bi-shield-lock-fill'],
    'contacts'      => ['Customer Contacts', 'bi-person-lines-fill'],
    'templates'     => ['Message Templates', 'bi-file-earmark-text-fill'],
    'send'          => ['Send Messages', 'bi-send-fill'],
    'scheduling'    => ['Automatic Message Scheduling', 'bi-calendar-event-fill'],
    'history'       => ['Message History', 'bi-clock-history'],
    'webhooks'      => ['Webhooks', 'bi-broadcast'],
    'reports'       => ['API Usage Reports', 'bi-bar-chart-line-fill'],
    'subscriptions' => ['Subscriptions', 'bi-layers-fill'],
    'billing'       => ['Billing', 'bi-receipt'],
    'logs'          => ['System Logs', 'bi-journal-text'],
    'docs'          => ['Integration Documentation', 'bi-book-fill'],
];

$section = trim((string)($_GET['section'] ?? 'dashboard'));
if (!isset($menuItems[$section])) {
    $section = 'dashboard';
}

$filterBizId = max(0, (int)($_GET['business_id'] ?? 0));
$dbReady = sbl_db() !== null;

require __DIR__ . '/whatsapp/actions.php';

// Shared lookup datasets for dropdowns & business-wise filtering
$clients = sbl_query_all('SELECT id, client_name FROM existing_clients ORDER BY client_name ASC LIMIT 200');
$businesses = sbl_query_all('SELECT * FROM wa_businesses ORDER BY id DESC LIMIT 200');
$bizMap = [];
foreach ($businesses as $b) {
    $bizMap[(int)$b['id']] = $b;
}
$clientMap = [];
foreach ($clients as $c) {
    $clientMap[(int)$c['id']] = (string)$c['client_name'];
}

$accounts = sbl_query_all('SELECT * FROM wa_accounts ORDER BY id DESC LIMIT 200');
$numbers  = sbl_query_all('SELECT * FROM wa_phone_numbers ORDER BY is_default DESC, id DESC LIMIT 200');
$csrf = sbl_csrf_token();

$pageTitle = $menuItems[$section][0] . ' — WhatsApp Business API Management';
$activePage = 'whatsapp';
require __DIR__ . '/includes/header.php';
?>
<link href="assets/css/whatsapp.css" rel="stylesheet">

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
  <div>
    <h1 class="h4 fw-bold mb-0"><i class="bi bi-whatsapp text-success me-2"></i>WhatsApp Business API Management</h1>
    <div class="small text-secondary">Centralized multi-client official Meta Cloud API platform · Default Mode: <span class="badge <?= WA_DEFAULT_MODE === 'live' ? 'bg-danger' : 'bg-warning text-dark' ?>"><?= strtoupper(WA_DEFAULT_MODE) ?></span></div>
  </div>
  <div class="d-flex flex-wrap align-items-center gap-2">
    <form method="get" action="whatsapp_portal.php" class="d-flex align-items-center gap-2">
      <input type="hidden" name="section" value="<?= e($section) ?>">
      <select name="business_id" class="form-select form-select-sm" onchange="this.form.submit()" style="max-width:230px;">
        <option value="0">All Businesses (Isolated)</option>
        <?php foreach ($businesses as $b): ?>
          <option value="<?= (int)$b['id'] ?>" <?= $filterBizId === (int)$b['id'] ? 'selected' : '' ?>>
            <?= e($b['business_name']) ?> (<?= e($b['erp_type']) ?>)
          </option>
        <?php endforeach; ?>
      </select>
    </form>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
  </div>
</div>

<?php if (!$dbReady): ?>
  <div class="alert alert-warning py-2 px-3 small mb-3">
    <i class="bi bi-database-exclamation me-1"></i>
    <strong>MySQL not connected yet.</strong> Once Hostinger / XAMPP <code>.env</code> is connected, all 15 WhatsApp module tables auto-install via <code>database/migrations/002_whatsapp_module.sql</code>.
  </div>
<?php endif; ?>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<?php if ($revealedApiKey !== ''): ?>
  <div class="alert alert-dark py-2 px-3 small mb-3">
    <div class="fw-bold text-warning mb-1"><i class="bi bi-shield-exclamation me-1"></i>Copy Client API Key Now (shown only once — stored as SHA-256 hash):</div>
    <code class="text-white user-select-all fs-6"><?= e($revealedApiKey) ?></code>
  </div>
<?php endif; ?>

<?php if ($revealedVerifyToken !== ''): ?>
  <div class="alert alert-info py-2 px-3 small mb-3">
    <div class="fw-bold mb-1"><i class="bi bi-broadcast me-1"></i>Meta Webhook Verify Token (copy now — encrypted at rest):</div>
    <code class="user-select-all"><?= e($revealedVerifyToken) ?></code>
  </div>
<?php endif; ?>

<div class="sbl-wa-layout">
  <aside class="sbl-wa-sidebar">
    <ul class="sbl-wa-nav">
      <?php foreach ($menuItems as $slug => [$label, $icon]): ?>
        <li>
          <a href="whatsapp_portal.php?section=<?= e($slug) ?><?= $filterBizId > 0 ? '&business_id=' . $filterBizId : '' ?>"
             class="<?= $section === $slug ? 'active' : '' ?>">
            <i class="bi <?= e($icon) ?>"></i>
            <span><?= e($label) ?></span>
          </a>
        </li>
      <?php endforeach; ?>
    </ul>
  </aside>

  <section class="min-w-0">
    <?php
    $viewFile = __DIR__ . '/whatsapp/views/' . $section . '.php';
    if (is_file($viewFile)) {
        require $viewFile;
    }
    ?>
  </section>
</div>

<?php require __DIR__ . '/includes/footer.php'; ?>
