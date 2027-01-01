<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
require_once __DIR__ . '/app/Services/WebsiteLeadStore.php';
sbl_require_portal('manager', null, 'Manager Portal');

$pageTitle = 'Manager Portal — ' . APP_NAME;
$activePage = 'manager';
$flashMsg = '';
$flashType = 'success';

$_SESSION['sbl_projects'] = $_SESSION['sbl_projects'] ?? [];
$_SESSION['sbl_payments'] = $_SESSION['sbl_payments'] ?? [];
$_SESSION['sbl_mkt_leads'] = $_SESSION['sbl_mkt_leads'] ?? [];
$_SESSION['sbl_amc_clients'] = $_SESSION['sbl_amc_clients'] ?? [];
$_SESSION['sbl_amc_tickets'] = $_SESSION['sbl_amc_tickets'] ?? [];
$_SESSION['sbl_manager_tasks'] = $_SESSION['sbl_manager_tasks'] ?? [];

$tracks = sbl_all_tracks();

$taskDepts = [
    'web'        => 'Website Development',
    'app'        => 'App Development',
    'erp'        => 'Software Development',
    'ai_agent'   => 'AI Agent Automation',
    'marketing'  => 'Digital Marketing',
    'telecaller' => 'Lead Management',
    'sales'      => 'Sales Team',
    'amc'        => 'AMC Support',
    'recruiter'  => 'HR / Recruiter',
    'general'    => 'General Office',
];

$taskPriorityMap = [
    'high'   => ['High', 'bg-danger text-white'],
    'medium' => ['Medium', 'bg-warning-subtle text-dark'],
    'low'    => ['Low', 'bg-light text-dark border'],
];

$taskStatusMap = [
    'pending'     => ['Pending', 'bg-warning-subtle text-dark'],
    'in_progress' => ['In Progress', 'bg-primary-subtle text-primary'],
    'done'        => ['Done', 'bg-success-subtle text-success'],
];

$tabs = [
    'overview'   => ['Overview', 'bi-speedometer2'],
    'payments'   => ['Payments & Closures', 'bi-cash-coin'],
    'operations' => ['Operations & Follow-Ups', 'bi-diagram-3-fill'],
    'tasks'      => ['Tasks & Approvals', 'bi-check2-square'],
    'team'       => ['Team & Recruiting', 'bi-person-check-fill'],
];

$activeTab = trim((string)($_GET['tab'] ?? 'overview'));
if (!isset($tabs[$activeTab])) {
    $activeTab = 'overview';
}

