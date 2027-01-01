<?php
declare(strict_types=1);

define('SBL_WA_APP', true);
define('SBL_WA_UI_ONLY', true);

require_once __DIR__ . '/includes/auth.php';

sbl_require_portal('whatsapp', null, 'WhatsApp Business API Management');

/**
 * Pure frontend UI helper while database is detached.
 * Returns an empty dataset with zero database connections.
 */
function wa_ui_rows(string $sql = '', array $params = []): array
{
    return [];
}

$menuItems = [
    'dashboard'     => ['WhatsApp Dashboard', 'bi-speedometer2', 'Overview of businesses, message activity, queue health & quick setup.'],
    'accounts'      => ['Client WhatsApp Accounts', 'bi-building', 'Manage isolated client businesses and Meta WABA connections.'],
    'numbers'       => ['Business Number Management', 'bi-telephone-fill', 'Register official Meta Phone Number IDs and default senders.'],
    'credentials'   => ['API Credentials', 'bi-key-fill', 'Store and rotate AES-256-GCM encrypted Meta access tokens.'],
    'api_keys'      => ['Client API Keys', 'bi-shield-lock-fill', 'Generate scoped SHA-256 REST API keys for external ERPs.'],
    'contacts'      => ['Customer Contacts', 'bi-person-lines-fill', 'Manage customer phone records, tags & opt-in/opt-out consent.'],
    'templates'     => ['Message Templates', 'bi-file-earmark-text-fill', 'Create and preview approved WhatsApp message templates.'],
    'send'          => ['Send Messages', 'bi-send-fill', 'Send template or session messages with live WhatsApp preview.'],
    'scheduling'    => ['Automatic Message Scheduling', 'bi-calendar-event-fill', 'Automate once, daily, weekly, or monthly WhatsApp reminders.'],
    'history'       => ['Message History', 'bi-clock-history', 'Search and filter outbound delivery logs isolated by business.'],
    'webhooks'      => ['Webhooks', 'bi-broadcast', 'Configure Meta delivery callbacks and test mock status events.'],
    'reports'       => ['API Usage Reports', 'bi-bar-chart-line-fill', 'Review monthly business-wise and category-wise usage totals.'],
    'subscriptions' => ['Subscriptions', 'bi-layers-fill', 'Configure custom plans, limits & per-message pricing rules.'],
    'billing'       => ['Billing', 'bi-receipt', 'Generate client-wise monthly invoices and track payments.'],
    'logs'          => ['System Logs', 'bi-journal-text', 'Inspect security, audit, API, and error event history.'],
    'docs'          => ['Integration Documentation', 'bi-book-fill', 'REST API reference, cURL/PHP snippets & Hostinger cron setup.'],
];

$menuGroups = [
    'Overview' => ['dashboard'],
    'Accounts & Security' => ['accounts', 'numbers', 'credentials', 'api_keys'],
    'Messaging & Automation' => ['contacts', 'templates', 'send', 'scheduling', 'history'],
    'Webhooks & Analytics' => ['webhooks', 'reports', 'logs'],
    'Plans & Billing' => ['subscriptions', 'billing'],
    'Developer' => ['docs'],
];

$section = trim((string)($_GET['section'] ?? 'dashboard'));
if (!isset($menuItems[$section])) {
    $section = 'dashboard';
}

$orderedSlugs = array_keys($menuItems);
$currentIndex = (int)array_search($section, $orderedSlugs, true);
$prevSlug = $currentIndex > 0 ? $orderedSlugs[$currentIndex - 1] : null;
$nextSlug = $currentIndex < count($orderedSlugs) - 1 ? $orderedSlugs[$currentIndex + 1] : null;

$filterBizId = max(0, (int)($_GET['business_id'] ?? 0));
$bizQuery = $filterBizId > 0 ? '&business_id=' . $filterBizId : '';

require __DIR__ . '/whatsapp/actions.php';

// Frontend-only datasets (zero DB connection while designing UI/UX)
$clients = [];
$businesses = [];
$bizMap = [];
$clientMap = [];
$accounts = [];
$numbers = [];
$csrf = sbl_csrf_token();

