<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Digital Marketing & Ad Leads — ' . APP_NAME;
$activePage = 'marketing';
$flashMsg = '';
$flashType = 'success';

// Initialize session fallback lists when MySQL is not connected yet
$_SESSION['sbl_mkt_campaigns'] = $_SESSION['sbl_mkt_campaigns'] ?? [];
$_SESSION['sbl_mkt_leads'] = $_SESSION['sbl_mkt_leads'] ?? [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if ($action === 'add_campaign') {
            $name = trim((string)($_POST['campaign_name'] ?? ''));
            $channel = trim((string)($_POST['channel'] ?? 'Facebook Ads'));
            $budget = trim((string)($_POST['budget'] ?? '0'));
            $status = trim((string)($_POST['status'] ?? 'active'));

            if ($name === '') {
                $flashMsg = 'Campaign name is required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare('INSERT INTO campaigns (name, channel, budget, status, created_at) VALUES (:n, :c, :b, :s, NOW())');
                        $stmt->execute([':n' => $name, ':c' => $channel, ':b' => (float)$budget, ':s' => $status]);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Marketing] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    array_unshift($_SESSION['sbl_mkt_campaigns'], [
                        'name' => $name,
                        'channel' => $channel,
                        'budget' => $budget,
                        'status' => $status,
                        'created_at' => date('Y-m-d H:i'),
                    ]);
                }
                $flashMsg = "Campaign '{$name}' added successfully.";
            }
        } elseif ($action === 'add_lead') {
            $leadName = trim((string)($_POST['lead_name'] ?? ''));
            $leadPhone = trim((string)($_POST['lead_phone'] ?? ''));
            $leadSource = trim((string)($_POST['lead_source'] ?? 'Facebook Ads'));

            if ($leadName === '' || $leadPhone === '') {
                $flashMsg = 'Lead name and phone number are required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare(
                            'INSERT INTO leads (name, phone, source, status, created_at)
                             VALUES (:n, :p, :s, :st, NOW())'
                        );
                        $stmt->execute([':n' => $leadName, ':p' => $leadPhone, ':s' => $leadSource, ':st' => 'new']);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Lead] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    array_unshift($_SESSION['sbl_mkt_leads'], [
                        'name' => $leadName,
                        'phone' => $leadPhone,
                        'source' => $leadSource,
                        'status' => 'new',
                        'created_at' => date('Y-m-d H:i'),
                    ]);
                }
                $flashMsg = "Ad lead '{$leadName}' captured.";
            }
        }
    }
}

$campaigns = sbl_query_all('SELECT * FROM campaigns ORDER BY id DESC LIMIT 50');
if (empty($campaigns)) {
    $campaigns = $_SESSION['sbl_mkt_campaigns'];
}

$leads = sbl_query_all('SELECT id, name, phone, source, status, created_at FROM leads ORDER BY id DESC LIMIT 30');
if (empty($leads)) {
    $leads = $_SESSION['sbl_mkt_leads'];
}

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-megaphone-fill text-warning me-2"></i>Digital Marketing &amp; Ad Leads</h1>
    <p class="small text-secondary mb-0">Manage FB/IG/Google Ads campaigns &amp; capture ad leads for your office.</p>
  </div>
  <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-4">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Campaigns</div>
      <div class="h4 fw-bold mb-0"><?= count($campaigns) ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Ad Leads Captured</div>
      <div class="h4 fw-bold text-success mb-0"><?= count($leads) ?></div>
    </div>
  </div>
  <div class="col-12 col-md-4">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Channels</div>
      <div class="h6 fw-bold mb-0 mt-1">FB · IG · Google · WA · Web</div>
    </div>
  </div>
</div>

