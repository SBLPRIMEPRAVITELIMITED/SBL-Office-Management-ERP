<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Sales Employees Portal — ' . APP_NAME;
$activePage = 'sales';
$pipeline = sbl_query_all("SELECT id, name, phone, source, status, created_at FROM leads WHERE status IN ('qualified','quoted','negotiation','confirmed','won') ORDER BY id DESC LIMIT 50");

require __DIR__ . '/includes/header.php';
?>
<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-cart-check-fill text-danger me-2"></i>Sales Employees Portal</h1>
    <p class="small text-secondary mb-0">Manage qualified pipeline, quotations, approvals &amp; client confirmations.</p>
  </div>
  <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Pipeline Deals</div><div class="h4 fw-bold mb-0"><?= count($pipeline) ?></div></div></div>
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Tracks</div><div class="h6 fw-bold mb-0 mt-1">Web · App · AI Agent</div></div></div>
  <div class="col-12 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Stage</div><div class="h6 fw-bold text-primary mb-0 mt-1">Quotations &amp; Closing</div></div></div>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Sales Pipeline</h2>
  <?php if (empty($pipeline)): ?>
    <p class="text-secondary small mb-0">No sales pipeline deals yet. Qualified leads from Telecaller &amp; Marketing appear here.</p>
  <?php else: ?>
    <div class="table-responsive"><table class="table table-sm small mb-0"><thead><tr><th>Name</th><th>Phone</th><th>Source</th><th>Status</th></tr></thead><tbody>
    <?php foreach ($pipeline as $p): ?>
      <tr><td class="fw-semibold"><?= e($p['name'] ?? '—') ?></td><td><?= e($p['phone'] ?? '—') ?></td><td><?= e($p['source'] ?? '—') ?></td><td><span class="badge bg-success-subtle text-success"><?= e($p['status'] ?? 'qualified') ?></span></td></tr>
    <?php endforeach; ?>
    </tbody></table></div>
  <?php endif; ?>
</div>
<?php require __DIR__ . '/includes/footer.php'; ?>
