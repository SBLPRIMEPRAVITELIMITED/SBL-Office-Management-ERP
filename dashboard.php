<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'CEO & Founder Dashboard — ' . APP_NAME;
$activePage = 'dashboard';

// Handle CEO Dashboard lock / unlock
if (isset($_GET['lock'])) {
    unset($_SESSION['sbl_ceo_portal_unlocked']);
    header('Location: dashboard.php');
    exit;
}

$lockError = '';
if (empty($_SESSION['sbl_ceo_portal_unlocked']) && $_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $lockError = 'Security token expired. Please try again.';
    } else {
        $ceoUser = trim((string)($_POST['ceo_username'] ?? ''));
        $ceoPass = (string)($_POST['ceo_password'] ?? '');
        if (strcasecmp($ceoUser, CEO_DASHBOARD_USER) === 0 && hash_equals(CEO_DASHBOARD_PASS, $ceoPass)) {
            $_SESSION['sbl_ceo_portal_unlocked'] = true;
            header('Location: dashboard.php');
            exit;
        }
        $lockError = 'Invalid CEO Dashboard username or password.';
    }
}

$ceoUnlocked = !empty($_SESSION['sbl_ceo_portal_unlocked']);

if (!$ceoUnlocked) {
    $csrf = sbl_csrf_token();
    require __DIR__ . '/includes/header.php';
    ?>
    <div class="d-flex align-items-center justify-content-center py-5">
      <div class="sbl-login-card" style="max-width:400px;width:100%;">
        <div class="text-center mb-3">
          <div class="sbl-brand-badge mx-auto mb-2" style="background:#9f0d24;">
            <i class="bi bi-lock-fill"></i>
          </div>
          <div class="sbl-founder-pill mb-2">Restricted Access</div>
          <h1 class="h5 fw-bold mb-1">CEO &amp; Founder Dashboard</h1>
          <p class="small text-secondary mb-0">Enter CEO portal credentials to view revenue &amp; total office operations.</p>
        </div>

        <?php if ($lockError !== ''): ?>
          <div class="alert alert-danger py-2 px-3 small d-flex align-items-center gap-2 mb-3">
            <i class="bi bi-exclamation-circle-fill flex-shrink-0"></i>
            <span><?= e($lockError) ?></span>
          </div>
        <?php endif; ?>

        <form method="post" action="dashboard.php" autocomplete="off">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <div class="mb-3">
            <label for="ceo_username" class="form-label small fw-semibold text-secondary mb-1">CEO Username</label>
            <div class="input-group input-group-sm">
              <span class="input-group-text bg-light text-secondary"><i class="bi bi-person-lock"></i></span>
              <input type="text" class="form-control" id="ceo_username" name="ceo_username" placeholder="Enter CEO username" required autofocus>
            </div>
          </div>
          <div class="mb-3">
            <label for="ceo_password" class="form-label small fw-semibold text-secondary mb-1">CEO Password</label>
            <div class="input-group input-group-sm">
              <span class="input-group-text bg-light text-secondary"><i class="bi bi-key"></i></span>
              <input type="password" class="form-control" id="ceo_password" name="ceo_password" placeholder="Enter CEO password" required>
            </div>
          </div>
          <button type="submit" class="btn btn-danger btn-sm w-100 fw-semibold py-2">
            <i class="bi bi-unlock-fill me-1"></i> Unlock CEO Dashboard
          </button>
        </form>

        <div class="text-center mt-3 small">
          <a href="index.php" class="text-decoration-none text-secondary">
            <i class="bi bi-arrow-left me-1"></i> Back to Office Home
          </a>
        </div>
      </div>
    </div>
    <?php
    require __DIR__ . '/includes/footer.php';
    exit;
}

$dbConnected = sbl_db() !== null;

// Safe sum helper for Revenue & Finance KPIs
function sbl_sum_safe(string $sql): float {
    $rows = sbl_query_all($sql);
    return (float)($rows[0]['total'] ?? 0);
}

