<?php
declare(strict_types=1);

define('SBL_WA_APP', true);

require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/app/Services/WhatsApp/bootstrap.php';

use App\Services\WhatsApp\WhatsAppDatabase;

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
$dbReady = WhatsAppDatabase::connection() !== null;
$waDbError = $dbReady ? '' : WhatsAppDatabase::lastError();
$waEnvStatus = WhatsAppDatabase::envConfigStatus();
$waDbStatus = $dbReady ? WhatsAppDatabase::migrationStatus() : ['tables' => [], 'applied' => [], 'pending' => []];
$waTableCounts = $dbReady ? WhatsAppDatabase::tableRowCounts() : [];

require __DIR__ . '/whatsapp/actions.php';

// Optional read-only cross-lookup from main ERP DB for linking existing SBL clients
$clients = sbl_query_all('SELECT id, client_name FROM existing_clients ORDER BY client_name ASC LIMIT 200');

// All WhatsApp records live strictly in the separate WhatsApp database (database/Whatsapp business APi/)
$businesses = WhatsAppDatabase::safeQuery('SELECT * FROM wa_businesses ORDER BY id DESC LIMIT 200');
$bizMap = [];
foreach ($businesses as $b) {
    $bizMap[(int)$b['id']] = $b;
}
$clientMap = [];
foreach ($clients as $c) {
    $clientMap[(int)$c['id']] = (string)$c['client_name'];
}

$accounts = WhatsAppDatabase::safeQuery('SELECT * FROM wa_accounts ORDER BY id DESC LIMIT 200');
$numbers  = WhatsAppDatabase::safeQuery('SELECT * FROM wa_phone_numbers ORDER BY is_default DESC, id DESC LIMIT 200');
$csrf = sbl_csrf_token();

$pageTitle = $menuItems[$section][0] . ' — WhatsApp Business API Management';
$activePage = 'whatsapp';
require __DIR__ . '/includes/header.php';
?>
<link href="assets/css/whatsapp.css?v=2" rel="stylesheet">

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
  <div>
    <h1 class="h4 fw-bold mb-0"><i class="bi bi-whatsapp text-success me-2"></i>WhatsApp Business API Management</h1>
    <div class="small text-secondary">
      Centralized multi-client official Meta Cloud API platform · Default Mode: <span class="badge <?= WA_DEFAULT_MODE === 'live' ? 'bg-danger' : 'bg-warning text-dark' ?>"><?= strtoupper(WA_DEFAULT_MODE) ?></span>
      · Separate DB: <span class="badge <?= $dbReady ? 'bg-success' : 'bg-secondary' ?>"><?= $dbReady ? 'CONNECTED (' . e(WA_DB_NAME) . ')' : 'NOT CONNECTED' ?></span>
    </div>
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
    <strong>Separate WhatsApp database not connected yet.</strong>
    Configure <code>WA_DB_HOST</code>, <code>WA_DB_PORT</code>, <code>WA_DB_DATABASE</code>, <code>WA_DB_USERNAME</code>, and <code>WA_DB_PASSWORD</code> in <code>.env</code>, then run <code>php "database/Whatsapp business APi/migrate.php" --seed</code> (or import <code>database/Whatsapp business APi/schema.sql</code> in phpMyAdmin).
    <div class="mt-2 pt-2 border-top border-warning-subtle d-flex flex-wrap gap-2 align-items-center">
      <span class="badge <?= ($waEnvStatus['root_env_exists'] || $waEnvStatus['parent_env_exists']) ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger' ?>">
        .env file: <?= ($waEnvStatus['root_env_exists'] || $waEnvStatus['parent_env_exists']) ? 'Found' : 'Missing on server' ?>
      </span>
      <span class="badge bg-light text-dark border">
        Target: <?= e($waEnvStatus['target_host']) ?>:<?= e($waEnvStatus['target_port']) ?> / <?= e($waEnvStatus['target_database']) ?>
      </span>
      <?php foreach ($waEnvStatus['keys'] as $envKey => $isSet): ?>
        <span class="badge <?= $isSet ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary' ?>">
          <?= e($envKey) ?>: <?= $isSet ? 'SET' : 'MISSING' ?>
        </span>
      <?php endforeach; ?>
    </div>
    <?php if ($waDbError !== ''): ?>
      <div class="mt-2 text-secondary"><strong>Diagnostic:</strong> <?= e($waDbError) ?></div>
    <?php endif; ?>
  </div>
<?php else: ?>
  <details class="bg-white border rounded-3 px-3 py-2 small mb-3">
    <summary class="fw-semibold text-success" style="cursor:pointer;">
      <i class="bi bi-database-check me-1"></i>
      Database Inspector: <code><?= e($waEnvStatus['target_database']) ?></code> · <?= count($waDbStatus['tables']) ?> table(s) · <?= count($waDbStatus['applied']) ?> applied / <?= count($waDbStatus['pending']) ?> pending migration(s)
    </summary>
    <div class="mt-2 pt-2 border-top">
      <?php if (!empty($waDbStatus['pending'])): ?>
        <form method="post" class="mb-2">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="run_wa_migrations">
          <button type="submit" class="btn btn-success btn-sm py-0 px-2">
            <i class="bi bi-play-fill me-1"></i>Run Pending Migrations (<?= count($waDbStatus['pending']) ?>)
          </button>
        </form>
      <?php endif; ?>
      <div class="d-flex flex-wrap gap-2">
        <?php foreach ($waTableCounts as $tbl => $cnt): ?>
          <span class="badge bg-light text-dark border fw-normal">
            <code><?= e($tbl) ?></code>: <strong><?= $cnt >= 0 ? number_format($cnt) : 'err' ?></strong>
          </span>
        <?php endforeach; ?>
      </div>
    </div>
  </details>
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

<div class="sbl-wa-options-bar mb-3">
  <div class="d-flex align-items-center gap-2 min-w-0">
    <span class="sbl-wa-section-icon">
      <i class="bi <?= e($menuItems[$section][1]) ?>"></i>
    </span>
    <div class="min-w-0">
      <div class="text-secondary" style="font-size:0.68rem;line-height:1.1;">Selected Option</div>
      <div class="fw-bold text-dark small text-truncate"><?= e($menuItems[$section][0]) ?></div>
    </div>
  </div>
  <form method="get" action="whatsapp_portal.php" class="sbl-wa-options-form d-flex align-items-center gap-2">
    <label for="waSectionSelect" class="small fw-semibold text-secondary text-nowrap mb-0">
      <i class="bi bi-list-ul me-1"></i>Options:
    </label>
    <select id="waSectionSelect" name="section" class="form-select form-select-sm" aria-label="WhatsApp section options" onchange="this.form.submit()">
      <?php foreach ($menuItems as $slug => [$label, $icon]): ?>
        <option value="<?= e($slug) ?>" <?= $section === $slug ? 'selected' : '' ?>>
          <?= e($label) ?>
        </option>
      <?php endforeach; ?>
    </select>
    <?php if ($filterBizId > 0): ?>
      <input type="hidden" name="business_id" value="<?= $filterBizId ?>">
    <?php endif; ?>
    <noscript><button type="submit" class="btn btn-dark btn-sm">Go</button></noscript>
  </form>
</div>

<section class="min-w-0">
  <?php
  $viewFile = __DIR__ . '/whatsapp/views/' . $section . '.php';
  if (is_file($viewFile)) {
      require $viewFile;
  }
  ?>
</section>

<?php require __DIR__ . '/includes/footer.php'; ?>
