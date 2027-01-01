<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
require_once __DIR__ . '/app/Services/WebsiteLeadStore.php';
$tracks = sbl_all_tracks();
$requestedTrack = trim((string)($_GET['track'] ?? ''));
$isSingleDept = $requestedTrack !== '' && isset($tracks[$requestedTrack]);
$activeTrack = $isSingleDept ? $requestedTrack : null;
$activeMeta = $isSingleDept ? $tracks[$activeTrack] : null;

sbl_require_ceo();
$allowedDevTracks = sbl_allowed_dev_tracks();
if (empty($allowedDevTracks)) {
    sbl_render_access_denied('Departments Management Portal');
}
if (!$isSingleDept) {
    // Redirect single-department developers straight to their own private workspace
    if (!sbl_is_ceo() && !sbl_has_any_role(['developer']) && count($allowedDevTracks) === 1) {
        header('Location: developer_portal.php?track=' . $allowedDevTracks[0]);
        exit;
    }
} elseif (!in_array($activeTrack, $allowedDevTracks, true)) {
    sbl_render_access_denied($activeMeta['label'] . ' Portal');
}

$pageTitle = ($activeMeta ? $activeMeta['label'] . ' Portal' : 'Departments Management Portal') . ' — ' . APP_NAME;
$activePage = 'developer';
$flashMsg = '';
$flashType = 'success';
$showSalesSubLink = false;

$_SESSION['sbl_projects'] = $_SESSION['sbl_projects'] ?? [];
$_SESSION['sbl_mkt_leads'] = $_SESSION['sbl_mkt_leads'] ?? [];

$statusMap = [
    'ready_to_start'    => ['Ready to Start', 'bg-warning-subtle text-dark'],
    'in_development'    => ['In Development', 'bg-primary-subtle text-primary'],
    'testing_review'    => ['Testing / Review', 'bg-info-subtle text-info'],
    'submitted'         => ['Completed Submission → Sales', 'bg-success-subtle text-success'],
    'payment_completed' => ['Payment Completed', 'bg-success text-white'],
];

$leadStatusMap = [
    'new'            => ['New · Call Due', 'bg-danger-subtle text-danger'],
    'follow_up'      => ['Follow-Up', 'bg-warning-subtle text-dark'],
    'quoted'         => ['Quotation Sent', 'bg-primary-subtle text-primary'],
    'not_answered'   => ['Not Answered', 'bg-secondary-subtle text-secondary'],
    'not_interested' => ['Not Interested', 'bg-dark-subtle text-dark'],
    'confirmed'      => ['Confirmed (Sales)', 'bg-success-subtle text-success'],
    'won'            => ['Sent to Execution', 'bg-success text-white'],
];

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $isSingleDept) {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if ($action === 'update_stage') {
            $projId    = (int)($_POST['project_id'] ?? 0);
            $newStatus = trim((string)($_POST['status'] ?? 'in_development'));
            if (!isset($statusMap[$newStatus])) {
                $newStatus = 'in_development';
            }
            if ($projId > 0) {
                $updated = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare('UPDATE projects SET status = :st WHERE id = :id AND track = :tr');
                        $stmt->execute([':st' => $newStatus, ':id' => $projId, ':tr' => $activeTrack]);
                        $updated = $stmt->rowCount() > 0;
                    } catch (Throwable $e) {
                        error_log('[SBL Dept Stage] ' . $e->getMessage());
                    }
                }
                if (!$updated) {
                    foreach ($_SESSION['sbl_projects'] as &$p) {
                        if ((int)($p['id'] ?? 0) === $projId && sbl_resolve_project_track($p) === $activeTrack) {
                            $p['status'] = $newStatus;
                            $updated = true;
                            break;
                        }
                    }
                    unset($p);
                }
                if ($updated) {
                    $flashMsg = "Project #{$projId} status updated to '{$statusMap[$newStatus][0]}'.";
                } else {
                    $flashType = 'danger';
                    $flashMsg = "Project #{$projId} does not belong to {$activeMeta['label']}.";
                }
            }
        } elseif ($action === 'submit_completed') {
            $projId = (int)($_POST['project_id'] ?? 0);
            $submittedAt = date('Y-m-d H:i:s');
            if ($projId > 0) {
                $updated = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare("UPDATE projects SET status = 'submitted', submitted_at = :sa WHERE id = :id AND track = :tr");
                        $stmt->execute([':sa' => $submittedAt, ':id' => $projId, ':tr' => $activeTrack]);
                        $updated = $stmt->rowCount() > 0;
                    } catch (Throwable $e) {
                        error_log('[SBL Completed Submission] ' . $e->getMessage());
                    }
                }
                if (!$updated) {
                    foreach ($_SESSION['sbl_projects'] as &$p) {
                        if ((int)($p['id'] ?? 0) === $projId && sbl_resolve_project_track($p) === $activeTrack) {
                            $p['status'] = 'submitted';
                            $p['submitted_at'] = $submittedAt;
                            $updated = true;
                            break;
                        }
                    }
                    unset($p);
                }
                if ($updated) {
                    $showSalesSubLink = true;
                    $flashMsg = "Completed Submission sent! Project #{$projId} is now inside Sales Management → Submitted Projects for money collection.";
                } else {
                    $flashType = 'danger';
                    $flashMsg = "Project #{$projId} does not belong to {$activeMeta['label']}.";
                }
            }
        } elseif ($action === 'move_amc') {
            $clientName  = trim((string)($_POST['client_name'] ?? ''));
            $serviceType = $activeMeta['service'];
            $amcEnd      = date('Y-m-d', strtotime('+1 year'));
            if ($clientName !== '' && $pdo) {
                try {
                    $pdo->prepare(
                        'INSERT INTO existing_clients (client_name, service_type, amc_end_date, status, created_at)
                         VALUES (:cn, :st, :ed, :s, NOW())'
                    )->execute([':cn' => $clientName, ':st' => $serviceType, ':ed' => $amcEnd, ':s' => 'active']);
                } catch (Throwable $e) {
                    error_log('[SBL Move AMC] ' . $e->getMessage());
                }
            }
            $flashMsg = "Client '{$clientName}' moved to Existing Clients & AMC (1-year AMC till {$amcEnd}).";
        }
    }
}

