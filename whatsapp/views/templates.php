<?php
if (!defined('SBL_WA_APP')) exit;
$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$templates = wa_ui_rows("SELECT * FROM wa_templates {$whereBiz} ORDER BY id DESC LIMIT 100", $params);
?>
<div class="row g-3 mb-4">
  <div class="col-lg-7">
    <div class="sbl-panel h-100">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-file-earmark-plus-fill text-primary me-2"></i>Create / Map Approved WhatsApp Template</h2>
      <form method="post" class="row g-2 small">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="save_template">
        <div class="col-md-4">
          <label class="form-label mb-1">Business *</label>
          <select name="business_id" class="form-select form-select-sm" required>
            <?php if (empty($businesses)): ?>
              <option value="">No businesses added yet</option>
            <?php endif; ?>
            <?php foreach ($businesses as $b): ?>
              <option value="<?= (int)$b['id'] ?>" <?= $filterBizId === (int)$b['id'] ? 'selected' : '' ?>><?= e($b['business_name']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label mb-1">Internal Template Name *</label>
          <input type="text" name="template_name" class="form-control form-control-sm" placeholder="loan_emi_reminder" required>
        </div>
        <div class="col-md-4">
          <label class="form-label mb-1">Meta Template Name *</label>
          <input type="text" name="meta_template_name" class="form-control form-control-sm" placeholder="loan_emi_reminder_v1" required>
        </div>
        <div class="col-md-4">
          <label class="form-label mb-1">Category</label>
          <select name="category" class="form-select form-select-sm">
            <option value="utility">Utility</option>
            <option value="marketing">Marketing</option>
            <option value="authentication">Authentication</option>
            <option value="service">Service</option>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label mb-1">Language</label>
          <select name="language_code" class="form-select form-select-sm">
            <option value="en">en (English)</option>
            <option value="te">te (Telugu)</option>
            <option value="hi">hi (Hindi)</option>
            <option value="en_US">en_US</option>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label mb-1">Approval Status</label>
          <select name="approval_status" class="form-select form-select-sm">
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="draft">Draft</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <div class="col-12">
          <label class="form-label mb-1">Body Text (use {{1}}, {{customer_name}}, etc.) *</label>
          <textarea name="body_text" id="tplBodyInput" class="form-control form-control-sm" rows="4" placeholder="Hi {{customer_name}}, your EMI of ₹{{amount}} is due on {{due_date}}." required></textarea>
        </div>
        <div class="col-12 pt-2">
          <button type="submit" class="btn btn-primary btn-sm px-4"><i class="bi bi-check2-circle me-1"></i>Save Template Mapping</button>
        </div>
      </form>
    </div>
  </div>
  <div class="col-lg-5">
    <div class="sbl-panel h-100">
      <h2 class="h6 fw-bold mb-2"><i class="bi bi-phone text-success me-2"></i>Live Template Preview</h2>
      <div class="sbl-wa-phone">
        <div class="sbl-wa-phone-head">
          <span class="sbl-wa-phone-avatar"><i class="bi bi-whatsapp"></i></span>
          <div class="min-w-0">
            <div class="fw-bold small d-flex align-items-center gap-1">
              <span>SBL Business Account</span>
              <i class="bi bi-patch-check-fill text-info" style="font-size:0.78rem;"></i>
            </div>
            <div style="font-size:0.66rem;opacity:0.82;">Template Preview · Meta Cloud API</div>
          </div>
        </div>
        <div class="sbl-wa-preview-box">
          <div class="sbl-wa-bubble">
            <span id="tplLivePreview">Hi {{customer_name}}, your EMI of ₹{{amount}} is due on {{due_date}}.</span>
            <div class="sbl-wa-bubble-meta">
              <span><?= date('g:i A') ?></span>
              <i class="bi bi-check2-all"></i>
            </div>
          </div>
        </div>
      </div>
      <div class="small text-secondary mt-2">Variables auto-detected from <code>{{...}}</code> placeholders.</div>
    </div>
  </div>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Mapped Templates</h2>
  <?php if (empty($templates)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-file-earmark-text"></i></span>
      <div class="fw-bold text-dark small mb-1">No templates configured yet</div>
      <div class="text-secondary small mb-0">Map your Meta-approved utility, marketing, authentication, or service templates above.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead><tr><th>Business</th><th>Template</th><th>Category</th><th>Lang</th><th>Variables</th><th>Status</th></tr></thead>
        <tbody>
          <?php foreach ($templates as $t): ?>
            <tr>
              <td><?= e($bizMap[(int)$t['business_id']]['business_name'] ?? ('Biz #' . $t['business_id'])) ?></td>
              <td>
                <div class="fw-semibold"><?= e($t['template_name']) ?></div>
                <div class="text-secondary" style="font-size:0.7rem;">Meta: <code><?= e($t['meta_template_name']) ?></code></div>
              </td>
              <td><span class="badge bg-light text-dark border"><?= e($t['category']) ?></span></td>
              <td><?= e($t['language_code']) ?></td>
              <td><code><?= e($t['variables_json'] ?: '[]') ?></code></td>
              <td><span class="badge <?= $t['approval_status'] === 'approved' ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-dark' ?>"><?= e($t['approval_status']) ?></span></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<script>
  document.getElementById('tplBodyInput')?.addEventListener('input', function () {
    document.getElementById('tplLivePreview').textContent = this.value || 'Type your template message...';
  });
</script>
