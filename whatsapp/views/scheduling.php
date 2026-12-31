<?php
if (!defined('SBL_WA_APP')) exit;
$whereBiz = $filterBizId > 0 ? 'WHERE business_id = ?' : '';
$params = $filterBizId > 0 ? [$filterBizId] : [];
$tpls = wa_ui_rows("SELECT id, business_id, template_name FROM wa_templates WHERE approval_status = 'approved' AND is_active = 1 " . ($filterBizId > 0 ? 'AND business_id = ?' : ''), $params);
$jobs = wa_ui_rows("SELECT * FROM wa_scheduled_jobs {$whereBiz} ORDER BY id DESC LIMIT 100", $params);
?>
<div class="sbl-panel mb-3">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-calendar-plus-fill text-primary me-2"></i>Create Automatic Scheduled Message</h2>
    <form method="post" class="d-inline">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="run_worker_now">
      <button type="submit" class="btn btn-outline-dark btn-sm py-0"><i class="bi bi-play-fill"></i> Run Due Jobs Now</button>
    </form>
  </div>
  <form method="post" class="row g-2 small align-items-end">
    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
    <input type="hidden" name="action" value="create_schedule">
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Business *</label>
      <select name="business_id" class="form-select form-select-sm" required>
        <?php if (empty($businesses)): ?>
          <option value="">No businesses added yet</option>
        <?php endif; ?>
        <?php foreach ($businesses as $b): ?>
          <option value="<?= (int)$b['id'] ?>"><?= e($b['business_name']) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Template *</label>
      <select name="template_id" class="form-select form-select-sm" required>
        <?php if (empty($tpls)): ?>
          <option value="">No approved templates yet</option>
        <?php endif; ?>
        <?php foreach ($tpls as $t): ?>
          <option value="<?= (int)$t['id'] ?>"><?= e($t['template_name']) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Recipient *</label>
      <input type="text" name="recipient_phone" class="form-control form-control-sm" placeholder="+91..." required>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Frequency</label>
      <select name="schedule_type" class="form-select form-select-sm">
        <option value="once">Once</option>
        <option value="daily">Daily</option>
        <option value="weekly">Weekly</option>
        <option value="monthly">Monthly</option>
      </select>
    </div>
    <div class="col-md-2">
      <label class="form-label text-secondary fw-semibold mb-1">Run At *</label>
      <input type="datetime-local" name="run_at" class="form-control form-control-sm" required>
    </div>
    <div class="col-md-2">
      <button type="submit" class="btn btn-primary btn-sm w-100 fw-semibold">Schedule</button>
    </div>
    <div class="col-md-6"><input type="text" name="variables_json" class="form-control form-control-sm" placeholder='Variables JSON e.g. {"customer_name":"Ravi"}'></div>
    <div class="col-md-6"><input type="text" name="notes" class="form-control form-control-sm" placeholder="Reminder note (e.g. Gold Loan EMI due)"></div>
  </form>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Scheduled Jobs</h2>
  <?php if (empty($jobs)): ?>
    <div class="sbl-wa-empty">
      <span class="sbl-wa-empty-icon"><i class="bi bi-calendar-event"></i></span>
      <div class="fw-bold text-dark small mb-1">No scheduled jobs yet</div>
      <div class="text-secondary small mb-0">Hostinger Cron runs <code>cron/whatsapp_worker.php</code> every minute to dispatch due reminders.</div>
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm align-middle small mb-0">
        <thead><tr><th>#</th><th>Business</th><th>Recipient</th><th>Frequency</th><th>Next Run</th><th>Status</th><th class="text-end">Action</th></tr></thead>
        <tbody>
          <?php foreach ($jobs as $j): ?>
            <tr>
              <td><?= (int)$j['id'] ?></td>
              <td><?= e($bizMap[(int)$j['business_id']]['business_name'] ?? ('Biz #' . $j['business_id'])) ?></td>
              <td><?= e($j['recipient_phone']) ?></td>
              <td><span class="badge bg-light text-dark border"><?= e($j['schedule_type']) ?></span></td>
              <td><?= e($j['next_run_at'] ?: '—') ?></td>
              <td><span class="badge <?= $j['status'] === 'active' ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary' ?>"><?= e($j['status']) ?></span></td>
              <td class="text-end">
                <form method="post" class="d-inline">
                  <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                  <input type="hidden" name="action" value="toggle_schedule">
                  <input type="hidden" name="job_id" value="<?= (int)$j['id'] ?>">
                  <input type="hidden" name="status" value="<?= $j['status'] === 'active' ? 'paused' : 'active' ?>">
                  <button type="submit" class="btn btn-outline-dark btn-sm py-0 px-2"><?= $j['status'] === 'active' ? 'Pause' : 'Resume' ?></button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
