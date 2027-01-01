<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
require_once __DIR__ . '/app/Services/WebsiteLeadStore.php';
sbl_require_portal('sales', null, 'Sales Management Portal');

$pageTitle = 'Sales Management Portal — ' . APP_NAME;
$activePage = 'sales';
$flashMsg = '';
$flashType = 'success';
$lastRoutedTrack = '';
$showManagerLink = false;
$customerWaUrl = '';
$customerWaLabel = '';
$lastAmcTrack = '';

$_SESSION['sbl_mkt_leads'] = $_SESSION['sbl_mkt_leads'] ?? [];
$_SESSION['sbl_projects'] = $_SESSION['sbl_projects'] ?? [];
$_SESSION['sbl_payments'] = $_SESSION['sbl_payments'] ?? [];
$_SESSION['sbl_amc_clients'] = $_SESSION['sbl_amc_clients'] ?? [];

$tracks = sbl_all_tracks();

$boxes = [
    'confirmed'   => ['1. Confirmed Leads → Dept', 'Assign confirmed clients to IT departments', 'bi-send-fill', 'dark'],
    'in_progress' => ['2. Track Departments', 'Monitor projects currently in development', 'bi-kanban-fill', 'primary'],
    'submitted'   => ['3. Completed by Depts', 'Projects finished & submitted by departments', 'bi-box-arrow-in-down', 'info'],
    'collection'  => ['4. Send & Collect Money', 'Send delivery to customer & collect payment', 'bi-cash-stack', 'warning'],
    'completed'   => ['5. Completed Projects', 'Paid & closed projects ready for AMC', 'bi-check2-circle', 'success'],
    'amc'         => ['6. AMC Contracts', 'Create & track client AMC renewals', 'bi-shield-check', 'success'],
];

$activeBox = trim((string)($_GET['box'] ?? 'all'));
if ($activeBox !== 'all' && !isset($boxes[$activeBox])) {
    $activeBox = 'all';
}
$filterTrack = trim((string)($_GET['track'] ?? ''));
if ($filterTrack !== '' && !isset($tracks[$filterTrack])) {
    $filterTrack = '';
}

