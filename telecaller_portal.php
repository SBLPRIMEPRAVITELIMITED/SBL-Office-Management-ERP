<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Leads Management & Telecaller SLA — ' . APP_NAME;
$activePage = 'telecaller';
$flashMsg = '';
$flashType = 'success';

// Session fallback list when MySQL is not connected yet
$_SESSION['sbl_mkt_leads'] = $_SESSION['sbl_mkt_leads'] ?? [];

$statusLabels = [
    'new'            => ['New · Call Due', 'bg-danger-subtle text-danger'],
    'follow_up'      => ['Follow-Up', 'bg-warning-subtle text-dark'],
    'qualified'      => ['Sent to Sales', 'bg-success-subtle text-success'],
    'quoted'         => ['Quoted', 'bg-primary-subtle text-primary'],
    'negotiation'    => ['Negotiation', 'bg-info-subtle text-info'],
    'confirmed'      => ['Confirmed', 'bg-success text-white'],
    'won'            => ['Won', 'bg-success text-white'],
    'not_answered'   => ['Not Answered', 'bg-secondary-subtle text-secondary'],
    'not_interested' => ['Not Interested', 'bg-dark-subtle text-dark'],
];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if ($action === 'add_lead') {
            $name        = trim((string)($_POST['lead_name'] ?? ''));
            $phone       = trim((string)($_POST['lead_phone'] ?? ''));
            $email       = trim((string)($_POST['lead_email'] ?? ''));
            $serviceType = trim((string)($_POST['service_type'] ?? 'Website Development'));
            $source      = trim((string)($_POST['source'] ?? 'Manual Entry'));
            $budget      = max(0.0, (float)($_POST['budget'] ?? 0));
            $notes       = trim((string)($_POST['notes'] ?? ''));
            $slaDueAt    = date('Y-m-d H:i:s', time() + 600); // 10-minute SLA

            if ($name === '' || $phone === '') {
                $flashMsg = 'Customer Name and Phone number are required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare(
                            'INSERT INTO leads (name, phone, email, service_type, source, budget, status, sla_due_at, notes, created_at)
                             VALUES (:n, :p, :e, :sv, :s, :b, :st, :sla, :nt, NOW())'
                        );
                        $stmt->execute([
                            ':n'   => $name,
                            ':p'   => $phone,
                            ':e'   => $email !== '' ? $email : null,
                            ':sv'  => $serviceType,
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
                            )->execute([
                                ':lid' => $leadId,
                                ':due' => $slaDueAt,
                                ':st'  => 'pending',
                            ]);
                        }
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Leads Add] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    $newId = count($_SESSION['sbl_mkt_leads']) + 1;
                    array_unshift($_SESSION['sbl_mkt_leads'], [
                        'id'           => $newId,
                        'name'         => $name,
                        'phone'        => $phone,
                        'email'        => $email,
                        'service_type' => $serviceType,
                        'source'       => $source,
                        'budget'       => $budget,
                        'status'       => 'new',
                        'call_outcome' => '',
                        'follow_up_at' => '',
                        'sla_due_at'   => $slaDueAt,
                        'notes'        => $notes,
                        'created_at'   => date('Y-m-d H:i:s'),
                    ]);
                }
                $flashMsg = "Lead '{$name}' added with a 10-minute calling SLA.";
            }
        } elseif ($action === 'update_call') {
            $leadId     = (int)($_POST['lead_id'] ?? 0);
            $outcome    = trim((string)($_POST['call_outcome'] ?? ''));
            $newStatus  = trim((string)($_POST['status'] ?? 'follow_up'));
            $followUpRaw = trim((string)($_POST['follow_up_at'] ?? ''));
            $followUpAt = $followUpRaw !== '' ? str_replace('T', ' ', $followUpRaw) . ':00' : null;
            $budget     = max(0.0, (float)($_POST['budget'] ?? 0));
            $notes      = trim((string)($_POST['notes'] ?? ''));

            if (!isset($statusLabels[$newStatus])) {
                $newStatus = 'follow_up';
            }

            if ($leadId <= 0) {
                $flashMsg = 'Invalid lead selected.';
                $flashType = 'danger';
            } else {
                $updated = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare(
                            'UPDATE leads
                             SET status = :st, call_outcome = :oc, follow_up_at = :fu, budget = :b, notes = :nt
                             WHERE id = :id'
                        );
                        $stmt->execute([
                            ':st' => $newStatus,
                            ':oc' => $outcome !== '' ? $outcome : null,
                            ':fu' => $followUpAt,
                            ':b'  => $budget,
                            ':nt' => $notes !== '' ? $notes : null,
                            ':id' => $leadId,
                        ]);
                        $pdo->prepare(
                            "UPDATE calling_tasks SET status = 'completed' WHERE lead_id = :id AND status IN ('pending','overdue')"
                        )->execute([':id' => $leadId]);
                        $updated = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Leads Update] ' . $e->getMessage());
                    }
                }
                if (!$updated) {
                    foreach ($_SESSION['sbl_mkt_leads'] as &$item) {
                        if ((int)($item['id'] ?? 0) === $leadId) {
                            $item['status']       = $newStatus;
                            $item['call_outcome'] = $outcome;
                            $item['follow_up_at'] = $followUpAt ?? '';
                            $item['budget']       = $budget;
                            $item['notes']        = $notes;
                            break;
                        }
                    }
                    unset($item);
                }
                $label = $statusLabels[$newStatus][0];
                $flashMsg = "Lead #{$leadId} updated to '{$label}'.";
            }
        }
    }
}