<!-- Add Campaign & Active Campaigns -->
<div class="row g-3 mb-4">
  <div class="col-lg-5">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-plus-circle-fill text-warning me-2"></i>Add New Campaign</h2>
      <form method="post" action="marketing_portal.php" class="row g-2">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="add_campaign">
        <div class="col-12">
          <label class="form-label small fw-semibold text-secondary mb-1">Campaign Name</label>
          <input type="text" name="campaign_name" class="form-control form-control-sm" placeholder="e.g. Hyderabad Reels Lead Gen" required>
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold text-secondary mb-1">Channel</label>
          <select name="channel" class="form-select form-select-sm">
            <option>Facebook Ads</option>
            <option>Instagram Reels</option>
            <option>Google Ads</option>
            <option>WhatsApp Broadcast</option>
            <option>Website Form</option>
          </select>
        </div>
        <div class="col-3">
          <label class="form-label small fw-semibold text-secondary mb-1">Budget (₹)</label>
          <input type="number" name="budget" class="form-control form-control-sm" placeholder="5000">
        </div>
        <div class="col-3">
          <label class="form-label small fw-semibold text-secondary mb-1">Status</label>
          <select name="status" class="form-select form-select-sm">
            <option value="active">Active</option>
            <option value="paused">Paused</option>
          </select>
        </div>
        <div class="col-12 pt-1">
          <button type="submit" class="btn btn-warning btn-sm fw-semibold w-100">
            <i class="bi bi-megaphone me-1"></i> Create Campaign
          </button>
        </div>
      </form>
    </div>
  </div>

  <div class="col-lg-7">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-list-check text-warning me-2"></i>Active Campaigns</h2>
      <?php if (empty($campaigns)): ?>
        <p class="text-secondary small mb-0">No campaigns added yet. Use <strong>Add New Campaign</strong> on the left.</p>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm table-hover small mb-0">
            <thead class="table-light"><tr><th>Name</th><th>Channel</th><th>Budget</th><th>Status</th></tr></thead>
            <tbody>
              <?php foreach ($campaigns as $c): ?>
                <tr>
                  <td class="fw-semibold"><?= e($c['name'] ?? '—') ?></td>
                  <td><?= e($c['channel'] ?? '—') ?></td>
                  <td>₹<?= number_format((float)($c['budget'] ?? 0)) ?></td>
                  <td><span class="badge bg-success-subtle text-success"><?= e($c['status'] ?? 'active') ?></span></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    </div>
  </div>
</div>

<!-- Quick Ad Lead Capture + Latest Leads -->
<div class="row g-3">
  <div class="col-lg-4">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-person-plus-fill text-success me-2"></i>Capture Ad Lead</h2>
      <form method="post" action="marketing_portal.php" class="row g-2">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="add_lead">
        <div class="col-12">
          <input type="text" name="lead_name" class="form-control form-control-sm" placeholder="Customer Name" required>
        </div>
        <div class="col-12">
          <input type="text" name="lead_phone" class="form-control form-control-sm" placeholder="Phone (+91...)" required>
        </div>
        <div class="col-12">
          <select name="lead_source" class="form-select form-select-sm">
            <option>Facebook Ads</option>
            <option>Instagram Reels</option>
            <option>Google Ads</option>
            <option>WhatsApp</option>
            <option>Website</option>
          </select>
        </div>
        <div class="col-12">
          <button type="submit" class="btn btn-success btn-sm fw-semibold w-100">
            <i class="bi bi-send me-1"></i> Save Lead
          </button>
        </div>
      </form>
    </div>
  </div>

  <div class="col-lg-8">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-people-fill text-dark me-2"></i>Latest Ad Leads</h2>
      <?php if (empty($leads)): ?>
        <p class="text-secondary small mb-0">No ad leads captured yet.</p>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm table-hover small mb-0">
            <thead class="table-light"><tr><th>Name</th><th>Phone</th><th>Source</th><th>Status</th></tr></thead>
            <tbody>
              <?php foreach ($leads as $l): ?>
                <tr>
                  <td class="fw-semibold"><?= e($l['name'] ?? '—') ?></td>
                  <td><?= e($l['phone'] ?? '—') ?></td>
                  <td><span class="badge bg-light text-dark border"><?= e($l['source'] ?? 'ad') ?></span></td>
                  <td><span class="badge bg-info-subtle text-info"><?= e($l['status'] ?? 'new') ?></span></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    </div>
  </div>
</div>

<?php require __DIR__ . '/includes/footer.php'; ?>
