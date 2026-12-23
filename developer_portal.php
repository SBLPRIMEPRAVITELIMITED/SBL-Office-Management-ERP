<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'IT Developers Portal — ' . APP_NAME;
$activePage = 'developer';
$projects = sbl_query_all('SELECT * FROM projects ORDER BY id DESC LIMIT 50');

require __DIR__ . '/includes/header.php';
?>
<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-code-square text-dark me-2"></i>IT Developers Portal</h1>
    <p class="small text-secondary mb-0">Confirmed client builds across Web, Mobile App &amp; AI Agent Automation tracks.</p>
  </div>
  <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Active Projects</div><div class="h4 fw-bold mb-0"><?= count($projects) ?></div></div></div>
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Dev Tracks</div><div class="h6 fw-bold mb-0 mt-1">Web · App · AI Agent</div></div></div>
  <div class="col-12 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Workflow</div><div class="h6 fw-bold text-info mb-0 mt-1">10-Stage Delivery</div></div></div>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Projects Queue</h2>
  <?php if (empty($projects)): ?>
    <p class="text-secondary small mb-0">No development projects assigned yet.</p>
  <?php else: ?>
    <div class="table-responsive"><table class="table table-sm small mb-0"><thead><tr><th>#</th><th>Title</th><th>Track</th><th>Status</th></tr></thead><tbody>
    <?php foreach ($projects as $pr): ?>
      <tr><td><?= e($pr['id'] ?? '') ?></td><td class="fw-semibold"><?= e($pr['title'] ?? $pr['name'] ?? '—') ?></td><td><?= e($pr['track'] ?? '—') ?></td><td><span class="badge bg-info-subtle text-info"><?= e($pr['status'] ?? 'in_progress') ?></span></td></tr>
    <?php endforeach; ?>
    </tbody></table></div>
  <?php endif; ?>
</div>
<?php require __DIR__ . '/includes/footer.php'; ?>
