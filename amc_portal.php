<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Existing Clients & AMC — ' . APP_NAME;
$activePage = 'amc';
$clients = sbl_query_all('SELECT * FROM existing_clients ORDER BY id DESC LIMIT 50');

require __DIR__ . '/includes/header.php';
?>
<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-shield-check text-success me-2"></i>Existing Clients &amp; AMC</h1>
    <p class="small text-secondary mb-0">Track delivered Websites, Apps, AI Agents, AMC renewals &amp; support tickets.</p>
  </div>
  <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">AMC Clients</div><div class="h4 fw-bold mb-0"><?= count($clients) ?></div></div></div>
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Support</div><div class="h6 fw-bold text-success mb-0 mt-1">Active Maintenance</div></div></div>
  <div class="col-12 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Renewal Alerts</div><div class="h6 fw-bold text-warning mb-0 mt-1">30-Day Reminder</div></div></div>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Client AMC Directory</h2>
  <?php if (empty($clients)): ?>
    <p class="text-secondary small mb-0">No existing AMC client records yet.</p>
  <?php else: ?>
    <div class="table-responsive"><table class="table table-sm small mb-0"><thead><tr><th>Client</th><th>Service</th><th>AMC End</th><th>Status</th></tr></thead><tbody>
    <?php foreach ($clients as $cl): ?>
      <tr><td class="fw-semibold"><?= e($cl['name'] ?? $cl['client_name'] ?? '—') ?></td><td><?= e($cl['service_type'] ?? '—') ?></td><td><?= e($cl['amc_end_date'] ?? '—') ?></td><td><span class="badge bg-success-subtle text-success"><?= e($cl['status'] ?? 'active') ?></span></td></tr>
    <?php endforeach; ?>
    </tbody></table></div>
  <?php endif; ?>
</div>
<?php require __DIR__ . '/includes/footer.php'; ?>
