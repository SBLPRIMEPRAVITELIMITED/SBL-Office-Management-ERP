<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
sbl_require_ceo();

$pageTitle = 'IT Developers Portal — ' . APP_NAME;
$activePage = 'developer';
$flashMsg = '';
$flashType = 'success';

$_SESSION['sbl_projects'] = $_SESSION['sbl_projects'] ?? [];

$tracks = sbl_all_tracks();
$statusMap = [
    'ready_to_start' => ['Ready to Start', 'bg-warning-subtle text-dark'],
    'in_development' => ['In Development', 'bg-primary-subtle text-primary'],
    'testing_review' => ['Testing / Review', 'bg-info-subtle text-info'],
    'completed'      => ['Completed', 'bg-success text-white'],
];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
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
                        $pdo->prepare('UPDATE projects SET status = :st WHERE id = :id')
                            ->execute([':st' => $newStatus, ':id' => $projId]);
                        $updated = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Dev Stage] ' . $e->getMessage());
                    }
                }
                if (!$updated) {
                    foreach ($_SESSION['sbl_projects'] as &$p) {
                        if ((int)($p['id'] ?? 0) === $projId) {
                            $p['status'] = $newStatus;
                            break;
                        }
                    }
                    unset($p);
                }
                $flashMsg = "Project #{$projId} updated to '{$statusMap[$newStatus][0]}'.";
            }
        } elseif ($action === 'move_amc') {
            $clientName  = trim((string)($_POST['client_name'] ?? ''));
            $serviceType = trim((string)($_POST['service_type'] ?? 'Website'));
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

$allProjects = sbl_query_all('SELECT * FROM projects ORDER BY id DESC LIMIT 200');
if (empty($allProjects)) {
    $allProjects = $_SESSION['sbl_projects'];
}

// Count per track
$trackCounts = [];
foreach ($tracks as $key => $meta) {
    $trackCounts[$key] = 0;
}
foreach ($allProjects as $pr) {
    $k = (string)($pr['track'] ?? 'web');
    if (isset($trackCounts[$k])) {
        $trackCounts[$k]++;
    }
}

$activeTrack = trim((string)($_GET['track'] ?? 'all'));
if ($activeTrack !== 'all' && !isset($tracks[$activeTrack])) {
    $activeTrack = 'all';
}

$projects = $activeTrack === 'all'
    ? $allProjects
    : array_values(array_filter($allProjects, static fn(array $pr): bool => (string)($pr['track'] ?? 'web') === $activeTrack));

$activeMeta = $activeTrack !== 'all' ? $tracks[$activeTrack] : null;
$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1">
      <i class="bi <?= $activeMeta ? e($activeMeta['icon']) . ' text-' . e($activeMeta['color']) : 'bi-code-square text-dark' ?> me-2"></i>
      <?= $activeMeta ? e($activeMeta['label']) . ' Portal' : 'IT Developers Portal (All Tracks)' ?>
    </h1>
    <p class="small text-secondary mb-0">
      Step 4: Confirmed projects routed from Sales Management appear inside each developer's dedicated track portal.
    </p>
  </div>
  <div class="d-flex gap-2">
    <a href="sales_portal.php" class="btn btn-outline-success btn-sm"><i class="bi bi-cart-check me-1"></i> Sales Mgmt</a>
    <a href="amc_portal.php" class="btn btn-outline-warning btn-sm"><i class="bi bi-shield-check me-1"></i> AMC Portal</a>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
  </div>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<!-- Track-Wise Developer Selector Cards -->
<div class="row g-2 mb-4">
  <div class="col-6 col-md-4 col-xl-2">
    <a href="developer_portal.php?track=all" class="text-decoration-none">
      <div class="sbl-kpi-card py-2 px-3 <?= $activeTrack === 'all' ? 'border-dark border-2 bg-dark text-white' : '' ?>">
        <div class="small <?= $activeTrack === 'all' ? 'text-white-50' : 'text-secondary' ?>">All Tracks</div>
        <div class="h5 fw-bold mb-0"><?= count($allProjects) ?></div>
      </div>
    </a>
  </div>
  <?php foreach ($tracks as $key => $meta):
    $isSelected = $activeTrack === $key;
  ?>
    <div class="col-6 col-md-4 col-xl-2">
      <a href="developer_portal.php?track=<?= e($key) ?>" class="text-decoration-none">
        <div class="sbl-kpi-card py-2 px-3 <?= $isSelected ? 'border-' . e($meta['color']) . ' border-2' : '' ?>">
          <div class="small text-<?= e($meta['color']) ?> fw-semibold text-truncate">
            <i class="bi <?= e($meta['icon']) ?> me-1"></i><?= e($meta['short']) ?> Dev
          </div>
          <div class="h5 fw-bold text-dark mb-0"><?= $trackCounts[$key] ?></div>
        </div>
      </a>
    </div>
  <?php endforeach; ?>
</div>

<!-- Projects Table -->
<div class="sbl-panel">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-bold mb-0">
      <?= $activeMeta ? e($activeMeta['label']) . ' — Assigned Projects' : 'All Assigned Developer Projects' ?>
    </h2>
    <span class="badge bg-light text-dark border"><?= count($projects) ?> projects</span>
  </div>
  <?php if (empty($projects)): ?>
    <div class="text-center py-4 text-secondary small">
      <i class="bi bi-folder2-open fs-3 d-block mb-1 opacity-50"></i>
      No projects assigned to this developer track yet. Route a confirmed sale from <a href="sales_portal.php">Sales Management</a>.
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light">
          <tr>
            <th>#</th>
            <th>Project &amp; Client</th>
            <th>Developer Track</th>
            <th>Requirements</th>
            <th>Stage</th>
            <th class="text-end">Update Stage</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($projects as $pr):
            $pid = (int)($pr['id'] ?? 0);
            $tMeta = sbl_track_meta($pr['track'] ?? 'web');
            $st = (string)($pr['status'] ?? 'ready_to_start');
            [$stLabel, $stCls] = $statusMap[$st] ?? [ucwords(str_replace('_', ' ', $st)), 'bg-secondary-subtle text-secondary'];
          ?>
            <tr>
              <td class="text-secondary"><?= $pid ?></td>
              <td>
                <div class="fw-semibold"><?= e($pr['title'] ?? '—') ?></div>
                <div class="text-secondary" style="font-size:0.72rem;">
                  <?= e($pr['client_name'] ?? '') ?>
                  <?php if (!empty($pr['client_phone'])): ?> · <?= e($pr['client_phone']) ?><?php endif; ?>
                </div>
              </td>
              <td>
                <span class="badge bg-<?= e($tMeta['color']) ?>-subtle text-<?= e($tMeta['color']) ?>">
                  <i class="bi <?= e($tMeta['icon']) ?> me-1"></i><?= e($tMeta['label']) ?>
                </span>
              </td>
              <td style="max-width:220px;" class="text-secondary text-truncate"><?= e($pr['requirements'] ?? '—') ?></td>
              <td><span class="badge <?= $stCls ?>"><?= e($stLabel) ?></span></td>
              <td class="text-end text-nowrap">
                <form method="post" action="developer_portal.php?track=<?= e($activeTrack) ?>" class="d-inline-flex gap-1 align-items-center">
                  <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                  <input type="hidden" name="action" value="update_stage">
                  <input type="hidden" name="project_id" value="<?= $pid ?>">
                  <select name="status" class="form-select form-select-sm py-0" style="width:auto;" onchange="this.form.submit()">
                    <?php foreach ($statusMap as $sk => [$sl]): ?>
                      <option value="<?= e($sk) ?>" <?= $st === $sk ? 'selected' : '' ?>><?= e($sl) ?></option>
                    <?php endforeach; ?>
                  </select>
                </form>
                <?php if ($st === 'completed'): ?>
                  <form method="post" action="developer_portal.php?track=<?= e($activeTrack) ?>" class="d-inline">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="move_amc">
                    <input type="hidden" name="client_name" value="<?= e($pr['client_name'] ?? $pr['title'] ?? 'Client') ?>">
                    <input type="hidden" name="service_type" value="<?= e($tMeta['service']) ?>">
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

<?php require __DIR__ . '/includes/footer.php'; ?>