$filterTrack = trim((string)($_GET['track'] ?? ''));
if ($filterTrack !== '' && !isset($tracks[$filterTrack])) {
    $filterTrack = '';
}
$searchQ = trim((string)($_GET['q'] ?? ''));

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if ($action === 'move_amc') {
            $clientName  = trim((string)($_POST['client_name'] ?? ''));
            $clientPhone = trim((string)($_POST['client_phone'] ?? ''));
            $trackKey    = isset($tracks[$_POST['track'] ?? '']) ? (string)$_POST['track'] : 'web';
            $serviceType = $tracks[$trackKey]['service'];
            $amcEnd      = date('Y-m-d', strtotime('+1 year'));
            if ($clientName !== '') {
                $saved = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            'INSERT INTO existing_clients (client_name, service_type, track, phone, amc_end_date, status, created_at)
                             VALUES (:cn, :st, :tr, :ph, :ed, :s, NOW())'
                        )->execute([
                            ':cn' => $clientName,
                            ':st' => $serviceType,
                            ':tr' => $trackKey,
                            ':ph' => $clientPhone !== '' ? $clientPhone : null,
                            ':ed' => $amcEnd,
                            ':s'  => 'active',
                        ]);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Manager AMC] ' . $e->getMessage());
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
                        'amc_fee'      => 0,
                        'status'       => 'active',
                        'notes'        => 'Moved from Manager Dashboard',
                        'created_at'   => date('Y-m-d H:i:s'),
                    ]);
                }
                $flashMsg = "Client '{$clientName}' moved to {$tracks[$trackKey]['label']} AMC (valid till {$amcEnd}).";
                $activeTab = 'payments';
            }
        } elseif ($action === 'add_task') {
            $title   = trim((string)($_POST['title'] ?? ''));
            $dept    = isset($taskDepts[$_POST['department'] ?? '']) ? (string)$_POST['department'] : 'general';
            $prio    = isset($taskPriorityMap[$_POST['priority'] ?? '']) ? (string)$_POST['priority'] : 'medium';
            $dueDate = trim((string)($_POST['due_date'] ?? ''));
            if ($dueDate !== '' && strtotime($dueDate) === false) {
                $dueDate = '';
            }
            $notes = trim((string)($_POST['notes'] ?? ''));

            if ($title === '') {
                $flashMsg = 'Task title is required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            "INSERT INTO manager_tasks (title, department, priority, due_date, status, notes, created_at)
                             VALUES (:t, :d, :p, :dd, 'pending', :n, NOW())"
                        )->execute([
                            ':t'  => $title,
                            ':d'  => $dept,
                            ':p'  => $prio,
                            ':dd' => $dueDate !== '' ? $dueDate : null,
                            ':n'  => $notes !== '' ? $notes : null,
                        ]);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Manager Task Add] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    $tid = count($_SESSION['sbl_manager_tasks']) + 1;
                    array_unshift($_SESSION['sbl_manager_tasks'], [
                        'id'         => $tid,
                        'title'      => $title,
                        'department' => $dept,
                        'priority'   => $prio,
                        'due_date'   => $dueDate,
                        'status'     => 'pending',
                        'notes'      => $notes,
                        'created_at' => date('Y-m-d H:i:s'),
                    ]);
                }
                $flashMsg = "Task '{$title}' assigned to {$taskDepts[$dept]}.";
            }
            $activeTab = 'tasks';
        } elseif ($action === 'update_task_status') {
            $tid = (int)($_POST['task_id'] ?? 0);
            $newSt = isset($taskStatusMap[$_POST['status'] ?? '']) ? (string)$_POST['status'] : 'pending';
            $updated = false;
            if ($tid > 0 && $pdo) {
                try {
                    $stmt = $pdo->prepare('UPDATE manager_tasks SET status = :st WHERE id = :id');
                    $stmt->execute([':st' => $newSt, ':id' => $tid]);
                    $updated = $stmt->rowCount() > 0;
                } catch (Throwable $e) {
                    error_log('[SBL Manager Task Update] ' . $e->getMessage());
                }
            }
            if (!$updated && $tid > 0) {
                foreach ($_SESSION['sbl_manager_tasks'] as &$tk) {
                    if ((int)($tk['id'] ?? 0) === $tid) {
                        $tk['status'] = $newSt;
                        $updated = true;
                        break;
                    }
                }
                unset($tk);
            }
            $flashMsg = $updated ? "Task #{$tid} updated to '{$taskStatusMap[$newSt][0]}'." : 'Unable to update task.';
            $flashType = $updated ? 'success' : 'danger';
            $activeTab = 'tasks';
        } elseif ($action === 'delete_task') {
            $tid = (int)($_POST['task_id'] ?? 0);
            if ($tid > 0 && $pdo) {
                try {
                    $pdo->prepare('DELETE FROM manager_tasks WHERE id = :id')->execute([':id' => $tid]);
                } catch (Throwable $e) {
                    error_log('[SBL Manager Task Delete] ' . $e->getMessage());
                }
            }
            $_SESSION['sbl_manager_tasks'] = array_values(array_filter(
                $_SESSION['sbl_manager_tasks'],
                static fn(array $tk): bool => (int)($tk['id'] ?? 0) !== $tid
            ));
            $flashMsg = "Task #{$tid} removed.";
            $activeTab = 'tasks';
        }
    }
}

// Fetch live datasets (MySQL with safe session fallback — NO salaries/payroll/CEO P&L loaded!)
$allProjects = sbl_query_all('SELECT * FROM projects ORDER BY id DESC LIMIT 300');
if (empty($allProjects)) {
    $allProjects = $_SESSION['sbl_projects'];
}

$allLeads = \App\Services\WebsiteLeadStore::mergedLeads(sbl_db(), $_SESSION['sbl_mkt_leads'], 'all');

$allAmc = sbl_query_all('SELECT * FROM existing_clients ORDER BY id DESC LIMIT 300');
if (empty($allAmc)) {
    $allAmc = $_SESSION['sbl_amc_clients'];
}

$allTickets = sbl_query_all('SELECT * FROM amc_tickets ORDER BY id DESC LIMIT 300');
if (empty($allTickets)) {
    $allTickets = $_SESSION['sbl_amc_tickets'];
}

$allTasks = sbl_query_all('SELECT * FROM manager_tasks ORDER BY id DESC LIMIT 200');
if (empty($allTasks)) {
    $allTasks = $_SESSION['sbl_manager_tasks'];
}

$staff = sbl_query_all(
    "SELECT u.id, u.name, u.email, u.phone, u.is_active, u.created_at,
            GROUP_CONCAT(r.name ORDER BY r.id SEPARATOR ', ') AS role_names
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     GROUP BY u.id, u.name, u.email, u.phone, u.is_active, u.created_at
     ORDER BY u.id DESC
     LIMIT 50"
);

// Categorize projects & compute KPIs
$paidProjects = [];
$awaitingProjects = [];
$inProgressProjects = [];
$totalDeal = 0.0;
$totalCollected = 0.0;
$totalPendingBal = 0.0;

$deptMatrix = [];
foreach ($tracks as $k => $m) {
    $deptMatrix[$k] = ['new' => 0, 'working' => 0, 'submitted' => 0, 'paid' => 0, 'collected' => 0.0];
}