$allLeads = sbl_query_all('SELECT * FROM leads ORDER BY id DESC LIMIT 200');
if (empty($allLeads)) {
    $allLeads = $_SESSION['sbl_mkt_leads'];
}

// KPI counts
$stats = [
    'total'        => count($allLeads),
    'new'          => 0,
    'follow_up'    => 0,
    'qualified'    => 0,
    'not_answered' => 0,
];
foreach ($allLeads as $row) {
    $st = (string)($row['status'] ?? 'new');
    if ($st === 'new') {
        $stats['new']++;
    } elseif ($st === 'follow_up') {
        $stats['follow_up']++;
    } elseif (in_array($st, ['qualified', 'quoted', 'negotiation', 'confirmed', 'won'], true)) {
        $stats['qualified']++;
    } elseif (in_array($st, ['not_answered', 'not_interested'], true)) {
        $stats['not_answered']++;
    }
}

// Filters
$filterStatus = trim((string)($_GET['status'] ?? 'all'));
$searchQuery  = trim((string)($_GET['q'] ?? ''));

$leads = array_values(array_filter($allLeads, static function (array $row) use ($filterStatus, $searchQuery): bool {
    $st = (string)($row['status'] ?? 'new');
    if ($filterStatus !== 'all' && $st !== $filterStatus) {
        return false;
    }
    if ($searchQuery !== '') {
        $haystack = strtolower(($row['name'] ?? '') . ' ' . ($row['phone'] ?? '') . ' ' . ($row['service_type'] ?? '') . ' ' . ($row['source'] ?? ''));
        if (!str_contains($haystack, strtolower($searchQuery))) {
            return false;
        }
    }
    return true;
}));

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-telephone-outbound-fill text-primary me-2"></i>Leads Management &amp; Telecaller SLA</h1>
    <p class="small text-secondary mb-0">10-Minute Calling SLA, call outcomes, follow-up schedule &amp; direct handoff to Sales Team.</p>
  </div>
  <div class="d-flex gap-2">
    <a href="sales_portal.php" class="btn btn-outline-danger btn-sm"><i class="bi bi-cart-check me-1"></i> Sales Pipeline</a>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
  </div>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<!-- KPI Strip -->
