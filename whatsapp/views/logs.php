<?php
if (!defined('SBL_WA_APP')) exit;
$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$logs = \App\Services\WhatsApp\WhatsAppDatabase::safeQuery("SELECT * FROM wa_system_logs {$whereBiz} ORDER BY id DESC LIMIT 120", $params);
?>
<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3"><i class="bi bi-journal-text text-dark me-2"></i>WhatsApp System &amp; Security Audit Logs</h2>
  <?php if (empty($logs)): ?>
    <p class="small text-secondary mb-0">No WhatsApp system logs recorded yet.</p>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm align-middle small mb-0">
        <thead class="table-light"><tr><th>Time</th><th>Level</th><th>Action</th><th>Actor</th><th>HTTP</th><th>IP</th><th>Context</th></tr></thead>
        <tbody>
          <?php foreach ($logs as $lg):
            $lvlCls = match ($lg['level']) {
                'error' => 'bg-danger text-white',
                'security' => 'bg-dark text-warning',
                'warning' => 'bg-warning-subtle text-dark',
                default => 'bg-info-subtle text-info',
            };
          ?>
            <tr>
              <td class="text-secondary text-nowrap"><?= e($lg['created_at']) ?></td>
              <td><span class="badge <?= $lvlCls ?>"><?= e($lg['level']) ?></span></td>
              <td class="fw-semibold"><?= e($lg['action']) ?></td>
              <td><?= e($lg['actor']) ?></td>
              <td><?= e($lg['http_status'] ?: '—') ?></td>
              <td><code><?= e($lg['ip_address'] ?: '—') ?></code></td>
              <td style="max-width:220px;" class="text-truncate"><code style="font-size:0.68rem;"><?= e($lg['context_json'] ?: '—') ?></code></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
