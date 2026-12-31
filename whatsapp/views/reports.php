<?php
if (!defined('SBL_WA_APP')) exit;
$monthStart = date('Y-m-01 00:00:00');
$rows = wa_ui_rows(
    "SELECT business_id, category, status, COUNT(*) AS cnt, COALESCE(SUM(unit_price), 0) AS total_charge
     FROM wa_messages WHERE created_at >= ? " . ($filterBizId > 0 ? 'AND business_id = ? ' : '') . "
     GROUP BY business_id, category, status ORDER BY business_id ASC, cnt DESC",
    $filterBizId > 0 ? [$monthStart, $filterBizId] : [$monthStart]
);
?>
<div class="sbl-panel">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-bar-chart-line-fill text-primary me-2"></i>API Usage Reports (<?= date('F Y') ?>)</h2>
    <span class="badge bg-light text-dark border">Business &amp; Category Wise</span>
  </div>
  <?php if (empty($rows)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-bar-chart-line"></i></span>
      <div class="fw-bold text-dark small mb-1">No usage records for <?= date('F Y') ?></div>
      <div class="text-secondary small mb-0">Business-wise and category-wise message counts and configurable charges appear here automatically.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead><tr><th>Business</th><th>Category</th><th>Status</th><th>Messages</th><th>Configurable Charge</th></tr></thead>
        <tbody>
          <?php foreach ($rows as $r): ?>
            <tr>
              <td class="fw-semibold"><?= e($bizMap[(int)$r['business_id']]['business_name'] ?? ('Biz #' . $r['business_id'])) ?></td>
              <td><?= e($r['category']) ?></td>
              <td><span class="badge bg-primary-subtle text-primary"><?= e($r['status']) ?></span></td>
              <td class="fw-bold"><?= number_format((int)$r['cnt']) ?></td>
              <td>₹<?= number_format((float)$r['total_charge'], 4) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