$revenue = [
    'total_revenue' => sbl_sum_safe("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status IN ('paid','completed','received')"),
    'pending_dues'  => sbl_sum_safe("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status IN ('pending','due','partial')"),
    'expenses'      => sbl_sum_safe("SELECT COALESCE(SUM(amount), 0) AS total FROM accounting_entries WHERE type IN ('expense','debit')"),
];
$revenue['net_profit'] = $revenue['total_revenue'] - $revenue['expenses'];

$kpi = [
    'total_leads'      => sbl_count('leads'),
    'today_leads'      => sbl_count('leads', 'DATE(created_at) = CURDATE()'),
    'campaigns'        => sbl_count('campaigns'),
    'total_projects'   => sbl_count('projects'),
    'existing_clients' => sbl_count('existing_clients'),
    'startup_products' => sbl_count('startup_products'),
    'active_staff'     => sbl_count('users', 'is_active = 1'),
    'audit_events'     => sbl_count('audit_logs'),
];

$recentLeads = sbl_query_all(
    'SELECT id, name, phone, source, status, created_at FROM leads ORDER BY id DESC LIMIT 6'
);
$recentLogs = sbl_query_all(
    'SELECT id, action, entity_type, created_at FROM audit_logs ORDER BY id DESC LIMIT 6'
);
$departments = sbl_query_all(
    'SELECT r.name, r.slug, COUNT(ur.user_id) AS member_count
     FROM roles r
     LEFT JOIN user_roles ur ON ur.role_id = r.id
     GROUP BY r.id, r.name, r.slug
     ORDER BY member_count DESC, r.name ASC
     LIMIT 8'
);

require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-shield-lock-fill text-danger me-2"></i>CEO &amp; Founder Dashboard</h1>
    <p class="small text-secondary mb-0">
      Ordered executive view of Revenue, Sales Pipeline, Projects, Clients, Staff &amp; Audit Logs.
    </p>
  </div>
  <div class="d-flex gap-2">
    <a href="create_account.php" class="btn btn-dark btn-sm">
      <i class="bi bi-person-plus-fill me-1"></i> Create Account
    </a>
    <a href="index.php" class="btn btn-outline-secondary btn-sm">
      <i class="bi bi-grid-fill me-1"></i> Office Home
    </a>
    <a href="dashboard.php" class="btn btn-primary btn-sm">
      <i class="bi bi-arrow-clockwise me-1"></i> Refresh
    </a>
    <a href="dashboard.php?lock=1" class="btn btn-outline-danger btn-sm">
      <i class="bi bi-lock-fill me-1"></i> Lock Portal
    </a>
  </div>
</div>

<?php if (!$dbConnected): ?>
  <div class="alert alert-warning d-flex align-items-center gap-2 small mb-4">
    <i class="bi bi-database-exclamation fs-5 flex-shrink-0"></i>
    <div>
      <strong>MySQL not connected yet.</strong> Showing safe zero-state counters. Update <code>.env</code> or <code>config/config.php</code> with your Hostinger MySQL credentials to display live ERP data.
      <?php if (sbl_db_error() !== ''): ?>
        <div class="text-danger mt-1"><strong>Reason:</strong> <?= e(sbl_db_error()) ?></div>
      <?php endif; ?>
    </div>
  </div>
<?php endif; ?>

<!-- 1. Revenue & Finance Overview -->
<div class="mb-4">
  <h2 class="h6 fw-bold text-uppercase text-secondary mb-2" style="letter-spacing:.04em;">
    1. Revenue &amp; Finance Overview
  </h2>
  <div class="row g-3">
    <?php
    $revCards = [
        ['Total Revenue', '₹' . number_format($revenue['total_revenue'], 2), 'bi-currency-rupee', 'success', 'Paid & received payments'],
        ['Pending Dues', '₹' . number_format($revenue['pending_dues'], 2), 'bi-hourglass-split', 'warning', 'Awaiting collection'],
        ['Total Expenses', '₹' . number_format($revenue['expenses'], 2), 'bi-wallet2', 'danger', 'Recorded debits & costs'],
        ['Net Profit', '₹' . number_format($revenue['net_profit'], 2), 'bi-graph-up-arrow', 'primary', 'Revenue minus expenses'],
    ];
    foreach ($revCards as [$label, $value, $icon, $color, $sub]):
    ?>
      <div class="col-6 col-xl-3">
        <div class="sbl-kpi-card d-flex align-items-start justify-content-between gap-2">
          <div>
            <div class="small text-secondary mb-1"><?= e($label) ?></div>
            <div class="h4 fw-bold mb-1 text-<?= e($color) ?>"><?= e($value) ?></div>
            <div class="text-secondary" style="font-size:0.72rem;"><?= e($sub) ?></div>
          </div>
          <div class="sbl-icon-box bg-<?= e($color) ?>-subtle text-<?= e($color) ?>">
            <i class="bi <?= e($icon) ?>"></i>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
