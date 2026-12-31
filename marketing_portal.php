<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Digital Marketing & Ad Leads — ' . APP_NAME;
$activePage = 'marketing';
$flashMsg = '';
$flashType = 'success';
$dbConnected = sbl_db() !== null;

// Initialize session fallback lists when MySQL is not connected yet
$_SESSION['sbl_mkt_campaigns'] = $_SESSION['sbl_mkt_campaigns'] ?? [];
$_SESSION['sbl_mkt_meta_accounts'] = $_SESSION['sbl_mkt_meta_accounts'] ?? [];
$_SESSION['sbl_mkt_google_accounts'] = $_SESSION['sbl_mkt_google_accounts'] ?? [];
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
        } elseif ($action === 'save_meta') {
            $displayName = trim((string)($_POST['display_name'] ?? 'Meta Ads Manager'));
            $adAccountId = trim((string)($_POST['ad_account_id'] ?? ''));
            $pixelId = trim((string)($_POST['pixel_id'] ?? ''));
            $accessToken = trim((string)($_POST['access_token'] ?? ''));

            if ($adAccountId === '') {
                $flashMsg = 'Meta Ad Account ID is required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare(
                            'INSERT INTO api_integrations (provider, display_name, is_active, created_at)
                             VALUES (:p, :d, 1, NOW())'
                        );
                        $stmt->execute([':p' => 'meta_ads', ':d' => $displayName . ' (' . $adAccountId . ')']);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Meta] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    array_unshift($_SESSION['sbl_mkt_meta_accounts'], [
                        'display_name' => $displayName,
                        'ad_account_id' => $adAccountId,
                        'pixel_id' => $pixelId,
                        'token_preview' => $accessToken !== '' ? substr($accessToken, 0, 6) . '••••' : 'Not set',
                        'status' => 'Connected',
                        'created_at' => date('Y-m-d H:i'),
                    ]);
                }
                $flashMsg = "Meta Account Manager '{$displayName}' ({$adAccountId}) connected.";
            }
        } elseif ($action === 'save_google') {
            $displayName = trim((string)($_POST['google_display_name'] ?? 'Google Ads App'));
            $customerId = trim((string)($_POST['google_customer_id'] ?? ''));
            $developerToken = trim((string)($_POST['google_dev_token'] ?? ''));

            if ($customerId === '') {
                $flashMsg = 'Google Ads Customer ID is required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare(
                            'INSERT INTO api_integrations (provider, display_name, is_active, created_at)
                             VALUES (:p, :d, 1, NOW())'
                        );
                        $stmt->execute([':p' => 'google_ads', ':d' => $displayName . ' (' . $customerId . ')']);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Google Ads] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    array_unshift($_SESSION['sbl_mkt_google_accounts'], [
                        'display_name' => $displayName,
                        'customer_id' => $customerId,
                        'token_preview' => $developerToken !== '' ? substr($developerToken, 0, 6) . '••••' : 'Not set',
                        'status' => 'Connected',
                        'created_at' => date('Y-m-d H:i'),
                    ]);
                }
                $flashMsg = "Google Ads App '{$displayName}' ({$customerId}) connected.";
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

$metaAccounts = sbl_query_all("SELECT id, provider, display_name, is_active, created_at FROM api_integrations WHERE provider LIKE '%meta%' ORDER BY id DESC LIMIT 20");
if (empty($metaAccounts)) {
    $metaAccounts = $_SESSION['sbl_mkt_meta_accounts'];
}

