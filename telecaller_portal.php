<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Leads Telecaller Employees — ' . APP_NAME;
$activePage = 'telecaller';
$tasks = sbl_query_all('SELECT * FROM calling_tasks ORDER BY due_at ASC LIMIT 50');

require __DIR__ . '/includes/header.php';
?>
<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-telephone-outbound-fill text-primary me-2"></i>Leads Telecaller Employees</h1>
    <p class="small text-secondary mb-0">10-Minute Calling SLA queue, follow-ups &amp; handoff to Sales Team.</p>
  </div>
  <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Call Queue</div><div class="h4 fw-bold mb-0"><?= count($tasks) ?></div></div></div>
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">SLA Target</div><div class="h4 fw-bold text-danger mb-0">10 Min</div></div></div>
  <div class="col-12 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Status</div><div class="h6 fw-bold text-success mb-0 mt-1">Ready for Calls</div></div></div>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Calling SLA Queue</h2>
  <?php if (empty($tasks)): ?>
    <p class="text-secondary small mb-0">No pending calling tasks yet. Incoming leads will appear here automatically once MySQL is connected.</p>
  <?php else: ?>
    <div class="table-responsive"><table class="table table-sm small mb-0"><thead><tr><th>Lead ID</th><th>Due At</th><th>Status</th></tr></thead><tbody>
    <?php foreach ($tasks as $t): ?>
      <tr><td><?= e($t['lead_id'] ?? '—') ?></td><td><?= e($t['due_at'] ?? '—') ?></td><td><span class="badge bg-warning-subtle text-dark"><?= e($t['status'] ?? 'pending') ?></span></td></tr>
    <?php endforeach; ?>
    </tbody></table></div>
  <?php endif; ?>
</div>
<?php require __DIR__ . '/includes/footer.php'; ?>
