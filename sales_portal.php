<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
sbl_require_ceo();

$pageTitle = 'Sales Management (Confirmed Sales) — ' . APP_NAME;
$activePage = 'sales';
$flashMsg = '';
$flashType = 'success';
$lastRoutedTrack = '';

$_SESSION['sbl_mkt_leads'] = $_SESSION['sbl_mkt_leads'] ?? [];
$_SESSION['sbl_projects'] = $_SESSION['sbl_projects'] ?? [];

$tracks = sbl_all_tracks();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if ($action === 'send_to_dev') {
            $leadId      = (int)($_POST['lead_id'] ?? 0);
            $title       = trim((string)($_POST['project_title'] ?? ''));
            $trackKey    = trim((string)($_POST['track'] ?? 'web'));
            if (!isset($tracks[$trackKey])) {
                $trackKey = 'web';
            }
            $clientName  = trim((string)($_POST['client_name'] ?? ''));
            $clientPhone = trim((string)($_POST['client_phone'] ?? ''));
            $dealAmount  = max(0.0, (float)($_POST['deal_amount'] ?? 0));
            $requirements = trim((string)($_POST['requirements'] ?? ''));

            if ($leadId <= 0 || $title === '') {
                $flashMsg = 'Project title and valid confirmed sale are required.';
                $flashType = 'danger';
            } else {
                $projId = 0;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare(
                            'INSERT INTO projects (lead_id, title, client_name, client_phone, track, deal_amount, requirements, status, created_at)
                             VALUES (:lid, :t, :cn, :cp, :tr, :da, :req, :st, NOW())'
                        );
                        $stmt->execute([
                            ':lid' => $leadId,
                            ':t'   => $title,
                            ':cn'  => $clientName !== '' ? $clientName : null,
                            ':cp'  => $clientPhone !== '' ? $clientPhone : null,
                            ':tr'  => $trackKey,
                            ':da'  => $dealAmount,
                            ':req' => $requirements !== '' ? $requirements : null,
                            ':st'  => 'ready_to_start',
                        ]);
                        $projId = (int)$pdo->lastInsertId();
                        if ($projId > 0) {
                            $pdo->prepare(
                                "UPDATE leads SET status = 'won', project_track = :tr, assigned_project_id = :pid WHERE id = :lid"
                            )->execute([
                                ':tr'  => $trackKey,
                                ':pid' => $projId,
                                ':lid' => $leadId,
                            ]);
                        }
                    } catch (Throwable $e) {
                        error_log('[SBL Sales Dispatch] ' . $e->getMessage());
                    }
                }
                if ($projId === 0) {
                    $projId = count($_SESSION['sbl_projects']) + 1;
                    array_unshift($_SESSION['sbl_projects'], [
                        'id'           => $projId,
                        'lead_id'      => $leadId,
                        'title'        => $title,
                        'client_name'  => $clientName,
                        'client_phone' => $clientPhone,
                        'track'        => $trackKey,
                        'deal_amount'  => $dealAmount,
                        'requirements' => $requirements,
                        'status'       => 'ready_to_start',
                        'created_at'   => date('Y-m-d H:i:s'),
                    ]);
                    foreach ($_SESSION['sbl_mkt_leads'] as &$item) {
                        if ((int)($item['id'] ?? 0) === $leadId) {
                            $item['status']              = 'won';
                            $item['project_track']       = $trackKey;
                            $item['assigned_project_id'] = $projId;
                            break;
                        }
                    }
                    unset($item);
                }
                $lastRoutedTrack = $trackKey;
                $flashMsg = "Project '{$title}' sent to {$tracks[$trackKey]['label']} department!";
            }
        }
    }
}

// Fetch ONLY Confirmed Sales (converted from Leads Management)
$confirmedSales = sbl_query_all(
    "SELECT * FROM leads WHERE status IN ('confirmed', 'won') ORDER BY id DESC LIMIT 150"
);
if (empty($confirmedSales)) {
    $confirmedSales = array_values(array_filter(
        $_SESSION['sbl_mkt_leads'],
        static fn(array $r): bool => in_array((string)($r['status'] ?? ''), ['confirmed', 'won'], true)
    ));
}

$totalDeal = 0.0;
$totalAdv  = 0.0;
$totalBal  = 0.0;
$pendingDispatch = 0;
$dispatchedCount = 0;