function sbl_sales_wa_url(string $phone, string $message): string
{
    $digits = preg_replace('/[^0-9]/', '', $phone) ?? '';
    if (strlen($digits) === 10) {
        $digits = '91' . $digits;
    }
    if ($digits === '') {
        return '';
    }
    return 'https://wa.me/' . $digits . '?text=' . rawurlencode($message);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if ($action === 'send_to_dev') {
            $leadId       = (int)($_POST['lead_id'] ?? 0);
            $title        = trim((string)($_POST['project_title'] ?? ''));
            $trackKey     = isset($tracks[$_POST['track'] ?? '']) ? (string)$_POST['track'] : 'web';
            $clientName   = trim((string)($_POST['client_name'] ?? ''));
            $clientPhone  = trim((string)($_POST['client_phone'] ?? ''));
            $dealAmount   = max(0.0, (float)($_POST['deal_amount'] ?? 0));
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
                            $pdo->prepare("UPDATE leads SET status = 'won', project_track = :tr, assigned_project_id = :pid WHERE id = :lid")
                                ->execute([':tr' => $trackKey, ':pid' => $projId, ':lid' => $leadId]);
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
                    $fileFields = [
                        'status'              => 'won',
                        'project_track'       => $trackKey,
                        'assigned_project_id' => $projId,
                    ];
                    if (!\App\Services\WebsiteLeadStore::updateFileLead($leadId, $fileFields)) {
                        foreach ($_SESSION['sbl_mkt_leads'] as &$item) {
                            if ((int)($item['id'] ?? 0) === $leadId) {
                                foreach ($fileFields as $fk => $fv) $item[$fk] = $fv;
                                break;
                            }
                        }
                        unset($item);
                    }
                }
                $lastRoutedTrack = $trackKey;
                $flashMsg = "Project '{$title}' sent to {$tracks[$trackKey]['label']} department!";
            }
        } elseif ($action === 'send_to_customer') {
            $projId      = (int)($_POST['project_id'] ?? 0);
            $projTitle   = trim((string)($_POST['project_title'] ?? 'Your Project'));
            $clientName  = trim((string)($_POST['client_name'] ?? 'Customer'));
            $clientPhone = trim((string)($_POST['client_phone'] ?? ''));
            $dealAmt     = max(0.0, (float)($_POST['deal_amount'] ?? 0));
            $sentAt      = date('Y-m-d H:i:s');

            if ($projId > 0) {
                $updated = false;
                if ($pdo) {
                    try {
                        $pdo->prepare('UPDATE projects SET customer_sent_at = :sa WHERE id = :id')
                            ->execute([':sa' => $sentAt, ':id' => $projId]);
                        $updated = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Sales Customer Sent] ' . $e->getMessage());
                    }
                }
                if (!$updated) {
                    foreach ($_SESSION['sbl_projects'] as &$p) {
                        if ((int)($p['id'] ?? 0) === $projId) {
                            $p['customer_sent_at'] = $sentAt;
                            $updated = true;
                            break;
                        }
                    }
                    unset($p);
                }
                $msg = "Hi {$clientName}, your project \"{$projTitle}\" is completed by our team and ready for final delivery!" . ($dealAmt > 0 ? " Pending amount: ₹" . number_format($dealAmt, 2) . "." : '') . " Please review and confirm.";
                $customerWaUrl = sbl_sales_wa_url($clientPhone, $msg);
                $customerWaLabel = 'Open WhatsApp to Send to Customer';
                $flashMsg = "Project '{$projTitle}' marked as Sent to Customer. Now ready in Box 4 for money collection!";
            }
        } elseif ($action === 'collect_and_send_manager') {
            $projId     = (int)($_POST['project_id'] ?? 0);
            $projTitle  = trim((string)($_POST['project_title'] ?? 'Project'));
            $clientName = trim((string)($_POST['client_name'] ?? 'Client'));
            $collected  = max(0.0, (float)($_POST['collected_amount'] ?? 0));
            $payMethod  = trim((string)($_POST['payment_method'] ?? 'upi'));
            $payNote    = trim((string)($_POST['payment_note'] ?? ''));
            $paidAt     = date('Y-m-d H:i:s');

            if ($projId <= 0 || $collected <= 0) {
                $flashMsg = 'Please enter a valid collected amount greater than ₹0.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            "UPDATE projects
                             SET status = 'payment_completed', collected_amount = :ca,
                                 payment_method = :pm, payment_note = :pn, paid_at = :pa
                             WHERE id = :id"
                        )->execute([
                            ':ca' => $collected,
                            ':pm' => $payMethod,
                            ':pn' => $payNote !== '' ? $payNote : null,
                            ':pa' => $paidAt,
                            ':id' => $projId,
                        ]);
                        $pdo->prepare(
                            "INSERT INTO payments (project_id, client_name, project_title, amount, method, note, status, created_at)
                             VALUES (:pid, :cn, :pt, :amt, :m, :n, 'paid', NOW())"
                        )->execute([
                            ':pid' => $projId,
                            ':cn'  => $clientName,
                            ':pt'  => $projTitle,
                            ':amt' => $collected,
                            ':m'   => $payMethod,
                            ':n'   => $payNote !== '' ? $payNote : null,
                        ]);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Collect Payment] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    foreach ($_SESSION['sbl_projects'] as &$p) {
                        if ((int)($p['id'] ?? 0) === $projId) {
                            $p['status']           = 'payment_completed';
                            $p['collected_amount'] = $collected;
                            $p['payment_method']   = $payMethod;
                            $p['payment_note']     = $payNote;
                            $p['paid_at']          = $paidAt;
                            break;
                        }
                    }
                    unset($p);
                    array_unshift($_SESSION['sbl_payments'], [
                        'project_id'    => $projId,
                        'client_name'   => $clientName,
                        'project_title' => $projTitle,
                        'amount'        => $collected,
                        'method'        => $payMethod,
                        'note'          => $payNote,
                        'status'        => 'paid',
                        'created_at'    => $paidAt,
                    ]);
                }
                $showManagerLink = true;
                $flashMsg = "Payment ₹" . number_format($collected, 2) . " collected! '{$projTitle}' moved to Completed Projects & synced to Manager Dashboard.";
            }
        } elseif ($action === 'create_amc_contract') {
            $clientName  = trim((string)($_POST['client_name'] ?? ''));
            $clientPhone = trim((string)($_POST['phone'] ?? ''));
            $trackKey    = isset($tracks[$_POST['track'] ?? '']) ? (string)$_POST['track'] : 'web';
            $serviceType = $tracks[$trackKey]['service'];
            $amcFee      = max(0.0, (float)($_POST['amc_fee'] ?? 0));
            $amcEnd      = trim((string)($_POST['amc_end_date'] ?? ''));
            if ($amcEnd === '' || strtotime($amcEnd) === false) {
                $amcEnd = date('Y-m-d', strtotime('+1 year'));
            }
            $notes = trim((string)($_POST['notes'] ?? ''));

            if ($clientName === '') {
                $flashMsg = 'Client name is required to create an AMC contract.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            "INSERT INTO existing_clients (client_name, service_type, track, phone, amc_end_date, amc_fee, status, notes, created_at)
                             VALUES (:cn, :st, :tr, :ph, :ed, :fee, 'active', :nt, NOW())"
                        )->execute([
                            ':cn'  => $clientName,
                            ':st'  => $serviceType,
                            ':tr'  => $trackKey,
                            ':ph'  => $clientPhone !== '' ? $clientPhone : null,
                            ':ed'  => $amcEnd,
                            ':fee' => $amcFee,
                            ':nt'  => $notes !== '' ? $notes : null,
                        ]);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Sales AMC] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    $newId = count($_SESSION['sbl_amc_clients']) + 1;
                    array_unshift($_SESSION['sbl_amc_clients'], [
                        'id'           => $newId,
                        'client_name'  => $clientName,
                        'service_type' => $serviceType,
                        'track'        => $trackKey,
                        'phone'        => $clientPhone,
                        'amc_end_date' => $amcEnd,
                        'amc_fee'      => $amcFee,
                        'status'       => 'active',
                        'notes'        => $notes,
                        'created_at'   => date('Y-m-d H:i:s'),
                    ]);
                }
                $lastAmcTrack = $trackKey;
                $flashMsg = "AMC Contract created for '{$clientName}' under {$tracks[$trackKey]['label']} (valid until {$amcEnd}).";
            }
        }
    }
}

