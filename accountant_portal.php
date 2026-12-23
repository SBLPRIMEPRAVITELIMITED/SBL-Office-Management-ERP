<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Accountant Portal — ' . APP_NAME;
$activePage = 'accountant';
$entries = sbl_query_all('SELECT * FROM accounting_entries ORDER BY id DESC LIMIT 50');

require __DIR__ . '/includes/header.php';
?>
<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-calculator-fill text-info me-2"></i>Accountant Portal</h1>
    <p class="small text-secondary mb-0">Confidential payments, salaries, office rent, expenses &amp; profit balances.</p>
  </div>
  <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Ledger Entries</div><div class="h4 fw-bold mb-0"><?= count($entries) ?></div></div></div>
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Tracking</div><div class="h6 fw-bold mb-0 mt-1">Cash · UPI · Bank</div></div></div>
  <div class="col-12 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Access</div><div class="h6 fw-bold text-danger mb-0 mt-1">Accounts Team</div></div></div>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Recent Accounting Entries</h2>
  <?php if (empty($entries)): ?>
    <p class="text-secondary small mb-0">No accounting entries recorded yet.</p>
  <?php else: ?>
    <div class="table-responsive"><table class="table table-sm small mb-0"><thead><tr><th>Description</th><th>Type</th><th>Amount</th><th>Date</th></tr></thead><tbody>
    <?php foreach ($entries as $en): ?>
      <tr><td class="fw-semibold"><?= e($en['description'] ?? '—') ?></td><td><?= e($en['type'] ?? '—') ?></td><td><?= e($en['amount'] ?? '0') ?></td><td><?= e($en['created_at'] ?? '—') ?></td></tr>
    <?php endforeach; ?>
    </tbody></table></div>
  <?php endif; ?>
</div>
<?php require __DIR__ . '/includes/footer.php'; ?>
