<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
$tracks = sbl_all_tracks();
$amcScopes = [
    'web'       => 'Website AMC, domain, hosting, SSL, backups & redesign renewals.',
    'app'       => 'Android, iOS & Flutter app updates, store releases & bug-fix AMC.',
    'erp'       => 'Custom software, ERP, CRM & billing annual maintenance and support.',
    'ai_agent'  => 'AI agents, chatbots, WhatsApp bots & workflow prompt maintenance.',
    'marketing' => 'Monthly retainer renewals, ads optimization, SEO & reels support.',
];

$requestedTrack = trim((string)($_GET['track'] ?? ''));
$isSingleDept = $requestedTrack !== '' && isset($tracks[$requestedTrack]);
$activeTrack = $isSingleDept ? $requestedTrack : null;
$activeMeta = $isSingleDept ? $tracks[$activeTrack] : null;

sbl_require_ceo();
$allowedAmcTracks = sbl_allowed_amc_tracks();
if (empty($allowedAmcTracks)) {
    sbl_render_access_denied('Existing Clients & AMC');
}
if (!$isSingleDept) {
    if (!sbl_is_ceo() && !sbl_has_any_role(['amc']) && count($allowedAmcTracks) === 1) {
        header('Location: amc_portal.php?track=' . $allowedAmcTracks[0]);
        exit;
    }
} elseif (!in_array($activeTrack, $allowedAmcTracks, true)) {
    sbl_render_access_denied($activeMeta['label'] . ' AMC');
}

$pageTitle = ($activeMeta ? $activeMeta['label'] . ' AMC' : 'Existing Clients & AMC') . ' — ' . APP_NAME;
$activePage = 'amc';
$flashMsg = '';
$flashType = 'success';

$_SESSION['sbl_amc_clients'] = $_SESSION['sbl_amc_clients'] ?? [];
$_SESSION['sbl_amc_tickets'] = $_SESSION['sbl_amc_tickets'] ?? [];

$amcStatusMap = [
    'active'      => ['Active', 'bg-success-subtle text-success'],
    'renewal_due' => ['Renewal Due', 'bg-warning-subtle text-dark'],
    'expired'     => ['Expired', 'bg-danger-subtle text-danger'],
    'paused'      => ['Paused', 'bg-secondary-subtle text-secondary'],
];

$ticketStatusMap = [
    'open'        => ['Open', 'bg-danger-subtle text-danger'],
    'in_progress' => ['In Progress', 'bg-primary-subtle text-primary'],
    'resolved'    => ['Resolved', 'bg-success-subtle text-success'],
];

$priorityMap = [
    'high'   => ['High', 'bg-danger text-white'],
    'medium' => ['Medium', 'bg-warning-subtle text-dark'],
    'low'    => ['Low', 'bg-light text-dark border'],
];