$googleAccounts = sbl_query_all("SELECT id, provider, display_name, is_active, created_at FROM api_integrations WHERE provider LIKE '%google%' ORDER BY id DESC LIMIT 20");
if (empty($googleAccounts)) {
    $googleAccounts = $_SESSION['sbl_mkt_google_accounts'];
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
    <p class="small text-secondary mb-0">Manage FB/IG/Google Ads campaigns, connect Meta Account Manager &amp; capture ad leads.</p>
  </div>
  <div class="d-flex gap-2">
    <a href="#meta-manager" class="btn btn-primary btn-sm"><i class="bi bi-meta me-1"></i> Meta Ads App</a>
    <a href="#google-ads" class="btn btn-danger btn-sm"><i class="bi bi-google me-1"></i> Google Ads App</a>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
  </div>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Campaigns</div>
      <div class="h4 fw-bold mb-0"><?= count($campaigns) ?></div>
    </div>
  </div>
  <div class="col-6 col-md-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Meta Ad Accounts</div>
      <div class="h4 fw-bold text-primary mb-0"><?= count($metaAccounts) ?></div>
    </div>
  </div>
  <div class="col-6 col-md-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Ad Leads Captured</div>
      <div class="h4 fw-bold text-success mb-0"><?= count($leads) ?></div>
    </div>
  </div>
  <div class="col-6 col-md-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Google Ads Apps</div>
      <div class="h4 fw-bold text-danger mb-0"><?= count($googleAccounts) ?></div>
    </div>
  </div>
</div>

<!-- Google Ads App Integration -->
<div class="row g-3 mb-4" id="google-ads">
  <div class="col-lg-6">
    <div class="sbl-panel border-danger">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-google text-danger me-2"></i>Google Ads App Integration</h2>
        <span class="badge bg-danger-subtle text-danger">Search &amp; Display</span>
      </div>
      <form method="post" action="marketing_portal.php" class="row g-2">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="save_google">
        <div class="col-6">
          <label class="form-label small fw-semibold text-secondary mb-1">App / Client Label</label>
          <input type="text" name="google_display_name" class="form-control form-control-sm" placeholder="SBL Google Ads App" required>
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold text-secondary mb-1">Customer ID</label>
          <input type="text" name="google_customer_id" class="form-control form-control-sm" placeholder="123-456-7890" required>
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold text-secondary mb-1">Developer Token</label>
          <input type="password" name="google_dev_token" class="form-control form-control-sm" placeholder="Optional Google Ads Developer Token">
        </div>
        <div class="col-12 pt-1">
          <button type="submit" class="btn btn-danger btn-sm fw-semibold w-100">
            <i class="bi bi-link-45deg me-1"></i> Connect Google Ads App
          </button>
        </div>
      </form>
    </div>
  </div>

  <div class="col-lg-6">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-check2-circle text-danger me-2"></i>Connected Google Ads Apps</h2>
      <?php if (empty($googleAccounts)): ?>
        <p class="text-secondary small mb-0">No Google Ads App connected yet. Use the form on the left to connect one.</p>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm table-hover small mb-0">
            <thead class="table-light"><tr><th>App / Client</th><th>Customer ID</th><th>Status</th></tr></thead>
            <tbody>
              <?php foreach ($googleAccounts as $g): ?>
                <tr>
                  <td class="fw-semibold"><?= e($g['display_name'] ?? 'Google Ads App') ?></td>
                  <td><code><?= e($g['customer_id'] ?? $g['provider'] ?? 'google_ads') ?></code></td>
                  <td><span class="badge bg-danger-subtle text-danger">Connected</span></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    </div>
  </div>
</div>

<div class="row g-3 mb-4">
  <!-- Create Campaign -->
  <div class="col-lg-6">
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

  <!-- Meta Account Manager Integration -->
  <div class="col-lg-6" id="meta-manager">
    <div class="sbl-panel border-primary">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-meta text-primary me-2"></i>Meta Account Manager Integration</h2>
        <span class="badge bg-primary-subtle text-primary">FB &amp; IG Ads</span>
      </div>
      <form method="post" action="marketing_portal.php" class="row g-2">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="save_meta">
        <div class="col-6">
          <label class="form-label small fw-semibold text-secondary mb-1">Account Label</label>
          <input type="text" name="display_name" class="form-control form-control-sm" placeholder="SBL Main Meta Account" required>
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold text-secondary mb-1">Ad Account ID</label>
          <input type="text" name="ad_account_id" class="form-control form-control-sm" placeholder="act_1234567890" required>
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold text-secondary mb-1">Meta Pixel ID</label>
          <input type="text" name="pixel_id" class="form-control form-control-sm" placeholder="Optional Pixel ID">
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold text-secondary mb-1">Access Token</label>
          <input type="password" name="access_token" class="form-control form-control-sm" placeholder="EAAxxxx...">
        </div>
        <div class="col-12 pt-1">
          <button type="submit" class="btn btn-primary btn-sm fw-semibold w-100">
            <i class="bi bi-link-45deg me-1"></i> Connect Meta Ad Account
          </button>
        </div>
      </form>
    </div>
  </div>
</div>

<!-- Lists: Campaigns, Meta Accounts & Lead Capture -->
<div class="row g-3 mb-4">
  <div class="col-lg-6">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-list-check text-warning me-2"></i>Active Campaigns</h2>
      <?php if (empty($campaigns)): ?>
        <p class="text-secondary small mb-0">No campaigns added yet. Use <strong>Add New Campaign</strong> above.</p>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm table-hover small mb-0">
            <thead class="table-light"><tr><th>Name</th><th>Channel</th><th>Status</th></tr></thead>
            <tbody>
              <?php foreach ($campaigns as $c): ?>
                <tr>
                  <td class="fw-semibold"><?= e($c['name'] ?? '—') ?></td>
                  <td><?= e($c['channel'] ?? '—') ?></td>
                  <td><span class="badge bg-success-subtle text-success"><?= e($c['status'] ?? 'active') ?></span></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    </div>
  </div>

  <div class="col-lg-6">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-check2-circle text-primary me-2"></i>Connected Meta Accounts</h2>
      <?php if (empty($metaAccounts)): ?>
        <p class="text-secondary small mb-0">No Meta Ad Account connected yet. Use <strong>Meta Account Manager Integration</strong> above.</p>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm table-hover small mb-0">
            <thead class="table-light"><tr><th>Account</th><th>ID / Details</th><th>Status</th></tr></thead>
            <tbody>
              <?php foreach ($metaAccounts as $m): ?>
                <tr>
                  <td class="fw-semibold"><?= e($m['display_name'] ?? 'Meta Account') ?></td>
                  <td><code><?= e($m['ad_account_id'] ?? $m['provider'] ?? 'meta_ads') ?></code></td>
                  <td><span class="badge bg-primary-subtle text-primary">Connected</span></td>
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