foreach ($allProjects as $p) {
    $tk = sbl_resolve_project_track($p);
    $st = (string)($p['status'] ?? 'ready_to_start');
    if ($st === 'payment_completed') {
        $paidProjects[] = $p;
        $deal = (float)($p['deal_amount'] ?? 0);
        $col  = (float)($p['collected_amount'] ?? $deal);
        $totalDeal += $deal;
        $totalCollected += $col;
        $totalPendingBal += max(0.0, $deal - $col);
        $deptMatrix[$tk]['paid']++;
        $deptMatrix[$tk]['collected'] += $col;
    } elseif ($st === 'submitted') {
        $awaitingProjects[] = $p;
        $deptMatrix[$tk]['submitted']++;
    } else {
        $inProgressProjects[] = $p;
        if ($st === 'ready_to_start') {
            $deptMatrix[$tk]['new']++;
        } else {
            $deptMatrix[$tk]['working']++;
        }
    }
}

// Categorize leads
$openLeads = [];
$confirmedCount = 0;
$overdueSlaCount = 0;
$nowTs = time();
foreach ($allLeads as $ld) {
    $ls = (string)($ld['status'] ?? 'new');
    if ($ls === 'confirmed') {
        $confirmedCount++;
    }
    if (!in_array($ls, ['won', 'not_interested'], true)) {
        $openLeads[] = $ld;
        if ($ls === 'new' && !empty($ld['sla_due_at']) && strtotime((string)$ld['sla_due_at']) < $nowTs) {
            $overdueSlaCount++;
        }
    }
}

// AMC alerts & open tickets
$today = date('Y-m-d');
$soonCutoff = date('Y-m-d', strtotime('+30 days'));
$amcAlerts = [];
foreach ($allAmc as $cl) {
    $st = (string)($cl['status'] ?? 'active');
    $end = (string)($cl['amc_end_date'] ?? '');
    if ($st === 'expired' || $st === 'renewal_due' || ($end !== '' && $end <= $soonCutoff)) {
        $amcAlerts[] = $cl;
    }
}
$openTickets = array_values(array_filter(
    $allTickets,
    static fn(array $tk): bool => (string)($tk['status'] ?? 'open') !== 'resolved'
));

$pendingTasksCount = count(array_filter(
    $allTasks,
    static fn(array $tk): bool => (string)($tk['status'] ?? 'pending') !== 'done'
));

// Filters for Payments tab
$filteredPaid = array_values(array_filter($paidProjects, static function (array $p) use ($filterTrack, $searchQ): bool {
    if ($filterTrack !== '' && sbl_resolve_project_track($p) !== $filterTrack) return false;
    if ($searchQ !== '') {
        $hay = strtolower((string)($p['title'] ?? '') . ' ' . (string)($p['client_name'] ?? '') . ' ' . (string)($p['payment_note'] ?? ''));
        if (!str_contains($hay, strtolower($searchQ))) return false;
    }
    return true;
}));

$filteredInProgress = array_values(array_filter($inProgressProjects, static function (array $p) use ($filterTrack): bool {
    return $filterTrack === '' || sbl_resolve_project_track($p) === $filterTrack;
}));

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-briefcase-fill text-success me-2"></i>Manager Portal</h1>
    <p class="small text-secondary mb-0">
      Track completed project payments, pipeline execution, department delivery, AMC renewals, tasks &amp; HR recruiting.
    </p>
  </div>
  <div class="d-flex flex-wrap gap-2">
    <a href="recruiter_portal.php" class="btn btn-dark btn-sm"><i class="bi bi-person-check-fill me-1"></i> Job Recruiter Portal</a>
    <?php if (sbl_can_access_portal('sales')): ?>
      <a href="sales_portal.php" class="btn btn-outline-success btn-sm"><i class="bi bi-cart-check me-1"></i> Sales Mgmt</a>
    <?php endif; ?>
    <?php if (sbl_can_access_portal('developer')): ?>
      <a href="developer_portal.php" class="btn btn-outline-dark btn-sm"><i class="bi bi-diagram-3 me-1"></i> Departments</a>
    <?php endif; ?>
    <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> Home</a>
  </div>
</div>

<!-- Manager Options Tabs -->
<div class="bg-white border rounded-4 p-2 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-2 shadow-sm">
  <div class="d-flex flex-wrap gap-1">
    <?php foreach ($tabs as $tk => [$tLabel, $tIcon]): ?>
      <a href="manager_portal.php?tab=<?= e($tk) ?>"
         class="btn btn-sm fw-semibold <?= $activeTab === $tk ? 'btn-dark' : 'btn-light text-dark border' ?>">
        <i class="bi <?= e($tIcon) ?> me-1"></i><?= e($tLabel) ?>
        <?php if ($tk === 'payments' && count($awaitingProjects) > 0): ?>
          <span class="badge bg-warning text-dark ms-1"><?= count($awaitingProjects) ?></span>
        <?php elseif ($tk === 'tasks' && $pendingTasksCount > 0): ?>
          <span class="badge bg-primary ms-1"><?= $pendingTasksCount ?></span>
        <?php endif; ?>
      </a>
    <?php endforeach; ?>
  </div>
  <span class="badge bg-success-subtle text-success px-2 py-1">Operations Hub</span>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<!-- Top KPI Strip -->
