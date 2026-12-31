<?php
if (!defined('SBL_WA_APP')) exit;
$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$tpls = wa_ui_rows("SELECT id, business_id, template_name, body_text, language_code FROM wa_templates WHERE approval_status = 'approved' AND is_active = 1 " . ($filterBizId > 0 ? 'AND business_id = ?' : '') . ' ORDER BY id DESC', $params);
?>
<div class="row g-3">
  <div class="col-lg-7">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-send-fill text-success me-2"></i>Send WhatsApp Message (Mock / Live)</h2>
      <form method="post" class="row g-2 small">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="send_message">
        <div class="col-md-6">
          <label class="form-label mb-1">Business *</label>
          <select name="business_id" id="sendBizSelect" class="form-select form-select-sm" required>
            <?php if (empty($businesses)): ?>
              <option value="">No businesses added yet</option>
            <?php endif; ?>
            <?php foreach ($businesses as $b): ?>
              <option value="<?= (int)$b['id'] ?>" <?= $filterBizId === (int)$b['id'] ? 'selected' : '' ?>><?= e($b['business_name']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-6">
          <label class="form-label mb-1">Recipient Phone *</label>
          <input type="text" name="recipient_phone" class="form-control form-control-sm" placeholder="+91 9876543210 (end 0000 = retry test)" required>
        </div>
        <div class="col-md-6">
          <label class="form-label mb-1">Approved Template (Optional)</label>
          <select name="template_id" id="sendTplSelect" class="form-select form-select-sm">
            <option value="0">— Free-form Session Text —</option>
            <?php foreach ($tpls as $t): ?>
              <option value="<?= (int)$t['id'] ?>" data-body="<?= e($t['body_text']) ?>">
                <?= e($t['template_name']) ?> (<?= e($t['language_code']) ?>)
              </option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-6">
          <label class="form-label mb-1">Variables (JSON or CSV)</label>
          <input type="text" name="variables_json" id="sendVarsInput" class="form-control form-control-sm" placeholder='{"customer_name":"Ravi","amount":"5000"}'>
        </div>
        <div class="col-12">
          <label class="form-label mb-1">Text Message (used when no template selected)</label>
          <textarea name="text_body" id="sendTextInput" class="form-control form-control-sm" rows="4" placeholder="Type message text to see live WhatsApp preview..."></textarea>
        </div>
        <div class="col-12 d-flex flex-wrap justify-content-between align-items-center gap-2 pt-2">
          <div class="form-check">
            <input type="checkbox" class="form-check-input" id="sendQueued" name="send_queued" value="1">
            <label class="form-check-label" for="sendQueued">Queue in background worker (with retries)</label>
          </div>
          <button type="submit" class="btn btn-success btn-sm px-4">
            <i class="bi bi-send me-1"></i> Send Message
          </button>
        </div>
      </form>
    </div>
  </div>
  <div class="col-lg-5">
    <div class="sbl-panel h-100">
      <h2 class="h6 fw-bold mb-2"><i class="bi bi-phone text-success me-2"></i>WhatsApp Live Preview</h2>
      <div class="sbl-wa-phone">
        <div class="sbl-wa-phone-head">
          <span class="sbl-wa-phone-avatar"><i class="bi bi-whatsapp"></i></span>
          <div class="min-w-0">
            <div class="fw-bold small text-truncate d-flex align-items-center gap-1">
              <span id="sendPreviewBizName">SBL Business Account</span>
              <i class="bi bi-patch-check-fill text-info" style="font-size:0.78rem;"></i>
            </div>
            <div style="font-size:0.66rem;opacity:0.82;">Official Business Account · <?= strtoupper(WA_DEFAULT_MODE) ?></div>
          </div>
        </div>
        <div class="sbl-wa-preview-box">
          <div class="sbl-wa-bubble">
            <span id="sendLivePreview">Select a template or type text to preview your message.</span>
            <div class="sbl-wa-bubble-meta">
              <span><?= date('g:i A') ?></span>
              <i class="bi bi-check2-all"></i>
            </div>
          </div>
        </div>
      </div>
      <div class="small text-secondary mt-3">
        <strong>Mock Retry Test:</strong> In <code>MOCK</code> mode, any number ending in <code>0000</code> simulates a transient failure so you can verify queue retry &amp; error logging.
      </div>
    </div>
  </div>
</div>

<script>
  const bizSel = document.getElementById('sendBizSelect');
  const bizNameEl = document.getElementById('sendPreviewBizName');
  const tplSel = document.getElementById('sendTplSelect');
  const varsInp = document.getElementById('sendVarsInput');
  const txtInp = document.getElementById('sendTextInput');
  const prev = document.getElementById('sendLivePreview');
  function updateSendPreview() {
    if (bizSel && bizNameEl) {
      const bOpt = bizSel.options[bizSel.selectedIndex];
      bizNameEl.textContent = (bOpt && bOpt.value) ? bOpt.textContent : 'SBL Business Account';
    }
    const opt = tplSel?.options[tplSel.selectedIndex];
    let body = (opt && opt.value !== '0') ? (opt.getAttribute('data-body') || '') : (txtInp?.value || '');
    const rawVars = (varsInp?.value || '').trim();
    if (body && rawVars) {
      try {
        const obj = JSON.parse(rawVars);
        body = body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (m, k) => (k in obj ? obj[k] : m));
      } catch (e) {
        const arr = rawVars.split(',').map((s) => s.trim());
        let i = 0;
        body = body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (m) => (arr[i] !== undefined ? arr[i++] : m));
      }
    }
    prev.textContent = body || 'Select a template or type text to preview your message.';
  }
  bizSel?.addEventListener('change', updateSendPreview);
  tplSel?.addEventListener('change', updateSendPreview);
  varsInp?.addEventListener('input', updateSendPreview);
  txtInp?.addEventListener('input', updateSendPreview);
</script>
