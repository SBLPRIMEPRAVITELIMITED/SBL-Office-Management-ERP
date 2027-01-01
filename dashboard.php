<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
require_once __DIR__ . '/app/Services/WebsiteLeadStore.php';
sbl_require_ceo();
if (!sbl_is_ceo()) {
    sbl_render_access_denied('CEO & Founder Dashboard');
}

$pageTitle = 'CEO & Founder Dashboard — ' . APP_NAME;
$activePage = 'dashboard';

// Handle CEO Dashboard lock / unlock
if (isset($_GET['lock'])) {
    unset($_SESSION['sbl_ceo_portal_unlocked']);
    header('Location: dashboard.php');
    exit;
}

$lockError = '';
if (empty($_SESSION['sbl_ceo_portal_unlocked']) && $_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? 'unlock') === 'unlock') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $lockError = 'Security token expired. Please try again.';
    } else {
        $ceoUser = trim((string)($_POST['ceo_username'] ?? ''));
        $ceoPass = (string)($_POST['ceo_password'] ?? '');
        if (strcasecmp($ceoUser, CEO_DASHBOARD_USER) === 0 && hash_equals(CEO_DASHBOARD_PASS, $ceoPass)) {
            $_SESSION['sbl_ceo_portal_unlocked'] = true;
            header('Location: dashboard.php');
            exit;
        }
        $lockError = 'Invalid CEO Dashboard username or password.';
    }
}

$ceoUnlocked = !empty($_SESSION['sbl_ceo_portal_unlocked']);

if (!$ceoUnlocked) {
    $csrf = sbl_csrf_token();
    require __DIR__ . '/includes/header.php';
    ?>
    <div class="d-flex align-items-center justify-content-center py-5">
      <div class="sbl-login-card" style="max-width:400px;width:100%;">
        <div class="text-center mb-3">
          <div class="sbl-brand-badge mx-auto mb-2" style="background:#9f0d24;">
            <i class="bi bi-lock-fill"></i>
          </div>
          <div class="sbl-founder-pill mb-2">Restricted Access</div>
          <h1 class="h5 fw-bold mb-1">CEO &amp; Founder Dashboard</h1>
          <p class="small text-secondary mb-0">Enter CEO credentials to access A-to-Z company operations, finance, payroll &amp; audit logs.</p>
        </div>

        <?php if ($lockError !== ''): ?>
          <div class="alert alert-danger py-2 px-3 small d-flex align-items-center gap-2 mb-3">
            <i class="bi bi-exclamation-circle-fill flex-shrink-0"></i>
            <span><?= e($lockError) ?></span>
          </div>
        <?php endif; ?>

        <form method="post" action="dashboard.php" autocomplete="off">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="unlock">
          <div class="mb-3">
            <label for="ceo_username" class="form-label small fw-semibold text-secondary mb-1">CEO Username</label>
            <div class="input-group input-group-sm">
              <span class="input-group-text bg-light text-secondary"><i class="bi bi-person-lock"></i></span>
              <input type="text" class="form-control" id="ceo_username" name="ceo_username" placeholder="Enter CEO username" required autofocus>
            </div>
          </div>
          <div class="mb-3">
            <label for="ceo_password" class="form-label small fw-semibold text-secondary mb-1">CEO Password</label>
            <div class="input-group input-group-sm">
              <span class="input-group-text bg-light text-secondary"><i class="bi bi-key"></i></span>
              <input type="password" class="form-control" id="ceo_password" name="ceo_password" placeholder="Enter CEO password" required>
            </div>
          </div>
          <button type="submit" class="btn btn-danger btn-sm w-100 fw-semibold py-2">
            <i class="bi bi-unlock-fill me-1"></i> Unlock CEO Dashboard
          </button>
        </form>

        <div class="text-center mt-3 small">
          <a href="index.php" class="text-decoration-none text-secondary">
            <i class="bi bi-arrow-left me-1"></i> Back to Home
          </a>
        </div>
      </div>
    </div>
    <?php
    require __DIR__ . '/includes/footer.php';
    exit;
}

// =========================================================================
// CEO UNLOCKED — A-TO-Z COMPANY OPERATIONS COMMAND CENTER
// =========================================================================
$dbConnected = sbl_db() !== null;
$tracks = sbl_all_tracks();
$flashMsg = '';
$flashType = 'success';

$_SESSION['sbl_mkt_campaigns'] = $_SESSION['sbl_mkt_campaigns'] ?? [];
$_SESSION['sbl_mkt_leads'] = $_SESSION['sbl_mkt_leads'] ?? [];
$_SESSION['sbl_projects'] = $_SESSION['sbl_projects'] ?? [];
$_SESSION['sbl_payments'] = $_SESSION['sbl_payments'] ?? [];
$_SESSION['sbl_amc_clients'] = $_SESSION['sbl_amc_clients'] ?? [];
$_SESSION['sbl_amc_tickets'] = $_SESSION['sbl_amc_tickets'] ?? [];
$_SESSION['sbl_accounting_entries'] = $_SESSION['sbl_accounting_entries'] ?? [];
$_SESSION['sbl_manager_tasks'] = $_SESSION['sbl_manager_tasks'] ?? [];
$_SESSION['sbl_startup_products'] = $_SESSION['sbl_startup_products'] ?? [];

