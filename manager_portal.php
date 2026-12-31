<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
sbl_require_ceo();

$pageTitle = 'Manager Dashboard (Completed Project Payments) — ' . APP_NAME;
$activePage = 'manager';
$flashMsg = '';
$flashType = 'success';

$_SESSION['sbl_projects'] = $_SESSION['sbl_projects'] ?? [];
$_SESSION['sbl_payments'] = $_SESSION['sbl_payments'] ?? [];

if ($_SERVER['REQUEST_METHOD'] === 'POST' && sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
    if (($_POST['action'] ?? '') === 'move_amc') {
        $clientName  = trim((string)($_POST['client_name'] ?? ''));
        $serviceType = trim((string)($_POST['service_type'] ?? 'Website Development'));
        $amcEnd      = date('Y-m-d', strtotime('+1 year'));
        $pdo = sbl_db();
        if ($clientName !== '' && $pdo) {
            try {
                $pdo->prepare(
                    'INSERT INTO existing_clients (client_name, service_type, amc_end_date, status, created_at)
                     VALUES (:cn, :st, :ed, :s, NOW())'
                )->execute([':cn' => $clientName, ':st' => $serviceType, ':ed' => $amcEnd, ':s' => 'active']);
            } catch (Throwable $e) {
                error_log('[SBL Manager AMC] ' . $e->getMessage());
            }
        }
        $flashMsg = "Client '{$clientName}' moved to Existing Clients & AMC (till {$amcEnd}).";
    }
}

// Completed-payment projects sent from Sales Management
$paidProjects = sbl_query_all(
    "SELECT * FROM projects WHERE status = 'payment_completed' ORDER BY paid_at DESC, id DESC LIMIT 150"
);
if (empty($paidProjects)) {
    $paidProjects = array_values(array_filter(
        $_SESSION['sbl_projects'],
        static fn(array $p): bool => ($p['status'] ?? '') === 'payment_completed'
    ));
}

// Also fetch submitted-but-unpaid projects for full visibility
$awaitingProjects = sbl_query_all(
    "SELECT * FROM projects WHERE status = 'submitted' ORDER BY submitted_at DESC, id DESC LIMIT 50"
);
if (empty($awaitingProjects)) {
    $awaitingProjects = array_values(array_filter(
        $_SESSION['sbl_projects'],
        static fn(array $p): bool => ($p['status'] ?? '') === 'submitted'
    ));
}

$totalDeal = 0.0;
$totalCollected = 0.0;
$totalPending = 0.0;

foreach ($paidProjects as $p) {
    $deal = (float)($p['deal_amount'] ?? 0);
    $col  = (float)($p['collected_amount'] ?? $deal);
    $totalDeal += $deal;
    $totalCollected += $col;
    $totalPending += max(0.0, $deal - $col);
}

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-cash-coin text-success me-2"></i>Manager Dashboard — Completed Project Payments</h1>
    <p class="small text-secondary mb-0">
      See exactly how much money has been completed/collected for every delivered project sent from Sales Management.
    </p>
  </div>
  <div class="d-flex flex-wrap gap-2">
    <a href="recruiter_portal.php" class="btn btn-dark btn-sm"><i class="bi bi-person-check-fill me-1"></i> Job Recruiter Portal</a>
    <a href="sales_portal.php#submitted-projects" class="btn btn-outline-success btn-sm"><i class="bi bi-cart-check me-1"></i> Sales Mgmt</a>
    <a href="developer_portal.php" class="btn btn-outline-dark btn-sm"><i class="bi bi-diagram-3 me-1"></i> Departments</a>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
  </div>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<!-- KPI Strip -->
<div class="row g-3 mb-4">
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card border-success">
      <div class="small text-secondary">Completed Payments</div>
      <div class="h4 fw-bold text-success mb-0"><?= count($paidProjects) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Projects closed &amp; sent by Sales</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card border-success">
      <div class="small text-secondary">Total Money Collected</div>
      <div class="h4 fw-bold text-success mb-0">₹<?= number_format($totalCollected, 2) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Synced with CEO Revenue</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Total Deal Value</div>
      <div class="h4 fw-bold text-primary mb-0">₹<?= number_format($totalDeal, 2) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Across closed projects</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card border-warning">
      <div class="small text-secondary">Awaiting Collection</div>
      <div class="h4 fw-bold text-warning mb-0"><?= count($awaitingProjects) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Submitted by developers</div>
    </div>
  </div>
</div>

<!-- Hiring & HR Section (Job Recruiter Portal moved under Manager Dashboard) -->
<div class="bg-white border rounded-4 p-3 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3 shadow-sm" style="border-left:5px solid #0f172a !important;">
  <div class="d-flex align-items-center gap-3">
    <div class="sbl-icon-box bg-dark-subtle text-dark" style="width:44px;height:44px;font-size:1.25rem;border-radius:12px;">
      <i class="bi bi-person-check-fill"></i>
    </div>
    <div>
      <div class="fw-bold text-dark small">Job Recruiter Portal</div>
      <div class="text-secondary" style="font-size:0.76rem;">Hiring, job postings, candidate screening, interviews &amp; staff onboarding.</div>
    </div>
  </div>
  <a href="recruiter_portal.php" class="btn btn-dark btn-sm fw-semibold px-3">
    Open Recruiter Portal <i class="bi bi-arrow-right ms-1"></i>
  </a>
