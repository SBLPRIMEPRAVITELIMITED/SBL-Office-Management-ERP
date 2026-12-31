<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
sbl_require_ceo();

$pageTitle = 'Departments Management Portal — ' . APP_NAME;
$activePage = 'developer';
$flashMsg = '';
$flashType = 'success';
$showSalesSubLink = false;

$_SESSION['sbl_projects'] = $_SESSION['sbl_projects'] ?? [];

$tracks = sbl_all_tracks();
$statusMap = [
    'ready_to_start'    => ['Ready to Start', 'bg-warning-subtle text-dark'],
    'in_development'    => ['In Development', 'bg-primary-subtle text-primary'],
    'testing_review'    => ['Testing / Review', 'bg-info-subtle text-info'],
    'submitted'         => ['Completed Submission → Sales', 'bg-success-subtle text-success'],
    'payment_completed' => ['Payment Completed', 'bg-success text-white'],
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
                        error_log('[SBL Dept Stage] ' . $e->getMessage());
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
                $flashMsg = "Project #{$projId} status updated to '{$statusMap[$newStatus][0]}'.";
            }
        } elseif ($action === 'submit_completed') {
            $projId = (int)($_POST['project_id'] ?? 0);
            $submittedAt = date('Y-m-d H:i:s');
            if ($projId > 0) {
                $updated = false;
                if ($pdo) {
                    try {
                        $pdo->prepare("UPDATE projects SET status = 'submitted', submitted_at = :sa WHERE id = :id")
                            ->execute([':sa' => $submittedAt, ':id' => $projId]);
                        $updated = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Completed Submission] ' . $e->getMessage());
                    }
                }
                if (!$updated) {
                    foreach ($_SESSION['sbl_projects'] as &$p) {
                        if ((int)($p['id'] ?? 0) === $projId) {
                            $p['status'] = 'submitted';
                            $p['submitted_at'] = $submittedAt;
                            break;
                        }
                    }
                    unset($p);
                }
                $showSalesSubLink = true;
                $flashMsg = "Completed Submission sent! Project #{$projId} is now inside Sales Management → Submitted Projects for money collection.";
            }
        } elseif ($action === 'move_amc') {
            $clientName  = trim((string)($_POST['client_name'] ?? ''));
            $serviceType = trim((string)($_POST['service_type'] ?? 'Website Development'));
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

// Per-department stats
$deptStats = [];
foreach ($tracks as $key => $meta) {
    $deptStats[$key] = ['total' => 0, 'ready' => 0, 'active' => 0, 'completed' => 0];
}
foreach ($allProjects as $pr) {
    $k = (string)($pr['track'] ?? 'web');
    if (!isset($deptStats[$k])) {
        $k = 'web';
    }
    $st = (string)($pr['status'] ?? 'ready_to_start');
    $deptStats[$k]['total']++;
    if ($st === 'ready_to_start') $deptStats[$k]['ready']++;
    elseif (in_array($st, ['submitted', 'payment_completed', 'completed'], true)) $deptStats[$k]['completed']++;
    else $deptStats[$k]['active']++;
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
      <i class="bi <?= $activeMeta ? e($activeMeta['icon']) . ' text-' . e($activeMeta['color']) : 'bi-diagram-3-fill text-dark' ?> me-2"></i>
      <?= $activeMeta ? e($activeMeta['label']) : 'Departments Management Portal' ?>
    </h1>
    <p class="small text-secondary mb-0">
      <?= $activeMeta
        ? 'View confirmed client projects assigned from Sales Management, contact clients & update development progress.'
        : 'Projects sent from Sales Management automatically land inside the selected department below for execution.' ?>
    </p>
  </div>
  <div class="d-flex gap-2">
    <?php if ($activeTrack === 'marketing'): ?>
      <a href="marketing_portal.php" class="btn btn-warning btn-sm fw-semibold"><i class="bi bi-megaphone-fill me-1"></i> Campaigns &amp; Ad Leads</a>
    <?php endif; ?>
    <?php if ($activeMeta): ?>
      <a href="developer_portal.php" class="btn btn-outline-dark btn-sm"><i class="bi bi-diagram-3 me-1"></i> All Departments</a>
    <?php endif; ?>
    <a href="sales_portal.php" class="btn btn-outline-success btn-sm"><i class="bi bi-cart-check me-1"></i> Sales Mgmt</a>
    <a href="amc_portal.php" class="btn btn-outline-warning btn-sm"><i class="bi bi-shield-check me-1"></i> AMC Portal</a>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
  </div>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
    <span><?= e($flashMsg) ?></span>
    <?php if ($showSalesSubLink): ?>
      <a href="sales_portal.php#submitted-projects" class="btn btn-success btn-sm py-0">
        Open Submitted Projects in Sales <i class="bi bi-arrow-right"></i>
      </a>
    <?php endif; ?>
  </div>
<?php endif; ?>

<!-- Department Selector Cards -->
<div class="row g-3 mb-4">
  <?php foreach ($tracks as $key => $meta):
    $isSelected = $activeTrack === $key;
    $stCount = $deptStats[$key];
  ?>
    <div class="col-12 col-sm-6 col-lg-4 col-xl">
      <a href="developer_portal.php?track=<?= e($key) ?>" class="text-decoration-none">
        <div class="bg-white border rounded-3 p-3 h-100 <?= $isSelected ? 'border-' . e($meta['color']) . ' border-2 shadow-sm' : '' ?>" style="transition:transform .12s ease,box-shadow .12s ease;" onmouseover="this.style.transform='translateY(-2px)';this.style.boxShadow='0 8px 20px rgba(15,23,42,.08)';" onmouseout="this.style.transform='none';this.style.boxShadow='';">
          <div class="d-flex align-items-center gap-2 mb-2">
            <div class="sbl-icon-box bg-<?= e($meta['color']) ?>-subtle text-<?= e($meta['color']) ?>" style="width:36px;height:36px;font-size:1rem;">
              <i class="bi <?= e($meta['icon']) ?>"></i>
            </div>
            <div class="fw-bold text-dark small lh-sm"><?= e($meta['label']) ?></div>
          </div>
          <div class="row g-1 text-center">
            <div class="col-4">
              <div class="bg-warning-subtle rounded-2 py-1">
                <div class="fw-bold text-dark small"><?= $stCount['ready'] ?></div>
                <div class="text-secondary" style="font-size:0.62rem;">New</div>
              </div>
            </div>
            <div class="col-4">
              <div class="bg-primary-subtle rounded-2 py-1">
                <div class="fw-bold text-primary small"><?= $stCount['active'] ?></div>
                <div class="text-secondary" style="font-size:0.62rem;">Working</div>
              </div>
            </div>
            <div class="col-4">
              <div class="bg-success-subtle rounded-2 py-1">
                <div class="fw-bold text-success small"><?= $stCount['completed'] ?></div>
                <div class="text-secondary" style="font-size:0.62rem;">Done</div>
              </div>
            </div>
          </div>
          <?php if ($key === 'marketing'): ?>
            <div class="mt-2 pt-2 border-top text-center">
              <span class="small fw-semibold text-warning-emphasis"><i class="bi bi-megaphone-fill me-1"></i>Includes Campaigns &amp; GST Ads</span>
            </div>
          <?php endif; ?>
        </div>
      </a>
    </div>
  <?php endforeach; ?>
</div>

<!-- Projects Work Queue -->
<div class="sbl-panel">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-bold mb-0">
      <?= $activeMeta ? e($activeMeta['label']) . ' — Assigned Projects Queue' : 'All Departments — Active Projects Queue' ?>
    </h2>
    <span class="badge bg-light text-dark border"><?= count($projects) ?> projects</span>
  </div>
  <?php if (empty($projects)): ?>
    <div class="text-center py-4 text-secondary small">
      <i class="bi bi-folder2-open fs-3 d-block mb-1 opacity-50"></i>
      No projects assigned to <?= $activeMeta ? '<strong>' . e($activeMeta['label']) . '</strong>' : 'any department' ?> yet. Send a confirmed client from <a href="sales_portal.php">Sales Management</a>.
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light">
          <tr>
            <th>#</th>
            <th>Project &amp; Client</th>
            <th>Department</th>
            <th>Requirements</th>
            <th>Stage</th>
            <th class="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($projects as $pr):
            $pid = (int)($pr['id'] ?? 0);
            $tMeta = sbl_track_meta($pr['track'] ?? 'web');
            $st = (string)($pr['status'] ?? 'ready_to_start');
            [$stLabel, $stCls] = $statusMap[$st] ?? [ucwords(str_replace('_', ' ', $st)), 'bg-secondary-subtle text-secondary'];
            $phoneDigits = preg_replace('/[^0-9+]/', '', (string)($pr['client_phone'] ?? ''));
            $waDigits = preg_replace('/[^0-9]/', '', (string)($pr['client_phone'] ?? ''));
            if (strlen($waDigits) === 10) $waDigits = '91' . $waDigits;
            $reqPayload = json_encode([
                'title'        => $pr['title'] ?? '',
                'client_name'  => $pr['client_name'] ?? '—',
                'client_phone' => $pr['client_phone'] ?? '—',
                'department'   => $tMeta['label'],
                'requirements' => $pr['requirements'] ?? 'No extra notes provided.',
            ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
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
              <td style="max-width:210px;" class="text-secondary text-truncate"><?= e($pr['requirements'] ?? '—') ?></td>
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
                  <a href="sales_portal.php#submitted-projects" class="btn btn-outline-success btn-sm py-0 px-2">
                    In Sales <i class="bi bi-arrow-right"></i>
                  </a>
                <?php else: ?>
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

<?php require __DIR__ . '/includes/footer.php'; ?>