// CEO Quick Action: Add Startup Product
if ($_SERVER['REQUEST_METHOD'] === 'POST' && ($_POST['action'] ?? '') === 'add_startup_product') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please try again.';
        $flashType = 'danger';
    } else {
        $pName = trim((string)($_POST['product_name'] ?? ''));
        $pStatus = in_array($_POST['product_status'] ?? '', ['idea', 'building', 'launched', 'licensed'], true)
            ? (string)$_POST['product_status']
            : 'building';
        if ($pName === '') {
            $flashMsg = 'Product name is required.';
            $flashType = 'danger';
        } else {
            $pdo = sbl_db();
            $saved = false;
            if ($pdo) {
                try {
                    $pdo->prepare('INSERT INTO startup_products (name, status, created_at) VALUES (:n, :s, NOW())')
                        ->execute([':n' => $pName, ':s' => $pStatus]);
                    $saved = true;
                } catch (Throwable $e) {
                    error_log('[SBL CEO Product] ' . $e->getMessage());
                }
            }
            if (!$saved) {
                array_unshift($_SESSION['sbl_startup_products'], [
                    'id'         => count($_SESSION['sbl_startup_products']) + 1,
                    'name'       => $pName,
                    'status'     => $pStatus,
                    'created_at' => date('Y-m-d H:i:s'),
                ]);
            }
            $flashMsg = "Startup product '{$pName}' added.";
        }
    }
}

$tabs = [
    'overview'    => ['Overview', 'bi-speedometer2'],
    'finance'     => ['Finance & Payroll', 'bi-cash-stack'],
    'departments' => ['Departments', 'bi-diagram-3-fill'],
    'growth'      => ['Sales & Marketing', 'bi-graph-up-arrow'],
    'ops'         => ['AMC, HR & Tasks', 'bi-shield-check'],
    'governance'  => ['Audit & System', 'bi-journal-check'],
];
$activeTab = trim((string)($_GET['tab'] ?? 'overview'));
if (!isset($tabs[$activeTab])) {
    $activeTab = 'overview';
}

// Fetch all datasets (MySQL when connected, session fallback otherwise)
$allCampaigns = sbl_query_all('SELECT * FROM campaigns ORDER BY id DESC LIMIT 200');
if (empty($allCampaigns)) $allCampaigns = $_SESSION['sbl_mkt_campaigns'];

$allLeads = \App\Services\WebsiteLeadStore::mergedLeads(sbl_db(), $_SESSION['sbl_mkt_leads'], 'all');

$allProjects = sbl_query_all('SELECT * FROM projects ORDER BY id DESC LIMIT 300');
if (empty($allProjects)) $allProjects = $_SESSION['sbl_projects'];

$allPayments = sbl_query_all('SELECT * FROM payments ORDER BY id DESC LIMIT 300');
if (empty($allPayments)) $allPayments = $_SESSION['sbl_payments'];

$allAccounting = sbl_query_all('SELECT * FROM accounting_entries ORDER BY id DESC LIMIT 400');
if (empty($allAccounting)) $allAccounting = $_SESSION['sbl_accounting_entries'];

$allAmc = sbl_query_all('SELECT * FROM existing_clients ORDER BY id DESC LIMIT 300');
if (empty($allAmc)) $allAmc = $_SESSION['sbl_amc_clients'];

$allTickets = sbl_query_all('SELECT * FROM amc_tickets ORDER BY id DESC LIMIT 300');
if (empty($allTickets)) $allTickets = $_SESSION['sbl_amc_tickets'];

$allTasks = sbl_query_all('SELECT * FROM manager_tasks ORDER BY id DESC LIMIT 200');
if (empty($allTasks)) $allTasks = $_SESSION['sbl_manager_tasks'];

$startupProducts = sbl_query_all('SELECT * FROM startup_products ORDER BY id DESC LIMIT 100');
if (empty($startupProducts)) $startupProducts = $_SESSION['sbl_startup_products'];

$staffRows = sbl_query_all('SELECT id, name, email, phone, is_active, created_at FROM users ORDER BY id DESC LIMIT 100');
$activeStaffCount = count(array_filter($staffRows, static fn(array $u): bool => !empty($u['is_active'])));

$auditLogs = sbl_query_all('SELECT id, action, entity_type, entity_id, created_at FROM audit_logs ORDER BY id DESC LIMIT 25');
$departmentsRbac = sbl_query_all(
    'SELECT r.name, r.slug, COUNT(ur.user_id) AS member_count
     FROM roles r
     LEFT JOIN user_roles ur ON ur.role_id = r.id
     GROUP BY r.id, r.name, r.slug
     ORDER BY member_count DESC, r.name ASC
     LIMIT 12'
);

// Finance & Payroll aggregations
$salesPaid = 0.0;
$salesPending = 0.0;
foreach ($allPayments as $pm) {
    $ps = (string)($pm['status'] ?? 'pending');
    $amt = (float)($pm['amount'] ?? 0);
    if (in_array($ps, ['paid', 'completed', 'received'], true)) {
        $salesPaid += $amt;
    } elseif (in_array($ps, ['pending', 'due', 'partial'], true)) {
        $salesPending += $amt;
    }
}

$payoutRoles = [
    'web' => 'Website Development', 'app' => 'App Development', 'erp' => 'Software Development',
    'ai_agent' => 'AI Agent Automation', 'marketing' => 'Digital Marketing Executive',
    'telecaller' => 'Lead Management / Telecaller', 'sales' => 'Sales Team',
    'amc' => 'AMC Support', 'manager' => 'Manager / Operations', 'accountant' => 'Accountant / Finance',
    'recruiter' => 'Job Recruiter / HR', 'office' => 'Office Admin / Support',
];
$roleTotals = [];
foreach ($payoutRoles as $rk => $rn) {
    $roleTotals[$rk] = ['paid' => 0.0, 'pending' => 0.0, 'count' => 0];
}
$expenseCats = [];

$manualIncome = 0.0;
$payoutsPaid = 0.0;
$payoutsPending = 0.0;
$expensesPaid = 0.0;
$expensesPending = 0.0;