</div>

<!-- 2. Sales & Operations KPIs -->
<div class="mb-4" id="leads">
  <h2 class="h6 fw-bold text-uppercase text-secondary mb-2" style="letter-spacing:.04em;">
    2. Sales, Marketing &amp; Operations
  </h2>
  <div class="row g-3">
    <?php
    $opsCards = [
        ['Total Leads', $kpi['total_leads'], 'bi-funnel-fill', 'primary', $kpi['today_leads'] . ' added today'],
        ['Active Campaigns', $kpi['campaigns'], 'bi-megaphone-fill', 'info', 'Marketing & Ad channels'],
        ['Projects / Delivery', $kpi['total_projects'], 'bi-kanban-fill', 'success', 'Web · App · AI Agent'],
        ['Existing Clients', $kpi['existing_clients'], 'bi-shield-check', 'warning', 'AMC & Maintenance'],
        ['Startup Products', $kpi['startup_products'], 'bi-rocket-takeoff-fill', 'danger', 'Internal & Licensed'],
        ['Active Staff', $kpi['active_staff'], 'bi-people-fill', 'dark', 'All departments'],
        ['Audit Events', $kpi['audit_events'], 'bi-journal-check', 'secondary', 'Security & activity logs'],
        ['Portal Mode', 'CEO Locked', 'bi-lock-fill', 'danger', 'Protected Dashboard'],
    ];
    foreach ($opsCards as [$label, $value, $icon, $color, $sub]):
    ?>
      <div class="col-6 col-md-4 col-xl-3">
        <div class="sbl-kpi-card d-flex align-items-start justify-content-between gap-2">
          <div>
            <div class="small text-secondary mb-1"><?= e($label) ?></div>
            <div class="h4 fw-bold mb-1"><?= is_int($value) ? number_format($value) : e($value) ?></div>
            <div class="text-secondary" style="font-size:0.72rem;"><?= e($sub) ?></div>
          </div>
          <div class="sbl-icon-box bg-<?= e($color) ?>-subtle text-<?= e($color) ?>">
            <i class="bi <?= e($icon) ?>"></i>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
</div>

<!-- 3. Recent Leads & Departments -->
<h2 class="h6 fw-bold text-uppercase text-secondary mb-2" style="letter-spacing:.04em;" id="sales">
  3. Enquiries &amp; Departments
