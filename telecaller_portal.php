<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
sbl_require_ceo();

$pageTitle = 'Lead Management — ' . APP_NAME;
$activePage = 'telecaller';
$flashMsg = '';
$flashType = 'success';
$waActionUrl = '';
$waActionLabel = '';
$routedTrack = '';
$showSalesLink = false;

// Session fallback lists when MySQL is not connected yet
$_SESSION['sbl_mkt_leads'] = $_SESSION['sbl_mkt_leads'] ?? [];
$_SESSION['sbl_projects'] = $_SESSION['sbl_projects'] ?? [];

$tracks = sbl_all_tracks();

$statusLabels = [
    'new'            => ['New · Call Due', 'bg-danger-subtle text-danger'],
    'follow_up'      => ['Follow-Up', 'bg-warning-subtle text-dark'],
    'quoted'         => ['Quotation Sent', 'bg-primary-subtle text-primary'],
    'not_answered'   => ['Not Answered', 'bg-secondary-subtle text-secondary'],
    'not_interested' => ['Not Interested', 'bg-dark-subtle text-dark'],
    'confirmed'      => ['Quotation OK', 'bg-success-subtle text-success'],
    'won'            => ['Sent to Team', 'bg-success text-white'],
];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if ($action === 'add_lead') {
            $name         = trim((string)($_POST['lead_name'] ?? ''));
            $phone        = trim((string)($_POST['lead_phone'] ?? ''));
            $email        = trim((string)($_POST['lead_email'] ?? ''));
            $serviceType  = trim((string)($_POST['service_type'] ?? 'Website Development'));
            $projectTrack = sbl_track_from_service($serviceType);
            $source       = trim((string)($_POST['source'] ?? 'SBL Product Campaign'));
            $budget       = max(0.0, (float)($_POST['budget'] ?? 0));
            $notes        = trim((string)($_POST['notes'] ?? ''));
            $slaDueAt     = date('Y-m-d H:i:s', time() + 600);

            if ($name === '' || $phone === '') {
                $flashMsg = 'Customer Name and Phone number are required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare(
                            'INSERT INTO leads (name, phone, email, service_type, lead_scope, project_track, source, budget, status, sla_due_at, notes, created_at)
                             VALUES (:n, :p, :e, :sv, :sc, :tr, :s, :b, :st, :sla, :nt, NOW())'
                        );
                        $stmt->execute([
                            ':n'   => $name,
                            ':p'   => $phone,
                            ':e'   => $email !== '' ? $email : null,
                            ':sv'  => $serviceType,
                            ':sc'  => 'own_product',
                            ':tr'  => $projectTrack,
                            ':s'   => $source,
                            ':b'   => $budget,
                            ':st'  => 'new',
                            ':sla' => $slaDueAt,
                            ':nt'  => $notes !== '' ? $notes : null,
                        ]);
                        $leadId = (int)$pdo->lastInsertId();
                        if ($leadId > 0) {
                            $pdo->prepare(
                                'INSERT INTO calling_tasks (lead_id, due_at, status, created_at)
                                 VALUES (:lid, :due, :st, NOW())'
                            )->execute([':lid' => $leadId, ':due' => $slaDueAt, ':st' => 'pending']);
                        }
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Leads Add] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    $newId = count($_SESSION['sbl_mkt_leads']) + 1;
                    array_unshift($_SESSION['sbl_mkt_leads'], [
                        'id'                  => $newId,
                        'name'                => $name,
                        'phone'               => $phone,
                        'email'               => $email,
                        'service_type'        => $serviceType,
                        'lead_scope'          => 'own_product',
                        'project_track'       => $projectTrack,
                        'source'              => $source,
                        'budget'              => $budget,
                        'deal_amount'         => 0,
                        'advance_paid'        => 0,
                        'balance_due'         => 0,
                        'assigned_project_id' => null,
                        'status'              => 'new',
                        'call_outcome'        => '',
                        'follow_up_at'        => '',
                        'sla_due_at'          => $slaDueAt,
                        'notes'               => $notes,
                        'created_at'          => date('Y-m-d H:i:s'),
                    ]);
                }
                $flashMsg = "Lead '{$name}' added to Lead Management (10-min calling SLA).";
            }
        } elseif ($action === 'send_quotation') {
            $leadId       = (int)($_POST['lead_id'] ?? 0);
            $leadName     = trim((string)($_POST['lead_name'] ?? 'Customer'));
            $leadPhone    = trim((string)($_POST['lead_phone'] ?? ''));
            $projectTrack = trim((string)($_POST['project_track'] ?? 'web'));
            if (!isset($tracks[$projectTrack])) $projectTrack = 'web';
            $serviceType  = $tracks[$projectTrack]['service'];
            $quoteAmount  = max(0.0, (float)($_POST['deal_amount'] ?? 0));
            $advanceReq   = max(0.0, (float)($_POST['advance_paid'] ?? 0));
            if ($quoteAmount > 0 && $advanceReq > $quoteAmount) $advanceReq = $quoteAmount;
            $balanceDue   = round(max(0.0, $quoteAmount - $advanceReq), 2);
            $notes        = trim((string)($_POST['notes'] ?? ''));

            if ($leadId <= 0 || $quoteAmount <= 0) {
                $flashMsg = 'Please enter a valid Quotation Amount greater than ₹0.';
                $flashType = 'danger';
            } else {
                $updated = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            "UPDATE leads
                             SET status = 'quoted', call_outcome = 'Quotation Sent',
                                 project_track = :tr, service_type = :sv,
                                 deal_amount = :da, advance_paid = :ap, balance_due = :bd,
                                 budget = :b, notes = :nt
                             WHERE id = :id"
                        )->execute([
                            ':tr' => $projectTrack,
                            ':sv' => $serviceType,
                            ':da' => $quoteAmount,
                            ':ap' => $advanceReq,
                            ':bd' => $balanceDue,
                            ':b'  => $quoteAmount,
                            ':nt' => $notes !== '' ? $notes : null,
                            ':id' => $leadId,
                        ]);
                        $pdo->prepare(
                            "UPDATE calling_tasks SET status = 'completed' WHERE lead_id = :id AND status IN ('pending','overdue')"
                        )->execute([':id' => $leadId]);
                        $updated = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Quote] ' . $e->getMessage());
                    }
                }
                if (!$updated) {
                    foreach ($_SESSION['sbl_mkt_leads'] as &$item) {
                        if ((int)($item['id'] ?? 0) === $leadId) {
                            $item['status']        = 'quoted';
                            $item['call_outcome']  = 'Quotation Sent';
                            $item['project_track'] = $projectTrack;
                            $item['service_type']  = $serviceType;
                            $item['deal_amount']   = $quoteAmount;
                            $item['advance_paid']  = $advanceReq;
                            $item['balance_due']   = $balanceDue;
                            $item['budget']        = $quoteAmount;
                            $item['notes']         = $notes;
                            break;
                        }
                    }
                    unset($item);
                }

                $waDigits = preg_replace('/[^0-9]/', '', $leadPhone);
                if (strlen($waDigits) === 10) $waDigits = '91' . $waDigits;
                if ($waDigits !== '') {
                    $qText = "Quotation from SBL Office — {$serviceType}\nHi {$leadName},\nProject Scope: " . ($notes !== '' ? $notes : $serviceType) . "\nTotal Quotation: ₹" . number_format($quoteAmount, 2) . "\nAdvance to Start: ₹" . number_format($advanceReq, 2) . "\nBalance Due: ₹" . number_format($balanceDue, 2) . "\n\nPlease reply OK to confirm and start your project!";
                    $waActionUrl = 'https://wa.me/' . $waDigits . '?text=' . rawurlencode($qText);
                    $waActionLabel = 'Send Quotation on WhatsApp';
                }
                $flashMsg = "Quotation ₹" . number_format($quoteAmount, 2) . " saved for {$leadName} ({$tracks[$projectTrack]['short']}).";
            }
        } elseif ($action === 'approve_and_route') {
            $leadId       = (int)($_POST['lead_id'] ?? 0);
            $leadName     = trim((string)($_POST['lead_name'] ?? 'Client'));
            $leadPhone    = trim((string)($_POST['lead_phone'] ?? ''));
            $projectTrack = trim((string)($_POST['project_track'] ?? 'web'));
            if (!isset($tracks[$projectTrack])) $projectTrack = 'web';
            $serviceType  = $tracks[$projectTrack]['service'];
            $dealAmount   = max(0.0, (float)($_POST['deal_amount'] ?? 0));
            $advancePaid  = max(0.0, (float)($_POST['advance_paid'] ?? 0));
            if ($dealAmount > 0 && $advancePaid > $dealAmount) $advancePaid = $dealAmount;
            $balanceDue   = round(max(0.0, $dealAmount - $advancePaid), 2);
            $notes        = trim((string)($_POST['notes'] ?? ''));
            $projectTitle = $leadName . ' — ' . $tracks[$projectTrack]['short'];

            if ($leadId <= 0) {
                $flashMsg = 'Invalid lead selected.';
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
                            ':t'   => $projectTitle,
                            ':cn'  => $leadName,
                            ':cp'  => $leadPhone !== '' ? $leadPhone : null,
                            ':tr'  => $projectTrack,
                            ':da'  => $dealAmount,
                            ':req' => $notes !== '' ? $notes : null,
                            ':st'  => 'ready_to_start',
                        ]);
                        $projId = (int)$pdo->lastInsertId();
                        $pdo->prepare(
                            "UPDATE leads
                             SET status = 'won', call_outcome = 'Quotation OK — Sent to Team',
                                 project_track = :tr, service_type = :sv,
                                 deal_amount = :da, advance_paid = :ap, balance_due = :bd,
                                 assigned_project_id = :pid, notes = :nt
                             WHERE id = :id"
                        )->execute([
                            ':tr'  => $projectTrack,
                            ':sv'  => $serviceType,
                            ':da'  => $dealAmount,
                            ':ap'  => $advancePaid,
                            ':bd'  => $balanceDue,
                            ':pid' => $projId > 0 ? $projId : null,
                            ':nt'  => $notes !== '' ? $notes : null,
                            ':id'  => $leadId,
                        ]);
                    } catch (Throwable $e) {
                        error_log('[SBL Quote Approve] ' . $e->getMessage());
                    }
                }
                if ($projId === 0) {
                    $projId = count($_SESSION['sbl_projects']) + 1;
                    array_unshift($_SESSION['sbl_projects'], [
                        'id'           => $projId,
                        'lead_id'      => $leadId,
                        'title'        => $projectTitle,
                        'client_name'  => $leadName,
                        'client_phone' => $leadPhone,
                        'track'        => $projectTrack,
                        'deal_amount'  => $dealAmount,
                        'requirements' => $notes,
                        'status'       => 'ready_to_start',
                        'created_at'   => date('Y-m-d H:i:s'),
                    ]);
                    foreach ($_SESSION['sbl_mkt_leads'] as &$item) {
                        if ((int)($item['id'] ?? 0) === $leadId) {
                            $item['status']              = 'won';
                            $item['call_outcome']        = 'Quotation OK — Sent to Team';
                            $item['project_track']       = $projectTrack;
                            $item['service_type']        = $serviceType;
                            $item['deal_amount']         = $dealAmount;
                            $item['advance_paid']        = $advancePaid;
                            $item['balance_due']         = $balanceDue;
                            $item['assigned_project_id'] = $projId;
                            $item['notes']               = $notes;
                            break;
                        }
                    }
                    unset($item);
                }
                $routedTrack = $projectTrack;
                $flashMsg = "Quotation OK! '{$projectTitle}' sent directly to {$tracks[$projectTrack]['label']} portal!";
            }
        } elseif ($action === 'confirm_client') {
            $leadId       = (int)($_POST['lead_id'] ?? 0);
            $leadName     = trim((string)($_POST['lead_name'] ?? 'Client'));
            $projectTrack = trim((string)($_POST['project_track'] ?? 'web'));
            if (!isset($tracks[$projectTrack])) $projectTrack = 'web';
            $serviceType  = $tracks[$projectTrack]['service'];
            $dealAmount   = max(0.0, (float)($_POST['deal_amount'] ?? 0));
            $advancePaid  = max(0.0, (float)($_POST['advance_paid'] ?? 0));
            if ($dealAmount > 0 && $advancePaid > $dealAmount) $advancePaid = $dealAmount;
            $balanceDue   = round(max(0.0, $dealAmount - $advancePaid), 2);
            $notes        = trim((string)($_POST['notes'] ?? ''));

            if ($leadId <= 0) {
                $flashMsg = 'Invalid lead selected.';
                $flashType = 'danger';
            } else {
                $updated = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            "UPDATE leads
                             SET status = 'confirmed', call_outcome = 'Confirmed Client — Sent to Sales Management',
                                 project_track = :tr, service_type = :sv,
                                 deal_amount = :da, advance_paid = :ap, balance_due = :bd,
                                 budget = IF(:b > 0, :b2, budget), notes = :nt
                             WHERE id = :id"
                        )->execute([
                            ':tr' => $projectTrack,
                            ':sv' => $serviceType,
                            ':da' => $dealAmount,
                            ':ap' => $advancePaid,
                            ':bd' => $balanceDue,
                            ':b'  => $dealAmount,
                            ':b2' => $dealAmount,
                            ':nt' => $notes !== '' ? $notes : null,
                            ':id' => $leadId,
                        ]);
                        $pdo->prepare(
                            "UPDATE calling_tasks SET status = 'completed' WHERE lead_id = :id AND status IN ('pending','overdue')"
                        )->execute([':id' => $leadId]);
                        $updated = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Confirm Client] ' . $e->getMessage());
                    }
                }
                if (!$updated) {
                    foreach ($_SESSION['sbl_mkt_leads'] as &$item) {
                        if ((int)($item['id'] ?? 0) === $leadId) {
                            $item['status']        = 'confirmed';
                            $item['call_outcome']  = 'Confirmed Client — Sent to Sales Management';
                            $item['project_track'] = $projectTrack;
                            $item['service_type']  = $serviceType;
                            $item['deal_amount']   = $dealAmount;
                            $item['advance_paid']  = $advancePaid;
                            $item['balance_due']   = $balanceDue;
                            if ($dealAmount > 0) $item['budget'] = $dealAmount;
                            $item['notes']         = $notes;
                            break;
                        }
                    }
                    unset($item);
                }
                $showSalesLink = true;
                $flashMsg = "Confirmed Client! '{$leadName}' ({$tracks[$projectTrack]['short']} · ₹" . number_format($dealAmount, 2) . ") moved straight to Sales Management!";
            }
        } elseif ($action === 'update_call') {
            $leadId      = (int)($_POST['lead_id'] ?? 0);
            $newStatus   = trim((string)($_POST['status'] ?? 'follow_up'));
            $followUpRaw = trim((string)($_POST['follow_up_at'] ?? ''));
            $followUpAt  = $followUpRaw !== '' ? str_replace('T', ' ', $followUpRaw) . ':00' : null;
            $notes       = trim((string)($_POST['notes'] ?? ''));
            if (!isset($statusLabels[$newStatus])) $newStatus = 'follow_up';

            if ($leadId > 0) {
                $updated = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            'UPDATE leads SET status = :st, follow_up_at = :fu, notes = :nt WHERE id = :id'
                        )->execute([':st' => $newStatus, ':fu' => $followUpAt, ':nt' => $notes !== '' ? $notes : null, ':id' => $leadId]);
                        $pdo->prepare(
                            "UPDATE calling_tasks SET status = 'completed' WHERE lead_id = :id AND status IN ('pending','overdue')"
                        )->execute([':id' => $leadId]);
                        $updated = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Leads Log] ' . $e->getMessage());
                    }
                }
                if (!$updated) {
                    foreach ($_SESSION['sbl_mkt_leads'] as &$item) {
                        if ((int)($item['id'] ?? 0) === $leadId) {
                            $item['status']       = $newStatus;
                            $item['follow_up_at'] = $followUpAt ?? '';
                            $item['notes']        = $notes;
                            break;
                        }
                    }
                    unset($item);
                }
                $flashMsg = "Lead #{$leadId} updated to '{$statusLabels[$newStatus][0]}'.";
            }
        }
    }
}

