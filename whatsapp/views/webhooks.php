<?php
if (!defined('SBL_WA_APP')) exit;
$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$events = \App\Services\WhatsApp\WhatsAppDatabase::safeQuery("SELECT * FROM wa_webhook_events {$whereBiz} ORDER BY id DESC LIMIT 60", $params);
$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host = $_SERVER['HTTP_HOST'] ?? 'yourdomain.com';
$callbackUrl = "{$scheme}://{$host}/api/v1/whatsapp/webhook";
?>
<div class="row g-3 mb-3">
  <div class="col-lg-6">
    <div class="sbl-panel h-100">
      <h2 class="h6 fw-bold mb-2"><i class="bi bi-broadcast text-primary me-2"></i>Official Meta Webhook Endpoint</h2>
      <div class="small text-secondary mb-2">Paste this callback URL into Meta Developer App → WhatsApp → Configuration:</div>
      <div class="p-2 bg-light border rounded-2 mb-2"><code class="user-select-all"><?= e($callbackUrl) ?></code></div>
      <div class="small">
        <strong>Verify Token env:</strong> <code>WA_WEBHOOK_VERIFY_TOKEN</code> (<?= WA_WEBHOOK_VERIFY_TOKEN !== '' ? '<span class="text-success">Configured</span>' : '<span class="text-danger">Not set</span>' ?>)<br>
        <strong>HMAC Signature (`X-Hub-Signature-256`):</strong> <code>WA_APP_SECRET</code> (<?= WA_APP_SECRET !== '' ? '<span class="text-success">Configured</span>' : '<span class="text-warning">Optional in Mock Mode</span>' ?>)
      </div>
    </div>
  </div>
  <div class="col-lg-6">
    <div class="sbl-panel h-100 border-warning">
      <h2 class="h6 fw-bold mb-2"><i class="bi bi-lightning-fill text-warning me-2"></i>Simulate Delivery Status Webhook (Mock Test)</h2>
      <form method="post" class="row g-2 small">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="simulate_webhook">
        <div class="col-md-5"><input type="text" name="meta_message_id" class="form-control form-control-sm" placeholder="wamid.MOCK..." required></div>
        <div class="col-md-4"><input type="text" name="phone_number_id" class="form-control form-control-sm" placeholder="Phone Number ID"></div>
        <div class="col-md-3">
          <select name="webhook_status" class="form-select form-select-sm">
            <option value="delivered">Delivered</option>
            <option value="read">Read</option>
            <option value="failed">Failed</option>
          </select>
        </div>
        <div class="col-12"><button type="submit" class="btn btn-warning btn-sm w-100 fw-semibold">Trigger Mock Webhook</button></div>
      </form>
    </div>
  </div>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Recent Webhook Events</h2>
  <?php if (empty($events)): ?>
    <p class="small text-secondary mb-0">No webhook events received yet.</p>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm align-middle small mb-0">
        <thead class="table-light"><tr><th>#</th><th>Event</th><th>Meta Message ID</th><th>Sig Valid</th><th>Status</th><th>Received</th></tr></thead>
        <tbody>
          <?php foreach ($events as $ev): ?>
            <tr>
              <td><?= (int)$ev['id'] ?></td>
              <td class="fw-semibold"><?= e($ev['event_type']) ?></td>
              <td><code style="font-size:0.7rem;"><?= e($ev['meta_message_id'] ?: '—') ?></code></td>
              <td><?= !empty($ev['signature_valid']) ? '<span class="badge bg-success-subtle text-success">Valid</span>' : '<span class="badge bg-warning-subtle text-dark">Mock / Unverified</span>' ?></td>
              <td><?= e($ev['processing_status']) ?></td>
              <td class="text-secondary"><?= e($ev['received_at']) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