<div class="row g-3 mb-4">
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Total Leads</div>
      <div class="h4 fw-bold mb-0"><?= $stats['total'] ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card border-danger">
      <div class="small text-danger">New / Call Due</div>
      <div class="h4 fw-bold text-danger mb-0"><?= $stats['new'] ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Follow-Up</div>
      <div class="h4 fw-bold text-warning mb-0"><?= $stats['follow_up'] ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Sent to Sales</div>
      <div class="h4 fw-bold text-success mb-0"><?= $stats['qualified'] ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Closed / Unans.</div>
      <div class="h4 fw-bold text-secondary mb-0"><?= $stats['not_answered'] ?></div>
    </div>
  </div>
  <div class="col-6 col-md-4 col-xl-2">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">SLA Target</div>
      <div class="h4 fw-bold text-primary mb-0">10 Min</div>
    </div>
  </div>
</div>

<!-- Add New Lead Form -->
<div class="sbl-panel mb-4 border-primary">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-person-plus-fill text-primary me-2"></i>Add New Enquiry / Lead</h2>
    <span class="badge bg-primary-subtle text-primary">Auto 10-Min SLA Timer</span>
  </div>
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
      <label class="form-label small fw-semibold text-secondary mb-1">Service / Requirement</label>
      <select name="service_type" class="form-select form-select-sm">
        <option>Website Development</option>
        <option>Mobile App Development</option>
        <option>AI Agent Automation</option>
        <option>Digital Marketing / Ads</option>
        <option>ERP / Custom Software</option>
        <option>Loan / DSA Service</option>
        <option>Other</option>
      </select>
    </div>
    <div class="col-md-3">
      <label class="form-label small fw-semibold text-secondary mb-1">Lead Source</label>
      <select name="source" class="form-select form-select-sm">
        <option>Meta Ads (FB + IG)</option>
        <option>Google Search Ads</option>
        <option>WhatsApp</option>
        <option>Website Form</option>
        <option>Direct Call</option>
        <option>Referral</option>
        <option>Manual Entry</option>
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
      <label class="form-label small fw-semibold text-secondary mb-1">Initial Notes / Requirement</label>
      <input type="text" name="notes" class="form-control form-control-sm" placeholder="Short enquiry details...">
    </div>
    <div class="col-md-2 d-flex align-items-end">
      <button type="submit" class="btn btn-primary btn-sm fw-semibold w-100">
        <i class="bi bi-plus-lg me-1"></i> Add Lead
      </button>
    </div>
  </form>
</div>