foreach ($confirmedSales as $s) {
    $deal = (float)($s['deal_amount'] ?? $s['budget'] ?? 0);
    $adv  = (float)($s['advance_paid'] ?? 0);
    $bal  = isset($s['balance_due']) ? (float)$s['balance_due'] : max(0.0, $deal - $adv);
    $totalDeal += $deal;
    $totalAdv  += $adv;
    $totalBal  += $bal;
    if (!empty($s['assigned_project_id']) || ($s['status'] ?? '') === 'won') {
        $dispatchedCount++;
    } else {
        $pendingDispatch++;
    }
}

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-cart-check-fill text-success me-2"></i>Sales Management (Confirmed Clients)</h1>
    <p class="small text-secondary mb-0">
      Step 3: Confirmed clients from Lead Management appear here. Click <strong>Send to Department</strong> to assign directly to Website Development, App Development, Software Development, AI Agent Automation, or Digital Marketing Executive.
    </p>
  </div>
  <div class="d-flex gap-2">
    <a href="telecaller_portal.php" class="btn btn-outline-primary btn-sm"><i class="bi bi-telephone me-1"></i> Leads Mgmt</a>
    <a href="developer_portal.php" class="btn btn-dark btn-sm"><i class="bi bi-diagram-3-fill me-1"></i> Departments Portal</a>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
  </div>
</div>

<!-- Pipeline Flow Strip -->
<div class="bg-white border rounded-3 p-2 mb-4 d-flex flex-wrap justify-content-center align-items-center gap-2 small">
  <a href="marketing_portal.php" class="text-decoration-none badge bg-warning-subtle text-dark px-2 py-1">1. Own Campaigns</a>
  <i class="bi bi-arrow-right text-secondary"></i>
  <a href="telecaller_portal.php" class="text-decoration-none badge bg-primary-subtle text-primary px-2 py-1">2. Leads Management</a>
  <i class="bi bi-arrow-right text-secondary"></i>
  <span class="badge bg-success px-2 py-1">3. Confirmed Sales (<?= count($confirmedSales) ?>)</span>
  <i class="bi bi-arrow-right text-secondary"></i>
  <a href="developer_portal.php" class="text-decoration-none badge bg-dark-subtle text-dark px-2 py-1">4. Track Developers (<?= $dispatchedCount ?> Sent)</a>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
    <span><?= e($flashMsg) ?></span>
    <?php if ($lastRoutedTrack !== ''): ?>
      <a href="developer_portal.php?track=<?= e($lastRoutedTrack) ?>" class="btn btn-sm btn-dark py-0">
        Open <?= e($tracks[$lastRoutedTrack]['label']) ?> <i class="bi bi-arrow-right"></i>
      </a>
    <?php endif; ?>
  </div>
<?php endif; ?>

<!-- KPI Strip -->
<div class="row g-3 mb-4">
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card border-success">
      <div class="small text-secondary">Confirmed Sales</div>
      <div class="h4 fw-bold text-success mb-0"><?= count($confirmedSales) ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card border-warning">
      <div class="small text-secondary">Pending to Dev</div>
      <div class="h4 fw-bold text-warning mb-0"><?= $pendingDispatch ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Sent to Developers</div>
      <div class="h4 fw-bold text-primary mb-0"><?= $dispatchedCount ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Total Deal Value</div>
      <div class="h5 fw-bold mb-0">₹<?= number_format($totalDeal) ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Advance Received</div>
      <div class="h5 fw-bold text-success mb-0">₹<?= number_format($totalAdv) ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Balance Due</div>
      <div class="h5 fw-bold text-danger mb-0">₹<?= number_format($totalBal) ?></div>
    </div>
  </div>
</div>

