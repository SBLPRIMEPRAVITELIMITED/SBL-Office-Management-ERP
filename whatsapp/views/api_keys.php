<?php
if (!defined('SBL_WA_APP')) exit;
$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$keys = wa_ui_rows("SELECT id, client_id, business_id, key_name, key_prefix, monthly_limit, rate_limit_per_min, allowed_ips, is_active, last_used_at, expires_at FROM wa_api_keys {$whereBiz} ORDER BY id DESC LIMIT 100", $params);
?>
<div class="sbl-panel mb-3">
  <h2 class="h6 fw-bold mb-3"><i class="bi bi-shield-plus text-dark me-2"></i>Generate Client External REST API Key</h2>
  <form method="post" class="row g-2 small align-items-end">
    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
    <input type="hidden" name="action" value="create_api_key">
    <div class="col-md-3">
      <label class="form-label text-secondary fw-semibold mb-1">Business *</label>
      <select name="business_id" class="form-select form-select-sm" required>
        <option value="">Choose business...</option>
        <?php foreach ($businesses as $b): ?>
          <option value="<?= (int)$b['id'] ?>"><?= e($b['business_name']) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Key Label *</label>
      <input type="text" name="key_name" class="form-control form-control-sm" placeholder="Production ERP" required>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Monthly Limit</label>
      <input type="number" name="monthly_limit" value="2000" min="0" class="form-control form-control-sm">
    </div>
    <div class="col-md-1">
      <label class="form-label text-secondary fw-semibold mb-1">Req/Min</label>
      <input type="number" name="rate_limit_per_min" value="60" min="1" class="form-control form-control-sm">
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Allowed IPs</label>
      <input type="text" name="allowed_ips" class="form-control form-control-sm" placeholder="Optional CSV">
    </div>
    <div class="col-md-2">
      <button type="submit" class="btn btn-dark btn-sm w-100 fw-semibold">Generate Key</button>
    </div>
  </form>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Client API Keys (SHA-256 Hashed at Rest)</h2>
  <?php if (empty($keys)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-shield-lock"></i></span>
      <div class="fw-bold text-dark small mb-1">No client API keys generated yet</div>
      <div class="text-secondary small mb-0">Generate a scoped API key so external client ERPs can call <code>/api/v1/whatsapp/messages/send</code>.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead><tr><th>Business</th><th>Label</th><th>Key Prefix</th><th>Limits</th><th>Last Used</th><th>Status</th><th class="text-end">Access</th></tr></thead>
        <tbody>
          <?php foreach ($keys as $k): ?>
            <tr>
              <td><?= e($bizMap[(int)$k['business_id']]['business_name'] ?? ('Biz #' . $k['business_id'])) ?></td>
              <td class="fw-semibold"><?= e($k['key_name']) ?></td>
              <td><code><?= e($k['key_prefix']) ?></code></td>
              <td><?= number_format((int)$k['monthly_limit']) ?>/mo · <?= (int)$k['rate_limit_per_min'] ?>/min</td>
              <td class="text-secondary"><?= e($k['last_used_at'] ?: 'Never') ?></td>
              <td><span class="badge <?= !empty($k['is_active']) ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger' ?>"><?= !empty($k['is_active']) ? 'Enabled' : 'Disabled' ?></span></td>
              <td class="text-end">
                <form method="post" class="d-inline">
                  <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                  <input type="hidden" name="action" value="toggle_api_key">
                  <input type="hidden" name="key_id" value="<?= (int)$k['id'] ?>">
                  <input type="hidden" name="is_active" value="<?= !empty($k['is_active']) ? 0 : 1 ?>">
                  <button type="submit" class="btn btn-sm py-0 px-2 <?= !empty($k['is_active']) ? 'btn-outline-danger' : 'btn-outline-success' ?>">
                    <?= !empty($k['is_active']) ? 'Disable' : 'Enable' ?>
                  </button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