foreach ($allAccounting as $en) {
    $t = (string)($en['type'] ?? 'expense');
    $st = (string)($en['status'] ?? 'paid');
    $amt = (float)($en['amount'] ?? 0);
    if ($t === 'income') {
        if ($st === 'paid') $manualIncome += $amt;
    } elseif ($t === 'debit') {
        $rk = (string)($en['role_dept'] ?? 'office');
        if (!isset($roleTotals[$rk])) $rk = 'office';
        $roleTotals[$rk]['count']++;
        if ($st === 'pending') {
            $payoutsPending += $amt;
            $roleTotals[$rk]['pending'] += $amt;
        } else {
            $payoutsPaid += $amt;
            $roleTotals[$rk]['paid'] += $amt;
        }
    } else {
        $cat = (string)($en['category'] ?? 'Miscellaneous / Other');
        $expenseCats[$cat] = $expenseCats[$cat] ?? ['paid' => 0.0, 'pending' => 0.0, 'count' => 0];
        $expenseCats[$cat]['count']++;
        if ($st === 'pending') {
            $expensesPending += $amt;
            $expenseCats[$cat]['pending'] += $amt;
        } else {
            $expensesPaid += $amt;
            $expenseCats[$cat]['paid'] += $amt;
        }
    }
}

$totalRevenue = $salesPaid + $manualIncome;
$totalOutPaid = $payoutsPaid + $expensesPaid;
$totalPendingPayables = $payoutsPending + $expensesPending;
$netProfit = $totalRevenue - $totalOutPaid;

// Campaigns aggregations
$campBudget = 0.0;
$campGstTotal = 0.0;
$campAdvance = 0.0;
$campBalance = 0.0;
$campOwn = 0;
$campExt = 0;
foreach ($allCampaigns as $cp) {
    $campBudget += (float)($cp['budget'] ?? 0);
    $campGstTotal += (float)($cp['total_with_gst'] ?? $cp['budget'] ?? 0);
    $campAdvance += (float)($cp['advance_paid'] ?? 0);
    $campBalance += (float)($cp['balance_due'] ?? 0);
    if (($cp['campaign_scope'] ?? 'own_product') === 'external_client') $campExt++; else $campOwn++;
}

// Leads & SLA funnel
$todayStr = date('Y-m-d');
$todayLeads = 0;
$overdueSla = 0;
$leadStages = ['new' => 0, 'follow_up' => 0, 'quoted' => 0, 'confirmed' => 0, 'won' => 0, 'not_answered' => 0, 'not_interested' => 0];
$deptMatrix = [];
foreach ($tracks as $tk => $tm) {
    $deptMatrix[$tk] = ['leads' => 0, 'new' => 0, 'working' => 0, 'submitted' => 0, 'paid' => 0, 'collected' => 0.0, 'amc' => 0, 'tickets' => 0];
}
foreach ($allLeads as $ld) {
    $ls = (string)($ld['status'] ?? 'new');
    if (isset($leadStages[$ls])) $leadStages[$ls]++;
    if (str_starts_with((string)($ld['created_at'] ?? ''), $todayStr)) $todayLeads++;
    if ($ls === 'new' && !empty($ld['sla_due_at']) && strtotime((string)$ld['sla_due_at']) < time()) $overdueSla++;
    $dt = sbl_resolve_lead_track($ld);
    $deptMatrix[$dt]['leads']++;
}

// Projects matrix + pending deal balances
$projNew = 0;
$projWorking = 0;
$projSubmitted = 0;
$projPaid = 0;
$projPendingDue = 0.0;
foreach ($allProjects as $pr) {
    $dt = sbl_resolve_project_track($pr);
    $st = (string)($pr['status'] ?? 'ready_to_start');
    $deal = (float)($pr['deal_amount'] ?? 0);
    $col = (float)($pr['collected_amount'] ?? 0);
    if ($st === 'payment_completed') {
        $projPaid++;
        $deptMatrix[$dt]['paid']++;
        $deptMatrix[$dt]['collected'] += ($col > 0 ? $col : $deal);
        $projPendingDue += max(0.0, $deal - ($col > 0 ? $col : $deal));
    } elseif ($st === 'submitted') {
        $projSubmitted++;
        $deptMatrix[$dt]['submitted']++;
        $projPendingDue += max(0.0, $deal - $col);
    } elseif ($st === 'ready_to_start') {
        $projNew++;
        $deptMatrix[$dt]['new']++;
    } else {
        $projWorking++;
        $deptMatrix[$dt]['working']++;
    }
}
$pendingDues = $salesPending + $projPendingDue;