<div class="row g-3 mb-4">
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card border-success">
      <div class="small text-secondary">Money Collected</div>
      <div class="h4 fw-bold text-success mb-1">₹<?= number_format($totalCollected, 2) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;"><?= count($paidProjects) ?> payment-completed project(s)</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card border-primary">
      <div class="small text-secondary">Active Pipeline &amp; Execution</div>
      <div class="h4 fw-bold text-primary mb-1"><?= count($inProgressProjects) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;"><?= count($openLeads) ?> open leads · <?= $confirmedCount ?> confirmed</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card border-warning">
      <div class="small text-secondary">Awaiting Collection</div>
      <div class="h4 fw-bold text-warning mb-1"><?= count($awaitingProjects) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Balance on closed: ₹<?= number_format($totalPendingBal, 2) ?></div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card <?= (count($amcAlerts) + count($openTickets) + $overdueSlaCount) > 0 ? 'border-danger' : '' ?>">
      <div class="small text-secondary">Alerts &amp; Open Tasks</div>
      <div class="h4 fw-bold text-dark mb-1"><?= count($amcAlerts) + count($openTickets) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;"><?= $overdueSlaCount ?> SLA overdue · <?= $pendingTasksCount ?> tasks</div>
    </div>
  </div>
</div>

<?php if ($activeTab === 'overview'): ?>
  <!-- End-to-End Operations Pipeline Strip -->
  <div class="bg-white border rounded-4 p-3 mb-4 shadow-sm">
    <div class="small fw-bold text-uppercase text-secondary mb-2" style="letter-spacing:.04em;">End-to-End Office Pipeline</div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 small">
      <?php if (sbl_can_access_portal('telecaller')): ?>
        <a href="telecaller_portal.php" class="text-decoration-none badge bg-primary-subtle text-primary px-3 py-2">1. Open Leads (<?= count($openLeads) ?>)</a>
      <?php else: ?>
        <span class="badge bg-primary-subtle text-primary px-3 py-2">1. Open Leads (<?= count($openLeads) ?>)</span>
      <?php endif; ?>
      <i class="bi bi-arrow-right text-secondary"></i>
      <?php if (sbl_can_access_portal('sales')): ?>
        <a href="sales_portal.php" class="text-decoration-none badge bg-info-subtle text-info-emphasis px-3 py-2">2. Confirmed Sales (<?= $confirmedCount ?>)</a>
      <?php else: ?>
        <span class="badge bg-info-subtle text-info-emphasis px-3 py-2">2. Confirmed Sales (<?= $confirmedCount ?>)</span>
      <?php endif; ?>
      <i class="bi bi-arrow-right text-secondary"></i>
      <?php if (sbl_can_access_portal('developer')): ?>
        <a href="developer_portal.php" class="text-decoration-none badge bg-dark-subtle text-dark px-3 py-2">3. In Execution (<?= count($inProgressProjects) ?>)</a>
      <?php else: ?>
        <span class="badge bg-dark-subtle text-dark px-3 py-2">3. In Execution (<?= count($inProgressProjects) ?>)</span>
      <?php endif; ?>
      <i class="bi bi-arrow-right text-secondary"></i>
      <?php if (sbl_can_access_portal('sales')): ?>
        <a href="sales_portal.php#submitted-projects" class="text-decoration-none badge bg-warning-subtle text-dark px-3 py-2">4. Awaiting Payment (<?= count($awaitingProjects) ?>)</a>
      <?php else: ?>
        <span class="badge bg-warning-subtle text-dark px-3 py-2">4. Awaiting Payment (<?= count($awaitingProjects) ?>)</span>
      <?php endif; ?>
      <i class="bi bi-arrow-right text-secondary"></i>
      <a href="manager_portal.php?tab=payments" class="text-decoration-none badge bg-success text-white px-3 py-2">5. Paid (<?= count($paidProjects) ?>)</a>
      <i class="bi bi-arrow-right text-secondary"></i>
      <?php if (sbl_can_access_portal('amc')): ?>
        <a href="amc_portal.php" class="text-decoration-none badge bg-success-subtle text-success px-3 py-2">6. AMC (<?= count($allAmc) ?>)</a>
      <?php else: ?>
        <span class="badge bg-success-subtle text-success px-3 py-2">6. AMC (<?= count($allAmc) ?>)</span>
      <?php endif; ?>
    </div>
  </div>

  <!-- Department Execution Snapshot -->
  <div class="sbl-panel mb-4">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-diagram-3-fill text-dark me-2"></i>Department Delivery &amp; Collections Snapshot</h2>
      <?php if (sbl_can_access_portal('developer')): ?>
        <a href="developer_portal.php" class="btn btn-outline-dark btn-sm py-0">Departments Portal</a>
      <?php endif; ?>
    </div>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light"><tr><th>Department</th><th>New</th><th>Working</th><th>Submitted</th><th>Paid</th><th class="text-end">Collected</th><th class="text-end">Open</th></tr></thead>
        <tbody>
          <?php foreach ($tracks as $tk => $tm):
            $dm = $deptMatrix[$tk];
          ?>
            <tr>
              <td><i class="bi <?= e($tm['icon']) ?> text-<?= e($tm['color']) ?> me-1"></i><span class="fw-semibold"><?= e($tm['label']) ?></span></td>
              <td><?= $dm['new'] ?></td>
              <td><?= $dm['working'] ?></td>
              <td><?= $dm['submitted'] ?></td>
              <td><?= $dm['paid'] ?></td>
              <td class="text-end fw-bold text-success">₹<?= number_format($dm['collected'], 2) ?></td>
              <td class="text-end"><?= sbl_can_access_portal('developer', $tk) ? '<a href="developer_portal.php?track=' . e($tk) . '" class="btn btn-outline-secondary btn-sm py-0 px-2">View</a>' : '<span class="text-secondary">—</span>' ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>

  <!-- Quick Access Row incl. Job Recruiter Portal -->
  <div class="row g-3">
    <div class="col-md-6 col-xl-3">
      <a href="recruiter_portal.php" class="text-decoration-none">
        <div class="bg-white border rounded-4 p-3 h-100 shadow-sm d-flex align-items-center gap-3" style="border-left:4px solid #0f172a !important;">
          <div class="sbl-icon-box bg-dark-subtle text-dark"><i class="bi bi-person-check-fill"></i></div>
          <div><div class="fw-bold text-dark small">Job Recruiter Portal</div><div class="text-secondary" style="font-size:0.72rem;">Hiring, interviews &amp; onboarding</div></div>
        </div>
      </a>
    </div>
    <div class="col-md-6 col-xl-3">
      <a href="manager_portal.php?tab=payments" class="text-decoration-none">
        <div class="bg-white border rounded-4 p-3 h-100 shadow-sm d-flex align-items-center gap-3" style="border-left:4px solid #16a34a !important;">
          <div class="sbl-icon-box bg-success-subtle text-success"><i class="bi bi-cash-coin"></i></div>
          <div><div class="fw-bold text-dark small">Payments &amp; Closures</div><div class="text-secondary" style="font-size:0.72rem;"><?= count($awaitingProjects) ?> awaiting collection</div></div>
        </div>
      </a>
    </div>
    <div class="col-md-6 col-xl-3">
      <a href="manager_portal.php?tab=operations" class="text-decoration-none">
        <div class="bg-white border rounded-4 p-3 h-100 shadow-sm d-flex align-items-center gap-3" style="border-left:4px solid #2563eb !important;">
          <div class="sbl-icon-box bg-primary-subtle text-primary"><i class="bi bi-alarm-fill"></i></div>
          <div><div class="fw-bold text-dark small">SLA &amp; AMC Alerts</div><div class="text-secondary" style="font-size:0.72rem;"><?= $overdueSlaCount ?> overdue · <?= count($amcAlerts) ?> AMC due</div></div>
        </div>
      </a>
    </div>
    <div class="col-md-6 col-xl-3">
      <a href="manager_portal.php?tab=tasks" class="text-decoration-none">
        <div class="bg-white border rounded-4 p-3 h-100 shadow-sm d-flex align-items-center gap-3" style="border-left:4px solid #d97706 !important;">
          <div class="sbl-icon-box bg-warning-subtle text-warning-emphasis"><i class="bi bi-check2-square"></i></div>
          <div><div class="fw-bold text-dark small">Manager Tasks</div><div class="text-secondary" style="font-size:0.72rem;"><?= $pendingTasksCount ?> open action item(s)</div></div>
        </div>
      </a>
    </div>
  </div>