</h2>
<div class="row g-3 mb-4">
  <div class="col-lg-7">
    <div class="sbl-panel">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h3 class="h6 fw-bold mb-0"><i class="bi bi-person-lines-fill text-primary me-2"></i>Recent Enquiries / Leads</h3>
        <span class="badge bg-primary-subtle text-primary">Latest 6</span>
      </div>
      <?php if (empty($recentLeads)): ?>
        <div class="text-center py-4 text-secondary small">
          <i class="bi bi-inbox fs-3 d-block mb-1 opacity-50"></i>
          No lead records available yet. Connect MySQL to view live enquiries.
        </div>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>#</th>
                <th>Name</th>
                <th>Phone</th>
                <th>Source</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($recentLeads as $lead): ?>
                <tr>
                  <td><?= e($lead['id'] ?? '') ?></td>
                  <td class="fw-semibold"><?= e($lead['name'] ?? '—') ?></td>
                  <td><?= e($lead['phone'] ?? '—') ?></td>
                  <td><span class="badge bg-light text-dark border"><?= e($lead['source'] ?? 'web') ?></span></td>
                  <td><span class="badge bg-primary-subtle text-primary"><?= e($lead['status'] ?? 'new') ?></span></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    </div>
  </div>

  <div class="col-lg-5" id="projects">
    <div class="sbl-panel">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h3 class="h6 fw-bold mb-0"><i class="bi bi-diagram-3-fill text-success me-2"></i>Office Departments &amp; Roles</h3>
        <span class="badge bg-success-subtle text-success">RBAC</span>
      </div>
      <?php if (empty($departments)): ?>
        <div class="text-center py-4 text-secondary small">
          <i class="bi bi-people fs-3 d-block mb-1 opacity-50"></i>
          No department role counts available yet.
        </div>
      <?php else: ?>
        <ul class="list-group list-group-flush small">
          <?php foreach ($departments as $d): ?>
            <li class="list-group-item px-0 d-flex justify-content-between align-items-center">
              <span>
                <span class="fw-semibold"><?= e($d['name']) ?></span>
                <code class="text-secondary ms-1" style="font-size:0.7rem;"><?= e($d['slug']) ?></code>
              </span>
              <span class="badge bg-dark-subtle text-dark rounded-pill"><?= (int)$d['member_count'] ?></span>
            </li>
          <?php endforeach; ?>
        </ul>
      <?php endif; ?>
    </div>
  </div>
</div>

<!-- 4. Audit Logs & System Status -->
<h2 class="h6 fw-bold text-uppercase text-secondary mb-2" style="letter-spacing:.04em;" id="audit">
  4. Governance &amp; System Health
</h2>
<div class="row g-3">
  <div class="col-lg-7">
    <div class="sbl-panel">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h3 class="h6 fw-bold mb-0"><i class="bi bi-shield-check text-dark me-2"></i>Recent System Audit Logs</h3>
        <span class="badge bg-secondary-subtle text-secondary">Immutable</span>
      </div>
      <?php if (empty($recentLogs)): ?>
        <div class="text-center py-4 text-secondary small">
          <i class="bi bi-journal-text fs-3 d-block mb-1 opacity-50"></i>
          No audit logs found yet.
        </div>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>Action</th>
                <th>Entity</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($recentLogs as $log): ?>
                <tr>
                  <td class="fw-semibold"><?= e($log['action'] ?? '—') ?></td>
                  <td><?= e($log['entity_type'] ?? '—') ?></td>
                  <td class="text-secondary"><?= e($log['created_at'] ?? '—') ?></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    </div>
  </div>

  <div class="col-lg-5" id="amc">
    <div class="sbl-panel">
      <h3 class="h6 fw-bold mb-3"><i class="bi bi-cpu-fill text-primary me-2"></i>System Status &amp; Environment</h3>
      <ul class="list-group list-group-flush small">
        <li class="list-group-item px-0 d-flex justify-content-between">
          <span class="text-secondary">Runtime</span>
          <span class="fw-semibold">PHP <?= e(PHP_VERSION) ?></span>
        </li>
        <li class="list-group-item px-0 d-flex justify-content-between">
          <span class="text-secondary">Database</span>
          <span class="badge <?= $dbConnected ? 'bg-success' : 'bg-warning text-dark' ?>">
            <?= $dbConnected ? 'Connected (' . e(DB_NAME) . ')' : 'Not Connected' ?>
          </span>
        </li>
        <li class="list-group-item px-0 d-flex justify-content-between">
          <span class="text-secondary">Portal Access</span>
          <span class="fw-semibold text-danger">CEO Unlocked</span>
        </li>
        <li class="list-group-item px-0 d-flex justify-content-between">
          <span class="text-secondary">Timezone</span>
          <span class="fw-semibold">Asia/Kolkata (IST)</span>
        </li>
      </ul>
    </div>
  </div>
</div>

<?php require __DIR__ . '/includes/footer.php'; ?>