$pageTitle = $menuItems[$section][0] . ' — WhatsApp Business API Management';
$activePage = 'whatsapp';
require __DIR__ . '/includes/header.php';
?>
<link href="assets/css/whatsapp.css?v=3" rel="stylesheet">

<div class="sbl-wa-scope">
  <!-- Hero Banner -->
  <div class="sbl-wa-hero mb-3">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div class="d-flex align-items-center gap-3 min-w-0">
        <span class="sbl-wa-hero-icon">
          <i class="bi bi-whatsapp"></i>
        </span>
        <div class="min-w-0">
          <h1 class="h4 fw-bold mb-1">WhatsApp Business API Management</h1>
          <div class="sbl-wa-hero-subtitle mb-2">
            Centralized multi-client official Meta Cloud API console for SBL ERP products
          </div>
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span class="sbl-wa-chip <?= WA_DEFAULT_MODE === 'live' ? 'sbl-wa-chip-live' : 'sbl-wa-chip-mock' ?>">
              <i class="bi <?= WA_DEFAULT_MODE === 'live' ? 'bi-broadcast' : 'bi-cpu' ?>"></i>
              <?= strtoupper(WA_DEFAULT_MODE) ?> MODE
            </span>
            <span class="sbl-wa-chip sbl-wa-chip-ok">
              <i class="bi bi-palette2"></i>
              Frontend UI/UX
            </span>
            <span class="sbl-wa-chip sbl-wa-chip-offline">
              <i class="bi bi-grid-1x2"></i>
              <?= ($currentIndex + 1) ?> / <?= count($menuItems) ?> Modules
            </span>
          </div>
        </div>
      </div>

      <div class="d-flex flex-wrap align-items-center gap-2">
        <form method="get" action="whatsapp_portal.php" class="d-flex align-items-center gap-2">
          <input type="hidden" name="section" value="<?= e($section) ?>">
          <select name="business_id" class="form-select form-select-sm sbl-wa-hero-select" aria-label="Filter by business" onchange="this.form.submit()">
            <option value="0">All Businesses (Isolated)</option>
            <?php foreach ($businesses as $b): ?>
              <option value="<?= (int)$b['id'] ?>" <?= $filterBizId === (int)$b['id'] ? 'selected' : '' ?>>
                <?= e($b['business_name']) ?> (<?= e($b['erp_type']) ?>)
              </option>
            <?php endforeach; ?>
          </select>
        </form>
        <a href="index.php" class="sbl-wa-hero-btn">
          <i class="bi bi-arrow-left"></i> All Portals
        </a>
      </div>
    </div>
  </div>

  <?php if ($flashMsg !== ''): ?>
    <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small rounded-3 mb-3 d-flex align-items-center gap-2">
      <i class="bi <?= $flashType === 'success' ? 'bi-check-circle-fill' : ($flashType === 'danger' ? 'bi-exclamation-triangle-fill' : 'bi-info-circle-fill') ?>"></i>
      <span><?= e($flashMsg) ?></span>
    </div>
  <?php endif; ?>

  <?php if ($revealedApiKey !== ''): ?>
    <div class="alert alert-dark py-2 px-3 small rounded-3 mb-3">
      <div class="fw-bold text-warning mb-1"><i class="bi bi-shield-exclamation me-1"></i>Copy Client API Key Now (shown only once — stored as SHA-256 hash):</div>
      <code class="text-white user-select-all fs-6"><?= e($revealedApiKey) ?></code>
    </div>
  <?php endif; ?>

  <?php if ($revealedVerifyToken !== ''): ?>
    <div class="alert alert-info py-2 px-3 small rounded-3 mb-3">
      <div class="fw-bold mb-1"><i class="bi bi-broadcast me-1"></i>Meta Webhook Verify Token (copy now — encrypted at rest):</div>
      <code class="user-select-all"><?= e($revealedVerifyToken) ?></code>
    </div>
  <?php endif; ?>

  <!-- Top Options Selector Bar (NO left sidebar) -->
  <div class="sbl-wa-options-bar mb-3">
    <div class="d-flex align-items-center gap-3 min-w-0">
      <span class="sbl-wa-section-icon">
        <i class="bi <?= e($menuItems[$section][1]) ?>"></i>
      </span>
      <div class="min-w-0">
        <div class="sbl-wa-options-kicker">Selected Option · <?= ($currentIndex + 1) ?> of <?= count($menuItems) ?></div>
        <div class="sbl-wa-options-title text-truncate"><?= e($menuItems[$section][0]) ?></div>
        <div class="sbl-wa-options-desc text-truncate"><?= e($menuItems[$section][2]) ?></div>
      </div>
    </div>

    <div class="sbl-wa-options-controls">
      <a href="<?= $prevSlug !== null ? 'whatsapp_portal.php?section=' . e($prevSlug) . $bizQuery : '#' ?>"
         class="sbl-wa-nav-step <?= $prevSlug === null ? 'disabled' : '' ?>"
         title="<?= $prevSlug !== null ? 'Previous: ' . e($menuItems[$prevSlug][0]) : 'First option' ?>"
         aria-label="Previous option">
        <i class="bi bi-chevron-left"></i>
      </a>

      <form method="get" action="whatsapp_portal.php" class="d-flex align-items-center gap-2 flex-grow-1" style="max-width:340px;">
        <label for="waSectionSelect" class="small fw-semibold text-secondary text-nowrap mb-0 d-none d-sm-inline">
          Options:
        </label>
        <select id="waSectionSelect" name="section" class="form-select form-select-sm sbl-wa-options-select w-100" aria-label="WhatsApp section options" onchange="this.form.submit()">
          <?php foreach ($menuGroups as $groupName => $slugs): ?>
            <optgroup label="<?= e($groupName) ?>">
              <?php foreach ($slugs as $slug): ?>
                <option value="<?= e($slug) ?>" <?= $section === $slug ? 'selected' : '' ?>>
                  <?= e($menuItems[$slug][0]) ?>
                </option>
              <?php endforeach; ?>
            </optgroup>
          <?php endforeach; ?>
        </select>
        <?php if ($filterBizId > 0): ?>
          <input type="hidden" name="business_id" value="<?= $filterBizId ?>">
        <?php endif; ?>
        <noscript><button type="submit" class="btn btn-dark btn-sm">Go</button></noscript>
      </form>

      <a href="<?= $nextSlug !== null ? 'whatsapp_portal.php?section=' . e($nextSlug) . $bizQuery : '#' ?>"
         class="sbl-wa-nav-step <?= $nextSlug === null ? 'disabled' : '' ?>"
         title="<?= $nextSlug !== null ? 'Next: ' . e($menuItems[$nextSlug][0]) : 'Last option' ?>"
         aria-label="Next option">
        <i class="bi bi-chevron-right"></i>
      </a>
    </div>
  </div>

  <!-- Active Full-Width Module View -->
  <section class="min-w-0">
    <?php
    $viewFile = __DIR__ . '/whatsapp/views/' . $section . '.php';
    if (is_file($viewFile)) {
        require $viewFile;
    }
    ?>
  </section>
</div>

<script>
  document.addEventListener('click', function (ev) {
    const btn = ev.target.closest('[data-wa-copy]');
    if (!btn) return;
    const targetId = btn.getAttribute('data-wa-copy');
    const el = targetId ? document.getElementById(targetId) : null;
    if (!el) return;
    const text = el.textContent || '';
    const orig = btn.innerHTML;
    navigator.clipboard?.writeText(text).then(function () {
      btn.innerHTML = '<i class="bi bi-check2 me-1"></i>Copied';
      setTimeout(function () { btn.innerHTML = orig; }, 1600);
    }).catch(function () {
      btn.textContent = 'Select & Ctrl+C';
      setTimeout(function () { btn.innerHTML = orig; }, 2000);
    });
  });
</script>

<?php require __DIR__ . '/includes/footer.php'; ?>