// AMC & Tickets
$soonCutoff = date('Y-m-d', strtotime('+30 days'));
$amcActive = 0;
$amcExpiring = 0;
$amcExpired = 0;
$amcFeeTotal = 0.0;
foreach ($allAmc as $cl) {
    $dt = isset($tracks[(string)($cl['track'] ?? '')]) ? (string)$cl['track'] : sbl_track_from_service((string)($cl['service_type'] ?? ''));
    $deptMatrix[$dt]['amc']++;
    $amcFeeTotal += (float)($cl['amc_fee'] ?? 0);
    $st = (string)($cl['status'] ?? 'active');
    $end = (string)($cl['amc_end_date'] ?? '');
    if ($st === 'expired' || ($end !== '' && $end < $todayStr)) $amcExpired++;
    elseif ($st === 'renewal_due' || ($end !== '' && $end <= $soonCutoff)) $amcExpiring++;
    elseif ($st === 'active') $amcActive++;
}
$openTickets = [];
foreach ($allTickets as $tk) {
    if ((string)($tk['status'] ?? 'open') !== 'resolved') {
        $openTickets[] = $tk;
        $dt = isset($tracks[(string)($tk['track'] ?? '')]) ? (string)$tk['track'] : 'web';
        $deptMatrix[$dt]['tickets']++;
    }
}
$openTasksCount = count(array_filter($allTasks, static fn(array $t): bool => ($t['status'] ?? 'pending') !== 'done'));

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<!-- CEO Header -->
<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-shield-lock-fill text-danger me-2"></i>CEO &amp; Founder Command Center</h1>
    <p class="small text-secondary mb-0">A-to-Z executive control of Revenue, Payroll, Expenses, Sales, Departments, Marketing, AMC, HR &amp; Governance.</p>
  </div>
  <div class="d-flex flex-wrap gap-2">
    <a href="accountant_portal.php?view=ceo_ledger" class="btn btn-info btn-sm text-dark fw-semibold"><i class="bi bi-calculator-fill me-1"></i> Full Accounts &amp; P&amp;L</a>
    <a href="create_account.php" class="btn btn-dark btn-sm"><i class="bi bi-person-plus-fill me-1"></i> Create Account</a>
    <a href="dashboard.php?tab=<?= e($activeTab) ?>" class="btn btn-primary btn-sm"><i class="bi bi-arrow-clockwise me-1"></i> Refresh</a>
    <a href="dashboard.php?lock=1" class="btn btn-outline-danger btn-sm"><i class="bi bi-lock-fill me-1"></i> Lock Portal</a>
  </div>
</div>

