<?php
if (!defined('SBL_WA_APP')) exit;
$plans = wa_ui_rows('SELECT * FROM wa_subscription_plans ORDER BY id ASC');
$subs  = wa_ui_rows('SELECT s.*, p.plan_name FROM wa_client_subscriptions s INNER JOIN wa_subscription_plans p ON p.id = s.plan_id ORDER BY s.id DESC LIMIT 100');
?>
<div class="row g-3 mb-4">
  <div class="col-lg-6">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-2"><i class="bi bi-layers-fill text-primary me-2"></i>Create Subscription Plan (Configurable Rates)</h2>
      <p class="small text-secondary mb-2">Meta message prices are <strong>never hardcoded</strong> — set your own utility/marketing/auth/service rates here.</p>
      <form method="post" class="row g-2 small">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="save_plan">
        <div class="col-md-6"><input type="text" name="plan_name" class="form-control form-control-sm" placeholder="Plan Name *" required></div>
        <div class="col-md-6"><input type="text" name="plan_code" class="form-control form-control-sm" placeholder="Unique Code (e.g. gold_erp) *" required></div>
        <div class="col-md-4"><label class="form-label text-secondary mb-0">Monthly Fee (₹)</label><input type="number" step="0.01" name="price_monthly" value="0" class="form-control form-control-sm"></div>
        <div class="col-md-4"><label class="form-label text-secondary mb-0">Msg Limit / Mo</label><input type="number" name="monthly_message_limit" value="5000" class="form-control form-control-sm"></div>
        <div class="col-md-4"><label class="form-label text-secondary mb-0">Rate Limit / Min</label><input type="number" name="rate_limit_per_min" value="60" class="form-control form-control-sm"></div>
        <div class="col-3"><label class="form-label text-secondary mb-0">Utility ₹</label><input type="number" step="0.0001" name="price_utility" value="0" class="form-control form-control-sm"></div>
        <div class="col-3"><label class="form-label text-secondary mb-0">Marketing ₹</label><input type="number" step="0.0001" name="price_marketing" value="0" class="form-control form-control-sm"></div>
        <div class="col-3"><label class="form-label text-secondary mb-0">Auth ₹</label><input type="number" step="0.0001" name="price_authentication" value="0" class="form-control form-control-sm"></div>
        <div class="col-3"><label class="form-label text-secondary mb-0">Service ₹</label><input type="number" step="0.0001" name="price_service" value="0" class="form-control form-control-sm"></div>
        <div class="col-12 pt-1"><button type="submit" class="btn btn-primary btn-sm w-100 fw-semibold">Save Plan</button></div>
      </form>
    </div>
  </div>
  <div class="col-lg-6">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-2"><i class="bi bi-person-check-fill text-success me-2"></i>Assign Client Subscription</h2>
      <form method="post" class="row g-2 small">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="assign_subscription">
        <div class="col-md-6">
          <label class="form-label text-secondary mb-0">Client ID</label>
          <input type="number" name="client_id" value="1" min="1" class="form-control form-control-sm" required>
        </div>
        <div class="col-md-6">
          <label class="form-label text-secondary mb-0">Plan *</label>
          <select name="plan_id" class="form-select form-select-sm" required>
            <?php if (empty($plans)): ?>
              <option value="">No plans available yet</option>
            <?php endif; ?>
            <?php foreach ($plans as $pl): ?>
              <option value="<?= (int)$pl['id'] ?>"><?= e($pl['plan_name']) ?> (<?= number_format((int)$pl['monthly_message_limit']) ?>/mo)</option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-6"><label class="form-label text-secondary mb-0">Period Start</label><input type="date" name="period_start" value="<?= date('Y-m-d') ?>" class="form-control form-control-sm"></div>
        <div class="col-md-6"><label class="form-label text-secondary mb-0">Period End</label><input type="date" name="period_end" value="<?= date('Y-m-d', strtotime('+1 month')) ?>" class="form-control form-control-sm"></div>
        <div class="col-md-6"><input type="number" name="custom_monthly_limit" class="form-control form-control-sm" placeholder="Custom Limit (optional)"></div>
        <div class="col-md-6"><input type="number" step="0.01" name="custom_price_monthly" class="form-control form-control-sm" placeholder="Custom Monthly ₹ (optional)"></div>
        <div class="col-12 pt-1"><button type="submit" class="btn btn-success btn-sm w-100 fw-semibold">Assign Subscription</button></div>
      </form>
    </div>
  </div>
</div>

<div class="sbl-panel mb-3">
  <h2 class="h6 fw-bold mb-3">Available Plans</h2>
  <?php if (empty($plans)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-layers"></i></span>
      <div class="fw-bold text-dark small mb-1">No subscription plans loaded yet</div>
      <div class="text-secondary small mb-0">Create a configurable plan above to set message limits and per-category pricing.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover small mb-0">
        <thead><tr><th>Plan</th><th>Code</th><th>Monthly ₹</th><th>Utility / Mkt / Auth / Svc</th><th>Limit / Mo</th><th>Rate/Min</th></tr></thead>
        <tbody>
          <?php foreach ($plans as $pl): ?>
            <tr>
              <td class="fw-semibold"><?= e($pl['plan_name']) ?></td>
              <td><code><?= e($pl['plan_code']) ?></code></td>
              <td>₹<?= number_format((float)$pl['price_monthly'], 2) ?></td>
              <td>₹<?= (float)$pl['price_utility'] ?> / ₹<?= (float)$pl['price_marketing'] ?> / ₹<?= (float)$pl['price_authentication'] ?> / ₹<?= (float)$pl['price_service'] ?></td>
              <td><?= number_format((int)$pl['monthly_message_limit']) ?></td>
              <td><?= (int)$pl['rate_limit_per_min'] ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Active Client Subscriptions</h2>
  <?php if (empty($subs)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-person-check"></i></span>
      <div class="fw-bold text-dark small mb-1">No client subscriptions assigned yet</div>
      <div class="text-secondary small mb-0">Assign a plan with optional custom limits and pricing rules above.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm small mb-0">
        <thead><tr><th>Client</th><th>Plan</th><th>Period</th><th>Custom Limit</th><th>Status</th></tr></thead>
        <tbody>
          <?php foreach ($subs as $s): ?>
            <tr>
              <td><?= e($clientMap[(int)$s['client_id']] ?? ('Client #' . $s['client_id'])) ?></td>
              <td class="fw-semibold"><?= e($s['plan_name']) ?></td>
              <td><?= e($s['period_start']) ?> → <?= e($s['period_end']) ?></td>
              <td><?= $s['custom_monthly_limit'] !== null ? number_format((int)$s['custom_monthly_limit']) : 'Plan default' ?></td>
              <td><span class="badge bg-success-subtle text-success"><?= e($s['status']) ?></span></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