// Fetch datasets (MySQL with safe session fallback)
$allProjects = sbl_query_all('SELECT * FROM projects ORDER BY id DESC LIMIT 300');
if (empty($allProjects)) {
    $allProjects = $_SESSION['sbl_projects'];
}

$confirmedSales = \App\Services\WebsiteLeadStore::mergedLeads(sbl_db(), $_SESSION['sbl_mkt_leads'], 'confirmed_won');

$amcContracts = sbl_query_all('SELECT * FROM existing_clients ORDER BY id DESC LIMIT 200');
if (empty($amcContracts)) {
    $amcContracts = $_SESSION['sbl_amc_clients'];
}

// Split projects cleanly across Sales workflow boxes
$inProgressProjects = [];
$submittedProjects  = [];
$readyCollectProjects = [];
$completedPaidProjects = [];

foreach ($allProjects as $pr) {
    $st = (string)($pr['status'] ?? 'ready_to_start');
    if ($st === 'payment_completed') {
        $completedPaidProjects[] = $pr;
    } elseif ($st === 'submitted') {
        $submittedProjects[] = $pr;
        if (!empty($pr['customer_sent_at'])) {
            $readyCollectProjects[] = $pr;
        }
    } else {
        $inProgressProjects[] = $pr;
    }
}

$totalDeal = 0.0;
$totalAdv = 0.0;
$totalBal = 0.0;
$pendingDispatch = 0;
$dispatchedCount = 0;
foreach ($confirmedSales as $s) {
    $deal = (float)($s['deal_amount'] ?? $s['budget'] ?? 0);
    $adv  = (float)($s['advance_paid'] ?? 0);
    $bal  = isset($s['balance_due']) ? (float)$s['balance_due'] : max(0.0, $deal - $adv);
    $totalDeal += $deal;
    $totalAdv += $adv;
    $totalBal += $bal;
    if (!empty($s['assigned_project_id']) || ($s['status'] ?? '') === 'won') {
        $dispatchedCount++;
    } else {
        $pendingDispatch++;
    }
}

$boxCounts = [
    'confirmed'   => $pendingDispatch,
    'in_progress' => count($inProgressProjects),
    'submitted'   => count($submittedProjects),
    'collection'  => count($submittedProjects),
    'completed'   => count($completedPaidProjects),
    'amc'         => count($amcContracts),
];

$filterFn = static fn(array $pr): bool => $filterTrack === '' || sbl_resolve_project_track($pr) === $filterTrack;
$viewSubmitted  = array_values(array_filter($submittedProjects, $filterFn));
$viewInProgress = array_values(array_filter($inProgressProjects, $filterFn));
$viewCompleted  = array_values(array_filter($completedPaidProjects, $filterFn));

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-cart-check-fill text-success me-2"></i>Sales Management Operations</h1>
    <p class="small text-secondary mb-0">
      Confirmed leads → Assign department → Completed by departments → Send to customer → Collect money → Completed projects → AMC contract.
    </p>
  </div>
  <div class="d-flex flex-wrap gap-2">
    <?php if (sbl_can_access_portal('telecaller')): ?>
      <a href="telecaller_portal.php" class="btn btn-outline-primary btn-sm"><i class="bi bi-telephone me-1"></i> Leads Mgmt</a>
    <?php endif; ?>
    <?php if (sbl_can_access_portal('developer')): ?>
      <a href="developer_portal.php" class="btn btn-outline-dark btn-sm"><i class="bi bi-diagram-3-fill me-1"></i> Departments</a>
    <?php endif; ?>
    <?php if (sbl_can_access_portal('manager')): ?>
      <a href="manager_portal.php" class="btn btn-outline-success btn-sm"><i class="bi bi-cash-coin me-1"></i> Manager</a>
    <?php endif; ?>
    <?php if (sbl_can_access_portal('amc')): ?>
      <a href="amc_portal.php" class="btn btn-outline-warning btn-sm"><i class="bi bi-shield-check me-1"></i> AMC Portal</a>
    <?php endif; ?>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> Home</a>
  </div>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
    <span><?= e($flashMsg) ?></span>
    <div class="d-flex flex-wrap gap-2">
      <?php if ($lastRoutedTrack !== '' && sbl_can_access_portal('developer', $lastRoutedTrack)): ?>
        <a href="developer_portal.php?track=<?= e($lastRoutedTrack) ?>" class="btn btn-sm btn-dark py-0">
          Open <?= e($tracks[$lastRoutedTrack]['short']) ?> Dept <i class="bi bi-arrow-right"></i>
        </a>
      <?php endif; ?>
      <?php if ($customerWaUrl !== ''): ?>
        <a href="<?= e($customerWaUrl) ?>" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-success py-0">
          <i class="bi bi-whatsapp me-1"></i> <?= e($customerWaLabel) ?>
        </a>
      <?php endif; ?>
      <?php if ($showManagerLink && sbl_can_access_portal('manager')): ?>
        <a href="manager_portal.php?tab=payments" class="btn btn-sm btn-success py-0">
          Open Manager Payments <i class="bi bi-arrow-right"></i>
        </a>
      <?php endif; ?>
      <?php if ($lastAmcTrack !== '' && sbl_can_access_portal('amc', $lastAmcTrack)): ?>
        <a href="amc_portal.php?track=<?= e($lastAmcTrack) ?>" class="btn btn-sm btn-success py-0">
          Open <?= e($tracks[$lastAmcTrack]['short']) ?> AMC <i class="bi bi-arrow-right"></i>
        </a>
      <?php endif; ?>
    </div>
  </div>
