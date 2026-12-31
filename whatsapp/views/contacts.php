<?php
if (!defined('SBL_WA_APP')) exit;
$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$contacts = wa_ui_rows("SELECT * FROM wa_contacts {$whereBiz} ORDER BY id DESC LIMIT 150", $params);
?>
<div class="sbl-panel mb-3">
  <h2 class="h6 fw-bold mb-3"><i class="bi bi-person-plus-fill text-primary me-2"></i>Add / Update Customer Contact &amp; Consent</h2>
  <form method="post" class="row g-2 small align-items-end">
    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
    <input type="hidden" name="action" value="save_contact">
    <div class="col-md-3">
      <label class="form-label text-secondary fw-semibold mb-1">Business *</label>
      <select name="business_id" class="form-select form-select-sm" required>
        <?php if (empty($businesses)): ?>
          <option value="">No businesses added yet</option>
        <?php endif; ?>
        <?php foreach ($businesses as $b): ?>
          <option value="<?= (int)$b['id'] ?>" <?= $filterBizId === (int)$b['id'] ? 'selected' : '' ?>><?= e($b['business_name']) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Phone *</label>
      <input type="text" name="phone" class="form-control form-control-sm" placeholder="+91 9876543210" required>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Name</label>
      <input type="text" name="name" class="form-control form-control-sm" placeholder="Customer name">
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Consent</label>
      <select name="consent_status" class="form-select form-select-sm">
        <option value="opted_in">Opted In</option>
        <option value="opted_out">Opted Out</option>
        <option value="pending">Pending</option>
      </select>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Tags</label>
      <input type="text" name="tags" class="form-control form-control-sm" placeholder="vip, loan">
    </div>
    <div class="col-md-1">
      <button type="submit" class="btn btn-primary btn-sm w-100">Save</button>
    </div>
  </form>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Customer Contacts &amp; Opt-Out Registry</h2>
  <?php if (empty($contacts)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-person-lines-fill"></i></span>
      <div class="fw-bold text-dark small mb-1">No contacts saved yet</div>
      <div class="text-secondary small mb-0">Contacts marked <code>opted_out</code> are automatically blocked from receiving outbound messages.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead><tr><th>Business</th><th>Name</th><th>Phone (E.164)</th><th>Tags</th><th>Consent</th><th class="text-end">Action</th></tr></thead>
        <tbody>
          <?php foreach ($contacts as $ct): ?>
            <tr>
              <td><?= e($bizMap[(int)$ct['business_id']]['business_name'] ?? ('Biz #' . $ct['business_id'])) ?></td>
              <td class="fw-semibold"><?= e($ct['name'] ?: '—') ?></td>
              <td><code><?= e($ct['phone_e164']) ?></code></td>
              <td><?= e($ct['tags'] ?: '—') ?></td>
              <td>
                <span class="badge <?= $ct['consent_status'] === 'opted_in' ? 'bg-success-subtle text-success' : ($ct['consent_status'] === 'opted_out' ? 'bg-danger-subtle text-danger' : 'bg-warning-subtle text-dark') ?>">
                  <?= e($ct['consent_status']) ?>
                </span>
              </td>
              <td class="text-end">
                <form method="post" class="d-inline">
                  <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                  <input type="hidden" name="action" value="toggle_consent">
                  <input type="hidden" name="contact_id" value="<?= (int)$ct['id'] ?>">
                  <input type="hidden" name="consent_status" value="<?= $ct['consent_status'] === 'opted_out' ? 'opted_in' : 'opted_out' ?>">
                  <button type="submit" class="btn btn-sm py-0 px-2 <?= $ct['consent_status'] === 'opted_out' ? 'btn-outline-success' : 'btn-outline-danger' ?>">
                    <?= $ct['consent_status'] === 'opted_out' ? 'Opt In' : 'Opt Out' ?>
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