<!-- Confirmed Sales Table -->
<div class="sbl-panel">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-check2-circle text-success me-2"></i>Confirmed Clients &amp; Send to Department</h2>
    <span class="badge bg-light text-dark border"><?= count($confirmedSales) ?> deals</span>
  </div>
  <?php if (empty($confirmedSales)): ?>
    <div class="text-center py-4 text-secondary small">
      <i class="bi bi-cart-x fs-3 d-block mb-1 opacity-50"></i>
      No confirmed sales yet. Convert an enquiry to <strong>Confirmed Sale</strong> inside <a href="telecaller_portal.php">Leads Management</a> to see it here.
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light">
          <tr>
            <th>#</th>
            <th>Customer &amp; Phone</th>
            <th>Product / Department</th>
            <th>Deal / Advance / Balance</th>
            <th>Notes</th>
            <th>Department Status</th>
            <th class="text-end">Send to Department</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($confirmedSales as $idx => $s):
            $lid = (int)($s['id'] ?? ($idx + 1));
            $trackKey = $s['project_track'] ?? sbl_track_from_service($s['service_type'] ?? '');
            $tMeta = sbl_track_meta($trackKey);
            $deal = (float)($s['deal_amount'] ?? $s['budget'] ?? 0);
            $adv  = (float)($s['advance_paid'] ?? 0);
            $bal  = isset($s['balance_due']) ? (float)$s['balance_due'] : max(0.0, $deal - $adv);
            $isSent = !empty($s['assigned_project_id']) || ($s['status'] ?? '') === 'won';
            $payload = json_encode([
                'lead_id'      => $lid,
                'title'        => ($s['name'] ?? 'Client') . ' — ' . $tMeta['short'],
                'client_name'  => $s['name'] ?? '',
                'client_phone' => $s['phone'] ?? '',
                'track'        => $trackKey,
                'deal_amount'  => $deal,
                'requirements' => $s['notes'] ?? '',
            ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
          ?>
            <tr>
              <td class="text-secondary"><?= $lid ?></td>
              <td>
                <div class="fw-semibold"><?= e($s['name'] ?? '—') ?></div>
                <div class="text-secondary" style="font-size:0.74rem;"><?= e($s['phone'] ?? '—') ?></div>
              </td>
              <td>
                <span class="badge bg-<?= e($tMeta['color']) ?>-subtle text-<?= e($tMeta['color']) ?>">
                  <i class="bi <?= e($tMeta['icon']) ?> me-1"></i><?= e($tMeta['label']) ?>
                </span>
              </td>
              <td>
                <div class="fw-bold">₹<?= number_format($deal, 2) ?></div>
                <div class="text-secondary" style="font-size:0.7rem;">
                  <span class="text-success">Adv: ₹<?= number_format($adv) ?></span> ·
                  <span class="text-danger">Bal: ₹<?= number_format($bal) ?></span>
                </div>
              </td>
              <td style="max-width:190px;" class="text-secondary text-truncate"><?= e($s['notes'] ?? '—') ?></td>
              <td>
                <?php if ($isSent): ?>
                  <span class="badge bg-primary-subtle text-primary">Sent to <?= e($tMeta['label']) ?></span>
                <?php else: ?>
                  <span class="badge bg-warning-subtle text-dark">Pending Assignment</span>
                <?php endif; ?>
              </td>
              <td class="text-end text-nowrap">
                <?php if ($isSent): ?>
                  <a href="developer_portal.php?track=<?= e($trackKey) ?>" class="btn btn-outline-dark btn-sm py-0 px-2">
                    Open <?= e($tMeta['short']) ?> <i class="bi bi-arrow-right"></i>
                  </a>
                <?php else: ?>
                  <button type="button" class="btn btn-dark btn-sm py-0 px-2" data-sale="<?= e($payload) ?>" onclick="openDispatchModal(this)">
                    <i class="bi bi-send-fill me-1"></i> Send to Department
                  </button>
                <?php endif; ?>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<!-- Send to Developer Modal -->
<div class="modal fade" id="dispatchModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog">
    <form method="post" action="sales_portal.php" class="modal-content">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="send_to_dev">
      <input type="hidden" name="lead_id" id="dLeadId">
      <input type="hidden" name="client_name" id="dClientName">
      <input type="hidden" name="client_phone" id="dClientPhone">
      <input type="hidden" name="deal_amount" id="dDealAmount">
      <div class="modal-header">
        <h5 class="modal-title fw-bold">Send to Department</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body row g-2 small">
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Project Title *</label>
          <input type="text" name="project_title" id="dTitle" class="form-control form-control-sm" required>
        </div>
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Select Department *</label>
          <select name="track" id="dTrack" class="form-select form-select-sm">
            <?php foreach ($tracks as $t): ?>
              <option value="<?= e($t['key']) ?>"><?= e($t['label']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Client Requirements / Scope</label>
          <textarea name="requirements" id="dReq" class="form-control form-control-sm" rows="3" placeholder="Exact features, pages, timeline, notes..."></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
        <button type="submit" class="btn btn-dark btn-sm fw-semibold">
          <i class="bi bi-send-fill me-1"></i> Send to Department
        </button>
      </div>
    </form>
  </div>
</div>

<script>
  window.openDispatchModal = function (btn) {
    const d = JSON.parse(btn.getAttribute('data-sale') || '{}');
    document.getElementById('dLeadId').value = d.lead_id || 0;
    document.getElementById('dClientName').value = d.client_name || '';
    document.getElementById('dClientPhone').value = d.client_phone || '';
    document.getElementById('dDealAmount').value = d.deal_amount || 0;
    document.getElementById('dTitle').value = d.title || '';
    document.getElementById('dTrack').value = d.track || 'web';
    document.getElementById('dReq').value = d.requirements || '';
    new bootstrap.Modal(document.getElementById('dispatchModal')).show();
  };
</script>

<?php require __DIR__ . '/includes/footer.php'; ?>
