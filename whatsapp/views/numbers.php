<?php if (!defined('SBL_WA_APP')) exit; ?>
<div class="sbl-panel mb-3">
  <h2 class="h6 fw-bold mb-3"><i class="bi bi-telephone-plus-fill text-success me-2"></i>Register WhatsApp Business Number (Phone Number ID)</h2>
  <form method="post" class="row g-2 small align-items-end">
    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
    <input type="hidden" name="action" value="add_number">
    <div class="col-md-3">
      <label class="form-label text-secondary fw-semibold mb-1">WABA Account *</label>
      <select name="account_id" class="form-select form-select-sm" required>
        <option value="">Choose account...</option>
        <?php foreach ($accounts as $a): ?>
          <option value="<?= (int)$a['id'] ?>"><?= e($a['display_name']) ?> (<?= e($a['waba_id']) ?>)</option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-3">
      <label class="form-label text-secondary fw-semibold mb-1">Meta Phone Number ID *</label>
      <input type="text" name="phone_number_id" class="form-control form-control-sm" placeholder="11223344556677" required>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Display Number *</label>
      <input type="text" name="display_phone_number" class="form-control form-control-sm" placeholder="+91 98765 43210" required>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Verified Name</label>
      <input type="text" name="verified_name" class="form-control form-control-sm" placeholder="Optional">
    </div>
    <div class="col-md-2">
      <div class="form-check mb-1">
        <input type="checkbox" class="form-check-input" id="isDefNum" name="is_default" value="1" checked>
        <label class="form-check-label" for="isDefNum">Default</label>
      </div>
      <button type="submit" class="btn btn-success btn-sm w-100 fw-semibold">Add Number</button>
    </div>
  </form>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Registered Business Numbers</h2>
  <?php if (empty($numbers)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-telephone"></i></span>
      <div class="fw-bold text-dark small mb-1">No WhatsApp business numbers registered yet</div>
      <div class="text-secondary small mb-0">Link an official Meta Phone Number ID to a connected WABA account above.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead><tr><th>Business</th><th>Display Phone</th><th>Meta Phone Number ID</th><th>Verified Name</th><th>Default</th><th>Status</th></tr></thead>
        <tbody>
          <?php foreach ($numbers as $n): ?>
            <tr>
              <td><?= e($bizMap[(int)$n['business_id']]['business_name'] ?? ('Biz #' . $n['business_id'])) ?></td>
              <td class="fw-semibold"><?= e($n['display_phone_number']) ?></td>
              <td><code><?= e($n['phone_number_id']) ?></code></td>
              <td><?= e($n['verified_name'] ?: '—') ?></td>
              <td><?= !empty($n['is_default']) ? '<span class="badge bg-primary-subtle text-primary">Default</span>' : '—' ?></td>
              <td><span class="badge bg-success-subtle text-success"><?= e($n['status']) ?></span></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