function sbl_resolve_amc_track(array $row, array $tracks): string
{
    $explicit = trim((string)($row['track'] ?? ''));
    if ($explicit !== '' && isset($tracks[$explicit])) {
        return $explicit;
    }
    return sbl_track_from_service((string)($row['service_type'] ?? ''));
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && $isSingleDept) {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if ($action === 'add_amc_client') {
            $clientName = trim((string)($_POST['client_name'] ?? ''));
            $phone      = trim((string)($_POST['phone'] ?? ''));
            $amcEnd     = trim((string)($_POST['amc_end_date'] ?? ''));
            if ($amcEnd === '' || strtotime($amcEnd) === false) {
                $amcEnd = date('Y-m-d', strtotime('+1 year'));
            }
            $amcFee     = max(0.0, (float)($_POST['amc_fee'] ?? 0));
            $status     = trim((string)($_POST['status'] ?? 'active'));
            if (!isset($amcStatusMap[$status])) {
                $status = 'active';
            }
            $notes = trim((string)($_POST['notes'] ?? ''));

            if ($clientName === '') {
                $flashMsg = 'Client name is required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            'INSERT INTO existing_clients (client_name, service_type, track, phone, amc_end_date, amc_fee, status, notes, created_at)
                             VALUES (:cn, :st, :tr, :ph, :ed, :fee, :s, :nt, NOW())'
                        )->execute([
                            ':cn'  => $clientName,
                            ':st'  => $activeMeta['service'],
                            ':tr'  => $activeTrack,
                            ':ph'  => $phone !== '' ? $phone : null,
                            ':ed'  => $amcEnd,
                            ':fee' => $amcFee,
                            ':s'   => $status,
                            ':nt'  => $notes !== '' ? $notes : null,
                        ]);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL AMC Add] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    $newId = count($_SESSION['sbl_amc_clients']) + 1;
                    array_unshift($_SESSION['sbl_amc_clients'], [
                        'id'           => $newId,
                        'client_name'  => $clientName,
                        'service_type' => $activeMeta['service'],
                        'track'        => $activeTrack,
                        'phone'        => $phone,
                        'amc_end_date' => $amcEnd,
                        'amc_fee'      => $amcFee,
                        'status'       => $status,
                        'notes'        => $notes,
                        'created_at'   => date('Y-m-d H:i:s'),
                    ]);
                }
                $flashMsg = "AMC client '{$clientName}' added to {$activeMeta['label']}.";
            }
        } elseif ($action === 'renew_amc') {
            $cid = (int)($_POST['client_id'] ?? 0);
            $newEnd = date('Y-m-d', strtotime('+1 year'));
            $updated = false;
            if ($cid > 0 && $pdo) {
                try {
                    $rowStmt = $pdo->prepare('SELECT id, track, service_type, amc_end_date FROM existing_clients WHERE id = :id LIMIT 1');
                    $rowStmt->execute([':id' => $cid]);
                    $row = $rowStmt->fetch();
                    if ($row && sbl_resolve_amc_track($row, $tracks) === $activeTrack) {
                        $baseTs = (!empty($row['amc_end_date']) && strtotime((string)$row['amc_end_date']) > time())
                            ? strtotime((string)$row['amc_end_date'])
                            : time();
                        $newEnd = date('Y-m-d', strtotime('+1 year', $baseTs));
                        $pdo->prepare("UPDATE existing_clients SET amc_end_date = :ed, status = 'active' WHERE id = :id")
                            ->execute([':ed' => $newEnd, ':id' => $cid]);
                        $updated = true;
                    }
                } catch (Throwable $e) {
                    error_log('[SBL AMC Renew] ' . $e->getMessage());
                }
            }
            if (!$updated && $cid > 0) {
                foreach ($_SESSION['sbl_amc_clients'] as &$c) {
                    if ((int)($c['id'] ?? 0) === $cid && sbl_resolve_amc_track($c, $tracks) === $activeTrack) {
                        $baseTs = (!empty($c['amc_end_date']) && strtotime((string)$c['amc_end_date']) > time())
                            ? strtotime((string)$c['amc_end_date'])
                            : time();
                        $newEnd = date('Y-m-d', strtotime('+1 year', $baseTs));
                        $c['amc_end_date'] = $newEnd;
                        $c['status'] = 'active';
                        $updated = true;
                        break;
                    }
                }
                unset($c);
            }
            if ($updated) {
                $flashMsg = "AMC renewed for 1 year (valid until {$newEnd}).";
            } else {
                $flashType = 'danger';
                $flashMsg = "Client record does not belong to {$activeMeta['label']}.";
            }
        } elseif ($action === 'update_amc_status') {
            $cid = (int)($_POST['client_id'] ?? 0);
            $newStatus = trim((string)($_POST['status'] ?? 'active'));
            if (!isset($amcStatusMap[$newStatus])) {
                $newStatus = 'active';
            }
            $updated = false;
            if ($cid > 0 && $pdo) {
                try {
                    $rowStmt = $pdo->prepare('SELECT id, track, service_type FROM existing_clients WHERE id = :id LIMIT 1');
                    $rowStmt->execute([':id' => $cid]);
                    $row = $rowStmt->fetch();
                    if ($row && sbl_resolve_amc_track($row, $tracks) === $activeTrack) {
                        $pdo->prepare('UPDATE existing_clients SET status = :st WHERE id = :id')
                            ->execute([':st' => $newStatus, ':id' => $cid]);
                        $updated = true;
                    }
                } catch (Throwable $e) {
                    error_log('[SBL AMC Status] ' . $e->getMessage());
                }
            }
            if (!$updated && $cid > 0) {
                foreach ($_SESSION['sbl_amc_clients'] as &$c) {
                    if ((int)($c['id'] ?? 0) === $cid && sbl_resolve_amc_track($c, $tracks) === $activeTrack) {
                        $c['status'] = $newStatus;
                        $updated = true;
                        break;
                    }
                }
                unset($c);
            }
            if ($updated) {
                $flashMsg = "AMC status updated to '{$amcStatusMap[$newStatus][0]}'.";
            } else {
                $flashType = 'danger';
                $flashMsg = "Client record does not belong to {$activeMeta['label']}.";
            }
        } elseif ($action === 'add_ticket') {
            $clientName = trim((string)($_POST['client_name'] ?? ''));
            $subject    = trim((string)($_POST['subject'] ?? ''));
            $priority   = isset($priorityMap[$_POST['priority'] ?? '']) ? (string)$_POST['priority'] : 'medium';
            $notes      = trim((string)($_POST['notes'] ?? ''));
            if ($clientName === '' || $subject === '') {
                $flashMsg = 'Client name and support issue title are required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            "INSERT INTO amc_tickets (client_name, track, subject, priority, status, notes, created_at)
                             VALUES (:cn, :tr, :sb, :pr, 'open', :nt, NOW())"
                        )->execute([
                            ':cn' => $clientName,
                            ':tr' => $activeTrack,
                            ':sb' => $subject,
                            ':pr' => $priority,
                            ':nt' => $notes !== '' ? $notes : null,
                        ]);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL AMC Ticket Add] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    $tid = count($_SESSION['sbl_amc_tickets']) + 1;
                    array_unshift($_SESSION['sbl_amc_tickets'], [
                        'id'          => $tid,
                        'client_name' => $clientName,
                        'track'       => $activeTrack,
                        'subject'     => $subject,
                        'priority'    => $priority,
                        'status'      => 'open',
                        'notes'       => $notes,
                        'created_at'  => date('Y-m-d H:i:s'),
                    ]);
                }
                $flashMsg = "Support ticket '{$subject}' logged under {$activeMeta['label']}.";
            }
        } elseif ($action === 'update_ticket_status') {
            $tid = (int)($_POST['ticket_id'] ?? 0);
            $newStatus = isset($ticketStatusMap[$_POST['status'] ?? '']) ? (string)$_POST['status'] : 'open';
            $updated = false;
            if ($tid > 0 && $pdo) {
                try {
                    $stmt = $pdo->prepare('UPDATE amc_tickets SET status = :st WHERE id = :id AND track = :tr');
                    $stmt->execute([':st' => $newStatus, ':id' => $tid, ':tr' => $activeTrack]);
                    $updated = $stmt->rowCount() > 0;
                } catch (Throwable $e) {
                    error_log('[SBL AMC Ticket Status] ' . $e->getMessage());
                }
            }
            if (!$updated && $tid > 0) {
                foreach ($_SESSION['sbl_amc_tickets'] as &$tk) {
                    if ((int)($tk['id'] ?? 0) === $tid && (string)($tk['track'] ?? 'web') === $activeTrack) {
                        $tk['status'] = $newStatus;
                        $updated = true;
                        break;
                    }
                }
                unset($tk);
            }
            if ($updated) {
                $flashMsg = "Ticket #{$tid} status updated to '{$ticketStatusMap[$newStatus][0]}'.";
            } else {
                $flashType = 'danger';
                $flashMsg = "Ticket #{$tid} does not belong to {$activeMeta['label']}.";
            }
        }
    }
}

