<?php
if (!defined('SBL_WA_APP')) exit;
$creds = wa_ui_rows('SELECT id, business_id, account_id, app_id, token_preview, token_expires_at, is_active, rotated_at FROM wa_credentials ORDER BY id DESC LIMIT 100');
?>
<div class="sbl-panel mb-3 border-primary">
  <h2 class="h6 fw-bold mb-2"><i class="bi bi-shield-lock-fill text-primary me-2"></i>Store Encrypted Meta API Credentials (AES-256-GCM)</h2>
  <p class="small text-secondary mb-3">Raw tokens and app secrets are encrypted server-side before saving to MySQL and are <strong>never</strong> returned to the browser.</p>
  <form method="post" class="row g-2 small">
    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
    <input type="hidden" name="action" value="save_credential">
    <div class="col-md-3">
      <label class="form-label text-secondary fw-semibold mb-1">WABA Account *</label>
      <select name="account_id" class="form-select form-select-sm" required>
        <option value="">Choose account...</option>
        <?php foreach ($accounts as $a): ?>
          <option value="<?= (int)$a['id'] ?>"><?= e($a['display_name']) ?> (<?= e($a['waba_id']) ?>)</option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Meta App ID</label>
      <input type="text" name="app_id" class="form-control form-control-sm" placeholder="Optional">
    </div>
    <div class="col-md-3">
      <label class="form-label text-secondary fw-semibold mb-1">System User Access Token *</label>
      <input type="password" name="access_token" class="form-control form-control-sm" placeholder="EAAG..." required autocomplete="new-password">
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">App Secret</label>
      <input type="password" name="app_secret" class="form-control form-control-sm" placeholder="For HMAC" autocomplete="new-password">
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Token Expiry</label>
      <input type="datetime-local" name="token_expires_at" class="form-control form-control-sm">
    </div>
    <div class="col-12 pt-1">
      <button type="submit" class="btn btn-primary btn-sm fw-semibold">Encrypt &amp; Save Credentials (Rotates Previous Active Key)</button>
    </div>
  </form>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Stored Credentials (Masked Previews Only)</h2>
  <?php if (empty($creds)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-key"></i></span>
      <div class="fw-bold text-dark small mb-1">No credentials saved yet</div>
      <div class="text-secondary small mb-0">Mock mode works without Meta credentials. Live tokens are encrypted server-side with AES-256-GCM.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm align-middle small mb-0">
        <thead><tr><th>Business</th><th>App ID</th><th>Token Preview</th><th>Expires</th><th>Rotated</th><th>Status</th></tr></thead>
        <tbody>
          <?php foreach ($creds as $cr): ?>
            <tr>
              <td><?= e($bizMap[(int)$cr['business_id']]['business_name'] ?? ('Biz #' . $cr['business_id'])) ?></td>
              <td><?= e($cr['app_id'] ?: '—') ?></td>
              <td><code><?= e($cr['token_preview'] ?: '••••') ?></code></td>
              <td><?= e($cr['token_expires_at'] ?: 'Never / Permanent') ?></td>
              <td class="text-secondary"><?= e($cr['rotated_at'] ?: '—') ?></td>
              <td><span class="badge <?= !empty($cr['is_active']) ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary' ?>"><?= !empty($cr['is_active']) ? 'Active' : 'Archived' ?></span></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