<!-- CEO Section Navigation Tabs -->
<div class="bg-white border rounded-4 p-2 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-2 shadow-sm">
  <div class="d-flex flex-wrap gap-1">
    <?php foreach ($tabs as $tk => [$tLabel, $tIcon]): ?>
      <a href="dashboard.php?tab=<?= e($tk) ?>"
         class="btn btn-sm fw-semibold <?= $activeTab === $tk ? 'btn-danger' : 'btn-light text-dark border' ?>">
        <i class="bi <?= e($tIcon) ?> me-1"></i><?= e($tLabel) ?>
      </a>
    <?php endforeach; ?>
  </div>
  <span class="badge bg-danger text-white px-2 py-1"><i class="bi bi-unlock-fill me-1"></i>CEO Unlocked</span>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<?php if ($activeTab === 'overview'): ?>
  <!-- 1. Revenue, Payouts & Profit Overview -->
  <h2 class="h6 fw-bold text-uppercase text-secondary mb-2" style="letter-spacing:.04em;">1. Finance &amp; Profit Overview</h2>
  <div class="row g-3 mb-4">
    <?php
    $finCards = [
        ['Total Revenue', '₹' . number_format($totalRevenue, 2), 'bi-currency-rupee', 'success', 'Sales + Manual receipts'],
        ['Pending Dues', '₹' . number_format($pendingDues, 2), 'bi-hourglass-split', 'warning', 'Awaiting client collection'],
        ['IT & Office Payouts', '₹' . number_format($payoutsPaid, 2), 'bi-people-fill', 'primary', 'Pending: ₹' . number_format($payoutsPending, 2)],
        ['Office Expenses', '₹' . number_format($expensesPaid, 2), 'bi-wallet2', 'danger', 'Pending: ₹' . number_format($expensesPending, 2)],
        ['Net Profit', '₹' . number_format($netProfit, 2), 'bi-graph-up-arrow', $netProfit >= 0 ? 'success' : 'danger', 'Revenue minus paid out'],
    ];
    foreach ($finCards as [$lbl, $val, $ico, $col, $sub]): ?>
      <div class="col-6 col-md-4 col-xl">
        <div class="sbl-kpi-card border-<?= e($col) ?> d-flex flex-column justify-content-between">
          <div class="d-flex justify-content-between align-items-start gap-1">
            <div class="small text-secondary"><?= e($lbl) ?></div>
            <i class="bi <?= e($ico) ?> text-<?= e($col) ?>"></i>
          </div>
          <div class="h5 fw-bold text-<?= e($col) ?> mb-1 mt-1"><?= e($val) ?></div>
          <div class="text-secondary" style="font-size:0.7rem;"><?= e($sub) ?></div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

  <!-- 2. Company-Wide Operations KPIs -->
  <h2 class="h6 fw-bold text-uppercase text-secondary mb-2" style="letter-spacing:.04em;">2. A-to-Z Operations Snapshot</h2>
  <div class="row g-3 mb-4">
    <?php
    $opsCards = [
        ['Total Leads', number_format(count($allLeads)), 'bi-funnel-fill', 'primary', $todayLeads . ' today · ' . $overdueSla . ' SLA overdue'],
        ['Active Campaigns', number_format(count($allCampaigns)), 'bi-megaphone-fill', 'warning', $campOwn . ' Own · ' . $campExt . ' Client'],
        ['Projects / Delivery', number_format(count($allProjects)), 'bi-kanban-fill', 'dark', $projNew . ' New · ' . $projWorking . ' Work · ' . $projPaid . ' Paid'],
        ['AMC Clients', number_format(count($allAmc)), 'bi-shield-check', 'success', $amcExpiring . ' expiring · ' . $amcExpired . ' expired'],
        ['Open Support Tickets', number_format(count($openTickets)), 'bi-ticket-detailed-fill', 'danger', 'Across 5 IT services'],
        ['Open Manager Tasks', number_format($openTasksCount), 'bi-check2-square', 'info', 'Active action items'],
        ['Active Staff', number_format($activeStaffCount), 'bi-person-badge-fill', 'dark', count($staffRows) . ' total accounts'],
        ['Audit Events', number_format(count($auditLogs)), 'bi-journal-check', 'secondary', 'Security & activity logs'],
    ];
    foreach ($opsCards as [$lbl, $val, $ico, $col, $sub]): ?>
      <div class="col-6 col-md-4 col-xl-3">
        <div class="sbl-kpi-card d-flex align-items-start justify-content-between gap-2">
          <div>
            <div class="small text-secondary mb-1"><?= e($lbl) ?></div>
            <div class="h4 fw-bold mb-1"><?= e($val) ?></div>
            <div class="text-secondary" style="font-size:0.72rem;"><?= e($sub) ?></div>
          </div>
          <div class="sbl-icon-box bg-<?= e($col) ?>-subtle text-<?= e($col) ?>"><i class="bi <?= e($ico) ?>"></i></div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

  <!-- 3. End-to-End Business Funnel -->
  <div class="bg-white border rounded-4 p-3 mb-4 shadow-sm">
    <div class="small fw-bold text-uppercase text-secondary mb-2" style="letter-spacing:.04em;">3. End-to-End Company Funnel</div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 small">
      <a href="marketing_portal.php" class="text-decoration-none badge bg-warning-subtle text-dark px-3 py-2">1. Campaigns (<?= count($allCampaigns) ?>)</a>
      <i class="bi bi-arrow-right text-secondary"></i>
      <a href="telecaller_portal.php" class="text-decoration-none badge bg-primary-subtle text-primary px-3 py-2">2. Leads (<?= count($allLeads) ?>)</a>
      <i class="bi bi-arrow-right text-secondary"></i>
      <a href="sales_portal.php" class="text-decoration-none badge bg-info-subtle text-info-emphasis px-3 py-2">3. Confirmed (<?= $leadStages['confirmed'] ?>)</a>
      <i class="bi bi-arrow-right text-secondary"></i>
      <a href="developer_portal.php" class="text-decoration-none badge bg-dark-subtle text-dark px-3 py-2">4. Execution (<?= $projNew + $projWorking ?>)</a>
      <i class="bi bi-arrow-right text-secondary"></i>
      <a href="manager_portal.php?tab=payments" class="text-decoration-none badge bg-success text-white px-3 py-2">5. Paid (<?= $projPaid ?>)</a>
      <i class="bi bi-arrow-right text-secondary"></i>
      <a href="amc_portal.php" class="text-decoration-none badge bg-success-subtle text-success px-3 py-2">6. AMC (<?= count($allAmc) ?>)</a>
    </div>
  </div>

  <!-- 4. All Portals Executive Launcher -->
  <h2 class="h6 fw-bold text-uppercase text-secondary mb-2" style="letter-spacing:.04em;">4. All Office Portals (Direct CEO Access)</h2>
  <div class="row g-3">
    <?php
    $launcher = [
        ['Lead Management', 'telecaller_portal.php', 'bi-telephone-outbound-fill', '#2563eb'],
        ['Sales Management', 'sales_portal.php', 'bi-cart-check-fill', '#c8102e'],
        ['Departments Hub', 'developer_portal.php', 'bi-diagram-3-fill', '#1e293b'],
        ['Digital Marketing', 'marketing_portal.php', 'bi-megaphone-fill', '#d97706'],
        ['Existing Clients & AMC', 'amc_portal.php', 'bi-shield-check', '#16a34a'],
        ['WhatsApp API Portal', 'whatsapp_portal.php', 'bi-whatsapp', '#15803d'],
        ['Accountant (Data Entry)', 'accountant_portal.php', 'bi-pencil-square', '#0d9488'],
        ['CEO Accounts & P&L', 'accountant_portal.php?view=ceo_ledger', 'bi-calculator-fill', '#9f0d24'],
        ['Manager Dashboard', 'manager_portal.php', 'bi-briefcase-fill', '#047857'],
        ['Job Recruiter Portal', 'recruiter_portal.php', 'bi-person-check-fill', '#0f172a'],
        ['Onboard Staff', 'create_account.php', 'bi-person-plus-fill', '#4f46e5'],
        ['Export Ledger CSV', 'accountant_portal.php?export=csv', 'bi-download', '#334155'],
    ];
    foreach ($launcher as [$title, $url, $icon, $bg]): ?>
      <div class="col-6 col-md-4 col-xl-2">
        <a href="<?= e($url) ?>" class="text-decoration-none">
          <div class="bg-white border rounded-3 p-3 h-100 text-center shadow-sm">
            <div class="rounded-3 text-white d-inline-flex align-items-center justify-content-center mb-2" style="width:40px;height:40px;background:<?= e($bg) ?>;">
              <i class="bi <?= e($icon) ?>"></i>
            </div>
            <div class="fw-semibold text-dark small lh-sm"><?= e($title) ?></div>
          </div>
        </a>
      </div>
    <?php endforeach; ?>
  </div>