</div>

<!-- Completed Project Payments Table -->
<div class="sbl-panel mb-4">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-check-circle-fill text-success me-2"></i>Completed Payments Sent by Sales</h2>
    <span class="badge bg-success-subtle text-success"><?= count($paidProjects) ?> closed</span>
  </div>
  <?php if (empty($paidProjects)): ?>
    <div class="text-center py-4 text-secondary small">
      <i class="bi bi-wallet2 fs-3 d-block mb-1 opacity-50"></i>
      No completed project payments yet. When Sales collects money on a submitted project and clicks <strong>Send Completed Payment to Manager</strong>, it appears right here!
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light">
          <tr>
            <th>#</th>
            <th>Project &amp; Client</th>
            <th>Department</th>
            <th>Deal Value</th>
            <th>Money Collected</th>
            <th>Balance</th>
            <th>Method / Ref</th>
            <th>Status</th>
            <th class="text-end">AMC</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($paidProjects as $p):
            $tMeta = sbl_track_meta($p['track'] ?? 'web');
            $deal = (float)($p['deal_amount'] ?? 0);
            $col  = (float)($p['collected_amount'] ?? $deal);
            $bal  = max(0.0, $deal - $col);
          ?>
            <tr>
              <td class="text-secondary"><?= (int)($p['id'] ?? 0) ?></td>
              <td>
                <div class="fw-semibold"><?= e($p['title'] ?? '—') ?></div>
                <div class="text-secondary" style="font-size:0.72rem;">
                  <?= e($p['client_name'] ?? '') ?>
                  <?php if (!empty($p['client_phone'])): ?> · <?= e($p['client_phone']) ?><?php endif; ?>
                </div>
              </td>
              <td>
                <span class="badge bg-<?= e($tMeta['color']) ?>-subtle text-<?= e($tMeta['color']) ?>"><?= e($tMeta['label']) ?></span>
              </td>
              <td>₹<?= number_format($deal, 2) ?></td>
              <td class="fw-bold text-success">₹<?= number_format($col, 2) ?></td>
              <td class="<?= $bal > 0 ? 'text-danger fw-semibold' : 'text-secondary' ?>">₹<?= number_format($bal, 2) ?></td>
              <td>
                <span class="badge bg-light text-dark border"><?= e(strtoupper((string)($p['payment_method'] ?? 'UPI'))) ?></span>
                <?php if (!empty($p['payment_note'])): ?>
                  <div class="text-secondary" style="font-size:0.68rem;"><?= e($p['payment_note']) ?></div>
                <?php endif; ?>
              </td>
              <td>
                <span class="badge bg-success text-white">Payment Completed</span>
                <?php if (!empty($p['paid_at'])): ?>
                  <div class="text-secondary" style="font-size:0.66rem;"><?= e(date('d M Y, h:i A', strtotime((string)$p['paid_at']))) ?></div>
                <?php endif; ?>
              </td>
              <td class="text-end">
                <form method="post" action="manager_portal.php" class="d-inline">
                  <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                  <input type="hidden" name="action" value="move_amc">
                  <input type="hidden" name="client_name" value="<?= e($p['client_name'] ?? $p['title'] ?? 'Client') ?>">
                  <input type="hidden" name="service_type" value="<?= e($tMeta['service']) ?>">
                  <button type="submit" class="btn btn-outline-success btn-sm py-0 px-2">
                    <i class="bi bi-shield-plus"></i> AMC
                  </button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<!-- Submitted Projects Awaiting Payment Collection -->
<?php if (!empty($awaitingProjects)): ?>
  <div class="sbl-panel">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-hourglass-split text-warning me-2"></i>Submitted Projects — Awaiting Sales Money Collection</h2>
      <a href="sales_portal.php#submitted-projects" class="btn btn-outline-success btn-sm py-0">Go to Sales Collection</a>
    </div>
    <div class="table-responsive">
      <table class="table table-sm small mb-0">
        <thead class="table-light"><tr><th>Project</th><th>Client</th><th>Department</th><th>Deal Value</th><th>Status</th></tr></thead>
        <tbody>
          <?php foreach ($awaitingProjects as $ap):
            $tMeta = sbl_track_meta($ap['track'] ?? 'web');
          ?>
            <tr>
              <td class="fw-semibold"><?= e($ap['title'] ?? '—') ?></td>
              <td><?= e($ap['client_name'] ?? '—') ?></td>
              <td><?= e($tMeta['label']) ?></td>
              <td>₹<?= number_format((float)($ap['deal_amount'] ?? 0), 2) ?></td>
              <td><span class="badge bg-warning-subtle text-dark">Pending Collection</span></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>
<?php endif; ?>

<?php require __DIR__ . '/includes/footer.php'; ?>