// Fetch datasets ONLY inside a single department workspace (overview hub stays completely private)
$myClients = [];
$myTickets = [];
$activeCount = 0;
$expiringCount = 0;
$expiredCount = 0;
$openTicketsCount = 0;

if ($isSingleDept) {
    $allClients = sbl_query_all('SELECT * FROM existing_clients ORDER BY id DESC LIMIT 300');
    if (empty($allClients)) {
        $allClients = $_SESSION['sbl_amc_clients'];
    }
    $today = date('Y-m-d');
    $soonCutoff = date('Y-m-d', strtotime('+30 days'));
    foreach ($allClients as $cl) {
        if (sbl_resolve_amc_track($cl, $tracks) === $activeTrack) {
            $myClients[] = $cl;
            $st = (string)($cl['status'] ?? 'active');
            $end = (string)($cl['amc_end_date'] ?? '');
            if ($st === 'expired' || ($end !== '' && $end < $today)) {
                $expiredCount++;
            } elseif ($st === 'renewal_due' || ($end !== '' && $end <= $soonCutoff)) {
                $expiringCount++;
            } elseif ($st === 'active') {
                $activeCount++;
            }
        }
    }

    $allTickets = sbl_query_all('SELECT * FROM amc_tickets ORDER BY id DESC LIMIT 300');
    if (empty($allTickets)) {
        $allTickets = $_SESSION['sbl_amc_tickets'];
    }
    foreach ($allTickets as $tk) {
        if ((string)($tk['track'] ?? 'web') === $activeTrack) {
            $myTickets[] = $tk;
            if ((string)($tk['status'] ?? 'open') !== 'resolved') {
                $openTicketsCount++;
            }
        }
    }
}

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<?php if (!$isSingleDept): ?>
  <!-- IT Services AMC Department Selector Hub (Private, Line by Line, No Counts Exposed) -->
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
    <div>
      <h1 class="h4 fw-bold mb-1"><i class="bi bi-shield-check text-success me-2"></i>Existing Clients &amp; AMC</h1>
      <p class="small text-secondary mb-0">
        Prathi IT service department ki separate AMC option — open chesthe <strong>vaalla clients, renewals &amp; support tickets matrame</strong> kanipisthayi.
      </p>
    </div>
    <div class="d-flex gap-2">
      <?php if (sbl_can_access_portal('developer')): ?>
        <a href="developer_portal.php" class="btn btn-outline-dark btn-sm"><i class="bi bi-diagram-3 me-1"></i> Departments</a>
      <?php endif; ?>
      <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> Home</a>
    </div>
  </div>

  <div class="d-flex flex-column gap-3">
    <?php
    $stepNo = 0;
    foreach ($tracks as $key => $meta):
      if (!in_array($key, $allowedAmcTracks, true)) {
          continue;
      }
      $stepNo++;
      $scopeText = $amcScopes[$key] ?? $meta['desc'];
    ?>
      <div class="bg-white border rounded-4 p-3 p-md-4 shadow-sm" style="border-left:5px solid var(--bs-<?= e($meta['color']) ?>) !important;">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div class="d-flex align-items-center gap-3 min-w-0" style="flex:1 1 320px;">
            <span class="badge bg-<?= e($meta['color']) ?>-subtle text-<?= e($meta['color']) ?> fw-bold px-2 py-1" style="font-size:0.75rem;">
              0<?= $stepNo ?>
            </span>
            <div class="sbl-icon-box bg-<?= e($meta['color']) ?>-subtle text-<?= e($meta['color']) ?>" style="width:48px;height:48px;font-size:1.35rem;border-radius:12px;">
              <i class="bi <?= e($meta['icon']) ?>"></i>
            </div>
            <div class="min-w-0">
              <div class="fw-bold text-dark fs-6"><?= e($meta['label']) ?> — AMC</div>
              <div class="small text-secondary"><?= e($scopeText) ?></div>
            </div>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <a href="amc_portal.php?track=<?= e($key) ?>" class="btn btn-<?= e($meta['color']) === 'info' ? 'dark' : e($meta['color']) ?> btn-sm fw-semibold px-3">
              Open <?= e($meta['short']) ?> AMC <i class="bi bi-arrow-right ms-1"></i>
            </a>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