<!-- Filter & Search Bar -->
<div class="sbl-panel mb-4">
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-list-ul text-dark me-2"></i>All Leads &amp; Calling Queue</h2>
    <form method="get" action="telecaller_portal.php" class="d-flex flex-wrap gap-2">
      <select name="status" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
        <option value="all" <?= $filterStatus === 'all' ? 'selected' : '' ?>>All Statuses</option>
        <option value="new" <?= $filterStatus === 'new' ? 'selected' : '' ?>>New · Call Due</option>
        <option value="follow_up" <?= $filterStatus === 'follow_up' ? 'selected' : '' ?>>Follow-Up</option>
        <option value="qualified" <?= $filterStatus === 'qualified' ? 'selected' : '' ?>>Sent to Sales</option>
        <option value="not_answered" <?= $filterStatus === 'not_answered' ? 'selected' : '' ?>>Not Answered</option>
        <option value="not_interested" <?= $filterStatus === 'not_interested' ? 'selected' : '' ?>>Not Interested</option>
      </select>
      <div class="input-group input-group-sm" style="width:220px;">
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
      <i class="bi bi-telephone-x fs-3 d-block mb-1 opacity-50"></i>
      No leads found. Add a new enquiry above or capture leads from Digital Marketing.
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light">
          <tr>
            <th>#</th>
            <th>Customer &amp; Phone</th>
            <th>Service / Source</th>
            <th>Budget</th>
            <th>SLA / Follow-Up</th>
            <th>Status</th>
            <th>Notes / Outcome</th>
            <th class="text-end">Actions</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($leads as $idx => $l):
            $lid = (int)($l['id'] ?? ($idx + 1));
            $phoneDigits = preg_replace('/[^0-9+]/', '', (string)($l['phone'] ?? ''));
            $waDigits = preg_replace('/[^0-9]/', '', (string)($l['phone'] ?? ''));
            if (strlen($waDigits) === 10) {
                $waDigits = '91' . $waDigits;
            }
            $st = (string)($l['status'] ?? 'new');
            [$stLabel, $stCls] = $statusLabels[$st] ?? [ucfirst($st), 'bg-secondary-subtle text-secondary'];
            $slaIso = !empty($l['sla_due_at']) ? date('c', strtotime((string)$l['sla_due_at'])) : '';
            $payload = json_encode([
                'id'           => $lid,
                'name'         => $l['name'] ?? '',
                'phone'        => $l['phone'] ?? '',
                'status'       => $st,
                'call_outcome' => $l['call_outcome'] ?? '',
                'follow_up_at' => !empty($l['follow_up_at']) ? date('Y-m-d\TH:i', strtotime((string)$l['follow_up_at'])) : '',
                'budget'       => (float)($l['budget'] ?? 0),
                'notes'        => $l['notes'] ?? '',
            ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
          ?>
            <tr>
              <td class="text-secondary"><?= $lid ?></td>
              <td>
                <div class="fw-semibold"><?= e($l['name'] ?? '—') ?></div>
                <div class="text-secondary" style="font-size:0.74rem;"><?= e($l['phone'] ?? '—') ?></div>
              </td>
              <td>
                <div><?= e($l['service_type'] ?? 'General') ?></div>
                <span class="badge bg-light text-dark border" style="font-size:0.66rem;"><?= e($l['source'] ?? 'manual') ?></span>
              </td>
              <td><?= (float)($l['budget'] ?? 0) > 0 ? '₹' . number_format((float)$l['budget']) : '—' ?></td>
              <td>
                <?php if ($st === 'new' && $slaIso !== ''): ?>
                  <span class="badge bg-warning-subtle text-dark sbl-sla-timer" data-due="<?= e($slaIso) ?>">Checking...</span>
                <?php elseif (!empty($l['follow_up_at'])): ?>
                  <span class="badge bg-info-subtle text-info">
                    <i class="bi bi-clock me-1"></i><?= e(date('d M, h:i A', strtotime((string)$l['follow_up_at']))) ?>
                  </span>
                <?php else: ?>
                  <span class="text-secondary">—</span>
                <?php endif; ?>
              </td>
              <td><span class="badge <?= $stCls ?>"><?= e($stLabel) ?></span></td>
              <td style="max-width:200px;">
                <?php if (!empty($l['call_outcome'])): ?>
                  <div class="fw-semibold text-truncate" style="font-size:0.74rem;"><?= e($l['call_outcome']) ?></div>
                <?php endif; ?>
                <div class="text-secondary text-truncate" style="font-size:0.72rem;"><?= e($l['notes'] ?? '—') ?></div>
              </td>
              <td class="text-end text-nowrap">
                <?php if ($phoneDigits !== ''): ?>
                  <a href="tel:<?= e($phoneDigits) ?>" class="btn btn-outline-primary btn-sm py-0 px-2" title="Call">
                    <i class="bi bi-telephone-fill"></i>
                  </a>
                <?php endif; ?>
                <?php if ($waDigits !== ''): ?>
                  <a href="https://wa.me/<?= e($waDigits) ?>" target="_blank" rel="noopener noreferrer" class="btn btn-outline-success btn-sm py-0 px-2" title="WhatsApp">
                    <i class="bi bi-whatsapp"></i>
                  </a>
                <?php endif; ?>
                <button type="button" class="btn btn-dark btn-sm py-0 px-2" data-lead="<?= e($payload) ?>" onclick="openCallModal(this)">
                  <i class="bi bi-pencil-square me-1"></i> Update
                </button>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<!-- Call Outcome & Follow-Up Modal -->
<div class="modal fade" id="callModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog">
    <form method="post" action="telecaller_portal.php" class="modal-content">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="update_call">
      <input type="hidden" name="lead_id" id="mLeadId">
      <div class="modal-header">
        <h5 class="modal-title fw-bold" id="mTitle">Log Call Outcome</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body row g-2 small">
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Call Outcome</label>
          <select name="call_outcome" id="mOutcome" class="form-select form-select-sm" onchange="syncStatusFromOutcome()">
            <option value="Interested — Sent to Sales">Interested — Send to Sales Team</option>
            <option value="Follow-Up Requested">Follow-Up Requested</option>
            <option value="Call Back Later">Call Back Later</option>
            <option value="Not Answered / Busy">Not Answered / Busy</option>
            <option value="Switched Off / Out of Reach">Switched Off / Out of Reach</option>
            <option value="Wrong Number">Wrong Number</option>
            <option value="Not Interested">Not Interested</option>
          </select>
        </div>
        <div class="col-6">
          <label class="form-label fw-semibold text-secondary mb-1">Lead Status</label>
          <select name="status" id="mStatus" class="form-select form-select-sm">
            <option value="qualified">Sent to Sales</option>
            <option value="follow_up">Follow-Up</option>
            <option value="new">New · Call Due</option>
            <option value="not_answered">Not Answered</option>
            <option value="not_interested">Not Interested</option>
          </select>
        </div>
        <div class="col-6">
          <label class="form-label fw-semibold text-secondary mb-1">Est. Budget (₹)</label>
          <input type="number" step="0.01" min="0" name="budget" id="mBudget" class="form-control form-control-sm">
        </div>
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Next Follow-Up Date &amp; Time</label>
          <input type="datetime-local" name="follow_up_at" id="mFollowUp" class="form-control form-control-sm">
        </div>
        <div class="col-12">
          <label class="form-label fw-semibold text-secondary mb-1">Call Notes / Requirements</label>
          <textarea name="notes" id="mNotes" class="form-control form-control-sm" rows="3" placeholder="Customer requirements, decision timeline, callback notes..."></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-secondary btn-sm" data-bs-dismiss="modal">Cancel</button>
        <button type="submit" class="btn btn-primary btn-sm fw-semibold">
          <i class="bi bi-check2-circle me-1"></i> Save Call Log
        </button>
      </div>
    </form>
  </div>
</div>

<script>
  // Live 10-Minute Calling SLA Countdown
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

  // Call Outcome Modal
  function syncStatusFromOutcome() {
    const o = document.getElementById('mOutcome').value;
    const s = document.getElementById('mStatus');
    if (o.startsWith('Interested')) s.value = 'qualified';
    else if (o.startsWith('Follow-Up') || o.startsWith('Call Back')) s.value = 'follow_up';
    else if (o.startsWith('Not Answered') || o.startsWith('Switched Off')) s.value = 'not_answered';
    else s.value = 'not_interested';
  }

  window.openCallModal = function (btn) {
    const d = JSON.parse(btn.getAttribute('data-lead') || '{}');
    document.getElementById('mLeadId').value = d.id || 0;
    document.getElementById('mTitle').textContent = 'Call Log — ' + (d.name || '') + ' (' + (d.phone || '') + ')';
    document.getElementById('mStatus').value = d.status || 'follow_up';
    document.getElementById('mBudget').value = d.budget || 0;
    document.getElementById('mFollowUp').value = d.follow_up_at || '';
    document.getElementById('mNotes').value = d.notes || '';
    if (d.call_outcome) {
      const sel = document.getElementById('mOutcome');
      for (const opt of sel.options) {
        if (opt.value === d.call_outcome) { sel.value = opt.value; break; }
      }
    }
    new bootstrap.Modal(document.getElementById('callModal')).show();
  };
</script>

<?php require __DIR__ . '/includes/footer.php'; ?>