// Fetch ONLY our own SBL Product enquiries
$allLeads = sbl_query_all("SELECT * FROM leads WHERE (lead_scope = 'own_product' OR lead_scope IS NULL) ORDER BY id DESC LIMIT 200");
if (empty($allLeads)) {
    $allLeads = array_values(array_filter(
        $_SESSION['sbl_mkt_leads'],
        static fn(array $r): bool => ($r['lead_scope'] ?? 'own_product') === 'own_product'
    ));
}

$stats = ['new' => 0, 'follow_up' => 0, 'quoted' => 0, 'sent_to_team' => 0];
foreach ($allLeads as $row) {
    $st = (string)($row['status'] ?? 'new');
    if ($st === 'new') $stats['new']++;
    elseif ($st === 'follow_up') $stats['follow_up']++;
    elseif ($st === 'quoted') $stats['quoted']++;
    elseif (in_array($st, ['confirmed', 'won'], true)) $stats['sent_to_team']++;
}

$filterStatus = trim((string)($_GET['status'] ?? 'all'));
$searchQuery  = trim((string)($_GET['q'] ?? ''));

$leads = array_values(array_filter($allLeads, static function (array $row) use ($filterStatus, $searchQuery): bool {
    $st = (string)($row['status'] ?? 'new');
    if ($filterStatus !== 'all' && $st !== $filterStatus) return false;
    if ($searchQuery !== '') {
        $haystack = strtolower(($row['name'] ?? '') . ' ' . ($row['phone'] ?? '') . ' ' . ($row['service_type'] ?? '') . ' ' . ($row['source'] ?? ''));
        if (!str_contains($haystack, strtolower($searchQuery))) return false;
    }
    return true;
}));

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-telephone-outbound-fill text-primary me-2"></i>Lead Management</h1>
    <p class="small text-secondary mb-0">
      SBL Office Product Leads → Call Customer → <strong>Send Quotation</strong> → <strong>Quotation OK → Auto-Send to Product Role Team</strong>.
    </p>
  </div>
  <div class="d-flex gap-2">
    <a href="sales_portal.php" class="btn btn-success btn-sm"><i class="bi bi-cart-check-fill me-1"></i> Sales Mgmt (<?= $stats['sent_to_team'] ?>)</a>
    <a href="developer_portal.php" class="btn btn-dark btn-sm"><i class="bi bi-code-square me-1"></i> Product Role Portals</a>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
  </div>