<?php endif; ?>

<!-- 6 Clickable Sales Operations Option Boxes -->
<div class="d-flex justify-content-between align-items-center mb-2">
  <div class="small fw-bold text-uppercase text-secondary" style="letter-spacing:.04em;">Sales Operations Boxes</div>
  <?php if ($activeBox !== 'all'): ?>
    <a href="sales_portal.php" class="btn btn-outline-dark btn-sm py-0 px-2">Show All Boxes</a>
  <?php endif; ?>
</div>
<div class="row g-3 mb-4">
  <?php foreach ($boxes as $bk => [$bTitle, $bDesc, $bIcon, $bColor]):
    $isActive = $activeBox === $bk;
  ?>
    <div class="col-12 col-sm-6 col-xl-4">
      <a href="sales_portal.php?box=<?= e($bk) ?>" class="text-decoration-none">
        <div class="bg-white border rounded-4 p-3 h-100 d-flex align-items-center justify-content-between gap-3 shadow-sm <?= $isActive ? 'border-' . e($bColor) . ' border-2' : '' ?>" style="border-left:5px solid var(--bs-<?= e($bColor) ?>) !important;">
          <div class="d-flex align-items-center gap-3 min-w-0">
            <div class="sbl-icon-box bg-<?= e($bColor) ?>-subtle text-<?= e($bColor) ?>" style="width:42px;height:42px;font-size:1.15rem;border-radius:11px;">
              <i class="bi <?= e($bIcon) ?>"></i>
            </div>
            <div class="min-w-0">
              <div class="fw-bold text-dark small"><?= e($bTitle) ?></div>
              <div class="text-secondary text-truncate" style="font-size:0.72rem;"><?= e($bDesc) ?></div>
            </div>
          </div>
          <span class="badge bg-<?= e($bColor) ?>-subtle text-<?= e($bColor) ?> rounded-pill fs-6 px-3 py-2"><?= $boxCounts[$bk] ?></span>
        </div>
      </a>
    </div>
  <?php endforeach; ?>
</div>

<!-- Compact KPI Strip -->
<div class="row g-3 mb-4">
  <div class="col-6 col-md-4 col-xl-2"><div class="sbl-kpi-card"><div class="small text-secondary">Confirmed</div><div class="h5 fw-bold text-dark mb-0"><?= count($confirmedSales) ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="sbl-kpi-card"><div class="small text-secondary">Pending to Dept</div><div class="h5 fw-bold text-warning mb-0"><?= $pendingDispatch ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="sbl-kpi-card"><div class="small text-secondary">Sent to Depts</div><div class="h5 fw-bold text-primary mb-0"><?= $dispatchedCount ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="sbl-kpi-card"><div class="small text-secondary">Deal Value</div><div class="h6 fw-bold mb-0 mt-1">₹<?= number_format($totalDeal) ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="sbl-kpi-card"><div class="small text-secondary">Advance</div><div class="h6 fw-bold text-success mb-0 mt-1">₹<?= number_format($totalAdv) ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="sbl-kpi-card"><div class="small text-secondary">Balance Due</div><div class="h6 fw-bold text-danger mb-0 mt-1">₹<?= number_format($totalBal) ?></div></div></div>
</div>