// Fetch & group datasets ONLY inside a single department workspace (keeps overview hub private)
$deptLeads = [];
$deptProjects = [];
$deptStats = [];
foreach ($tracks as $key => $meta) {
    $deptLeads[$key] = [];
    $deptProjects[$key] = [];
    $deptStats[$key] = ['leads' => 0, 'total' => 0, 'ready' => 0, 'active' => 0, 'completed' => 0];
}

if ($isSingleDept) {
    $allProjects = sbl_query_all('SELECT * FROM projects ORDER BY id DESC LIMIT 300');
    if (empty($allProjects)) {
        $allProjects = $_SESSION['sbl_projects'];
    }

    $allLeads = \App\Services\WebsiteLeadStore::mergedLeads(sbl_db(), $_SESSION['sbl_mkt_leads'], 'all');

    foreach ($allLeads as $ld) {
        if (sbl_resolve_lead_track($ld) === $activeTrack) {
            $deptLeads[$activeTrack][] = $ld;
            $deptStats[$activeTrack]['leads']++;
        }
    }

    foreach ($allProjects as $pr) {
        if (sbl_resolve_project_track($pr) === $activeTrack) {
            $deptProjects[$activeTrack][] = $pr;
            $st = (string)($pr['status'] ?? 'ready_to_start');
            $deptStats[$activeTrack]['total']++;
            if ($st === 'ready_to_start') {
                $deptStats[$activeTrack]['ready']++;
            } elseif (in_array($st, ['submitted', 'payment_completed', 'completed'], true)) {
                $deptStats[$activeTrack]['completed']++;
            } else {
                $deptStats[$activeTrack]['active']++;
            }
        }
    }
}

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<?php if (!$isSingleDept): ?>
  <!-- Departments Selector Hub (Each Department Separate, Line by Line) -->
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
    <div>
      <h1 class="h4 fw-bold mb-1"><i class="bi bi-diagram-3-fill text-dark me-2"></i>Departments Management Portal</h1>
      <p class="small text-secondary mb-0">
        Prathi department ki separate option — open chesthe <strong>vaalla leads &amp; vaalla projects matrame</strong> kanipisthayi.
      </p>
    </div>
    <div class="d-flex gap-2">
      <?php if (sbl_can_access_portal('telecaller')): ?>
        <a href="telecaller_portal.php" class="btn btn-outline-primary btn-sm"><i class="bi bi-telephone me-1"></i> Leads Mgmt</a>
      <?php endif; ?>
      <?php if (sbl_can_access_portal('sales')): ?>
        <a href="sales_portal.php" class="btn btn-outline-success btn-sm"><i class="bi bi-cart-check me-1"></i> Sales Mgmt</a>
      <?php endif; ?>
      <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> Home</a>
    </div>
  </div>

  <div class="d-flex flex-column gap-3">
    <?php
    $stepNo = 0;
    foreach ($tracks as $key => $meta):
      if (!in_array($key, $allowedDevTracks, true)) {
          continue;
      }
      $stepNo++;
    ?>
      <div class="bg-white border rounded-4 p-3 p-md-4 shadow-sm" style="border-left:5px solid var(--bs-<?= e($meta['color']) ?>) !important;">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div class="d-flex align-items-center gap-3 min-w-0" style="flex:1 1 300px;">
            <span class="badge bg-<?= e($meta['color']) ?>-subtle text-<?= e($meta['color']) ?> fw-bold px-2 py-1" style="font-size:0.75rem;">
              0<?= $stepNo ?>
            </span>
            <div class="sbl-icon-box bg-<?= e($meta['color']) ?>-subtle text-<?= e($meta['color']) ?>" style="width:48px;height:48px;font-size:1.35rem;border-radius:12px;">
              <i class="bi <?= e($meta['icon']) ?>"></i>
            </div>
            <div class="min-w-0">
              <div class="fw-bold text-dark fs-6"><?= e($meta['label']) ?></div>
              <div class="small text-secondary"><?= e($meta['desc']) ?></div>
            </div>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <?php if ($key === 'marketing' && sbl_can_access_portal('marketing')): ?>
              <a href="marketing_portal.php" class="btn btn-outline-warning btn-sm fw-semibold">
                <i class="bi bi-megaphone-fill me-1"></i> Campaigns
              </a>
            <?php endif; ?>
            <a href="developer_portal.php?track=<?= e($key) ?>" class="btn btn-<?= e($meta['color']) === 'info' ? 'dark' : e($meta['color']) ?> btn-sm fw-semibold px-3">
              Open <?= e($meta['short']) ?> <i class="bi bi-arrow-right ms-1"></i>
            </a>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

