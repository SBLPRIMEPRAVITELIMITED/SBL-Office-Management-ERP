<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Total Office Management Operations Dashboard — ' . APP_NAME;
$activePage = 'dashboard';

$dbConnected = sbl_db() !== null;

// Core office-wide KPIs (safe even when MySQL is offline or tables aren't imported yet)
$kpi = [
    'total_leads'      => sbl_count('leads'),
    'today_leads'      => sbl_count('leads', 'DATE(created_at) = CURDATE()'),
    'campaigns'        => sbl_count('campaigns'),
    'active_staff'     => sbl_count('users', 'is_active = 1'),
    'total_projects'   => sbl_count('projects'),
    'audit_events'     => sbl_count('audit_logs'),
    'startup_products' => sbl_count('startup_products'),
    'existing_clients' => sbl_count('existing_clients'),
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
    <h1 class="h4 fw-bold mb-1">Total Office Management Operations Dashboard</h1>
    <p class="small text-secondary mb-0">
      CEO Founder Portal · Unified live view of Marketing, Sales, Calling SLA, Development, AMC, Staff &amp; Audit.
    </p>
  </div>
  <div class="d-flex gap-2">
    <a href="index.php" class="btn btn-outline-secondary btn-sm">
      <i class="bi bi-grid-fill me-1"></i> Office Home
    </a>
    <a href="dashboard.php" class="btn btn-primary btn-sm">
      <i class="bi bi-arrow-clockwise me-1"></i> Refresh
    </a>
  </div>
</div>

<?php if (!$dbConnected): ?>
  <div class="alert alert-warning d-flex align-items-center gap-2 small mb-4">
    <i class="bi bi-database-exclamation fs-5 flex-shrink-0"></i>
    <div>
      <strong>MySQL not connected yet.</strong> Showing safe zero-state counters. Update <code>php/.env</code> or <code>php/config/config.php</code> with your Hostinger / XAMPP MySQL credentials to display live ERP data.
    </div>
  </div>
<?php endif; ?>

<!-- Top KPI Strip -->
<div class="row g-3 mb-4" id="leads">
  <?php
  $cards = [
      ['Total Leads', $kpi['total_leads'], 'bi-funnel-fill', 'primary', $kpi['today_leads'] . ' added today'],
      ['Active Campaigns', $kpi['campaigns'], 'bi-megaphone-fill', 'info', 'Marketing & Ad channels'],
      ['Projects / Delivery', $kpi['total_projects'], 'bi-kanban-fill', 'success', 'Web · App · AI Agent'],
      ['Active Staff', $kpi['active_staff'], 'bi-people-fill', 'dark', 'CEO & Office team'],
      ['Existing Clients', $kpi['existing_clients'], 'bi-shield-check', 'warning', 'AMC & Maintenance'],
      ['Startup Products', $kpi['startup_products'], 'bi-rocket-takeoff-fill', 'danger', 'Internal & Licensed'],
      ['Audit Events', $kpi['audit_events'], 'bi-journal-check', 'secondary', 'Security & activity logs'],
      ['Portal Mode', 'CEO Only', 'bi-lock-fill', 'primary', 'Single Founder Access'],
  ];
  foreach ($cards as [$label, $value, $icon, $color, $sub]):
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

<!-- Middle Section: Recent Leads & Departments -->
<div class="row g-3 mb-4" id="sales">
  <div class="col-lg-7">
    <div class="sbl-panel">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-person-lines-fill text-primary me-2"></i>Recent Enquiries / Leads</h2>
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
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-diagram-3-fill text-success me-2"></i>Office Departments &amp; Roles</h2>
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

<!-- Bottom Section: Audit Logs & System Health -->
<div class="row g-3" id="audit">
  <div class="col-lg-7">
    <div class="sbl-panel">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-shield-check text-dark me-2"></i>Recent System Audit Logs</h2>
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
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-cpu-fill text-primary me-2"></i>System Status &amp; Environment</h2>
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
          <span class="fw-semibold text-primary">CEO Founder Only</span>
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
