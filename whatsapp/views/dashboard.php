<?php
if (!defined('SBL_WA_APP')) exit;

$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$monthStart = date('Y-m-01 00:00:00');

$totalBusinesses = count($businesses);
$totalNumbers = count($numbers);
$totalMsgs = (int)(\App\Services\WhatsApp\WhatsAppDatabase::safeQuery("SELECT COUNT(*) AS c FROM wa_messages {$whereBiz}", $params)[0]['c'] ?? 0);
$monthParams = $filterBizId > 0 ? [$filterBizId, $monthStart] : [$monthStart];
$monthWhere = $filterBizId > 0 ? 'WHERE business_id = ? AND created_at >= ?' : 'WHERE created_at >= ?';
$monthMsgs = (int)(\App\Services\WhatsApp\WhatsAppDatabase::safeQuery("SELECT COUNT(*) AS c FROM wa_messages {$monthWhere}", $monthParams)[0]['c'] ?? 0);
$queuedCount = (int)(\App\Services\WhatsApp\WhatsAppDatabase::safeQuery("SELECT COUNT(*) AS c FROM wa_message_queue WHERE status = 'pending'")[0]['c'] ?? 0);
$recentMsgs = \App\Services\WhatsApp\WhatsAppDatabase::safeQuery("SELECT * FROM wa_messages {$whereBiz} ORDER BY id DESC LIMIT 10", $params);
?>
<div class="row g-3 mb-4">
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Active Businesses</div>
      <div class="h4 fw-bold text-dark mb-0"><?= $totalBusinesses ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Multi-ERP Isolated</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Business Numbers</div>
      <div class="h4 fw-bold text-success mb-0"><?= $totalNumbers ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Official Meta Cloud API</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Messages This Month</div>
      <div class="h4 fw-bold text-primary mb-0"><?= $monthMsgs ?></div>
      <div class="text-secondary" style="font-size:0.72rem;"><?= $totalMsgs ?> total logged</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Pending Queue Jobs</div>
      <div class="h4 fw-bold text-warning mb-0"><?= $queuedCount ?></div>
      <form method="post" class="mt-1">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="run_worker_now">
        <button type="submit" class="btn btn-outline-dark btn-sm py-0 px-2" style="font-size:0.7rem;">
          <i class="bi bi-play-fill"></i> Run Worker Now
        </button>
      </form>
    </div>
  </div>
</div>

<div class="sbl-panel mb-3">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-clock-history text-primary me-2"></i>Recent WhatsApp Activity</h2>
    <div class="d-flex gap-2">
      <a href="whatsapp_portal.php?section=send" class="btn btn-success btn-sm py-0">Send Message</a>
      <a href="whatsapp_portal.php?section=docs" class="btn btn-outline-secondary btn-sm py-0">API Docs</a>
    </div>
  </div>
  <?php if (empty($recentMsgs)): ?>
    <p class="text-secondary small mb-0">No messages recorded yet. Start by adding a Business in <strong>Client WhatsApp Accounts</strong>, registering a Phone Number ID, creating an approved template, and sending a Mock test message.</p>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light"><tr><th>#</th><th>Business</th><th>Recipient</th><th>Type</th><th>Mode</th><th>Status</th><th>Time</th></tr></thead>
        <tbody>
          <?php foreach ($recentMsgs as $m):
            $bn = $bizMap[(int)$m['business_id']]['business_name'] ?? ('Biz #' . $m['business_id']);
            $badge = match ($m['status']) {
                'read' => 'bg-success text-white',
                'delivered' => 'bg-success-subtle text-success',
                'sent' => 'bg-primary-subtle text-primary',
                'queued' => 'bg-warning-subtle text-dark',
                'blocked' => 'bg-dark text-white',
                default => 'bg-danger-subtle text-danger',
            };
          ?>
            <tr>
              <td><?= (int)$m['id'] ?></td>
              <td><?= e($bn) ?></td>
              <td><?= e($m['recipient_phone']) ?></td>
              <td><?= e($m['message_type']) ?> / <?= e($m['category']) ?></td>
              <td><span class="badge bg-light text-dark border"><?= e(strtoupper((string)$m['api_mode'])) ?></span></td>
              <td><span class="badge <?= $badge ?>"><?= e($m['status']) ?></span></td>
              <td class="text-secondary"><?= e($m['created_at']) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