</div>

<!-- Clear 4-Step Flow Strip -->
<div class="bg-white border rounded-3 p-2 mb-4 d-flex flex-wrap justify-content-center align-items-center gap-2 small">
  <span class="badge bg-danger-subtle text-danger px-2 py-1">1. Lead &amp; Call (<?= $stats['new'] ?>)</span>
  <i class="bi bi-arrow-right text-secondary"></i>
  <span class="badge bg-primary-subtle text-primary px-2 py-1">2. Send Quotation (<?= $stats['quoted'] ?>)</span>
  <i class="bi bi-arrow-right text-secondary"></i>
  <span class="badge bg-success-subtle text-success px-2 py-1">3. Client Quotation OK</span>
  <i class="bi bi-arrow-right text-secondary"></i>
  <a href="developer_portal.php" class="text-decoration-none badge bg-dark px-2 py-1">4. Sent to Product Team (<?= $stats['sent_to_team'] ?>)</a>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
    <span><?= e($flashMsg) ?></span>
    <div class="d-flex gap-2">
      <?php if ($waActionUrl !== ''): ?>
        <a href="<?= e($waActionUrl) ?>" target="_blank" rel="noopener noreferrer" class="btn btn-success btn-sm py-0">
          <i class="bi bi-whatsapp me-1"></i> <?= e($waActionLabel) ?>
        </a>
      <?php endif; ?>
      <?php if ($showSalesLink): ?>
        <a href="sales_portal.php" class="btn btn-success btn-sm py-0">
          Open Sales Management <i class="bi bi-arrow-right"></i>
        </a>
      <?php endif; ?>
      <?php if ($routedTrack !== ''): ?>
        <a href="developer_portal.php?track=<?= e($routedTrack) ?>" class="btn btn-dark btn-sm py-0">
          Open <?= e($tracks[$routedTrack]['label']) ?> <i class="bi bi-arrow-right"></i>
        </a>
      <?php endif; ?>
    </div>
  </div>
