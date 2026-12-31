<?php
if (!defined('SBL_WA_APP')) exit;

$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$monthStart = date('Y-m-01 00:00:00');

$totalBusinesses = count($businesses);
$totalNumbers = count($numbers);
$totalMsgs = (int)(wa_ui_rows("SELECT COUNT(*) AS c FROM wa_messages {$whereBiz}", $params)[0]['c'] ?? 0);
$monthParams = $filterBizId > 0 ? [$filterBizId, $monthStart] : [$monthStart];
$monthWhere = $filterBizId > 0 ? 'WHERE business_id = ? AND created_at >= ?' : 'WHERE created_at >= ?';
$monthMsgs = (int)(wa_ui_rows("SELECT COUNT(*) AS c FROM wa_messages {$monthWhere}", $monthParams)[0]['c'] ?? 0);
$queuedCount = (int)(wa_ui_rows("SELECT COUNT(*) AS c FROM wa_message_queue WHERE status = 'pending'")[0]['c'] ?? 0);
$recentMsgs = wa_ui_rows("SELECT * FROM wa_messages {$whereBiz} ORDER BY id DESC LIMIT 10", $params);
?>

<!-- KPI Summary Row -->
<div class="row g-3 mb-4">
  <div class="col-6 col-xl-3">
    <div class="sbl-wa-kpi">
      <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
        <div class="sbl-wa-kpi-label">Active Businesses</div>
        <span class="sbl-wa-kpi-icon bg-primary-subtle text-primary"><i class="bi bi-building"></i></span>
      </div>
      <div class="sbl-wa-kpi-val mb-1"><?= $totalBusinesses ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Multi-ERP isolated tenants</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-wa-kpi">
      <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
        <div class="sbl-wa-kpi-label">Business Numbers</div>
        <span class="sbl-wa-kpi-icon bg-success-subtle text-success"><i class="bi bi-whatsapp"></i></span>
      </div>
      <div class="sbl-wa-kpi-val text-success mb-1"><?= $totalNumbers ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Official Meta Cloud API</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-wa-kpi">
      <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
        <div class="sbl-wa-kpi-label">Messages This Month</div>
        <span class="sbl-wa-kpi-icon bg-info-subtle text-info-emphasis"><i class="bi bi-send-check-fill"></i></span>
      </div>
      <div class="sbl-wa-kpi-val text-primary mb-1"><?= $monthMsgs ?></div>
      <div class="text-secondary" style="font-size:0.72rem;"><?= number_format($totalMsgs) ?> total logged</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-wa-kpi">
      <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
        <div class="sbl-wa-kpi-label">Pending Queue Jobs</div>
        <span class="sbl-wa-kpi-icon bg-warning-subtle text-warning-emphasis"><i class="bi bi-hourglass-split"></i></span>
      </div>
      <div class="d-flex flex-wrap align-items-end justify-content-between gap-2">
        <div class="sbl-wa-kpi-val mb-0"><?= $queuedCount ?></div>
        <form method="post">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="run_worker_now">
          <button type="submit" class="btn btn-outline-dark btn-sm py-0 px-2" style="font-size:0.72rem;">
            <i class="bi bi-play-fill"></i> Run Worker
          </button>
        </form>
      </div>
    </div>
  </div>
</div>

<!-- 4-Step Setup Flow -->
<div class="mb-4">
  <div class="d-flex justify-content-between align-items-center mb-2">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-signpost-split text-success me-2"></i>Quick Setup Flow</h2>
    <span class="small text-secondary">Click any step to jump straight in</span>
  </div>
  <div class="sbl-wa-stepper">
    <a href="whatsapp_portal.php?section=accounts<?= $bizQuery ?>" class="sbl-wa-step-card">
      <span class="sbl-wa-step-num">1</span>
      <div>
        <div class="sbl-wa-step-title">Add Client Business</div>
        <div class="sbl-wa-step-desc">Register an ERP tenant &amp; connect its WABA account.</div>
      </div>
    </a>
    <a href="whatsapp_portal.php?section=numbers<?= $bizQuery ?>" class="sbl-wa-step-card">
      <span class="sbl-wa-step-num">2</span>
      <div>
        <div class="sbl-wa-step-title">Link Phone Number</div>
        <div class="sbl-wa-step-desc">Attach the official Meta Phone Number ID sender.</div>
      </div>
    </a>
    <a href="whatsapp_portal.php?section=templates<?= $bizQuery ?>" class="sbl-wa-step-card">
      <span class="sbl-wa-step-num">3</span>
      <div>
        <div class="sbl-wa-step-title">Create Template</div>
        <div class="sbl-wa-step-desc">Map approved templates with live chat preview.</div>
      </div>
    </a>
    <a href="whatsapp_portal.php?section=send<?= $bizQuery ?>" class="sbl-wa-step-card">
      <span class="sbl-wa-step-num">4</span>
      <div>
        <div class="sbl-wa-step-title">Send Test Message</div>
        <div class="sbl-wa-step-desc">Verify delivery in mock or live Cloud API mode.</div>
      </div>
    </a>
  </div>
</div>

<!-- Recent Activity -->
<div class="sbl-panel mb-3">
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-clock-history text-primary me-2"></i>Recent WhatsApp Activity</h2>
    <div class="d-flex gap-2">
      <a href="whatsapp_portal.php?section=send<?= $bizQuery ?>" class="btn btn-success btn-sm"><i class="bi bi-send me-1"></i>Send Message</a>
      <a href="whatsapp_portal.php?section=docs<?= $bizQuery ?>" class="btn btn-outline-secondary btn-sm"><i class="bi bi-book me-1"></i>API Docs</a>
    </div>
  </div>
  <?php if (empty($recentMsgs)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-chat-dots"></i></span>
      <div class="fw-bold text-dark small mb-1">No messages recorded yet</div>
      <div class="text-secondary small mb-3">Every outbound template, session message, and delivery status appears here.</div>
      <div class="d-flex flex-wrap justify-content-center gap-2">
        <a href="whatsapp_portal.php?section=accounts<?= $bizQuery ?>" class="btn btn-primary btn-sm"><i class="bi bi-building-add me-1"></i>Client Accounts</a>
        <a href="whatsapp_portal.php?section=templates<?= $bizQuery ?>" class="btn btn-outline-secondary btn-sm"><i class="bi bi-file-earmark-text me-1"></i>Preview Templates</a>
      </div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead><tr><th>#</th><th>Business</th><th>Recipient</th><th>Type</th><th>Mode</th><th>Status</th><th>Time</th></tr></thead>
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
              <td class="fw-semibold"><?= e($bn) ?></td>
              <td><code><?= e($m['recipient_phone']) ?></code></td>
              <td><?= e($m['message_type']) ?> / <?= e($m['category']) ?></td>
              <td><span class="badge bg-light text-dark border"><?= e(strtoupper((string)$m['api_mode'])) ?></span></td>
              <td><span class="badge <?= $badge ?>"><?= e($m['status']) ?></span></td>
              <td class="text-secondary text-nowrap"><?= e($m['created_at']) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