<?php else: ?>
  <!-- Isolated Single-Department AMC Workspace -->
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
    <div class="d-flex align-items-center gap-3">
      <div class="sbl-icon-box bg-<?= e($activeMeta['color']) ?>-subtle text-<?= e($activeMeta['color']) ?>" style="width:48px;height:48px;font-size:1.35rem;border-radius:12px;">
        <i class="bi <?= e($activeMeta['icon']) ?>"></i>
      </div>
      <div>
        <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
          <h1 class="h4 fw-bold mb-0"><?= e($activeMeta['label']) ?> — AMC &amp; Support</h1>
          <span class="badge bg-<?= e($activeMeta['color']) ?>-subtle text-<?= e($activeMeta['color']) ?>">Dedicated AMC Workspace</span>
        </div>
        <p class="small text-secondary mb-0"><?= e($amcScopes[$activeTrack] ?? $activeMeta['desc']) ?></p>
      </div>
    </div>
    <div class="d-flex flex-wrap gap-2">
      <?php if (sbl_can_access_portal('developer', $activeTrack)): ?>
        <a href="developer_portal.php?track=<?= e($activeTrack) ?>" class="btn btn-outline-dark btn-sm">
          <i class="bi <?= e($activeMeta['icon']) ?> me-1"></i> <?= e($activeMeta['short']) ?> Dept
        </a>
      <?php endif; ?>
      <?php if (sbl_is_ceo() || sbl_has_any_role(['amc']) || count($allowedAmcTracks) > 1): ?>
        <a href="amc_portal.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All AMC Services</a>
      <?php endif; ?>
    </div>
  </div>

  <?php if ($flashMsg !== ''): ?>
    <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
  <?php endif; ?>

  <!-- Department AMC KPI Strip -->
  <div class="row g-3 mb-4">
    <div class="col-6 col-md-3">
      <div class="sbl-kpi-card border-success">
        <div class="small text-secondary">Active AMC Clients</div>
        <div class="h4 fw-bold text-success mb-0"><?= $activeCount ?></div>
      </div>
    </div>
    <div class="col-6 col-md-3">
      <div class="sbl-kpi-card border-warning">
        <div class="small text-secondary">Expiring (30 Days)</div>
        <div class="h4 fw-bold text-dark mb-0"><?= $expiringCount ?></div>
      </div>
    </div>
    <div class="col-6 col-md-3">
      <div class="sbl-kpi-card border-danger">
        <div class="small text-secondary">Expired / Due</div>
        <div class="h4 fw-bold text-danger mb-0"><?= $expiredCount ?></div>
      </div>
    </div>
    <div class="col-6 col-md-3">
      <div class="sbl-kpi-card border-primary">
        <div class="small text-secondary">Open Tickets</div>
        <div class="h4 fw-bold text-primary mb-0"><?= $openTicketsCount ?></div>
      </div>
    </div>
  </div>

  <!-- Add Forms Row -->
  <div class="row g-3 mb-4">
    <div class="col-lg-7">
      <div class="sbl-panel">
        <h2 class="h6 fw-bold mb-3">
          <i class="bi bi-shield-plus text-success me-2"></i>Add <?= e($activeMeta['short']) ?> AMC Client / Renewal
        </h2>
        <form method="post" action="amc_portal.php?track=<?= e($activeTrack) ?>" class="row g-2 small">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="add_amc_client">
          <div class="col-md-5">
            <label class="form-label text-secondary fw-semibold mb-1">Client Name *</label>
            <input type="text" name="client_name" class="form-control form-control-sm" placeholder="Client / Company name" required>
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Phone / WhatsApp</label>
            <input type="text" name="phone" class="form-control form-control-sm" placeholder="+91 9876543210">
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Annual Fee (₹)</label>
            <input type="number" step="0.01" min="0" name="amc_fee" class="form-control form-control-sm" placeholder="0.00">
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">AMC End Date</label>
            <input type="date" name="amc_end_date" value="<?= date('Y-m-d', strtotime('+1 year')) ?>" class="form-control form-control-sm">
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Status</label>
            <select name="status" class="form-select form-select-sm">
              <?php foreach ($amcStatusMap as $sk => [$sl]): ?>
                <option value="<?= e($sk) ?>"><?= e($sl) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-md-4 d-flex align-items-end">
            <button type="submit" class="btn btn-success btn-sm w-100 fw-semibold">
              <i class="bi bi-plus-circle me-1"></i> Add AMC Client
            </button>
          </div>
          <div class="col-12">
            <input type="text" name="notes" class="form-control form-control-sm" placeholder="Contract scope / domain / server / renewal notes">
          </div>
        </form>
      </div>
    </div>

    <div class="col-lg-5">
      <div class="sbl-panel">
        <h2 class="h6 fw-bold mb-3">
          <i class="bi bi-life-preserver text-primary me-2"></i>Log <?= e($activeMeta['short']) ?> Support Ticket
        </h2>
        <form method="post" action="amc_portal.php?track=<?= e($activeTrack) ?>" class="row g-2 small">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="add_ticket">
          <div class="col-md-7">
            <label class="form-label text-secondary fw-semibold mb-1">Client Name *</label>
            <input type="text" name="client_name" class="form-control form-control-sm" placeholder="Existing client name" required>
          </div>
          <div class="col-md-5">
            <label class="form-label text-secondary fw-semibold mb-1">Priority</label>
            <select name="priority" class="form-select form-select-sm">
              <?php foreach ($priorityMap as $pk => [$pl]): ?>
                <option value="<?= e($pk) ?>" <?= $pk === 'medium' ? 'selected' : '' ?>><?= e($pl) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-12">
            <label class="form-label text-secondary fw-semibold mb-1">Issue / Request Title *</label>
            <input type="text" name="subject" class="form-control form-control-sm" placeholder="e.g. SSL renewal / Bug fix / Content update" required>
          </div>
          <div class="col-12">
            <input type="text" name="notes" class="form-control form-control-sm" placeholder="Optional details">
          </div>
          <div class="col-12 pt-1">
            <button type="submit" class="btn btn-primary btn-sm w-100 fw-semibold">
              <i class="bi bi-ticket-detailed me-1"></i> Create Support Ticket
            </button>
          </div>
        </form>
      </div>
    </div>
  </div>

  <!-- 1. Department AMC Contracts Table (Line by Line) -->
  <div class="sbl-panel mb-4">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0">
        <i class="bi bi-shield-check text-<?= e($activeMeta['color']) ?> me-2"></i>
        1. <?= e($activeMeta['label']) ?> — AMC Contracts &amp; Renewals
      </h2>
      <span class="badge bg-light text-dark border"><?= count($myClients) ?> client(s)</span>
    </div>
    <?php if (empty($myClients)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">
        <i class="bi bi-shield fs-3 d-block mb-1 opacity-50"></i>
        No AMC clients recorded for <strong><?= e($activeMeta['label']) ?></strong> yet.
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>#</th>
              <th>Client &amp; Contact</th>
              <th>AMC End Date</th>
              <th>Annual Fee</th>
              <th>Status</th>
              <th>Notes</th>
              <th class="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            <?php
            $today = date('Y-m-d');
            $soonCutoff = date('Y-m-d', strtotime('+30 days'));
            foreach ($myClients as $idx => $cl):
              $cid = (int)($cl['id'] ?? 0);
              $st = (string)($cl['status'] ?? 'active');
              [$stLabel, $stCls] = $amcStatusMap[$st] ?? [ucwords(str_replace('_', ' ', $st)), 'bg-secondary-subtle text-secondary'];
              $endDate = (string)($cl['amc_end_date'] ?? '');
              $phoneRaw = (string)($cl['phone'] ?? '');
              $telDigits = preg_replace('/[^0-9+]/', '', $phoneRaw);
              $waDigits = preg_replace('/[^0-9]/', '', $phoneRaw);
              if (strlen($waDigits) === 10) $waDigits = '91' . $waDigits;
              $renewalFlag = '';
              if ($endDate !== '' && $endDate < $today) {
                  $renewalFlag = '<span class="badge bg-danger ms-1">Overdue</span>';
              } elseif ($endDate !== '' && $endDate <= $soonCutoff) {
                  $renewalFlag = '<span class="badge bg-warning text-dark ms-1">Expiring Soon</span>';
              }
            ?>
              <tr>
                <td class="text-secondary fw-semibold"><?= $idx + 1 ?></td>
                <td>
                  <div class="fw-semibold text-dark"><?= e($cl['client_name'] ?? $cl['name'] ?? '—') ?></div>
                  <?php if ($phoneRaw !== ''): ?>
                    <div class="text-secondary" style="font-size:0.72rem;"><?= e($phoneRaw) ?></div>
                  <?php endif; ?>
                </td>
                <td class="text-nowrap"><?= e($endDate !== '' ? $endDate : '—') ?><?= $renewalFlag ?></td>
                <td class="fw-semibold"><?= (float)($cl['amc_fee'] ?? 0) > 0 ? '₹' . number_format((float)$cl['amc_fee']) : '—' ?></td>
                <td><span class="badge <?= $stCls ?>"><?= e($stLabel) ?></span></td>
                <td style="max-width:190px;" class="text-secondary text-truncate"><?= e($cl['notes'] ?? '—') ?></td>
                <td class="text-end text-nowrap">
                  <?php if ($telDigits !== ''): ?>
                    <a href="tel:<?= e($telDigits) ?>" class="btn btn-outline-primary btn-sm py-0 px-2" title="Call Client"><i class="bi bi-telephone-fill"></i></a>
                  <?php endif; ?>
                  <?php if ($waDigits !== ''): ?>
                    <a href="https://wa.me/<?= e($waDigits) ?>" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success btn-sm py-0 px-2" title="WhatsApp Client"><i class="bi bi-whatsapp"></i></a>
                  <?php endif; ?>
                  <form method="post" action="amc_portal.php?track=<?= e($activeTrack) ?>" class="d-inline">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="renew_amc">
                    <input type="hidden" name="client_id" value="<?= $cid ?>">
                    <button type="submit" class="btn btn-outline-success btn-sm py-0 px-2" title="Extend AMC by 1 year">
                      +1 Yr Renew
                    </button>
                  </form>
                  <form method="post" action="amc_portal.php?track=<?= e($activeTrack) ?>" class="d-inline-flex align-items-center">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="update_amc_status">
                    <input type="hidden" name="client_id" value="<?= $cid ?>">
                    <select name="status" class="form-select form-select-sm py-0" style="width:auto;" onchange="this.form.submit()">
                      <?php foreach ($amcStatusMap as $sk => [$sl]): ?>
                        <option value="<?= e($sk) ?>" <?= $st === $sk ? 'selected' : '' ?>><?= e($sl) ?></option>
                      <?php endforeach; ?>
                    </select>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>

  <!-- 2. Department Support Tickets Table (Line by Line) -->
  <div class="sbl-panel">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0">
        <i class="bi bi-ticket-detailed-fill text-<?= e($activeMeta['color']) ?> me-2"></i>
        2. <?= e($activeMeta['label']) ?> — Support Tickets
      </h2>
      <span class="badge bg-light text-dark border"><?= count($myTickets) ?> ticket(s)</span>
    </div>
    <?php if (empty($myTickets)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">
        <i class="bi bi-life-preserver fs-3 d-block mb-1 opacity-50"></i>
        No support tickets logged for <strong><?= e($activeMeta['label']) ?></strong> yet.
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>#</th>
              <th>Client</th>
              <th>Issue / Request</th>
              <th>Priority</th>
              <th>Status</th>
              <th class="text-end">Update</th>
            </tr>
          </thead>
          <tbody>
            <?php foreach ($myTickets as $tIdx => $tk):
              $tid = (int)($tk['id'] ?? 0);
              $prKey = (string)($tk['priority'] ?? 'medium');
              [$prLabel, $prCls] = $priorityMap[$prKey] ?? ['Medium', 'bg-warning-subtle text-dark'];
              $tkSt = (string)($tk['status'] ?? 'open');
              [$tkLabel, $tkCls] = $ticketStatusMap[$tkSt] ?? ['Open', 'bg-danger-subtle text-danger'];
            ?>
              <tr>
                <td class="text-secondary fw-semibold"><?= $tIdx + 1 ?></td>
                <td class="fw-semibold"><?= e($tk['client_name'] ?? '—') ?></td>
                <td>
                  <div class="fw-semibold text-dark"><?= e($tk['subject'] ?? '—') ?></div>
                  <?php if (!empty($tk['notes'])): ?>
                    <div class="text-secondary" style="font-size:0.72rem;"><?= e($tk['notes']) ?></div>
                  <?php endif; ?>
                </td>
                <td><span class="badge <?= $prCls ?>"><?= e($prLabel) ?></span></td>
                <td><span class="badge <?= $tkCls ?>"><?= e($tkLabel) ?></span></td>
                <td class="text-end">
                  <form method="post" action="amc_portal.php?track=<?= e($activeTrack) ?>" class="d-inline-flex align-items-center">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="update_ticket_status">
                    <input type="hidden" name="ticket_id" value="<?= $tid ?>">
                    <select name="status" class="form-select form-select-sm py-0" style="width:auto;" onchange="this.form.submit()">
                      <?php foreach ($ticketStatusMap as $sk => [$sl]): ?>
                        <option value="<?= e($sk) ?>" <?= $tkSt === $sk ? 'selected' : '' ?>><?= e($sl) ?></option>
                      <?php endforeach; ?>
                    </select>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<?php require __DIR__ . '/includes/footer.php'; ?>
