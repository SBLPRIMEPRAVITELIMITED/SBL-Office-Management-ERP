<?php
if (!defined('SBL_WA_APP')) exit;

$erpTypes = [
    'Gold Loan ERP', 'Rice Mill ERP', 'Petrol Bunk ERP', 'School ERP',
    'Fertilizer ERP', 'Accountant Software', 'E-commerce Software', 'Office ERP', 'Custom ERP',
];
?>
<div class="row g-3 mb-4">
  <div class="col-lg-6">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-building-add text-primary me-2"></i>Add Client Business (Multi-Business Support)</h2>
      <form method="post" class="row g-2 small">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="create_business">
        <div class="col-md-5">
          <label class="form-label text-secondary fw-semibold mb-1">Client ID / Existing Client</label>
          <?php if (!empty($clients)): ?>
            <select name="client_id" class="form-select form-select-sm">
              <?php foreach ($clients as $c): ?>
                <option value="<?= (int)$c['id'] ?>">#<?= (int)$c['id'] ?> — <?= e($c['client_name']) ?></option>
              <?php endforeach; ?>
            </select>
          <?php else: ?>
            <input type="number" name="client_id" value="1" min="1" class="form-control form-control-sm" required>
          <?php endif; ?>
        </div>
        <div class="col-md-7">
          <label class="form-label text-secondary fw-semibold mb-1">Business Name *</label>
          <input type="text" name="business_name" class="form-control form-control-sm" placeholder="e.g. Sri Lakshmi Gold Loans" required>
        </div>
        <div class="col-md-6">
          <label class="form-label text-secondary fw-semibold mb-1">ERP Type *</label>
          <select name="erp_type" class="form-select form-select-sm">
            <?php foreach ($erpTypes as $et): ?>
              <option value="<?= e($et) ?>"><?= e($et) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-6">
          <label class="form-label text-secondary fw-semibold mb-1">Business Code (Unique)</label>
          <input type="text" name="business_code" class="form-control form-control-sm" placeholder="Auto if empty">
        </div>
        <div class="col-md-4"><input type="text" name="contact_name" class="form-control form-control-sm" placeholder="Contact Person"></div>
        <div class="col-md-4"><input type="text" name="contact_phone" class="form-control form-control-sm" placeholder="+91..."></div>
        <div class="col-md-4"><input type="email" name="contact_email" class="form-control form-control-sm" placeholder="Email"></div>
        <div class="col-12 pt-1">
          <button type="submit" class="btn btn-primary btn-sm w-100 fw-semibold">Create Business</button>
        </div>
      </form>
    </div>
  </div>

  <div class="col-lg-6">
    <div class="sbl-panel border-success">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-whatsapp text-success me-2"></i>Connect Meta WhatsApp Business Account (WABA)</h2>
      <form method="post" class="row g-2 small">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="create_account">
        <div class="col-12">
          <label class="form-label text-secondary fw-semibold mb-1">Select Business *</label>
          <select name="business_id" class="form-select form-select-sm" required>
            <option value="">Choose business...</option>
            <?php foreach ($businesses as $b): ?>
              <option value="<?= (int)$b['id'] ?>"><?= e($b['business_name']) ?> (<?= e($b['business_code']) ?>)</option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-6">
          <label class="form-label text-secondary fw-semibold mb-1">Account Display Name *</label>
          <input type="text" name="display_name" class="form-control form-control-sm" placeholder="Main WABA" required>
        </div>
        <div class="col-md-6">
          <label class="form-label text-secondary fw-semibold mb-1">Meta WABA ID *</label>
          <input type="text" name="waba_id" class="form-control form-control-sm" placeholder="102938475610" required>
        </div>
        <div class="col-md-6">
          <label class="form-label text-secondary fw-semibold mb-1">API Mode</label>
          <select name="api_mode" class="form-select form-select-sm">
            <option value="mock">Mock (Local Testing)</option>
            <option value="live">Live (Meta Cloud API)</option>
          </select>
        </div>
        <div class="col-md-6">
          <label class="form-label text-secondary fw-semibold mb-1">Graph Version</label>
          <input type="text" name="graph_version" value="<?= e(WA_GRAPH_VERSION) ?>" class="form-control form-control-sm">
        </div>
        <div class="col-12 pt-1">
          <button type="submit" class="btn btn-success btn-sm w-100 fw-semibold">Connect WABA Account</button>
        </div>
      </form>
    </div>
  </div>