<!-- BOX 1: Confirmed Leads -> Send to Department -->
<?php if ($activeBox === 'all' || $activeBox === 'confirmed'): ?>
  <div class="sbl-panel mb-4" id="confirmed-leads">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-send-fill text-dark me-2"></i>1. Confirmed Leads → Send to Department</h2>
      <span class="badge bg-light text-dark border"><?= count($confirmedSales) ?> deals</span>
    </div>
    <?php if (empty($confirmedSales)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">
        <i class="bi bi-cart-x fs-3 d-block mb-1 opacity-50"></i>
        No confirmed sales yet. Convert an enquiry to <strong>Confirmed Sale</strong> inside <?= sbl_can_access_portal('telecaller') ? '<a href="telecaller_portal.php">Leads Management</a>' : '<strong>Leads Management</strong>' ?>.
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr><th>#</th><th>Customer &amp; Phone</th><th>Department</th><th>Deal / Advance / Balance</th><th>Status</th><th class="text-end">Action</th></tr>
          </thead>
          <tbody>
            <?php foreach ($confirmedSales as $idx => $s):
              $lid = (int)($s['id'] ?? ($idx + 1));
              $trackKey = sbl_resolve_lead_track($s);
              $tMeta = $tracks[$trackKey];
              $deal = (float)($s['deal_amount'] ?? $s['budget'] ?? 0);
              $adv = (float)($s['advance_paid'] ?? 0);
              $bal = isset($s['balance_due']) ? (float)$s['balance_due'] : max(0.0, $deal - $adv);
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
                <td class="text-secondary"><?= $idx + 1 ?></td>
                <td><div class="fw-semibold"><?= e($s['name'] ?? '—') ?></div><div class="text-secondary" style="font-size:0.72rem;"><?= e($s['phone'] ?? '—') ?></div></td>
                <td><span class="badge bg-<?= e($tMeta['color']) ?>-subtle text-<?= e($tMeta['color']) ?>"><i class="bi <?= e($tMeta['icon']) ?> me-1"></i><?= e($tMeta['label']) ?></span></td>
                <td><div class="fw-bold">₹<?= number_format($deal, 2) ?></div><div class="text-secondary" style="font-size:0.7rem;">Adv: ₹<?= number_format($adv) ?> · Bal: ₹<?= number_format($bal) ?></div></td>
                <td><?= $isSent ? '<span class="badge bg-primary-subtle text-primary">Sent to ' . e($tMeta['short']) . '</span>' : '<span class="badge bg-warning-subtle text-dark">Pending Send</span>' ?></td>
                <td class="text-end text-nowrap">
                  <?php if ($isSent): ?>
                    <?php if (sbl_can_access_portal('developer', $trackKey)): ?>
                      <a href="developer_portal.php?track=<?= e($trackKey) ?>" class="btn btn-outline-dark btn-sm py-0 px-2">Open Dept <i class="bi bi-arrow-right"></i></a>
                    <?php else: ?>
                      <span class="badge bg-primary-subtle text-primary">Assigned</span>
                    <?php endif; ?>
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
<?php endif; ?>

<!-- BOX 2: Track In-Progress Departments -->
<?php if ($activeBox === 'all' || $activeBox === 'in_progress'): ?>
  <div class="sbl-panel mb-4" id="in-progress">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-kanban-fill text-primary me-2"></i>2. Track Projects in Departments (Working)</h2>
      <form method="get" class="d-flex gap-2">
        <input type="hidden" name="box" value="<?= e($activeBox) ?>">
        <select name="track" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Departments</option>
          <?php foreach ($tracks as $tk => $tm): ?>
            <option value="<?= e($tk) ?>" <?= $filterTrack === $tk ? 'selected' : '' ?>><?= e($tm['label']) ?></option>
          <?php endforeach; ?>
        </select>
      </form>
    </div>
    <?php if (empty($viewInProgress)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No projects currently in execution.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>#</th><th>Project &amp; Client</th><th>Department</th><th>Deal</th><th>Stage</th><th class="text-end">Track</th></tr></thead>
          <tbody>
            <?php foreach ($viewInProgress as $idx => $pr):
              $tk = sbl_resolve_project_track($pr);
              $tm = $tracks[$tk];
            ?>
              <tr>
                <td><?= $idx + 1 ?></td>
                <td><div class="fw-semibold"><?= e($pr['title'] ?? '—') ?></div><div class="text-secondary" style="font-size:0.72rem;"><?= e($pr['client_name'] ?? '') ?></div></td>
                <td><span class="badge bg-<?= e($tm['color']) ?>-subtle text-<?= e($tm['color']) ?>"><?= e($tm['label']) ?></span></td>
                <td>₹<?= number_format((float)($pr['deal_amount'] ?? 0), 2) ?></td>
                <td><span class="badge bg-primary-subtle text-primary"><?= e(ucwords(str_replace('_', ' ', (string)($pr['status'] ?? 'ready_to_start')))) ?></span></td>
                <td class="text-end"><?= sbl_can_access_portal('developer', $tk) ? '<a href="developer_portal.php?track=' . e($tk) . '" class="btn btn-outline-dark btn-sm py-0 px-2">Open Dept</a>' : '<span class="text-secondary small">Working</span>' ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<!-- BOX 3 & BOX 4: Completed by Departments -> Send to Customer -> Collect Money -->
<?php if ($activeBox === 'all' || $activeBox === 'submitted' || $activeBox === 'collection'): ?>
  <div class="sbl-panel mb-4 border-info" id="submitted-projects">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-box-arrow-in-down text-info me-2"></i>3 &amp; 4. Completed Projects (From Departments) → Send to Customer &amp; Collect Money</h2>
        <div class="text-secondary" style="font-size:0.74rem;">Department completed work lands here. Click <strong>Send to Customer</strong>, then <strong>Collect Money</strong> to close the project.</div>
      </div>
      <form method="get" class="d-flex gap-2">
        <input type="hidden" name="box" value="<?= e($activeBox) ?>">
        <select name="track" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Departments</option>
          <?php foreach ($tracks as $tk => $tm): ?>
            <option value="<?= e($tk) ?>" <?= $filterTrack === $tk ? 'selected' : '' ?>><?= e($tm['label']) ?></option>
          <?php endforeach; ?>
        </select>
      </form>
    </div>
    <?php if (empty($viewSubmitted)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">
        <i class="bi bi-inbox fs-3 d-block mb-1 opacity-50"></i>
        No department-completed projects awaiting delivery/collection yet. When any department clicks <strong>Completed Submission</strong>, it shows right here with its department tag.
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr><th>#</th><th>Project &amp; Client</th><th>Department</th><th>Deal Value</th><th>Customer Delivery</th><th class="text-end">Actions</th></tr>
          </thead>
          <tbody>
            <?php foreach ($viewSubmitted as $idx => $sp):
              $spId = (int)($sp['id'] ?? 0);
              $tk = sbl_resolve_project_track($sp);
              $tm = $tracks[$tk];
              $deal = (float)($sp['deal_amount'] ?? 0);
              $custSent = !empty($sp['customer_sent_at']);
              $payPayload = json_encode([
                  'project_id'    => $spId,
                  'project_title' => $sp['title'] ?? '',
                  'client_name'   => $sp['client_name'] ?? '',
                  'deal_amount'   => $deal,
              ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
              $waDelivery = sbl_sales_wa_url((string)($sp['client_phone'] ?? ''), "Hi " . ($sp['client_name'] ?? 'Customer') . ", your project \"" . ($sp['title'] ?? '') . "\" is completed by our {$tm['label']} team!");
            ?>
              <tr>
                <td class="text-secondary"><?= $idx + 1 ?></td>
                <td><div class="fw-semibold"><?= e($sp['title'] ?? '—') ?></div><div class="text-secondary" style="font-size:0.72rem;"><?= e($sp['client_name'] ?? '') ?><?php if (!empty($sp['client_phone'])): ?> · <?= e($sp['client_phone']) ?><?php endif; ?></div></td>
                <td><span class="badge bg-<?= e($tm['color']) ?>-subtle text-<?= e($tm['color']) ?>"><i class="bi <?= e($tm['icon']) ?> me-1"></i><?= e($tm['label']) ?></span></td>
                <td class="fw-semibold">₹<?= number_format($deal, 2) ?></td>
                <td>
                  <?php if ($custSent): ?>
                    <span class="badge bg-success-subtle text-success">Sent to Customer</span>
                    <div class="text-secondary" style="font-size:0.68rem;"><?= e($sp['customer_sent_at']) ?></div>
                  <?php else: ?>
                    <span class="badge bg-warning-subtle text-dark">Pending Send</span>
                  <?php endif; ?>
                </td>
                <td class="text-end text-nowrap">
                  <form method="post" action="sales_portal.php?box=<?= e($activeBox) ?>" class="d-inline">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="send_to_customer">
                    <input type="hidden" name="project_id" value="<?= $spId ?>">
                    <input type="hidden" name="project_title" value="<?= e($sp['title'] ?? '') ?>">
                    <input type="hidden" name="client_name" value="<?= e($sp['client_name'] ?? '') ?>">
                    <input type="hidden" name="client_phone" value="<?= e($sp['client_phone'] ?? '') ?>">
                    <input type="hidden" name="deal_amount" value="<?= e((string)$deal) ?>">
                    <button type="submit" class="btn btn-outline-primary btn-sm py-0 px-2">
                      <i class="bi bi-send me-1"></i><?= $custSent ? 'Resend' : 'Send to Customer' ?>
                    </button>
                  </form>
                  <?php if ($waDelivery !== ''): ?>
                    <a href="<?= e($waDelivery) ?>" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success btn-sm py-0 px-2" title="WhatsApp Customer"><i class="bi bi-whatsapp"></i></a>
                  <?php endif; ?>
                  <button type="button" class="btn btn-success btn-sm py-0 px-2" data-pay="<?= e($payPayload) ?>" onclick="openPayModal(this)">
                    <i class="bi bi-cash-stack me-1"></i> Collect Money
                  </button>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<!-- BOX 5: Completed Projects (Paid & Closed) -> Create AMC Contract -->
<?php if ($activeBox === 'all' || $activeBox === 'completed'): ?>
  <div class="sbl-panel mb-4 border-success" id="completed-projects">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-check2-circle text-success me-2"></i>5. Completed Projects (Payment Collected &amp; Closed)</h2>
        <div class="text-secondary" style="font-size:0.74rem;">Every paid project synced to Manager Dashboard. Click <strong>Create AMC Contract</strong> to move the client to AMC.</div>
      </div>
      <span class="badge bg-success text-white"><?= count($viewCompleted) ?> completed</span>
    </div>
    <?php if (empty($viewCompleted)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No completed/paid projects yet.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr><th>#</th><th>Project &amp; Client</th><th>Department</th><th>Deal</th><th>Collected</th><th>Method</th><th>Status</th><th class="text-end">AMC Contract</th></tr>
          </thead>
          <tbody>
            <?php foreach ($viewCompleted as $idx => $cp):
              $tk = sbl_resolve_project_track($cp);
              $tm = $tracks[$tk];
              $deal = (float)($cp['deal_amount'] ?? 0);
              $col = (float)($cp['collected_amount'] ?? $deal);
              $amcPayload = json_encode([
                  'client_name' => $cp['client_name'] ?? $cp['title'] ?? '',
                  'phone'       => $cp['client_phone'] ?? '',
                  'track'       => $tk,
                  'notes'       => 'AMC for completed project: ' . ($cp['title'] ?? ''),
              ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
            ?>
              <tr>
                <td class="text-secondary"><?= $idx + 1 ?></td>
                <td><div class="fw-semibold"><?= e($cp['title'] ?? '—') ?></div><div class="text-secondary" style="font-size:0.72rem;"><?= e($cp['client_name'] ?? '') ?></div></td>
                <td><span class="badge bg-<?= e($tm['color']) ?>-subtle text-<?= e($tm['color']) ?>"><?= e($tm['short']) ?></span></td>
                <td>₹<?= number_format($deal, 2) ?></td>
                <td class="fw-bold text-success">₹<?= number_format($col, 2) ?></td>
                <td><span class="badge bg-light text-dark border"><?= e(strtoupper((string)($cp['payment_method'] ?? 'UPI'))) ?></span></td>
                <td><span class="badge bg-success text-white">Completed</span></td>
                <td class="text-end text-nowrap">
                  <button type="button" class="btn btn-outline-success btn-sm py-0 px-2" data-amc="<?= e($amcPayload) ?>" onclick="openAmcModal(this)">
                    <i class="bi bi-shield-plus me-1"></i> Create AMC Contract
                  </button>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<!-- BOX 6: AMC Contracts Box (Create & Manage right inside Sales!) -->
<?php if ($activeBox === 'all' || $activeBox === 'amc'): ?>
  <div class="sbl-panel border-success" id="amc-contracts">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-shield-check text-success me-2"></i>6. AMC Contracts (Sales → Department AMC Portal)</h2>
        <div class="text-secondary" style="font-size:0.74rem;">Create annual maintenance contracts directly here — automatically synced to each IT department's AMC portal.</div>
      </div>
      <?php if (sbl_can_access_portal('amc')): ?>
        <a href="amc_portal.php" class="btn btn-outline-success btn-sm py-0">Open Full AMC Portal</a>
      <?php endif; ?>
    </div>

    <form method="post" action="sales_portal.php?box=<?= e($activeBox) ?>" class="row g-2 small bg-light border rounded-3 p-3 mb-3">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="create_amc_contract">
      <div class="col-md-3">
        <label class="form-label text-secondary fw-semibold mb-1">Client Name *</label>
        <input type="text" name="client_name" class="form-control form-control-sm" placeholder="Company / Client name" required>
      </div>
      <div class="col-md-2">
        <label class="form-label text-secondary fw-semibold mb-1">IT Department</label>
        <select name="track" class="form-select form-select-sm">
          <?php foreach ($tracks as $tk => $tm): ?>
            <option value="<?= e($tk) ?>"><?= e($tm['short']) ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-2">
        <label class="form-label text-secondary fw-semibold mb-1">Phone / WhatsApp</label>
        <input type="text" name="phone" class="form-control form-control-sm" placeholder="+91...">
      </div>
      <div class="col-md-2">
        <label class="form-label text-secondary fw-semibold mb-1">Annual Fee (₹)</label>
        <input type="number" step="0.01" min="0" name="amc_fee" class="form-control form-control-sm" placeholder="0.00">
      </div>
      <div class="col-md-2">
        <label class="form-label text-secondary fw-semibold mb-1">AMC End Date</label>
        <input type="date" name="amc_end_date" value="<?= date('Y-m-d', strtotime('+1 year')) ?>" class="form-control form-control-sm">
      </div>
      <div class="col-md-1 d-flex align-items-end">
        <button type="submit" class="btn btn-success btn-sm w-100 fw-semibold">Save</button>
      </div>
      <div class="col-12">
        <input type="text" name="notes" class="form-control form-control-sm" placeholder="AMC scope / hosting / renewal notes (optional)">
      </div>
    </form>

    <?php if (empty($amcContracts)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No AMC contracts created yet.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>#</th><th>Client</th><th>Department</th><th>AMC End</th><th>Annual Fee</th><th>Status</th><th class="text-end">Open</th></tr></thead>
          <tbody>
            <?php foreach ($amcContracts as $idx => $cl):
              $tk = isset($tracks[(string)($cl['track'] ?? '')]) ? (string)$cl['track'] : sbl_track_from_service((string)($cl['service_type'] ?? ''));
              $tm = $tracks[$tk];
            ?>
              <tr>
                <td><?= $idx + 1 ?></td>
                <td class="fw-semibold"><?= e($cl['client_name'] ?? '—') ?></td>
                <td><span class="badge bg-<?= e($tm['color']) ?>-subtle text-<?= e($tm['color']) ?>"><?= e($tm['short']) ?></span></td>
                <td><?= e($cl['amc_end_date'] ?? '—') ?></td>
                <td><?= (float)($cl['amc_fee'] ?? 0) > 0 ? '₹' . number_format((float)$cl['amc_fee']) : '—' ?></td>
                <td><span class="badge bg-success-subtle text-success"><?= e(ucfirst((string)($cl['status'] ?? 'active'))) ?></span></td>
                <td class="text-end"><?= sbl_can_access_portal('amc', $tk) ? '<a href="amc_portal.php?track=' . e($tk) . '" class="btn btn-outline-success btn-sm py-0 px-2">Open AMC</a>' : '<span class="badge bg-success-subtle text-success">Synced</span>' ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<!-- Collect Money & Complete Project Modal -->
<div class="modal fade" id="payModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog">
    <form method="post" action="sales_portal.php?box=<?= e($activeBox) ?>" class="modal-content">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="collect_and_send_manager">
      <input type="hidden" name="project_id" id="pProjId">
      <input type="hidden" name="project_title" id="pProjTitle">
      <input type="hidden" name="client_name" id="pClientName">
      <div class="modal-header">
        <h5 class="modal-title fw-bold">Collect Money &amp; Complete Project</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body row g-2 small">
        <div class="col-12">
          <div class="bg-light border rounded-2 p-2">
            <div><strong>Project:</strong> <span id="pShowTitle"></span></div>
            <div><strong>Client:</strong> <span id="pShowClient"></span> · <strong>Deal:</strong> ₹<span id="pShowDeal"></span></div>
          </div>
        </div>
        <div class="col-6">
          <label class="form-label fw-semibold text-secondary mb-1">Money Collected (₹) *</label>
          <input type="number" step="0.01" min="0.01" name="collected_amount" id="pAmount" class="form-control form-control-sm" required>
        </div>
        <div class="col-6">
          <label class="form-label fw-semibold text-secondary mb-1">Payment Method *</label>
          <select name="payment_method" class="form-select form-select-sm">
            <option value="upi">UPI</option>
            <option value="bank_transfer">Bank Transfer</option>
            <option value="cash">Cash</option>
            <option value="card">Card</option>
            <option value="cheque">Cheque</option>
          </select>
        </div>
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Payment Ref / Notes</label>
          <input type="text" name="payment_note" class="form-control form-control-sm" placeholder="UTR / receipt no. / final settlement note...">
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
        <button type="submit" class="btn btn-success btn-sm fw-semibold">
          <i class="bi bi-check2-circle me-1"></i> Mark Completed &amp; Send to Manager
        </button>
      </div>
    </form>
  </div>
</div>

<!-- Send to Department Modal -->
<div class="modal fade" id="dispatchModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog">
    <form method="post" action="sales_portal.php?box=<?= e($activeBox) ?>" class="modal-content">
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

<!-- Create AMC Contract Modal -->
<div class="modal fade" id="amcModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog">
    <form method="post" action="sales_portal.php?box=<?= e($activeBox) ?>" class="modal-content">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="create_amc_contract">
      <div class="modal-header">
        <h5 class="modal-title fw-bold">Create AMC Contract</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body row g-2 small">
        <div class="col-md-7">
          <label class="form-label fw-semibold text-secondary mb-1">Client Name *</label>
          <input type="text" name="client_name" id="aClient" class="form-control form-control-sm" required>
        </div>
        <div class="col-md-5">
          <label class="form-label fw-semibold text-secondary mb-1">IT Department</label>
          <select name="track" id="aTrack" class="form-select form-select-sm">
            <?php foreach ($tracks as $t): ?>
              <option value="<?= e($t['key']) ?>"><?= e($t['label']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-4">
          <label class="form-label fw-semibold text-secondary mb-1">Phone / WhatsApp</label>
          <input type="text" name="phone" id="aPhone" class="form-control form-control-sm">
        </div>
        <div class="col-md-4">
          <label class="form-label fw-semibold text-secondary mb-1">Annual Fee (₹)</label>
          <input type="number" step="0.01" min="0" name="amc_fee" class="form-control form-control-sm" placeholder="0.00">
        </div>
        <div class="col-md-4">
          <label class="form-label fw-semibold text-secondary mb-1">AMC End Date</label>
          <input type="date" name="amc_end_date" value="<?= date('Y-m-d', strtotime('+1 year')) ?>" class="form-control form-control-sm">
        </div>
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Contract Scope / Notes</label>
          <textarea name="notes" id="aNotes" class="form-control form-control-sm" rows="2"></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
        <button type="submit" class="btn btn-success btn-sm fw-semibold">
          <i class="bi bi-shield-check me-1"></i> Create AMC Contract
        </button>
      </div>
    </form>
  </div>
</div>

<script>
  window.openPayModal = function (btn) {
    const d = JSON.parse(btn.getAttribute('data-pay') || '{}');
    document.getElementById('pProjId').value = d.project_id || 0;
    document.getElementById('pProjTitle').value = d.project_title || '';
    document.getElementById('pClientName').value = d.client_name || '';
    document.getElementById('pShowTitle').textContent = d.project_title || '';
    document.getElementById('pShowClient').textContent = d.client_name || '';
    document.getElementById('pShowDeal').textContent = (parseFloat(d.deal_amount || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    document.getElementById('pAmount').value = d.deal_amount || '';
    new bootstrap.Modal(document.getElementById('payModal')).show();
  };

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

  window.openAmcModal = function (btn) {
    const d = JSON.parse(btn.getAttribute('data-amc') || '{}');
    document.getElementById('aClient').value = d.client_name || '';
    document.getElementById('aPhone').value = d.phone || '';
    document.getElementById('aTrack').value = d.track || 'web';
    document.getElementById('aNotes').value = d.notes || '';
    new bootstrap.Modal(document.getElementById('amcModal')).show();
  };
</script>

<?php require __DIR__ . '/includes/footer.php'; ?>