<?php endif; ?>

<!-- KPI Strip -->
<div class="row g-3 mb-4">
  <div class="col-6 col-md-3">
    <div class="sbl-kpi-card border-danger">
      <div class="small text-danger">New · Call Due</div>
      <div class="h4 fw-bold text-danger mb-0"><?= $stats['new'] ?></div>
    </div>
  </div>
  <div class="col-6 col-md-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Follow-Up</div>
      <div class="h4 fw-bold text-warning mb-0"><?= $stats['follow_up'] ?></div>
    </div>
  </div>
  <div class="col-6 col-md-3">
    <div class="sbl-kpi-card border-primary">
      <div class="small text-primary">Quotation Sent</div>
      <div class="h4 fw-bold text-primary mb-0"><?= $stats['quoted'] ?></div>
    </div>
  </div>
  <div class="col-6 col-md-3">
    <div class="sbl-kpi-card border-success">
      <div class="small text-success">OK · Sent to Team</div>
      <div class="h4 fw-bold text-success mb-0"><?= $stats['sent_to_team'] ?></div>
    </div>
  </div>
</div>

<!-- Add New SBL Product Enquiry -->
<div class="sbl-panel mb-4 border-primary">
  <h2 class="h6 fw-bold mb-3"><i class="bi bi-person-plus-fill text-primary me-2"></i>Add SBL Product Lead / Enquiry</h2>
  <form method="post" action="telecaller_portal.php" class="row g-2">
    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
    <input type="hidden" name="action" value="add_lead">
    <div class="col-md-3">
      <label class="form-label small fw-semibold text-secondary mb-1">Customer Name *</label>
      <input type="text" name="lead_name" class="form-control form-control-sm" placeholder="e.g. Ramesh Kumar" required>
    </div>
    <div class="col-md-3">
      <label class="form-label small fw-semibold text-secondary mb-1">Phone / WhatsApp *</label>
      <input type="text" name="lead_phone" class="form-control form-control-sm" placeholder="+91 9876543210" required>
    </div>
    <div class="col-md-3">
      <label class="form-label small fw-semibold text-secondary mb-1">Product / Role *</label>
      <select name="service_type" class="form-select form-select-sm">
        <?php foreach ($tracks as $t): ?>
          <option value="<?= e($t['service']) ?>"><?= e($t['service']) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-3">
      <label class="form-label small fw-semibold text-secondary mb-1">Source</label>
      <select name="source" class="form-select form-select-sm">
        <option>SBL Product Campaign (Meta)</option>
        <option>SBL Product Campaign (Google)</option>
        <option>WhatsApp Enquiry</option>
        <option>Website Enquiry</option>
        <option>Direct Call</option>
        <option>Referral</option>
      </select>
    </div>
    <div class="col-md-3">
      <label class="form-label small fw-semibold text-secondary mb-1">Email (Optional)</label>
      <input type="email" name="lead_email" class="form-control form-control-sm" placeholder="customer@example.com">
    </div>
    <div class="col-md-2">
      <label class="form-label small fw-semibold text-secondary mb-1">Est. Budget (₹)</label>
      <input type="number" step="0.01" min="0" name="budget" class="form-control form-control-sm" placeholder="25000">
    </div>
    <div class="col-md-5">
      <label class="form-label small fw-semibold text-secondary mb-1">Requirement / Notes</label>
      <input type="text" name="notes" class="form-control form-control-sm" placeholder="Customer requirement...">
    </div>
    <div class="col-md-2 d-flex align-items-end">
      <button type="submit" class="btn btn-primary btn-sm fw-semibold w-100">
        <i class="bi bi-plus-lg me-1"></i> Add Lead
      </button>
    </div>
  </form>