<?php else:
  // Isolated Single-Department Workspace (Shows ONLY this department's leads & projects!)
  $myLeads = $deptLeads[$activeTrack];
  $myProjects = $deptProjects[$activeTrack];
  $myStats = $deptStats[$activeTrack];
?>
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
    <div class="d-flex align-items-center gap-3">
      <div class="sbl-icon-box bg-<?= e($activeMeta['color']) ?>-subtle text-<?= e($activeMeta['color']) ?>" style="width:48px;height:48px;font-size:1.35rem;border-radius:12px;">
        <i class="bi <?= e($activeMeta['icon']) ?>"></i>
      </div>
      <div>
        <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
          <h1 class="h4 fw-bold mb-0"><?= e($activeMeta['label']) ?></h1>
          <span class="badge bg-<?= e($activeMeta['color']) ?>-subtle text-<?= e($activeMeta['color']) ?>">Dedicated Dept Workspace</span>
        </div>
        <p class="small text-secondary mb-0"><?= e($activeMeta['desc']) ?></p>
      </div>
    </div>
    <div class="d-flex flex-wrap gap-2">
      <?php if ($activeTrack === 'marketing' && sbl_can_access_portal('marketing')): ?>
        <a href="marketing_portal.php" class="btn btn-warning btn-sm fw-semibold"><i class="bi bi-megaphone-fill me-1"></i> Campaigns &amp; GST Ads</a>
      <?php endif; ?>
      <?php if (sbl_is_ceo() || sbl_has_any_role(['developer']) || count($allowedDevTracks) > 1): ?>
        <a href="developer_portal.php" class="btn btn-outline-dark btn-sm"><i class="bi bi-arrow-left me-1"></i> Departments</a>
      <?php endif; ?>
      <?php if (sbl_can_access_portal('sales')): ?>
        <a href="sales_portal.php" class="btn btn-outline-success btn-sm"><i class="bi bi-cart-check me-1"></i> Sales Mgmt</a>
      <?php endif; ?>
    </div>
  </div>

  <?php if ($flashMsg !== ''): ?>
    <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
      <span><?= e($flashMsg) ?></span>
      <?php if ($showSalesSubLink && sbl_can_access_portal('sales')): ?>
        <a href="sales_portal.php#submitted-projects" class="btn btn-success btn-sm py-0">
          Open Submitted Projects in Sales <i class="bi bi-arrow-right"></i>
        </a>
      <?php endif; ?>
    </div>
  <?php endif; ?>

  <!-- Department KPI Strip -->
  <div class="row g-3 mb-4">
    <div class="col-6 col-md-3">
      <div class="sbl-kpi-card border-info">
        <div class="small text-secondary"><?= e($activeMeta['short']) ?> Leads</div>
        <div class="h4 fw-bold text-dark mb-0"><?= $myStats['leads'] ?></div>
      </div>
    </div>
    <div class="col-6 col-md-3">
      <div class="sbl-kpi-card border-warning">
        <div class="small text-secondary">New Projects</div>
        <div class="h4 fw-bold text-dark mb-0"><?= $myStats['ready'] ?></div>
      </div>
    </div>
    <div class="col-6 col-md-3">
      <div class="sbl-kpi-card border-primary">
        <div class="small text-secondary">Working</div>
        <div class="h4 fw-bold text-primary mb-0"><?= $myStats['active'] ?></div>
      </div>
    </div>
    <div class="col-6 col-md-3">
      <div class="sbl-kpi-card border-success">
        <div class="small text-secondary">Completed / Done</div>
        <div class="h4 fw-bold text-success mb-0"><?= $myStats['completed'] ?></div>
      </div>
    </div>
  </div>

  <!-- 1. Department-Only Leads (Line by Line) -->
  <div class="sbl-panel mb-4">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0">
        <i class="bi bi-person-lines-fill text-<?= e($activeMeta['color']) ?> me-2"></i>
        1. <?= e($activeMeta['label']) ?> — Assigned Leads
      </h2>
      <span class="badge bg-<?= e($activeMeta['color']) ?>-subtle text-<?= e($activeMeta['color']) ?>"><?= count($myLeads) ?> lead(s)</span>
    </div>
    <?php if (empty($myLeads)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">
        <i class="bi bi-inbox fs-3 d-block mb-1 opacity-50"></i>
        No leads routed to <strong><?= e($activeMeta['label']) ?></strong> yet. Leads added with service <strong><?= e($activeMeta['service']) ?></strong> in <?= sbl_can_access_portal('telecaller') ? '<a href="telecaller_portal.php">Lead Management</a>' : '<strong>Lead Management</strong>' ?> appear here automatically.
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>#</th>
              <th>Customer &amp; Contact</th>
              <th>Service &amp; Source</th>
              <th>Budget / Deal</th>
              <th>Status</th>
              <th>Notes</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($myLeads as $idx => $ld):
              $lStatus = (string)($ld['status'] ?? 'new');
              [$lLabel, $lCls] = $leadStatusMap[$lStatus] ?? [ucwords(str_replace('_', ' ', $lStatus)), 'bg-secondary-subtle text-secondary'];
              $lPhone = preg_replace('/[^0-9+]/', '', (string)($ld['phone'] ?? ''));
              $lWa = preg_replace('/[^0-9]/', '', (string)($ld['phone'] ?? ''));
              if (strlen($lWa) === 10) $lWa = '91' . $lWa;
              $lAmt = (float)($ld['deal_amount'] ?? 0) > 0 ? (float)$ld['deal_amount'] : (float)($ld['budget'] ?? 0);
            ?>
              <tr>
                <td class="text-secondary fw-semibold"><?= $idx + 1 ?></td>
                <td>
                  <div class="fw-semibold text-dark"><?= e($ld['name'] ?? '—') ?></div>
                  <div class="text-secondary" style="font-size:0.72rem;">
                    <?= e($ld['phone'] ?? '—') ?>
                    <?php if (!empty($ld['email'])): ?> · <?= e($ld['email']) ?><?php endif; ?>
                  </div>
                </td>
                <td>
                  <div><?= e($ld['service_type'] ?? $activeMeta['service']) ?></div>
                  <div class="text-secondary" style="font-size:0.7rem;"><?= e($ld['source'] ?? 'manual') ?></div>
                </td>
                <td class="fw-semibold"><?= $lAmt > 0 ? '₹' . number_format($lAmt) : '—' ?></td>
                <td>
                  <span class="badge <?= $lCls ?>"><?= e($lLabel) ?></span>
                  <?php if (!empty($ld['assigned_project_id'])): ?>
                    <div class="text-success mt-1" style="font-size:0.68rem;">Project #<?= (int)$ld['assigned_project_id'] ?></div>
                  <?php endif; ?>
                </td>
                <td style="max-width:200px;" class="text-secondary text-truncate"><?= e($ld['notes'] ?? '—') ?></td>
                <td class="text-end text-nowrap">
                  <?php if ($lPhone !== ''): ?>
                    <a href="tel:<?= e($lPhone) ?>" class="btn btn-outline-primary btn-sm py-0 px-2" title="Call Lead"><i class="bi bi-telephone-fill"></i></a>
                  <?php endif; ?>
                  <?php if ($lWa !== ''): ?>
                    <a href="https://wa.me/<?= e($lWa) ?>" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success btn-sm py-0 px-2" title="WhatsApp Lead"><i class="bi bi-whatsapp"></i></a>
                  <?php endif; ?>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>

  <!-- 2. Department-Only Projects Queue (Line by Line) -->
  <div class="sbl-panel">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0">
        <i class="bi bi-kanban-fill text-<?= e($activeMeta['color']) ?> me-2"></i>
        2. <?= e($activeMeta['label']) ?> — Assigned Projects Queue
      </h2>
      <span class="badge bg-light text-dark border"><?= count($myProjects) ?> project(s)</span>
    </div>
    <?php if (empty($myProjects)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">
        <i class="bi bi-folder2-open fs-3 d-block mb-1 opacity-50"></i>
        No projects assigned to <strong><?= e($activeMeta['label']) ?></strong> yet. Send a confirmed client from <?= sbl_can_access_portal('sales') ? '<a href="sales_portal.php">Sales Management</a>' : '<strong>Sales Management</strong>' ?>.
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>#</th>
              <th>Project &amp; Client</th>
              <th>Requirements</th>
              <th>Stage</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($myProjects as $pIdx => $pr):
              $pid = (int)($pr['id'] ?? 0);
              $st = (string)($pr['status'] ?? 'ready_to_start');
              [$stLabel, $stCls] = $statusMap[$st] ?? [ucwords(str_replace('_', ' ', $st)), 'bg-secondary-subtle text-secondary'];
              $phoneDigits = preg_replace('/[^0-9+]/', '', (string)($pr['client_phone'] ?? ''));
              $waDigits = preg_replace('/[^0-9]/', '', (string)($pr['client_phone'] ?? ''));
              if (strlen($waDigits) === 10) $waDigits = '91' . $waDigits;
              $reqPayload = json_encode([
                  'title'        => $pr['title'] ?? '',
                  'client_name'  => $pr['client_name'] ?? '—',
                  'client_phone' => $pr['client_phone'] ?? '—',
                  'department'   => $activeMeta['label'],
                  'requirements' => $pr['requirements'] ?? 'No extra notes provided.',
              ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
            ?>
              <tr>
                <td class="text-secondary fw-semibold"><?= $pIdx + 1 ?></td>
                <td>
                  <div class="fw-semibold"><?= e($pr['title'] ?? '—') ?></div>
                  <div class="text-secondary" style="font-size:0.72rem;">
                    <?= e($pr['client_name'] ?? '') ?>
                    <?php if (!empty($pr['client_phone'])): ?> · <?= e($pr['client_phone']) ?><?php endif; ?>
                  </div>
                </td>
                <td style="max-width:220px;" class="text-secondary text-truncate"><?= e($pr['requirements'] ?? '—') ?></td>
                <td><span class="badge <?= $stCls ?>"><?= e($stLabel) ?></span></td>
                <td class="text-end text-nowrap">
                  <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" data-req="<?= e($reqPayload) ?>" onclick="showReq(this)" title="View Requirements">
                    <i class="bi bi-eye"></i>
                  </button>
                  <?php if ($phoneDigits !== ''): ?>
                    <a href="tel:<?= e($phoneDigits) ?>" class="btn btn-outline-primary btn-sm py-0 px-2" title="Call Client"><i class="bi bi-telephone-fill"></i></a>
                  <?php endif; ?>
                  <?php if ($waDigits !== ''): ?>
                    <a href="https://wa.me/<?= e($waDigits) ?>" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success btn-sm py-0 px-2" title="WhatsApp Client"><i class="bi bi-whatsapp"></i></a>
                  <?php endif; ?>
                  <form method="post" action="developer_portal.php?track=<?= e($activeTrack) ?>" class="d-inline-flex align-items-center">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="update_stage">
                    <input type="hidden" name="project_id" value="<?= $pid ?>">
                    <select name="status" class="form-select form-select-sm py-0" style="width:auto;" onchange="this.form.submit()">
                      <?php foreach ($statusMap as $sk => [$sl]): ?>
                        <option value="<?= e($sk) ?>" <?= $st === $sk ? 'selected' : '' ?>><?= e($sl) ?></option>
                      <?php endforeach; ?>
                    </select>
                  </form>
                  <?php if (!in_array($st, ['submitted', 'payment_completed'], true)): ?>
                    <form method="post" action="developer_portal.php?track=<?= e($activeTrack) ?>" class="d-inline">
                      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                      <input type="hidden" name="action" value="submit_completed">
                      <input type="hidden" name="project_id" value="<?= $pid ?>">
                      <button type="submit" class="btn btn-success btn-sm py-0 px-2" title="Submit completed work to Sales Management">
                        <i class="bi bi-check2-circle me-1"></i> Completed Submission
                      </button>
                    </form>
                  <?php elseif ($st === 'submitted'): ?>
                    <?php if (sbl_can_access_portal('sales')): ?>
                      <a href="sales_portal.php#submitted-projects" class="btn btn-outline-success btn-sm py-0 px-2">
                        In Sales <i class="bi bi-arrow-right"></i>
                      </a>
                    <?php else: ?>
                      <span class="badge bg-success-subtle text-success">Submitted to Sales</span>
                    <?php endif; ?>
                  <?php else: ?>
                    <form method="post" action="developer_portal.php?track=<?= e($activeTrack) ?>" class="d-inline">
                      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                      <input type="hidden" name="action" value="move_amc">
                      <input type="hidden" name="client_name" value="<?= e($pr['client_name'] ?? $pr['title'] ?? 'Client') ?>">
                      <button type="submit" class="btn btn-outline-success btn-sm py-0 px-2" title="Move to AMC">
                        <i class="bi bi-shield-plus"></i> AMC
                      </button>
                    </form>
                  <?php endif; ?>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>

  <!-- View Requirements Modal -->
  <div class="modal fade" id="reqModal" tabindex="-1" aria-hidden="true">
    <div class="modal-dialog">
      <div class="modal-content">
        <div class="modal-header">
          <h5 class="modal-title fw-bold" id="rTitle">Project Requirements</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body small" id="rBody"></div>
        <div class="modal-footer py-2">
          <button type="button" class="btn btn-secondary btn-sm" data-bs-dismiss="modal">Close</button>
        </div>
      </div>
    </div>
  </div>

  <script>
    function escHtml(v) {
      return String(v ?? '—').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    window.showReq = function (btn) {
      const d = JSON.parse(btn.getAttribute('data-req') || '{}');
      document.getElementById('rTitle').textContent = d.title || 'Project Requirements';
      document.getElementById('rBody').innerHTML =
        '<div class="mb-2"><strong>Department:</strong> ' + escHtml(d.department) + '</div>' +
        '<div class="mb-2"><strong>Client:</strong> ' + escHtml(d.client_name) + ' · ' + escHtml(d.client_phone) + '</div>' +
        '<div class="p-2 bg-light border rounded-2" style="white-space:pre-wrap;">' + escHtml(d.requirements) + '</div>';
      new bootstrap.Modal(document.getElementById('reqModal')).show();
    };
  </script>
<?php endif; ?>

<?php require __DIR__ . '/includes/footer.php'; ?>