<?php elseif ($activeTab === 'payments'): ?>
  <!-- Completed Project Payments Table -->
  <div class="sbl-panel mb-4">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-check-circle-fill text-success me-2"></i>Completed Payments Sent by Sales</h2>
      <form method="get" class="d-flex flex-wrap gap-2">
        <input type="hidden" name="tab" value="payments">
        <select name="track" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Departments</option>
          <?php foreach ($tracks as $tk => $tm): ?>
            <option value="<?= e($tk) ?>" <?= $filterTrack === $tk ? 'selected' : '' ?>><?= e($tm['label']) ?></option>
          <?php endforeach; ?>
        </select>
        <input type="text" name="q" value="<?= e($searchQ) ?>" class="form-control form-control-sm" style="width:180px;" placeholder="Search project / client">
        <button type="submit" class="btn btn-outline-secondary btn-sm">Filter</button>
      </form>
    </div>
    <?php if (empty($filteredPaid)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">
        <i class="bi bi-wallet2 fs-3 d-block mb-1 opacity-50"></i>
        No completed project payments match yet. When Sales collects payment and submits it to Manager, it appears here.
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light">
            <tr><th>#</th><th>Project &amp; Client</th><th>Department</th><th>Deal</th><th>Collected</th><th>Balance</th><th>Method / Ref</th><th>Status</th><th class="text-end">AMC</th></tr>
          </thead>
          <tbody>
            <?php foreach ($filteredPaid as $idx => $p):
              $tk = sbl_resolve_project_track($p);
              $tMeta = $tracks[$tk];
              $deal = (float)($p['deal_amount'] ?? 0);
              $col  = (float)($p['collected_amount'] ?? $deal);
              $bal  = max(0.0, $deal - $col);
            ?>
              <tr>
                <td class="text-secondary"><?= $idx + 1 ?></td>
                <td>
                  <div class="fw-semibold"><?= e($p['title'] ?? '—') ?></div>
                  <div class="text-secondary" style="font-size:0.72rem;"><?= e($p['client_name'] ?? '') ?><?php if (!empty($p['client_phone'])): ?> · <?= e($p['client_phone']) ?><?php endif; ?></div>
                </td>
                <td><span class="badge bg-<?= e($tMeta['color']) ?>-subtle text-<?= e($tMeta['color']) ?>"><?= e($tMeta['short']) ?></span></td>
                <td>₹<?= number_format($deal, 2) ?></td>
                <td class="fw-bold text-success">₹<?= number_format($col, 2) ?></td>
                <td class="<?= $bal > 0 ? 'text-danger fw-semibold' : 'text-secondary' ?>">₹<?= number_format($bal, 2) ?></td>
                <td>
                  <span class="badge bg-light text-dark border"><?= e(strtoupper((string)($p['payment_method'] ?? 'UPI'))) ?></span>
                  <?php if (!empty($p['payment_note'])): ?><div class="text-secondary" style="font-size:0.68rem;"><?= e($p['payment_note']) ?></div><?php endif; ?>
                </td>
                <td><span class="badge bg-success text-white">Completed</span></td>
                <td class="text-end">
                  <form method="post" action="manager_portal.php?tab=payments" class="d-inline">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="move_amc">
                    <input type="hidden" name="track" value="<?= e($tk) ?>">
                    <input type="hidden" name="client_name" value="<?= e($p['client_name'] ?? $p['title'] ?? 'Client') ?>">
                    <input type="hidden" name="client_phone" value="<?= e($p['client_phone'] ?? '') ?>">
                    <button type="submit" class="btn btn-outline-success btn-sm py-0 px-2"><i class="bi bi-shield-plus"></i> AMC</button>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>

  <!-- Submitted Projects Awaiting Collection -->
  <div class="sbl-panel">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-hourglass-split text-warning me-2"></i>Submitted Projects — Awaiting Sales Collection</h2>
      <?php if (sbl_can_access_portal('sales')): ?>
        <a href="sales_portal.php#submitted-projects" class="btn btn-outline-success btn-sm py-0">Open Sales Collection</a>
      <?php endif; ?>
    </div>
    <?php if (empty($awaitingProjects)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No submitted projects awaiting payment collection right now.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>Project</th><th>Client</th><th>Department</th><th>Deal Value</th><th>Status</th></tr></thead>
          <tbody>
            <?php foreach ($awaitingProjects as $ap):
              $tMeta = $tracks[sbl_resolve_project_track($ap)];
            ?>
              <tr>
                <td class="fw-semibold"><?= e($ap['title'] ?? '—') ?></td>
                <td><?= e($ap['client_name'] ?? '—') ?></td>
                <td><span class="badge bg-<?= e($tMeta['color']) ?>-subtle text-<?= e($tMeta['color']) ?>"><?= e($tMeta['label']) ?></span></td>
                <td>₹<?= number_format((float)($ap['deal_amount'] ?? 0), 2) ?></td>
                <td><span class="badge bg-warning-subtle text-dark">Pending Collection</span></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>

<?php elseif ($activeTab === 'operations'): ?>
  <!-- Projects In Execution -->
  <div class="sbl-panel mb-4">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-kanban-fill text-primary me-2"></i>Active Projects Across Departments</h2>
      <form method="get" class="d-flex gap-2">
        <input type="hidden" name="tab" value="operations">
        <select name="track" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Departments</option>
          <?php foreach ($tracks as $tk => $tm): ?>
            <option value="<?= e($tk) ?>" <?= $filterTrack === $tk ? 'selected' : '' ?>><?= e($tm['label']) ?></option>
          <?php endforeach; ?>
        </select>
      </form>
    </div>
    <?php if (empty($filteredInProgress)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No active projects in execution right now.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>#</th><th>Project</th><th>Client</th><th>Department</th><th>Stage</th><th class="text-end">Portal</th></tr></thead>
          <tbody>
            <?php foreach ($filteredInProgress as $idx => $pr):
              $tk = sbl_resolve_project_track($pr);
              $tm = $tracks[$tk];
            ?>
              <tr>
                <td><?= $idx + 1 ?></td>
                <td class="fw-semibold"><?= e($pr['title'] ?? '—') ?></td>
                <td><?= e($pr['client_name'] ?? '—') ?></td>
                <td><span class="badge bg-<?= e($tm['color']) ?>-subtle text-<?= e($tm['color']) ?>"><?= e($tm['short']) ?></span></td>
                <td><span class="badge bg-primary-subtle text-primary"><?= e(ucwords(str_replace('_', ' ', (string)($pr['status'] ?? 'ready_to_start')))) ?></span></td>
                <td class="text-end"><?= sbl_can_access_portal('developer', $tk) ? '<a href="developer_portal.php?track=' . e($tk) . '" class="btn btn-outline-dark btn-sm py-0 px-2">Open</a>' : '<span class="text-secondary">—</span>' ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>

  <div class="row g-3">
    <!-- AMC Renewal Alerts -->
    <div class="col-lg-6">
      <div class="sbl-panel h-100">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-bold mb-0"><i class="bi bi-shield-exclamation text-warning me-2"></i>AMC Renewals Due / Expiring</h2>
          <?php if (sbl_can_access_portal('amc')): ?>
            <a href="amc_portal.php" class="btn btn-outline-secondary btn-sm py-0">AMC Portal</a>
          <?php endif; ?>
        </div>
        <?php if (empty($amcAlerts)): ?>
          <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No AMC contracts overdue or expiring within 30 days.</div>
        <?php else: ?>
          <div class="table-responsive">
            <table class="table table-sm small mb-0">
              <thead class="table-light"><tr><th>Client</th><th>Department</th><th>End Date</th><th>Status</th></tr></thead>
              <tbody>
                <?php foreach ($amcAlerts as $cl):
                  $tk = sbl_track_from_service((string)($cl['service_type'] ?? ''));
                  $tk = isset($tracks[(string)($cl['track'] ?? '')]) ? (string)$cl['track'] : $tk;
                ?>
                  <tr>
                    <td class="fw-semibold"><?= e($cl['client_name'] ?? '—') ?></td>
                    <td><?= e($tracks[$tk]['short']) ?></td>
                    <td><?= e($cl['amc_end_date'] ?? '—') ?></td>
                    <td><?= sbl_can_access_portal('amc', $tk) ? '<a href="amc_portal.php?track=' . e($tk) . '" class="badge bg-warning-subtle text-dark text-decoration-none">Follow Up</a>' : '<span class="badge bg-warning-subtle text-dark">Due</span>' ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    </div>

    <!-- Open Support Tickets -->
    <div class="col-lg-6">
      <div class="sbl-panel h-100">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-bold mb-0"><i class="bi bi-ticket-detailed-fill text-danger me-2"></i>Open Support Tickets</h2>
          <span class="badge bg-danger-subtle text-danger"><?= count($openTickets) ?> open</span>
        </div>
        <?php if (empty($openTickets)): ?>
          <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No open AMC support tickets right now.</div>
        <?php else: ?>
          <div class="table-responsive">
            <table class="table table-sm small mb-0">
              <thead class="table-light"><tr><th>Client</th><th>Issue</th><th>Priority</th><th>Dept</th></tr></thead>
              <tbody>
                <?php foreach ($openTickets as $tk):
                  $tKey = isset($tracks[(string)($tk['track'] ?? '')]) ? (string)$tk['track'] : 'web';
                ?>
                  <tr>
                    <td class="fw-semibold"><?= e($tk['client_name'] ?? '—') ?></td>
                    <td><?= e($tk['subject'] ?? '—') ?></td>
                    <td><span class="badge <?= ($tk['priority'] ?? '') === 'high' ? 'bg-danger text-white' : 'bg-warning-subtle text-dark' ?>"><?= e(ucfirst((string)($tk['priority'] ?? 'medium'))) ?></span></td>
                    <td><?= sbl_can_access_portal('amc', $tKey) ? '<a href="amc_portal.php?track=' . e($tKey) . '" class="btn btn-outline-dark btn-sm py-0 px-2">' . e($tracks[$tKey]['short']) . '</a>' : '<span class="badge bg-light text-dark border">' . e($tracks[$tKey]['short']) . '</span>' ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>

<?php elseif ($activeTab === 'tasks'): ?>
  <!-- Assign Manager Task / Action Item -->
  <div class="sbl-panel mb-4 border-primary">
    <h2 class="h6 fw-bold mb-3"><i class="bi bi-plus-circle-fill text-primary me-2"></i>Assign Task / Approval / Follow-Up</h2>
    <form method="post" action="manager_portal.php?tab=tasks" class="row g-2 small">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="add_task">
      <div class="col-md-5">
        <label class="form-label text-secondary fw-semibold mb-1">Task / Action Item *</label>
        <input type="text" name="title" class="form-control form-control-sm" placeholder="e.g. Confirm client demo / Review sprint delivery" required>
      </div>
      <div class="col-md-3">
        <label class="form-label text-secondary fw-semibold mb-1">Department / Team</label>
        <select name="department" class="form-select form-select-sm">
          <?php foreach ($taskDepts as $dk => $dl): ?>
            <option value="<?= e($dk) ?>"><?= e($dl) ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-2">
        <label class="form-label text-secondary fw-semibold mb-1">Priority</label>
        <select name="priority" class="form-select form-select-sm">
          <?php foreach ($taskPriorityMap as $pk => [$pl]): ?>
            <option value="<?= e($pk) ?>" <?= $pk === 'medium' ? 'selected' : '' ?>><?= e($pl) ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-2">
        <label class="form-label text-secondary fw-semibold mb-1">Due Date</label>
        <input type="date" name="due_date" class="form-control form-control-sm">
      </div>
      <div class="col-md-10">
        <input type="text" name="notes" class="form-control form-control-sm" placeholder="Notes / acceptance criteria (optional)">
      </div>
      <div class="col-md-2">
        <button type="submit" class="btn btn-primary btn-sm w-100 fw-semibold">Add Task</button>
      </div>
    </form>
  </div>

  <!-- Tasks List -->
  <div class="sbl-panel">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-check2-square text-dark me-2"></i>Manager Action Items</h2>
      <span class="badge bg-light text-dark border"><?= count($allTasks) ?> task(s)</span>
    </div>
    <?php if (empty($allTasks)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No manager tasks created yet. Add an action item above to track follow-ups across teams.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>#</th><th>Task</th><th>Team</th><th>Priority</th><th>Due Date</th><th>Status</th><th class="text-end">Action</th></tr></thead>
          <tbody>
            <?php foreach ($allTasks as $idx => $tk):
              $tid = (int)($tk['id'] ?? 0);
              $prKey = (string)($tk['priority'] ?? 'medium');
              [$prLabel, $prCls] = $taskPriorityMap[$prKey] ?? ['Medium', 'bg-warning-subtle text-dark'];
              $stKey = (string)($tk['status'] ?? 'pending');
              [$stLabel, $stCls] = $taskStatusMap[$stKey] ?? ['Pending', 'bg-warning-subtle text-dark'];
            ?>
              <tr>
                <td><?= $idx + 1 ?></td>
                <td>
                  <div class="fw-semibold text-dark"><?= e($tk['title'] ?? '—') ?></div>
                  <?php if (!empty($tk['notes'])): ?><div class="text-secondary" style="font-size:0.72rem;"><?= e($tk['notes']) ?></div><?php endif; ?>
                </td>
                <td><span class="badge bg-light text-dark border"><?= e($taskDepts[$tk['department'] ?? 'general'] ?? 'General Office') ?></span></td>
                <td><span class="badge <?= $prCls ?>"><?= e($prLabel) ?></span></td>
                <td class="text-nowrap"><?= e(($tk['due_date'] ?? '') !== '' ? $tk['due_date'] : '—') ?></td>
                <td><span class="badge <?= $stCls ?>"><?= e($stLabel) ?></span></td>
                <td class="text-end text-nowrap">
                  <form method="post" action="manager_portal.php?tab=tasks" class="d-inline-flex align-items-center">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="update_task_status">
                    <input type="hidden" name="task_id" value="<?= $tid ?>">
                    <select name="status" class="form-select form-select-sm py-0" style="width:auto;" onchange="this.form.submit()">
                      <?php foreach ($taskStatusMap as $sk => [$sl]): ?>
                        <option value="<?= e($sk) ?>" <?= $stKey === $sk ? 'selected' : '' ?>><?= e($sl) ?></option>
                      <?php endforeach; ?>
                    </select>
                  </form>
                  <form method="post" action="manager_portal.php?tab=tasks" class="d-inline">
                    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                    <input type="hidden" name="action" value="delete_task">
                    <input type="hidden" name="task_id" value="<?= $tid ?>">
                    <button type="submit" class="btn btn-outline-danger btn-sm py-0 px-2" title="Delete Task"><i class="bi bi-trash"></i></button>
                  </form>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>

<?php else: ?>
  <!-- Team & Recruiting -->
  <div class="bg-white border rounded-4 p-4 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3 shadow-sm" style="border-left:5px solid #0f172a !important;">
    <div class="d-flex align-items-center gap-3">
      <div class="sbl-icon-box bg-dark-subtle text-dark" style="width:48px;height:48px;font-size:1.35rem;border-radius:12px;">
        <i class="bi bi-person-check-fill"></i>
      </div>
      <div>
        <div class="fw-bold text-dark fs-6">Job Recruiter Portal</div>
        <div class="text-secondary small">Hiring, job postings, candidate screening, interviews &amp; staff onboarding.</div>
      </div>
    </div>
    <div class="d-flex flex-wrap gap-2">
      <a href="create_account.php" class="btn btn-primary btn-sm fw-semibold"><i class="bi bi-person-plus me-1"></i> Onboard Employee</a>
      <a href="recruiter_portal.php" class="btn btn-dark btn-sm fw-semibold px-3">Open Recruiter Portal <i class="bi bi-arrow-right ms-1"></i></a>
    </div>
  </div>

  <div class="sbl-panel">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-people-fill text-dark me-2"></i>Active Team Directory</h2>
      <span class="badge bg-light text-dark border"><?= count($staff) ?> staff</span>
    </div>
    <?php if (empty($staff)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">
        No employee records available yet. Use <strong>Onboard Employee</strong> above to add team members.
      </div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>#</th><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Status</th></tr></thead>
          <tbody>
            <?php foreach ($staff as $idx => $u): ?>
              <tr>
                <td><?= $idx + 1 ?></td>
                <td class="fw-semibold"><?= e($u['name'] ?? '—') ?></td>
                <td><?= e($u['email'] ?? '—') ?></td>
                <td><?= e($u['phone'] ?? '—') ?></td>
                <td><?= !empty($u['role_names']) ? '<span class="badge bg-dark-subtle text-dark">' . e($u['role_names']) . '</span>' : '<span class="badge bg-danger-subtle text-danger">Unassigned</span>' ?></td>
                <td><span class="badge <?= !empty($u['is_active']) ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary' ?>"><?= !empty($u['is_active']) ? 'Active' : 'Inactive' ?></span></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<?php require __DIR__ . '/includes/footer.php'; ?>