<?php elseif ($activeTab === 'finance'): ?>
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-cash-stack text-success me-2"></i>Executive Finance, Payroll &amp; Expenses</h2>
    <div class="d-flex gap-2">
      <a href="accountant_portal.php?view=ceo_ledger" class="btn btn-dark btn-sm"><i class="bi bi-journal-text me-1"></i> Full Ledger &amp; Mark Paid</a>
      <a href="accountant_portal.php?export=csv" class="btn btn-outline-success btn-sm"><i class="bi bi-download me-1"></i> Export CSV</a>
    </div>
  </div>
  <div class="row g-3 mb-4">
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-success"><div class="small text-secondary">Sales Collected</div><div class="h4 fw-bold text-success mb-0">₹<?= number_format($salesPaid, 2) ?></div></div></div>
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-success"><div class="small text-secondary">Manual Income</div><div class="h4 fw-bold text-success mb-0">₹<?= number_format($manualIncome, 2) ?></div></div></div>
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-warning"><div class="small text-secondary">Pending Payables</div><div class="h4 fw-bold text-warning mb-0">₹<?= number_format($totalPendingPayables, 2) ?></div></div></div>
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-primary"><div class="small text-secondary">Net Profit</div><div class="h4 fw-bold <?= $netProfit >= 0 ? 'text-success' : 'text-danger' ?> mb-0">₹<?= number_format($netProfit, 2) ?></div></div></div>
  </div>
  <div class="row g-3">
    <div class="col-lg-7">
      <div class="sbl-panel h-100">
        <h3 class="h6 fw-bold mb-3">IT Services &amp; Office Role Payouts</h3>
        <div class="table-responsive">
          <table class="table table-sm table-hover align-middle small mb-0">
            <thead class="table-light"><tr><th>Role / Department</th><th>Entries</th><th>Paid</th><th>Pending</th><th class="text-end">View</th></tr></thead>
            <tbody>
              <?php foreach ($payoutRoles as $rk => $rn): $rt = $roleTotals[$rk]; ?>
                <tr>
                  <td class="fw-semibold"><?= e($rn) ?></td>
                  <td><?= $rt['count'] ?></td>
                  <td class="text-success fw-semibold">₹<?= number_format($rt['paid'], 2) ?></td>
                  <td class="<?= $rt['pending'] > 0 ? 'text-warning-emphasis fw-semibold' : 'text-secondary' ?>">₹<?= number_format($rt['pending'], 2) ?></td>
                  <td class="text-end"><a href="accountant_portal.php?view=ceo_ledger&tab=payouts&role=<?= e($rk) ?>" class="btn btn-outline-dark btn-sm py-0 px-2">Open</a></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <div class="col-lg-5">
      <div class="sbl-panel h-100">
        <h3 class="h6 fw-bold mb-3">Office Expense Categories</h3>
        <?php if (empty($expenseCats)): ?>
          <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No office expenses recorded yet.</div>
        <?php else: ?>
          <div class="table-responsive">
            <table class="table table-sm small mb-0">
              <thead class="table-light"><tr><th>Category</th><th>Paid</th><th>Pending</th></tr></thead>
              <tbody>
                <?php foreach ($expenseCats as $cat => $cv): ?>
                  <tr>
                    <td class="fw-semibold"><?= e($cat) ?></td>
                    <td class="text-danger fw-semibold">₹<?= number_format($cv['paid'], 2) ?></td>
                    <td>₹<?= number_format($cv['pending'], 2) ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>

