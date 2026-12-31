<?php
if (!defined('SBL_WA_APP')) exit;
$q = trim((string)($_GET['q'] ?? ''));
$stFilter = trim((string)($_GET['status'] ?? ''));
$conds = [];
$params = [];
if ($filterBizId > 0) { $conds[] = 'business_id = ?'; $params[] = $filterBizId; }
if ($stFilter !== '') { $conds[] = 'status = ?'; $params[] = $stFilter; }
if ($q !== '') { $conds[] = '(recipient_phone LIKE ? OR meta_message_id LIKE ? OR rendered_body LIKE ?)'; $params[] = "%{$q}%"; $params[] = "%{$q}%"; $params[] = "%{$q}%"; }
$where = empty($conds) ? '' : 'WHERE ' . implode(' AND ', $conds);
$msgs = \App\Services\WhatsApp\WhatsAppDatabase::safeQuery("SELECT * FROM wa_messages {$where} ORDER BY id DESC LIMIT 150", $params);
?>
<div class="sbl-panel">
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-clock-history text-primary me-2"></i>Message History (Isolated by Business)</h2>
    <form method="get" class="d-flex flex-wrap gap-2">
      <input type="hidden" name="section" value="history">
      <input type="hidden" name="business_id" value="<?= $filterBizId ?>">
      <select name="status" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
        <option value="">All Statuses</option>
        <?php foreach (['queued', 'sent', 'delivered', 'read', 'failed', 'blocked'] as $s): ?>
          <option value="<?= $s ?>" <?= $stFilter === $s ? 'selected' : '' ?>><?= ucfirst($s) ?></option>
        <?php endforeach; ?>
      </select>
      <input type="text" name="q" value="<?= e($q) ?>" class="form-control form-control-sm" style="width:200px;" placeholder="Search phone / ID / text">
      <button type="submit" class="btn btn-outline-secondary btn-sm">Filter</button>
    </form>
  </div>
  <?php if (empty($msgs)): ?>
    <p class="small text-secondary mb-0">No messages match your filter.</p>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light"><tr><th>#</th><th>Business</th><th>Recipient</th><th>Message Preview</th><th>Source</th><th>Meta ID</th><th>Status</th><th>Charge</th><th>Time</th></tr></thead>
        <tbody>
          <?php foreach ($msgs as $m): ?>
            <tr>
              <td><?= (int)$m['id'] ?></td>
              <td><?= e($bizMap[(int)$m['business_id']]['business_name'] ?? ('Biz #' . $m['business_id'])) ?></td>
              <td><?= e($m['recipient_phone']) ?></td>
              <td style="max-width:220px;" class="text-truncate" title="<?= e($m['rendered_body']) ?>"><?= e($m['rendered_body']) ?></td>
              <td><span class="badge bg-light text-dark border"><?= e($m['source_erp']) ?></span></td>
              <td><code style="font-size:0.68rem;"><?= e($m['meta_message_id'] ?: '—') ?></code></td>
              <td><span class="badge bg-primary-subtle text-primary"><?= e($m['status']) ?></span></td>
              <td><?= e($m['currency']) ?> <?= number_format((float)$m['unit_price'], 4) ?></td>
              <td class="text-secondary text-nowrap"><?= e($m['created_at']) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