</div>

<!-- Leads Section -->
<div class="sbl-panel">
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-list-ul text-dark me-2"></i>Leads Section (Call → Quotation → Send to Product Team)</h2>
    <form method="get" action="telecaller_portal.php" class="d-flex flex-wrap gap-2">
      <select name="status" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
        <option value="all" <?= $filterStatus === 'all' ? 'selected' : '' ?>>All Leads</option>
        <option value="new" <?= $filterStatus === 'new' ? 'selected' : '' ?>>New · Call Due</option>
        <option value="follow_up" <?= $filterStatus === 'follow_up' ? 'selected' : '' ?>>Follow-Up</option>
        <option value="quoted" <?= $filterStatus === 'quoted' ? 'selected' : '' ?>>Quotation Sent</option>
        <option value="confirmed" <?= $filterStatus === 'confirmed' ? 'selected' : '' ?>>Confirmed → Sales Mgmt</option>
        <option value="won" <?= $filterStatus === 'won' ? 'selected' : '' ?>>Sent to Developer</option>
        <option value="not_answered" <?= $filterStatus === 'not_answered' ? 'selected' : '' ?>>Not Answered</option>
      </select>
      <div class="input-group input-group-sm" style="width:200px;">
        <input type="text" name="q" value="<?= e($searchQuery) ?>" class="form-control" placeholder="Search name / phone...">
        <button class="btn btn-outline-secondary" type="submit"><i class="bi bi-search"></i></button>
      </div>
      <?php if ($filterStatus !== 'all' || $searchQuery !== ''): ?>
        <a href="telecaller_portal.php" class="btn btn-outline-danger btn-sm">Clear</a>
      <?php endif; ?>
    </form>
  </div>

  <?php if (empty($leads)): ?>
    <div class="text-center py-4 text-secondary small">
      <i class="bi bi-inbox fs-3 d-block mb-1 opacity-50"></i>
      No SBL Product leads yet. Add one above or create an <strong>SBL Office Product</strong> campaign.
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light">
          <tr>
            <th>#</th>
            <th>Customer &amp; Phone</th>
            <th>Product Role</th>
            <th>Quote / Advance</th>
            <th>SLA / Follow-Up</th>
            <th>Status</th>
            <th class="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($leads as $idx => $l):
            $lid = (int)($l['id'] ?? ($idx + 1));
            $phoneDigits = preg_replace('/[^0-9+]/', '', (string)($l['phone'] ?? ''));
            $waDigits = preg_replace('/[^0-9]/', '', (string)($l['phone'] ?? ''));
            if (strlen($waDigits) === 10) $waDigits = '91' . $waDigits;
            $st = (string)($l['status'] ?? 'new');
            [$stLabel, $stCls] = $statusLabels[$st] ?? [ucfirst($st), 'bg-secondary-subtle text-secondary'];
            $trackKey = $l['project_track'] ?? sbl_track_from_service($l['service_type'] ?? '');
            $tMeta = sbl_track_meta($trackKey);
            $dealAmt = (float)($l['deal_amount'] ?? $l['budget'] ?? 0);
            $advAmt  = (float)($l['advance_paid'] ?? 0);
            $slaIso  = !empty($l['sla_due_at']) ? date('c', strtotime((string)$l['sla_due_at'])) : '';
            $payload = json_encode([
                'id'            => $lid,
                'name'          => $l['name'] ?? '',
                'phone'         => $l['phone'] ?? '',
                'status'        => $st,
                'project_track' => $trackKey,
                'follow_up_at'  => !empty($l['follow_up_at']) ? date('Y-m-d\TH:i', strtotime((string)$l['follow_up_at'])) : '',
                'deal_amount'   => $dealAmt,
                'advance_paid'  => $advAmt,
                'notes'         => $l['notes'] ?? '',
            ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
          ?>
            <tr>
              <td class="text-secondary"><?= $lid ?></td>
              <td>
                <div class="fw-semibold"><?= e($l['name'] ?? '—') ?></div>
                <div class="text-secondary" style="font-size:0.74rem;"><?= e($l['phone'] ?? '—') ?></div>
              </td>
              <td>
                <span class="badge bg-<?= e($tMeta['color']) ?>-subtle text-<?= e($tMeta['color']) ?>">
                  <i class="bi <?= e($tMeta['icon']) ?> me-1"></i><?= e($tMeta['short']) ?>
                </span>
                <div class="text-secondary" style="font-size:0.68rem;"><?= e($l['source'] ?? 'own') ?></div>
              </td>
              <td>
                <?php if ($dealAmt > 0): ?>
                  <div class="fw-bold">₹<?= number_format($dealAmt) ?></div>
                  <?php if ($advAmt > 0): ?>
                    <div class="text-success" style="font-size:0.68rem;">Adv: ₹<?= number_format($advAmt) ?></div>
                  <?php endif; ?>
                <?php else: ?>
                  <span class="text-secondary">—</span>
                <?php endif; ?>
              </td>
              <td>
                <?php if ($st === 'new' && $slaIso !== ''): ?>
                  <span class="badge bg-warning-subtle text-dark sbl-sla-timer" data-due="<?= e($slaIso) ?>">Checking...</span>
                <?php elseif (!empty($l['follow_up_at'])): ?>
                  <span class="badge bg-info-subtle text-info"><?= e(date('d M, h:i A', strtotime((string)$l['follow_up_at']))) ?></span>
                <?php else: ?>
                  <span class="text-secondary">—</span>
                <?php endif; ?>
              </td>
              <td><span class="badge <?= $stCls ?>"><?= e($stLabel) ?></span></td>
              <td class="text-end text-nowrap">
                <?php if ($phoneDigits !== ''): ?>
                  <a href="tel:<?= e($phoneDigits) ?>" class="btn btn-outline-primary btn-sm py-0 px-2" title="Call Customer"><i class="bi bi-telephone-fill"></i></a>
                <?php endif; ?>
                <?php if ($waDigits !== ''): ?>
                  <a href="https://wa.me/<?= e($waDigits) ?>" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success btn-sm py-0 px-2" title="WhatsApp"><i class="bi bi-whatsapp"></i></a>
                <?php endif; ?>
                <?php if ($st === 'won'): ?>
                  <a href="developer_portal.php?track=<?= e($trackKey) ?>" class="btn btn-outline-dark btn-sm py-0 px-2">
                    Open <?= e($tMeta['short']) ?> <i class="bi bi-arrow-right"></i>
                  </a>
                <?php elseif ($st === 'confirmed'): ?>
                  <a href="sales_portal.php" class="btn btn-outline-success btn-sm py-0 px-2">
                    In Sales Mgmt <i class="bi bi-arrow-right"></i>
                  </a>
                <?php else: ?>
                  <button type="button" class="btn btn-primary btn-sm py-0 px-2" data-lead="<?= e($payload) ?>" onclick="openQuoteModal(this, 'send_quotation')">
                    <i class="bi bi-file-earmark-text me-1"></i> Quote
                  </button>
                  <button type="button" class="btn btn-success btn-sm py-0 px-2" data-lead="<?= e($payload) ?>" onclick="openQuoteModal(this, 'confirm_client')">
                    <i class="bi bi-person-check-fill me-1"></i> Confirm Client
                  </button>
                  <button type="button" class="btn btn-outline-secondary btn-sm py-0 px-2" data-lead="<?= e($payload) ?>" onclick="openLogModal(this)" title="Update Call Status">
                    <i class="bi bi-pencil"></i>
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

<!-- Quotation / Client OK -> Send to Product Role Modal -->
<div class="modal fade" id="quoteModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog">
    <form method="post" action="telecaller_portal.php" class="modal-content">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" id="qAction" value="send_quotation">
      <input type="hidden" name="lead_id" id="qLeadId">
      <input type="hidden" name="lead_name" id="qLeadName">
      <input type="hidden" name="lead_phone" id="qLeadPhone">
      <div class="modal-header">
        <h5 class="modal-title fw-bold" id="qTitle">Send Quotation</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body row g-2 small">
        <div class="col-12" id="qHelper"></div>
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Product Role / Developer Track *</label>
          <select name="project_track" id="qTrack" class="form-select form-select-sm">
            <?php foreach ($tracks as $t): ?>
              <option value="<?= e($t['key']) ?>"><?= e($t['label']) ?> — <?= e($t['service']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="col-6">
          <label class="form-label fw-semibold text-secondary mb-1" id="qAmtLabel">Quotation Amount (₹) *</label>
          <input type="number" step="0.01" min="0" name="deal_amount" id="qDeal" class="form-control form-control-sm" oninput="updateQBal()" required>
        </div>
        <div class="col-6">
          <label class="form-label fw-semibold text-secondary mb-1" id="qAdvLabel">Advance Amount (₹)</label>
          <input type="number" step="0.01" min="0" name="advance_paid" id="qAdv" class="form-control form-control-sm" oninput="updateQBal()">
        </div>
        <div class="col-12">
          <div class="bg-light border rounded-2 px-3 py-1 d-flex justify-content-between">
            <span class="text-secondary">Balance Due</span>
            <span class="fw-bold text-danger" id="qBal">₹0.00</span>
          </div>
        </div>
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Quotation Scope / Requirements</label>
          <textarea name="notes" id="qNotes" class="form-control form-control-sm" rows="3" placeholder="Deliverables, features, timeline..."></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
        <button type="submit" class="btn btn-primary btn-sm fw-semibold" id="qSubmitBtn">Save Quotation</button>
      </div>
    </form>
  </div>
</div>

<!-- Call Status / Follow-Up Modal -->
<div class="modal fade" id="logModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-sm">
    <form method="post" action="telecaller_portal.php" class="modal-content">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="update_call">
      <input type="hidden" name="lead_id" id="lLeadId">
      <div class="modal-header">
        <h6 class="modal-title fw-bold">Update Call Status</h6>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body row g-2 small">
        <div class="col-12">
          <select name="status" id="lStatus" class="form-select form-select-sm">
            <option value="follow_up">Follow-Up</option>
            <option value="not_answered">Not Answered</option>
            <option value="not_interested">Not Interested</option>
            <option value="new">New · Call Due</option>
          </select>
        </div>
        <div class="col-12">
          <input type="datetime-local" name="follow_up_at" id="lFollowUp" class="form-control form-control-sm">
        </div>
        <div class="col-12">
          <textarea name="notes" id="lNotes" class="form-control form-control-sm" rows="2" placeholder="Call notes..."></textarea>
        </div>
      </div>
      <div class="modal-footer py-2">
        <button type="submit" class="btn btn-dark btn-sm w-100">Save Status</button>
      </div>
    </form>
  </div>
</div>

<script>
  function tickSlaTimers() {
    const now = Date.now();
    document.querySelectorAll('.sbl-sla-timer').forEach((el) => {
      const due = Date.parse(el.getAttribute('data-due') || '');
      if (Number.isNaN(due)) return;
      const diff = Math.floor((due - now) / 1000);
      if (diff <= 0) {
        const mins = Math.floor(Math.abs(diff) / 60);
        el.className = 'badge bg-danger text-white sbl-sla-timer';
        el.textContent = 'Overdue ' + mins + 'm';
      } else {
        const m = Math.floor(diff / 60);
        const s = String(diff % 60).padStart(2, '0');
        el.className = diff < 180
          ? 'badge bg-warning text-dark sbl-sla-timer'
          : 'badge bg-success-subtle text-success sbl-sla-timer';
        el.textContent = 'SLA ' + m + ':' + s;
      }
    });
  }
  tickSlaTimers();
  setInterval(tickSlaTimers, 1000);

  function updateQBal() {
    const deal = Math.max(0, parseFloat(document.getElementById('qDeal').value || '0') || 0);
    const adv = Math.max(0, parseFloat(document.getElementById('qAdv').value || '0') || 0);
    const bal = Math.max(0, deal - adv);
    document.getElementById('qBal').textContent = '₹' + bal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  window.openQuoteModal = function (btn, mode) {
    const d = JSON.parse(btn.getAttribute('data-lead') || '{}');
    const isConfirm = mode === 'confirm_client';
    document.getElementById('qAction').value = mode;
    document.getElementById('qLeadId').value = d.id || 0;
    document.getElementById('qLeadName').value = d.name || '';
    document.getElementById('qLeadPhone').value = d.phone || '';
    document.getElementById('qTrack').value = d.project_track || 'web';
    document.getElementById('qDeal').value = d.deal_amount || '';
    document.getElementById('qAdv').value = d.advance_paid || 0;
    document.getElementById('qNotes').value = d.notes || '';
    document.getElementById('qTitle').textContent = (isConfirm ? 'Confirm Client → Sales Mgmt: ' : 'Send Quotation: ') + (d.name || '');
    document.getElementById('qAmtLabel').textContent = isConfirm ? 'Finalized Deal Amount (₹) *' : 'Quotation Amount (₹) *';
    document.getElementById('qAdvLabel').textContent = isConfirm ? 'Advance Paid (₹)' : 'Advance Required (₹)';
    document.getElementById('qHelper').innerHTML = isConfirm
      ? '<div class="alert alert-success py-1 px-2 mb-1">Confirming sends this client <strong>straight into Sales Management</strong> with finalized product &amp; pricing.</div>'
      : '<div class="alert alert-primary py-1 px-2 mb-1">After saving, you get a one-click <strong>WhatsApp Quotation</strong> button to send to the customer.</div>';
    const submitBtn = document.getElementById('qSubmitBtn');
    submitBtn.className = isConfirm ? 'btn btn-success btn-sm fw-semibold' : 'btn btn-primary btn-sm fw-semibold';
    submitBtn.textContent = isConfirm ? 'Confirm Client → Sales Mgmt' : 'Save Quotation';
    updateQBal();
    new bootstrap.Modal(document.getElementById('quoteModal')).show();
  };

  window.openLogModal = function (btn) {
    const d = JSON.parse(btn.getAttribute('data-lead') || '{}');
    document.getElementById('lLeadId').value = d.id || 0;
    document.getElementById('lStatus').value = ['follow_up','not_answered','not_interested','new'].includes(d.status) ? d.status : 'follow_up';
    document.getElementById('lFollowUp').value = d.follow_up_at || '';
    document.getElementById('lNotes').value = d.notes || '';
    new bootstrap.Modal(document.getElementById('logModal')).show();
  };
</script>

<?php require __DIR__ . '/includes/footer.php'; ?>