<?php elseif ($activeTab === 'departments'): ?>
  <div class="sbl-panel mb-4">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-diagram-3-fill text-dark me-2"></i>All 5 IT Services Departments — Executive Matrix</h2>
      <a href="developer_portal.php" class="btn btn-outline-dark btn-sm py-0">Departments Hub</a>
    </div>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light"><tr><th>Department</th><th>Leads</th><th>New</th><th>Working</th><th>Submitted</th><th>Paid</th><th>Collected</th><th>AMC</th><th>Tickets</th><th class="text-end">Open</th></tr></thead>
        <tbody>
          <?php foreach ($tracks as $tk => $tm): $dm = $deptMatrix[$tk]; ?>
            <tr>
              <td class="fw-semibold"><i class="bi <?= e($tm['icon']) ?> text-<?= e($tm['color']) ?> me-1"></i><?= e($tm['label']) ?></td>
              <td><?= $dm['leads'] ?></td>
              <td><?= $dm['new'] ?></td>
              <td><?= $dm['working'] ?></td>
              <td><?= $dm['submitted'] ?></td>
              <td><?= $dm['paid'] ?></td>
              <td class="text-success fw-bold">₹<?= number_format($dm['collected'], 2) ?></td>
              <td><?= $dm['amc'] ?></td>
              <td><?= $dm['tickets'] ?></td>
              <td class="text-end text-nowrap">
                <a href="developer_portal.php?track=<?= e($tk) ?>" class="btn btn-outline-dark btn-sm py-0 px-2">Dept</a>
                <a href="amc_portal.php?track=<?= e($tk) ?>" class="btn btn-outline-success btn-sm py-0 px-2">AMC</a>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>

  <div class="sbl-panel">
    <h2 class="h6 fw-bold mb-3">Recent Projects Across Company</h2>
    <?php if (empty($allProjects)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No projects recorded yet.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>Project</th><th>Client</th><th>Department</th><th>Deal</th><th>Collected</th><th>Status</th></tr></thead>
          <tbody>
            <?php foreach (array_slice($allProjects, 0, 15) as $pr): $tm = $tracks[sbl_resolve_project_track($pr)]; ?>
              <tr>
                <td class="fw-semibold"><?= e($pr['title'] ?? '—') ?></td>
                <td><?= e($pr['client_name'] ?? '—') ?></td>
                <td><span class="badge bg-<?= e($tm['color']) ?>-subtle text-<?= e($tm['color']) ?>"><?= e($tm['short']) ?></span></td>
                <td>₹<?= number_format((float)($pr['deal_amount'] ?? 0), 2) ?></td>
                <td class="text-success fw-semibold">₹<?= number_format((float)($pr['collected_amount'] ?? 0), 2) ?></td>
                <td><span class="badge bg-light text-dark border"><?= e(ucwords(str_replace('_', ' ', (string)($pr['status'] ?? 'ready_to_start')))) ?></span></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>

<?php elseif ($activeTab === 'growth'): ?>
  <div class="row g-3 mb-4">
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-warning"><div class="small text-secondary">Ad Campaigns</div><div class="h4 fw-bold mb-0"><?= count($allCampaigns) ?></div><div class="text-secondary" style="font-size:0.72rem;"><?= $campOwn ?> Own · <?= $campExt ?> Client</div></div></div>
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card"><div class="small text-secondary">Campaign Total (incl. GST)</div><div class="h5 fw-bold mb-0">₹<?= number_format($campGstTotal, 2) ?></div><div class="text-secondary" style="font-size:0.72rem;">Ad budget: ₹<?= number_format($campBudget, 2) ?></div></div></div>
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-success"><div class="small text-secondary">Campaign Advance</div><div class="h5 fw-bold text-success mb-0">₹<?= number_format($campAdvance, 2) ?></div></div></div>
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-danger"><div class="small text-secondary">Campaign Balance Due</div><div class="h5 fw-bold text-danger mb-0">₹<?= number_format($campBalance, 2) ?></div></div></div>
  </div>

  <div class="row g-3">
    <div class="col-lg-7">
      <div class="sbl-panel h-100">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-bold mb-0"><i class="bi bi-funnel-fill text-primary me-2"></i>Recent Enquiries / Leads</h2>
          <a href="telecaller_portal.php" class="btn btn-outline-primary btn-sm py-0">Lead Mgmt</a>
        </div>
        <div class="d-flex flex-wrap gap-1 mb-3">
          <?php foreach ($leadStages as $sk => $sc): ?>
            <span class="badge bg-light text-dark border"><?= e(ucwords(str_replace('_', ' ', $sk))) ?>: <strong><?= $sc ?></strong></span>
          <?php endforeach; ?>
        </div>
        <?php if (empty($allLeads)): ?>
          <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No lead records available yet.</div>
        <?php else: ?>
          <div class="table-responsive">
            <table class="table table-sm table-hover align-middle small mb-0">
              <thead class="table-light"><tr><th>Name</th><th>Phone</th><th>Dept</th><th>Source</th><th>Status</th></tr></thead>
              <tbody>
                <?php foreach (array_slice($allLeads, 0, 12) as $ld): $dt = sbl_resolve_lead_track($ld); ?>
                  <tr>
                    <td class="fw-semibold"><?= e($ld['name'] ?? '—') ?></td>
                    <td><?= e($ld['phone'] ?? '—') ?></td>
                    <td><?= e($tracks[$dt]['short']) ?></td>
                    <td><?= e($ld['source'] ?? 'manual') ?></td>
                    <td><span class="badge bg-primary-subtle text-primary"><?= e($ld['status'] ?? 'new') ?></span></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    </div>
    <div class="col-lg-5">
      <div class="sbl-panel h-100">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-bold mb-0"><i class="bi bi-megaphone-fill text-warning me-2"></i>Recent Campaigns</h2>
          <a href="marketing_portal.php" class="btn btn-outline-warning btn-sm py-0">Marketing</a>
        </div>
        <?php if (empty($allCampaigns)): ?>
          <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No marketing campaigns recorded yet.</div>
        <?php else: ?>
          <div class="table-responsive">
            <table class="table table-sm small mb-0">
              <thead class="table-light"><tr><th>Campaign</th><th>Scope</th><th>Total</th><th>Status</th></tr></thead>
              <tbody>
                <?php foreach (array_slice($allCampaigns, 0, 10) as $cp): ?>
                  <tr>
                    <td class="fw-semibold"><?= e($cp['name'] ?? '—') ?></td>
                    <td><span class="badge bg-light text-dark border"><?= ($cp['campaign_scope'] ?? '') === 'external_client' ? 'Client' : 'Own' ?></span></td>
                    <td>₹<?= number_format((float)($cp['total_with_gst'] ?? $cp['budget'] ?? 0)) ?></td>
                    <td><?= e($cp['status'] ?? 'active') ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>

<?php elseif ($activeTab === 'ops'): ?>
  <div class="row g-3 mb-4">
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-success"><div class="small text-secondary">Active AMC Contracts</div><div class="h4 fw-bold text-success mb-0"><?= $amcActive ?></div><div class="text-secondary" style="font-size:0.72rem;">Total annual value: ₹<?= number_format($amcFeeTotal, 2) ?></div></div></div>
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-warning"><div class="small text-secondary">AMC Expiring / Expired</div><div class="h4 fw-bold text-dark mb-0"><?= $amcExpiring + $amcExpired ?></div><div class="text-secondary" style="font-size:0.72rem;"><?= $amcExpiring ?> soon · <?= $amcExpired ?> overdue</div></div></div>
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-danger"><div class="small text-secondary">Open Support Tickets</div><div class="h4 fw-bold text-danger mb-0"><?= count($openTickets) ?></div></div></div>
    <div class="col-6 col-xl-3"><div class="sbl-kpi-card border-dark"><div class="small text-secondary">Active Staff</div><div class="h4 fw-bold mb-0"><?= $activeStaffCount ?></div><div class="text-secondary" style="font-size:0.72rem;"><?= $openTasksCount ?> open manager tasks</div></div></div>
  </div>

  <div class="row g-3">
    <div class="col-lg-6">
      <div class="sbl-panel h-100">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-bold mb-0"><i class="bi bi-diagram-3-fill text-success me-2"></i>Staff &amp; Departments (RBAC)</h2>
          <div class="d-flex gap-1">
            <a href="recruiter_portal.php" class="btn btn-outline-dark btn-sm py-0">Recruiter</a>
            <a href="create_account.php" class="btn btn-primary btn-sm py-0">Onboard</a>
          </div>
        </div>
        <?php if (empty($departmentsRbac)): ?>
          <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No department role counts available yet.</div>
        <?php else: ?>
          <ul class="list-group list-group-flush small">
            <?php foreach ($departmentsRbac as $d): ?>
              <li class="list-group-item px-0 d-flex justify-content-between align-items-center">
                <span><span class="fw-semibold"><?= e($d['name']) ?></span> <code class="text-secondary ms-1" style="font-size:0.7rem;"><?= e($d['slug']) ?></code></span>
                <span class="badge bg-dark-subtle text-dark rounded-pill"><?= (int)$d['member_count'] ?></span>
              </li>
            <?php endforeach; ?>
          </ul>
        <?php endif; ?>
      </div>
    </div>
    <div class="col-lg-6">
      <div class="sbl-panel h-100">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-bold mb-0"><i class="bi bi-check2-square text-primary me-2"></i>Manager Action Items</h2>
          <a href="manager_portal.php?tab=tasks" class="btn btn-outline-primary btn-sm py-0">Manage Tasks</a>
        </div>
        <?php if (empty($allTasks)): ?>
          <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No manager tasks logged yet.</div>
        <?php else: ?>
          <div class="table-responsive">
            <table class="table table-sm small mb-0">
              <thead class="table-light"><tr><th>Task</th><th>Team</th><th>Priority</th><th>Status</th></tr></thead>
              <tbody>
                <?php foreach (array_slice($allTasks, 0, 10) as $tk): ?>
                  <tr>
                    <td class="fw-semibold"><?= e($tk['title'] ?? '—') ?></td>
                    <td><?= e($tk['department'] ?? 'general') ?></td>
                    <td><?= e(ucfirst((string)($tk['priority'] ?? 'medium'))) ?></td>
                    <td><span class="badge bg-light text-dark border"><?= e(ucwords(str_replace('_', ' ', (string)($tk['status'] ?? 'pending')))) ?></span></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>

<?php else: ?>
  <!-- Governance, Startup Products, Audit Logs & System Health -->
  <div class="row g-3 mb-4">
    <div class="col-lg-7">
      <div class="sbl-panel h-100">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-bold mb-0"><i class="bi bi-shield-check text-dark me-2"></i>System Audit Logs</h2>
          <span class="badge bg-secondary-subtle text-secondary">Immutable</span>
        </div>
        <?php if (empty($auditLogs)): ?>
          <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No audit logs found yet.</div>
        <?php else: ?>
          <div class="table-responsive">
            <table class="table table-sm align-middle mb-0 small">
              <thead class="table-light"><tr><th>Action</th><th>Entity</th><th>Timestamp</th></tr></thead>
              <tbody>
                <?php foreach ($auditLogs as $log): ?>
                  <tr>
                    <td class="fw-semibold"><?= e($log['action'] ?? '—') ?></td>
                    <td><?= e($log['entity_type'] ?? '—') ?><?= !empty($log['entity_id']) ? ' #' . (int)$log['entity_id'] : '' ?></td>
                    <td class="text-secondary text-nowrap"><?= e($log['created_at'] ?? '—') ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    </div>

    <div class="col-lg-5">
      <div class="sbl-panel mb-3">
        <h2 class="h6 fw-bold mb-3"><i class="bi bi-cpu-fill text-primary me-2"></i>System Status &amp; Security</h2>
        <ul class="list-group list-group-flush small">
          <li class="list-group-item px-0 d-flex justify-content-between"><span class="text-secondary">Runtime</span><span class="fw-semibold">PHP <?= e(PHP_VERSION) ?></span></li>
          <li class="list-group-item px-0 d-flex justify-content-between"><span class="text-secondary">Database</span><span class="badge <?= $dbConnected ? 'bg-success' : 'bg-secondary' ?>"><?= $dbConnected ? 'Connected' : 'Standby' ?></span></li>
          <li class="list-group-item px-0 d-flex justify-content-between"><span class="text-secondary">Portal Access</span><span class="fw-semibold text-danger">CEO Unlocked</span></li>
          <li class="list-group-item px-0 d-flex justify-content-between"><span class="text-secondary">Session Protection</span><span class="badge bg-success-subtle text-success">CSRF · HttpOnly</span></li>
          <li class="list-group-item px-0 d-flex justify-content-between"><span class="text-secondary">Timezone</span><span class="fw-semibold">Asia/Kolkata (IST)</span></li>
        </ul>
      </div>

      <div class="sbl-panel">
        <h2 class="h6 fw-bold mb-3"><i class="bi bi-rocket-takeoff-fill text-danger me-2"></i>Startup Products Portfolio</h2>
        <form method="post" action="dashboard.php?tab=governance" class="row g-2 small mb-3">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="add_startup_product">
          <div class="col-7"><input type="text" name="product_name" class="form-control form-control-sm" placeholder="Product name *" required></div>
          <div class="col-5">
            <select name="product_status" class="form-select form-select-sm">
              <option value="building">Building</option>
              <option value="idea">Idea</option>
              <option value="launched">Launched</option>
              <option value="licensed">Licensed</option>
            </select>
          </div>
          <div class="col-12"><button type="submit" class="btn btn-dark btn-sm w-100 fw-semibold">Add Startup Product</button></div>
        </form>
        <?php if (empty($startupProducts)): ?>
          <p class="small text-secondary mb-0">No startup products added yet.</p>
        <?php else: ?>
          <ul class="list-group list-group-flush small">
            <?php foreach ($startupProducts as $sp): ?>
              <li class="list-group-item px-0 d-flex justify-content-between align-items-center">
                <span class="fw-semibold"><?= e($sp['name'] ?? '—') ?></span>
                <span class="badge bg-primary-subtle text-primary"><?= e(ucfirst((string)($sp['status'] ?? 'building'))) ?></span>
              </li>
            <?php endforeach; ?>
          </ul>
        <?php endif; ?>
      </div>
    </div>
  </div>
<?php endif; ?>

<?php require __DIR__ . '/includes/footer.php'; ?>
