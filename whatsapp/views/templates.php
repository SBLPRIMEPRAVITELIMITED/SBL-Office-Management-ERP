<?php
if (!defined('SBL_WA_APP')) exit;
$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$templates = \App\Services\WhatsApp\WhatsAppDatabase::safeQuery("SELECT * FROM wa_templates {$whereBiz} ORDER BY id DESC LIMIT 100", $params);
?>
<div class="row g-3 mb-4">
  <div class="col-lg-8">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-file-earmark-plus-fill text-primary me-2"></i>Create / Map Approved WhatsApp Template</h2>
      <form method="post" class="row g-2 small">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="save_template">
        <div class="col-md-4">
          <label class="form-label text-secondary fw-semibold mb-1">Business *</label>
          <select name="business_id" class="form-select form-select-sm" required>
            <?php foreach ($businesses as $b): ?>
              <option value="<?= (int)$b['id'] ?>" <?= $filterBizId === (int)$b['id'] ? 'selected' : '' ?>><?= e($b['business_name']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label text-secondary fw-semibold mb-1">Internal Template Name *</label>
          <input type="text" name="template_name" class="form-control form-control-sm" placeholder="loan_emi_reminder" required>
        </div>
        <div class="col-md-4">
          <label class="form-label text-secondary fw-semibold mb-1">Meta Template Name *</label>
          <input type="text" name="meta_template_name" class="form-control form-control-sm" placeholder="loan_emi_reminder_v1" required>
        </div>
        <div class="col-md-4">
          <label class="form-label text-secondary fw-semibold mb-1">Category</label>
          <select name="category" class="form-select form-select-sm">
            <option value="utility">Utility</option>
            <option value="marketing">Marketing</option>
            <option value="authentication">Authentication</option>
            <option value="service">Service</option>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label text-secondary fw-semibold mb-1">Language</label>
          <select name="language_code" class="form-select form-select-sm">
            <option value="en">en (English)</option>
            <option value="te">te (Telugu)</option>
            <option value="hi">hi (Hindi)</option>
            <option value="en_US">en_US</option>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label text-secondary fw-semibold mb-1">Approval Status</label>
          <select name="approval_status" class="form-select form-select-sm">
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="draft">Draft</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <div class="col-12">
          <label class="form-label text-secondary fw-semibold mb-1">Body Text (use {{1}}, {{customer_name}}, etc.) *</label>
          <textarea name="body_text" id="tplBodyInput" class="form-control form-control-sm" rows="3" placeholder="Hi {{customer_name}}, your EMI of ₹{{amount}} is due on {{due_date}}." required></textarea>
        </div>
        <div class="col-12 pt-1">
          <button type="submit" class="btn btn-primary btn-sm fw-semibold">Save Template Mapping</button>
        </div>
      </form>
    </div>
  </div>
  <div class="col-lg-4">
    <div class="sbl-panel h-100">
      <h2 class="h6 fw-bold mb-2">Live Preview</h2>
      <div class="sbl-wa-preview-box">
        <div class="sbl-wa-bubble" id="tplLivePreview">Hi {{customer_name}}, your EMI of ₹{{amount}} is due on {{due_date}}.</div>
      </div>
      <div class="small text-secondary mt-2">Variables auto-detected from <code>{{...}}</code> placeholders.</div>
    </div>
  </div>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Mapped Templates</h2>
  <?php if (empty($templates)): ?>
    <p class="small text-secondary mb-0">No templates configured yet.</p>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light"><tr><th>Business</th><th>Template</th><th>Category</th><th>Lang</th><th>Variables</th><th>Status</th></tr></thead>
        <tbody>
          <?php foreach ($templates as $t): ?>
            <tr>
              <td><?= e($bizMap[(int)$t['business_id']]['business_name'] ?? ('Biz #' . $t['business_id'])) ?></td>
              <td>
                <div class="fw-semibold"><?= e($t['template_name']) ?></div>
                <div class="text-secondary" style="font-size:0.7rem;">Meta: <code><?= e($t['meta_template_name']) ?></code></div>
              </td>
              <td><?= e($t['category']) ?></td>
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
