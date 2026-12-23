<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Digital Marketing & Ad Leads — ' . APP_NAME;
$activePage = 'marketing';
$campaigns = sbl_query_all('SELECT * FROM campaigns ORDER BY id DESC LIMIT 50');
$leads = sbl_query_all('SELECT id, name, phone, source, status, created_at FROM leads ORDER BY id DESC LIMIT 20');

require __DIR__ . '/includes/header.php';
?>
<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-megaphone-fill text-warning me-2"></i>Digital Marketing &amp; Ad Leads</h1>
    <p class="small text-secondary mb-0">Manage Facebook, Instagram Reels, Google Ads, WhatsApp &amp; Website campaigns.</p>
  </div>
  <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-3"><div class="sbl-kpi-card"><div class="small text-secondary">Campaigns</div><div class="h4 fw-bold mb-0"><?= count($campaigns) ?></div></div></div>
  <div class="col-6 col-md-3"><div class="sbl-kpi-card"><div class="small text-secondary">Recent Ad Leads</div><div class="h4 fw-bold mb-0"><?= count($leads) ?></div></div></div>
  <div class="col-6 col-md-3"><div class="sbl-kpi-card"><div class="small text-secondary">Channels</div><div class="h4 fw-bold mb-0">4</div></div></div>
  <div class="col-6 col-md-3"><div class="sbl-kpi-card"><div class="small text-secondary">Lead Capture</div><div class="h6 fw-bold text-success mb-0 mt-1">Active</div></div></div>
</div>

<div class="row g-3">
  <div class="col-lg-6">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3">Campaigns</h2>
      <?php if (empty($campaigns)): ?>
        <p class="text-secondary small mb-0">No campaigns found yet. Connect MySQL to manage live ad campaigns.</p>
      <?php else: ?>
        <div class="table-responsive"><table class="table table-sm small mb-0"><thead><tr><th>Name</th><th>Channel</th><th>Status</th></tr></thead><tbody>
        <?php foreach ($campaigns as $c): ?>
          <tr><td class="fw-semibold"><?= e($c['name'] ?? '—') ?></td><td><?= e($c['channel'] ?? '—') ?></td><td><span class="badge bg-primary-subtle text-primary"><?= e($c['status'] ?? 'active') ?></span></td></tr>
        <?php endforeach; ?>
        </tbody></table></div>
      <?php endif; ?>
    </div>
  </div>
  <div class="col-lg-6">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3">Latest Ad Leads</h2>
      <?php if (empty($leads)): ?>
        <p class="text-secondary small mb-0">No ad leads available yet.</p>
      <?php else: ?>
        <div class="table-responsive"><table class="table table-sm small mb-0"><thead><tr><th>Name</th><th>Phone</th><th>Source</th><th>Status</th></tr></thead><tbody>
        <?php foreach ($leads as $l): ?>
          <tr><td class="fw-semibold"><?= e($l['name'] ?? '—') ?></td><td><?= e($l['phone'] ?? '—') ?></td><td><?= e($l['source'] ?? 'ad') ?></td><td><span class="badge bg-light text-dark border"><?= e($l['status'] ?? 'new') ?></span></td></tr>
        <?php endforeach; ?>
        </tbody></table></div>
      <?php endif; ?>
    </div>
  </div>
</div>
<?php require __DIR__ . '/includes/footer.php'; ?>