</div>

<div class="sbl-panel mb-3">
  <h2 class="h6 fw-bold mb-3">Registered Client Businesses</h2>
  <?php if (empty($businesses)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-building"></i></span>
      <div class="fw-bold text-dark small mb-1">No client businesses created yet</div>
      <div class="text-secondary small mb-0">Add a Gold Loan, Rice Mill, Petrol Bunk, School, or custom ERP business above to isolate its WhatsApp data.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead><tr><th>#</th><th>Client</th><th>Business</th><th>Code</th><th>ERP Type</th><th>Status</th><th class="text-end">Action</th></tr></thead>
        <tbody>
          <?php foreach ($businesses as $b): ?>
            <tr>
              <td><?= (int)$b['id'] ?></td>
              <td><?= e($clientMap[(int)$b['client_id']] ?? ('Client #' . $b['client_id'])) ?></td>
              <td class="fw-semibold"><?= e($b['business_name']) ?></td>
              <td><code><?= e($b['business_code']) ?></code></td>
              <td><?= e($b['erp_type']) ?></td>
              <td><span class="badge <?= $b['status'] === 'active' ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger' ?>"><?= e($b['status']) ?></span></td>
              <td class="text-end">
                <form method="post" class="d-inline">
                  <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                  <input type="hidden" name="action" value="toggle_business">
                  <input type="hidden" name="business_id" value="<?= (int)$b['id'] ?>">
                  <input type="hidden" name="new_status" value="<?= $b['status'] === 'active' ? 'suspended' : 'active' ?>">
                  <button type="submit" class="btn btn-outline-dark btn-sm py-0 px-2"><?= $b['status'] === 'active' ? 'Suspend' : 'Activate' ?></button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Connected WhatsApp Business Accounts (WABA)</h2>
  <?php if (empty($accounts)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-whatsapp"></i></span>
      <div class="fw-bold text-dark small mb-1">No WABA accounts connected yet</div>
      <div class="text-secondary small mb-0">Connect a Meta WhatsApp Business Account ID (WABA) in Mock or Live mode using the form above.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead><tr><th>Account</th><th>Business</th><th>WABA ID</th><th>Graph</th><th>Mode</th><th class="text-end">Switch Mode</th></tr></thead>
        <tbody>
          <?php foreach ($accounts as $a): ?>
            <tr>
              <td class="fw-semibold"><?= e($a['display_name']) ?></td>
              <td><?= e($bizMap[(int)$a['business_id']]['business_name'] ?? ('Biz #' . $a['business_id'])) ?></td>
              <td><code><?= e($a['waba_id']) ?></code></td>
              <td><?= e($a['graph_version']) ?></td>
              <td><span class="badge <?= $a['api_mode'] === 'live' ? 'bg-danger' : 'bg-warning text-dark' ?>"><?= strtoupper(e($a['api_mode'])) ?></span></td>
              <td class="text-end">
                <form method="post" class="d-inline">
                  <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                  <input type="hidden" name="action" value="toggle_account_mode">
                  <input type="hidden" name="account_id" value="<?= (int)$a['id'] ?>">
                  <input type="hidden" name="api_mode" value="<?= $a['api_mode'] === 'live' ? 'mock' : 'live' ?>">
                  <button type="submit" class="btn btn-outline-secondary btn-sm py-0 px-2">Switch to <?= $a['api_mode'] === 'live' ? 'Mock' : 'Live' ?></button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
