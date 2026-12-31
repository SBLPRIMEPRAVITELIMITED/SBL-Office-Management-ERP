<?php
if (!defined('SBL_WA_APP')) exit;
$invoices = wa_ui_rows('SELECT * FROM wa_invoices ORDER BY id DESC LIMIT 100');
?>
<div class="sbl-panel mb-3">
  <h2 class="h6 fw-bold mb-3"><i class="bi bi-receipt text-success me-2"></i>Generate Client-Wise Monthly Invoice</h2>
  <form method="post" class="row g-2 small align-items-end">
    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
    <input type="hidden" name="action" value="generate_invoice">
    <div class="col-md-3"><label class="form-label text-secondary mb-1">Client ID *</label><input type="number" name="client_id" value="1" min="1" class="form-control form-control-sm" required></div>
    <div class="col-md-3"><label class="form-label text-secondary mb-1">Billing Period (YYYY-MM)</label><input type="month" name="billing_period" value="<?= date('Y-m') ?>" class="form-control form-control-sm" required></div>
    <div class="col-md-3"><label class="form-label text-secondary mb-1">Tax / GST (%)</label><input type="number" step="0.01" name="tax_rate" value="<?= e((string)WA_TAX_RATE) ?>" class="form-control form-control-sm"></div>
    <div class="col-md-3"><button type="submit" class="btn btn-success btn-sm w-100 fw-semibold">Generate Invoice</button></div>
  </form>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Invoices &amp; Payment Status</h2>
  <?php if (empty($invoices)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-receipt"></i></span>
      <div class="fw-bold text-dark small mb-1">No billing invoices generated yet</div>
      <div class="text-secondary small mb-0">Generate monthly client-wise invoices combining subscription charges, usage totals, and GST.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead><tr><th>Invoice #</th><th>Client</th><th>Period</th><th>Subscription</th><th>Usage (Msgs)</th><th>Tax</th><th>Total</th><th>Status</th><th class="text-end">Action</th></tr></thead>
        <tbody>
          <?php foreach ($invoices as $inv): ?>
            <tr>
              <td><code><?= e($inv['invoice_no']) ?></code></td>
              <td><?= e($clientMap[(int)$inv['client_id']] ?? ('Client #' . $inv['client_id'])) ?></td>
              <td><?= e($inv['billing_period']) ?></td>
              <td>₹<?= number_format((float)$inv['subscription_charge'], 2) ?></td>
              <td>₹<?= number_format((float)$inv['usage_charge'], 2) ?> (<?= (int)$inv['messages_count'] ?>)</td>
              <td>₹<?= number_format((float)$inv['tax_amount'], 2) ?></td>
              <td class="fw-bold text-success">₹<?= number_format((float)$inv['total_amount'], 2) ?></td>
              <td><span class="badge <?= $inv['payment_status'] === 'paid' ? 'bg-success text-white' : 'bg-warning-subtle text-dark' ?>"><?= e(ucfirst($inv['payment_status'])) ?></span></td>
              <td class="text-end">
                <?php if ($inv['payment_status'] !== 'paid'): ?>
                  <form method="post" class="d-inline-flex gap-1">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="mark_invoice_paid">
                    <input type="hidden" name="invoice_id" value="<?= (int)$inv['id'] ?>">
                    <input type="text" name="payment_ref" class="form-control form-control-sm py-0" style="width:100px;" placeholder="UTR/Ref">
                    <button type="submit" class="btn btn-outline-success btn-sm py-0 px-2">Mark Paid</button>
                  </form>
                <?php else: ?>
                  <span class="text-secondary" style="font-size:0.7rem;"><?= e($inv['payment_ref'] ?: 'Paid') ?></span>
                <?php endif; ?>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
