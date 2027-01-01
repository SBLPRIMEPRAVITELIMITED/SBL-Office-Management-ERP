<?php
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/config/tracks.php';
sbl_require_ceo();

$ceoUnlocked = !empty($_SESSION['sbl_ceo_portal_unlocked']);
$ceoLedgerMode = $ceoUnlocked && (($_GET['view'] ?? '') === 'ceo_ledger' || ($_GET['export'] ?? '') === 'csv');
if (!$ceoUnlocked) {
    sbl_require_portal('accountant', null, 'Accountant Portal');
}

$pageTitle = ($ceoLedgerMode ? 'CEO Accounts & Payouts Ledger' : 'Accountant Portal — Data Entry') . ' — ' . APP_NAME;
$activePage = 'accountant';
$flashMsg = '';
$flashType = 'success';

$_SESSION['sbl_accounting_entries'] = $_SESSION['sbl_accounting_entries'] ?? [];
$_SESSION['sbl_payments'] = $_SESSION['sbl_payments'] ?? [];

// IT Services + Office Payout Roles
$payoutRoles = [
    'web'        => ['Website Development', 'IT Services', 'bi-window-fullscreen', 'primary'],
    'app'        => ['App Development', 'IT Services', 'bi-phone-fill', 'success'],
    'erp'        => ['Software Development', 'IT Services', 'bi-cpu-fill', 'dark'],
    'ai_agent'   => ['AI Agent Automation', 'IT Services', 'bi-robot', 'info'],
    'marketing'  => ['Digital Marketing Executive', 'IT Services', 'bi-megaphone-fill', 'warning'],
    'telecaller' => ['Lead Management / Telecaller', 'Office Team', 'bi-telephone-outbound-fill', 'primary'],
    'sales'      => ['Sales Team', 'Office Team', 'bi-cart-check-fill', 'danger'],
    'amc'        => ['Existing Clients & AMC Support', 'Office Team', 'bi-shield-check', 'success'],
    'manager'    => ['Manager / Operations', 'Management', 'bi-briefcase-fill', 'dark'],
    'accountant' => ['Accountant / Finance', 'Management', 'bi-calculator-fill', 'info'],
    'recruiter'  => ['Job Recruiter / HR', 'Management', 'bi-person-check-fill', 'secondary'],
    'office'     => ['Office Admin / Support Staff', 'Office Support', 'bi-building-fill', 'secondary'],
];

$payoutTypes = [
    'Monthly Salary',
    'Freelancer / Project Payout',
    'Sales Commission',
    'Performance Incentive',
    'Reimbursement',
];

$expenseCategories = [
    'Office Rent & Maintenance',
    'Electricity, Internet & Utilities',
    'Cloud Hosting, Domains & APIs',
    'Meta / Google Ad Spend',
    'Hardware, Equipment & Repairs',
    'Travel & Office Supplies',
    'GST, TDS & Tax Filing',
    'Miscellaneous / Other',
];

$incomeCategories = [
    'Project Payment',
    'AMC Renewal',
    'Marketing Retainer',
    'WhatsApp API Billing',
    'Other Income',
];

$payMethods = [
    'upi'           => 'UPI',
    'bank_transfer' => 'Bank Transfer',
    'cash'          => 'Cash',
    'card'          => 'Card',
    'cheque'        => 'Cheque',
];

$entryTabs = [
    'payout'  => ['Enter Role Payout', 'bi-people-fill'],
    'expense' => ['Enter Office Expense', 'bi-receipt-cutoff'],
    'income'  => ['Enter Receipt / Income', 'bi-cash-stack'],
];

$ceoTabs = [
    'overview' => ['Overview & P&L', 'bi-pie-chart-fill'],
    'payouts'  => ['IT & Office Role Payouts', 'bi-people-fill'],
    'expenses' => ['Office Expenses', 'bi-receipt-cutoff'],
    'ledger'   => ['Receipts & Full Ledger', 'bi-journal-text'],
];

$activeEntryTab = trim((string)($_GET['entry'] ?? 'payout'));
if (!isset($entryTabs[$activeEntryTab])) {
    $activeEntryTab = 'payout';
}

$activeTab = trim((string)($_GET['tab'] ?? 'overview'));
if (!isset($ceoTabs[$activeTab])) {
    $activeTab = 'overview';
}

$filterRole = trim((string)($_GET['role'] ?? ''));
$filterCat  = trim((string)($_GET['category'] ?? ''));
$filterType = trim((string)($_GET['type'] ?? ''));
$filterSt   = trim((string)($_GET['status'] ?? ''));

function sbl_acc_csv_cell(mixed $val): string
{
    $s = (string)$val;
    if ($s !== '' && preg_match('/^[=+\-@\t\r]/', $s) === 1) {
        return "'" . $s;
    }
    return $s;
}

// Block unauthorized CSV export attempts when CEO Dashboard is locked
if (($_GET['export'] ?? '') === 'csv' && !$ceoUnlocked) {
    http_response_code(403);
    exit('CEO access required to export accounting data.');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if (in_array($action, ['add_payout', 'add_expense', 'add_income'], true)) {
            $amount    = max(0.0, (float)($_POST['amount'] ?? 0));
            $method    = isset($payMethods[$_POST['payment_method'] ?? '']) ? (string)$_POST['payment_method'] : 'upi';
            $status    = ($_POST['status'] ?? 'paid') === 'pending' ? 'pending' : 'paid';
            $ref       = trim((string)($_POST['payment_ref'] ?? ''));
            $notes     = trim((string)($_POST['notes'] ?? ''));
            $entryDate = trim((string)($_POST['entry_date'] ?? ''));
            if ($entryDate === '' || strtotime($entryDate) === false) {
                $entryDate = date('Y-m-d');
            }
            $billingMonth = trim((string)($_POST['billing_month'] ?? date('Y-m')));
            if (!preg_match('/^\d{4}-\d{2}$/', $billingMonth)) {
                $billingMonth = date('Y-m');
            }

            if ($action === 'add_payout') {
                $roleKey        = isset($payoutRoles[$_POST['role_dept'] ?? '']) ? (string)$_POST['role_dept'] : 'web';
                $payee          = trim((string)($_POST['payee_name'] ?? ''));
                $pType          = trim((string)($_POST['category'] ?? 'Monthly Salary'));
                if (!in_array($pType, $payoutTypes, true)) {
                    $pType = 'Monthly Salary';
                }
                $desc           = "{$pType} — {$payee} ({$payoutRoles[$roleKey][0]})";
                $dbType         = 'debit';
                $errLabel       = 'Payee name and amount greater than ₹0 are required.';
                $okLabel        = 'Role payout submitted securely to CEO accounts records.';
                $activeEntryTab = 'payout';
                $activeTab      = 'payouts';
                $valid          = $payee !== '' && $amount > 0;
            } elseif ($action === 'add_expense') {
                $roleKey        = '';
                $payee          = trim((string)($_POST['payee_name'] ?? ''));
                $pType          = trim((string)($_POST['category'] ?? $expenseCategories[0]));
                if (!in_array($pType, $expenseCategories, true)) {
                    $pType = 'Miscellaneous / Other';
                }
                $desc           = trim((string)($_POST['description'] ?? ''));
                if ($desc === '') {
                    $desc = $pType;
                }
                $dbType         = 'expense';
                $errLabel       = 'Description and amount greater than ₹0 are required.';
                $okLabel        = 'Office expense submitted securely to CEO accounts records.';
                $activeEntryTab = 'expense';
                $activeTab      = 'expenses';
                $valid          = $desc !== '' && $amount > 0;
            } else {
                $roleKey        = '';
                $payee          = trim((string)($_POST['payee_name'] ?? ''));
                $pType          = trim((string)($_POST['category'] ?? 'Project Payment'));
                if (!in_array($pType, $incomeCategories, true)) {
                    $pType = 'Other Income';
                }
                $desc           = trim((string)($_POST['description'] ?? ''));
                if ($desc === '' && $payee !== '') {
                    $desc = "{$pType} — {$payee}";
                }
                $dbType         = 'income';
                $errLabel       = 'Description and amount greater than ₹0 are required.';
                $okLabel        = 'Receipt entry submitted securely to CEO accounts records.';
                $activeEntryTab = 'income';
                $activeTab      = 'ledger';
                $valid          = $desc !== '' && $amount > 0;
            }

            if (!$valid) {
                $flashMsg = $errLabel;
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $pdo->prepare(
                            'INSERT INTO accounting_entries
                             (description, type, amount, category, role_dept, payee_name, payment_method, payment_ref, billing_month, entry_date, status, notes, created_at)
                             VALUES (:d, :t, :a, :c, :r, :p, :m, :ref, :bm, :ed, :st, :n, NOW())'
                        )->execute([
                            ':d'   => $desc,
                            ':t'   => $dbType,
                            ':a'   => $amount,
                            ':c'   => $pType,
                            ':r'   => $roleKey !== '' ? $roleKey : null,
                            ':p'   => $payee !== '' ? $payee : null,
                            ':m'   => $method,
                            ':ref' => $ref !== '' ? $ref : null,
                            ':bm'  => $billingMonth,
                            ':ed'  => $entryDate,
                            ':st'  => $status,
                            ':n'   => $notes !== '' ? $notes : null,
                        ]);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Accounting Add] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    $newId = count($_SESSION['sbl_accounting_entries']) + 1;
                    array_unshift($_SESSION['sbl_accounting_entries'], [
                        'id'             => $newId,
                        'description'    => $desc,
                        'type'           => $dbType,
                        'amount'         => $amount,
                        'category'       => $pType,
                        'role_dept'      => $roleKey,
                        'payee_name'     => $payee,
                        'payment_method' => $method,
                        'payment_ref'    => $ref,
                        'billing_month'  => $billingMonth,
                        'entry_date'     => $entryDate,
                        'status'         => $status,
                        'notes'          => $notes,
                        'created_at'     => date('Y-m-d H:i:s'),
                    ]);
                }
                $flashMsg = $okLabel;
            }
        } elseif ($action === 'mark_paid') {
            if (!$ceoUnlocked) {
                $flashMsg = 'Only the CEO can modify or approve accounting entries.';
                $flashType = 'danger';
            } else {
                $eid = (int)($_POST['entry_id'] ?? 0);
                $updated = false;
                if ($eid > 0 && $pdo) {
                    try {
                        $stmt = $pdo->prepare("UPDATE accounting_entries SET status = 'paid' WHERE id = :id");
                        $stmt->execute([':id' => $eid]);
                        $updated = $stmt->rowCount() > 0;
                    } catch (Throwable $e) {
                        error_log('[SBL Accounting Paid] ' . $e->getMessage());
                    }
                }
                if (!$updated && $eid > 0) {
                    foreach ($_SESSION['sbl_accounting_entries'] as &$en) {
                        if ((int)($en['id'] ?? 0) === $eid) {
                            $en['status'] = 'paid';
                            $updated = true;
                            break;
                        }
                    }
                    unset($en);
                }
                $flashMsg = $updated ? "Entry #{$eid} marked as PAID." : 'Unable to update entry.';
                $flashType = $updated ? 'success' : 'danger';
            }
        }
    }
}

$csrf = sbl_csrf_token();

// =========================================================================
// VIEW 1: ACCOUNTANT DATA-ENTRY ONLY (DEFAULT — ZERO TOTALS / ZERO LEDGER)
// =========================================================================
if (!$ceoLedgerMode) {
    require __DIR__ . '/includes/header.php';
    ?>
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h1 class="h4 fw-bold mb-1"><i class="bi bi-calculator-fill text-info me-2"></i>Accountant Portal</h1>
        <p class="small text-secondary mb-0">
          Data entry only — submit IT service payouts, office expenses, or receipts. Totals, profit balances &amp; full ledger are restricted to the CEO Dashboard.
        </p>
      </div>
      <div class="d-flex gap-2">
        <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> Home</a>
      </div>
    </div>

    <div class="bg-white border rounded-4 p-2 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-2 shadow-sm">
      <div class="d-flex flex-wrap gap-1">
        <?php foreach ($entryTabs as $tk => [$tLabel, $tIcon]): ?>
          <a href="accountant_portal.php?entry=<?= e($tk) ?>"
             class="btn btn-sm fw-semibold <?= $activeEntryTab === $tk ? 'btn-dark' : 'btn-light text-dark border' ?>">
            <i class="bi <?= e($tIcon) ?> me-1"></i><?= e($tLabel) ?>
          </a>
        <?php endforeach; ?>
      </div>
      <span class="badge bg-danger-subtle text-danger px-2 py-1">
        <i class="bi bi-lock-fill me-1"></i>Entry Only · View Restricted
      </span>
    </div>

    <?php if ($flashMsg !== ''): ?>
      <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3 d-flex align-items-center gap-2">
        <i class="bi <?= $flashType === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill' ?>"></i>
        <span><?= e($flashMsg) ?></span>
      </div>
    <?php endif; ?>

    <?php if ($activeEntryTab === 'payout'): ?>
      <div class="sbl-panel border-primary" style="max-width:960px;">
        <h2 class="h6 fw-bold mb-3"><i class="bi bi-person-plus-fill text-primary me-2"></i>Submit IT Service / Office Role Payout</h2>
        <form method="post" action="accountant_portal.php?entry=payout" class="row g-3 small" autocomplete="off">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="add_payout">
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Role / Department *</label>
            <select name="role_dept" class="form-select form-select-sm" required>
              <?php foreach ($payoutRoles as $rk => [$rName, $rGroup]): ?>
                <option value="<?= e($rk) ?>"><?= e($rName) ?> (<?= e($rGroup) ?>)</option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Staff / Freelancer Name *</label>
            <input type="text" name="payee_name" class="form-control form-control-sm" placeholder="Enter name" required>
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Payout Type</label>
            <select name="category" class="form-select form-select-sm">
              <?php foreach ($payoutTypes as $pt): ?>
                <option value="<?= e($pt) ?>"><?= e($pt) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Amount (₹) *</label>
            <input type="number" step="0.01" min="0.01" name="amount" class="form-control form-control-sm" placeholder="0.00" required>
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Payment Method</label>
            <select name="payment_method" class="form-select form-select-sm">
              <?php foreach ($payMethods as $mk => $ml): ?>
                <option value="<?= e($mk) ?>"><?= e($ml) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Salary / Payout Month</label>
            <input type="month" name="billing_month" value="<?= date('Y-m') ?>" class="form-control form-control-sm">
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Status</label>
            <select name="status" class="form-select form-select-sm">
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">UTR / Reference #</label>
            <input type="text" name="payment_ref" class="form-control form-control-sm" placeholder="Optional">
          </div>
          <div class="col-md-8">
            <label class="form-label text-secondary fw-semibold mb-1">Notes</label>
            <input type="text" name="notes" class="form-control form-control-sm" placeholder="Project / commission / deduction notes (optional)">
          </div>
          <div class="col-12 pt-1">
            <button type="submit" class="btn btn-primary btn-sm fw-semibold px-4">
              <i class="bi bi-check2-circle me-1"></i> Submit Payout Entry
            </button>
          </div>
        </form>
      </div>
    <?php elseif ($activeEntryTab === 'expense'): ?>
      <div class="sbl-panel border-danger" style="max-width:960px;">
        <h2 class="h6 fw-bold mb-3"><i class="bi bi-receipt-cutoff text-danger me-2"></i>Submit Office Expense</h2>
        <form method="post" action="accountant_portal.php?entry=expense" class="row g-3 small" autocomplete="off">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="add_expense">
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Expense Category *</label>
            <select name="category" class="form-select form-select-sm" required>
              <?php foreach ($expenseCategories as $ec): ?>
                <option value="<?= e($ec) ?>"><?= e($ec) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Description *</label>
            <input type="text" name="description" class="form-control form-control-sm" placeholder="e.g. Office Rent / Hosting Renewal" required>
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Vendor / Paid To</label>
            <input type="text" name="payee_name" class="form-control form-control-sm" placeholder="Vendor name">
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Amount (₹) *</label>
            <input type="number" step="0.01" min="0.01" name="amount" class="form-control form-control-sm" placeholder="0.00" required>
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Expense Date</label>
            <input type="date" name="entry_date" value="<?= date('Y-m-d') ?>" class="form-control form-control-sm">
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Payment Method</label>
            <select name="payment_method" class="form-select form-select-sm">
              <?php foreach ($payMethods as $mk => $ml): ?>
                <option value="<?= e($mk) ?>"><?= e($ml) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Status</label>
            <select name="status" class="form-select form-select-sm">
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Bill / Invoice Ref #</label>
            <input type="text" name="payment_ref" class="form-control form-control-sm" placeholder="Optional">
          </div>
          <div class="col-md-8">
            <label class="form-label text-secondary fw-semibold mb-1">Notes</label>
            <input type="text" name="notes" class="form-control form-control-sm" placeholder="GST invoice note / billing details (optional)">
          </div>
          <div class="col-12 pt-1">
            <button type="submit" class="btn btn-danger btn-sm fw-semibold px-4">
              <i class="bi bi-check2-circle me-1"></i> Submit Expense Entry
            </button>
          </div>
        </form>
      </div>
    <?php else: ?>
      <div class="sbl-panel border-success" style="max-width:960px;">
        <h2 class="h6 fw-bold mb-3"><i class="bi bi-cash-stack text-success me-2"></i>Submit Client Receipt / Income</h2>
        <form method="post" action="accountant_portal.php?entry=income" class="row g-3 small" autocomplete="off">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="add_income">
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Income Category</label>
            <select name="category" class="form-select form-select-sm">
              <?php foreach ($incomeCategories as $ic): ?>
                <option value="<?= e($ic) ?>"><?= e($ic) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Client / Source</label>
            <input type="text" name="payee_name" class="form-control form-control-sm" placeholder="Client name">
          </div>
          <div class="col-md-4">
            <label class="form-label text-secondary fw-semibold mb-1">Description *</label>
            <input type="text" name="description" class="form-control form-control-sm" placeholder="e.g. AMC Renewal / Retainer" required>
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Amount (₹) *</label>
            <input type="number" step="0.01" min="0.01" name="amount" class="form-control form-control-sm" placeholder="0.00" required>
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Receipt Date</label>
            <input type="date" name="entry_date" value="<?= date('Y-m-d') ?>" class="form-control form-control-sm">
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">Payment Method</label>
            <select name="payment_method" class="form-select form-select-sm">
              <?php foreach ($payMethods as $mk => $ml): ?>
                <option value="<?= e($mk) ?>"><?= e($ml) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-md-3">
            <label class="form-label text-secondary fw-semibold mb-1">UTR / Invoice Ref #</label>
            <input type="text" name="payment_ref" class="form-control form-control-sm" placeholder="Optional">
          </div>
          <div class="col-12">
            <label class="form-label text-secondary fw-semibold mb-1">Notes</label>
            <input type="text" name="notes" class="form-control form-control-sm" placeholder="Optional payment details">
          </div>
          <div class="col-12 pt-1">
            <button type="submit" class="btn btn-success btn-sm fw-semibold px-4">
              <i class="bi bi-check2-circle me-1"></i> Submit Receipt Entry
            </button>
          </div>
        </form>
      </div>
    <?php endif; ?>

    <div class="mt-3 small text-secondary" style="max-width:960px;">
      <i class="bi bi-shield-lock me-1"></i>
      For confidentiality, submitted amounts, payroll totals, expenses, profit balances, and ledger history are visible only after unlocking the CEO Dashboard.
    </div>
    <?php
    require __DIR__ . '/includes/footer.php';
    exit;
}

// =========================================================================
// VIEW 2: CEO-UNLOCKED FULL ACCOUNTS, P&L, PAYOUTS, EXPENSES & CSV EXPORT
// =========================================================================
$entries = sbl_query_all('SELECT * FROM accounting_entries ORDER BY id DESC LIMIT 400');
if (empty($entries)) {
    $entries = $_SESSION['sbl_accounting_entries'];
}

$salesPayments = sbl_query_all("SELECT * FROM payments WHERE status IN ('paid','completed','received') ORDER BY id DESC LIMIT 200");
if (empty($salesPayments)) {
    $salesPayments = array_values(array_filter(
        $_SESSION['sbl_payments'],
        static fn(array $p): bool => in_array((string)($p['status'] ?? ''), ['paid', 'completed', 'received'], true)
    ));
}

if (($_GET['export'] ?? '') === 'csv') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="sbl-accounting-ledger-' . date('Y-m-d') . '.csv"');
    $out = fopen('php://output', 'w');
    if ($out !== false) {
        fputcsv($out, ['ID', 'Date', 'Month', 'Type', 'Role/Dept', 'Category', 'Payee/Client', 'Description', 'Method', 'Reference', 'Status', 'Amount']);
        foreach ($entries as $en) {
            $rKey = (string)($en['role_dept'] ?? '');
            $rName = $rKey !== '' && isset($payoutRoles[$rKey]) ? $payoutRoles[$rKey][0] : '';
            fputcsv($out, [
                sbl_acc_csv_cell($en['id'] ?? ''),
                sbl_acc_csv_cell($en['entry_date'] ?? substr((string)($en['created_at'] ?? ''), 0, 10)),
                sbl_acc_csv_cell($en['billing_month'] ?? ''),
                sbl_acc_csv_cell($en['type'] ?? ''),
                sbl_acc_csv_cell($rName),
                sbl_acc_csv_cell($en['category'] ?? ''),
                sbl_acc_csv_cell($en['payee_name'] ?? ''),
                sbl_acc_csv_cell($en['description'] ?? ''),
                sbl_acc_csv_cell($en['payment_method'] ?? ''),
                sbl_acc_csv_cell($en['payment_ref'] ?? ''),
                sbl_acc_csv_cell($en['status'] ?? 'paid'),
                sbl_acc_csv_cell(number_format((float)($en['amount'] ?? 0), 2, '.', '')),
            ]);
        }
        fclose($out);
    }
    exit;
}

$totalSalesIn = 0.0;
foreach ($salesPayments as $sp) {
    $totalSalesIn += (float)($sp['amount'] ?? 0);
}

$manualIncome = 0.0;
$payoutsPaid = 0.0;
$payoutsPending = 0.0;
$expensesPaid = 0.0;
$expensesPending = 0.0;

$roleSummary = [];
foreach ($payoutRoles as $rk => $rm) {
    $roleSummary[$rk] = ['count' => 0, 'paid' => 0.0, 'pending' => 0.0];
}
$expenseSummary = [];
foreach ($expenseCategories as $ec) {
    $expenseSummary[$ec] = ['count' => 0, 'paid' => 0.0, 'pending' => 0.0];
}

$payoutEntries = [];
$expenseEntries = [];
foreach ($entries as $en) {
    $t   = (string)($en['type'] ?? 'expense');
    $amt = (float)($en['amount'] ?? 0);
    $st  = (string)($en['status'] ?? 'paid');
    if ($t === 'income') {
        if ($st === 'paid') {
            $manualIncome += $amt;
        }
    } elseif ($t === 'debit') {
        $payoutEntries[] = $en;
        $rk = (string)($en['role_dept'] ?? 'office');
        if (!isset($roleSummary[$rk])) {
            $rk = 'office';
        }
        $roleSummary[$rk]['count']++;
        if ($st === 'pending') {
            $payoutsPending += $amt;
            $roleSummary[$rk]['pending'] += $amt;
        } else {
            $payoutsPaid += $amt;
            $roleSummary[$rk]['paid'] += $amt;
        }
    } else {
        $expenseEntries[] = $en;
        $cat = (string)($en['category'] ?? 'Miscellaneous / Other');
        if (!isset($expenseSummary[$cat])) {
            $cat = 'Miscellaneous / Other';
        }
        $expenseSummary[$cat]['count']++;
        if ($st === 'pending') {
            $expensesPending += $amt;
            $expenseSummary[$cat]['pending'] += $amt;
        } else {
            $expensesPaid += $amt;
            $expenseSummary[$cat]['paid'] += $amt;
        }
    }
}

$totalIncome  = $totalSalesIn + $manualIncome;
$totalOutPaid = $payoutsPaid + $expensesPaid;
$totalPending = $payoutsPending + $expensesPending;
$netBalance   = $totalIncome - $totalOutPaid;

$filteredPayouts = array_values(array_filter($payoutEntries, static function (array $en) use ($filterRole, $filterSt): bool {
    if ($filterRole !== '' && (string)($en['role_dept'] ?? '') !== $filterRole) return false;
    if ($filterSt !== '' && (string)($en['status'] ?? 'paid') !== $filterSt) return false;
    return true;
}));

$filteredExpenses = array_values(array_filter($expenseEntries, static function (array $en) use ($filterCat, $filterSt): bool {
    if ($filterCat !== '' && (string)($en['category'] ?? '') !== $filterCat) return false;
    if ($filterSt !== '' && (string)($en['status'] ?? 'paid') !== $filterSt) return false;
    return true;
}));

$filteredLedger = array_values(array_filter($entries, static function (array $en) use ($filterType, $filterSt): bool {
    if ($filterType !== '' && (string)($en['type'] ?? '') !== $filterType) return false;
    if ($filterSt !== '' && (string)($en['status'] ?? 'paid') !== $filterSt) return false;
    return true;
}));

require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-shield-lock-fill text-danger me-2"></i>CEO Accounts &amp; Payouts Ledger</h1>
    <p class="small text-secondary mb-0">Full confidential P&amp;L, role payouts, office expenses, synced Sales receipts &amp; CSV export (CEO unlocked).</p>
  </div>
  <div class="d-flex flex-wrap gap-2">
    <a href="accountant_portal.php?export=csv" class="btn btn-outline-success btn-sm"><i class="bi bi-download me-1"></i> Export CSV</a>
    <a href="accountant_portal.php" class="btn btn-outline-dark btn-sm"><i class="bi bi-pencil-square me-1"></i> Entry Form View</a>
    <a href="dashboard.php" class="btn btn-outline-danger btn-sm"><i class="bi bi-arrow-left me-1"></i> CEO Dashboard</a>
  </div>
</div>

<div class="bg-white border rounded-4 p-2 mb-4 d-flex flex-wrap justify-content-between align-items-center gap-2 shadow-sm">
  <div class="d-flex flex-wrap gap-1">
    <?php foreach ($ceoTabs as $tk => [$tLabel, $tIcon]): ?>
      <a href="accountant_portal.php?view=ceo_ledger&tab=<?= e($tk) ?>"
         class="btn btn-sm fw-semibold <?= $activeTab === $tk ? 'btn-dark' : 'btn-light text-dark border' ?>">
        <i class="bi <?= e($tIcon) ?> me-1"></i><?= e($tLabel) ?>
      </a>
    <?php endforeach; ?>
  </div>
  <span class="badge bg-danger text-white px-2 py-1"><i class="bi bi-unlock-fill me-1"></i>CEO Unlocked</span>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<div class="row g-3 mb-4">
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card border-success">
      <div class="small text-secondary">Total Receipts (Income)</div>
      <div class="h4 fw-bold text-success mb-1">₹<?= number_format($totalIncome, 2) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Sales: ₹<?= number_format($totalSalesIn, 2) ?> · Manual: ₹<?= number_format($manualIncome, 2) ?></div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card border-primary">
      <div class="small text-secondary">IT &amp; Office Role Payouts</div>
      <div class="h4 fw-bold text-primary mb-1">₹<?= number_format($payoutsPaid, 2) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Pending: ₹<?= number_format($payoutsPending, 2) ?></div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card border-danger">
      <div class="small text-secondary">Office Expenses</div>
      <div class="h4 fw-bold text-danger mb-1">₹<?= number_format($expensesPaid, 2) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Pending: ₹<?= number_format($expensesPending, 2) ?></div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card <?= $netBalance >= 0 ? 'border-success' : 'border-danger' ?>">
      <div class="small text-secondary">Net Balance (Profit)</div>
      <div class="h4 fw-bold <?= $netBalance >= 0 ? 'text-success' : 'text-danger' ?> mb-1">₹<?= number_format($netBalance, 2) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Total pending payables: ₹<?= number_format($totalPending, 2) ?></div>
    </div>
  </div>
</div>

<?php if ($activeTab === 'overview'): ?>
  <div class="row g-3 mb-4">
    <div class="col-lg-7">
      <div class="sbl-panel">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-bold mb-0"><i class="bi bi-people-fill text-primary me-2"></i>Payout Roles (IT Services &amp; Office)</h2>
          <a href="accountant_portal.php?view=ceo_ledger&tab=payouts" class="btn btn-outline-primary btn-sm py-0">View Register</a>
        </div>
        <div class="table-responsive">
          <table class="table table-sm table-hover align-middle small mb-0">
            <thead class="table-light"><tr><th>Role / Department</th><th>Group</th><th>Entries</th><th>Paid</th><th>Pending</th><th class="text-end">View</th></tr></thead>
            <tbody>
              <?php foreach ($payoutRoles as $rk => [$rName, $rGroup, $rIcon, $rColor]):
                $rs = $roleSummary[$rk];
              ?>
                <tr>
                  <td><i class="bi <?= e($rIcon) ?> text-<?= e($rColor) ?> me-1"></i><span class="fw-semibold text-dark"><?= e($rName) ?></span></td>
                  <td><span class="badge bg-light text-dark border"><?= e($rGroup) ?></span></td>
                  <td><?= $rs['count'] ?></td>
                  <td class="text-success fw-semibold">₹<?= number_format($rs['paid'], 2) ?></td>
                  <td class="<?= $rs['pending'] > 0 ? 'text-warning-emphasis fw-semibold' : 'text-secondary' ?>">₹<?= number_format($rs['pending'], 2) ?></td>
                  <td class="text-end"><a href="accountant_portal.php?view=ceo_ledger&tab=payouts&role=<?= e($rk) ?>" class="btn btn-outline-dark btn-sm py-0 px-2">Open</a></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <div class="col-lg-5">
      <div class="sbl-panel">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-bold mb-0"><i class="bi bi-building-gear text-danger me-2"></i>Office Expense Categories</h2>
          <a href="accountant_portal.php?view=ceo_ledger&tab=expenses" class="btn btn-outline-danger btn-sm py-0">View Register</a>
        </div>
        <div class="table-responsive">
          <table class="table table-sm table-hover align-middle small mb-0">
            <thead class="table-light"><tr><th>Category</th><th>Paid</th><th>Pending</th></tr></thead>
            <tbody>
              <?php foreach ($expenseCategories as $ec):
                $es = $expenseSummary[$ec];
              ?>
                <tr>
                  <td>
                    <a href="accountant_portal.php?view=ceo_ledger&tab=expenses&category=<?= urlencode($ec) ?>" class="text-decoration-none text-dark fw-semibold"><?= e($ec) ?></a>
                    <div class="text-secondary" style="font-size:0.68rem;"><?= $es['count'] ?> entry(ies)</div>
                  </td>
                  <td class="fw-semibold">₹<?= number_format($es['paid'], 2) ?></td>
                  <td class="<?= $es['pending'] > 0 ? 'text-warning-emphasis fw-semibold' : 'text-secondary' ?>">₹<?= number_format($es['pending'], 2) ?></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
<?php elseif ($activeTab === 'payouts'): ?>
  <div class="sbl-panel">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0">Role Payouts Register</h2>
      <form method="get" class="d-flex flex-wrap gap-2">
        <input type="hidden" name="view" value="ceo_ledger">
        <input type="hidden" name="tab" value="payouts">
        <select name="role" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Roles</option>
          <?php foreach ($payoutRoles as $rk => [$rName]): ?>
            <option value="<?= e($rk) ?>" <?= $filterRole === $rk ? 'selected' : '' ?>><?= e($rName) ?></option>
          <?php endforeach; ?>
        </select>
        <select name="status" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Status</option>
          <option value="paid" <?= $filterSt === 'paid' ? 'selected' : '' ?>>Paid</option>
          <option value="pending" <?= $filterSt === 'pending' ? 'selected' : '' ?>>Pending</option>
        </select>
      </form>
    </div>
    <?php if (empty($filteredPayouts)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No role payouts recorded yet.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>#</th><th>Role / Dept</th><th>Payee</th><th>Type</th><th>Month</th><th>Method / Ref</th><th>Amount</th><th>Status</th><th class="text-end">Action</th></tr></thead>
          <tbody>
            <?php foreach ($filteredPayouts as $idx => $en):
              $rk = (string)($en['role_dept'] ?? 'office');
              $rm = $payoutRoles[$rk] ?? ['Office', 'Office', 'bi-building', 'secondary'];
              $st = (string)($en['status'] ?? 'paid');
            ?>
              <tr>
                <td><?= $idx + 1 ?></td>
                <td><span class="badge bg-<?= e($rm[3]) ?>-subtle text-<?= e($rm[3]) ?>"><?= e($rm[0]) ?></span></td>
                <td class="fw-semibold"><?= e($en['payee_name'] ?: '—') ?></td>
                <td><?= e($en['category'] ?? '—') ?></td>
                <td><?= e($en['billing_month'] ?: '—') ?></td>
                <td><?= e($payMethods[$en['payment_method'] ?? 'upi'] ?? strtoupper((string)($en['payment_method'] ?? 'UPI'))) ?></td>
                <td class="fw-bold">₹<?= number_format((float)($en['amount'] ?? 0), 2) ?></td>
                <td><span class="badge <?= $st === 'paid' ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-dark' ?>"><?= e(ucfirst($st)) ?></span></td>
                <td class="text-end">
                  <?php if ($st === 'pending'): ?>
                    <form method="post" action="accountant_portal.php?view=ceo_ledger&tab=payouts" class="d-inline">
                      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                      <input type="hidden" name="action" value="mark_paid">
                      <input type="hidden" name="entry_id" value="<?= (int)($en['id'] ?? 0) ?>">
                      <button type="submit" class="btn btn-outline-success btn-sm py-0 px-2">Mark Paid</button>
                    </form>
                  <?php else: ?>
                    <span class="text-secondary">—</span>
                  <?php endif; ?>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
<?php elseif ($activeTab === 'expenses'): ?>
  <div class="sbl-panel">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0">Office Expenses Register</h2>
      <form method="get" class="d-flex flex-wrap gap-2">
        <input type="hidden" name="view" value="ceo_ledger">
        <input type="hidden" name="tab" value="expenses">
        <select name="category" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Categories</option>
          <?php foreach ($expenseCategories as $ec): ?>
            <option value="<?= e($ec) ?>" <?= $filterCat === $ec ? 'selected' : '' ?>><?= e($ec) ?></option>
          <?php endforeach; ?>
        </select>
        <select name="status" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Status</option>
          <option value="paid" <?= $filterSt === 'paid' ? 'selected' : '' ?>>Paid</option>
          <option value="pending" <?= $filterSt === 'pending' ? 'selected' : '' ?>>Pending</option>
        </select>
      </form>
    </div>
    <?php if (empty($filteredExpenses)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No office expenses recorded yet.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>#</th><th>Date</th><th>Category</th><th>Description</th><th>Vendor</th><th>Method</th><th>Amount</th><th>Status</th><th class="text-end">Action</th></tr></thead>
          <tbody>
            <?php foreach ($filteredExpenses as $idx => $en):
              $st = (string)($en['status'] ?? 'paid');
            ?>
              <tr>
                <td><?= $idx + 1 ?></td>
                <td class="text-secondary text-nowrap"><?= e($en['entry_date'] ?? substr((string)($en['created_at'] ?? ''), 0, 10)) ?></td>
                <td><span class="badge bg-light text-dark border"><?= e($en['category'] ?? '—') ?></span></td>
                <td class="fw-semibold"><?= e($en['description'] ?? '—') ?></td>
                <td><?= e($en['payee_name'] ?: '—') ?></td>
                <td><?= e($payMethods[$en['payment_method'] ?? 'upi'] ?? strtoupper((string)($en['payment_method'] ?? 'UPI'))) ?></td>
                <td class="fw-bold text-danger">₹<?= number_format((float)($en['amount'] ?? 0), 2) ?></td>
                <td><span class="badge <?= $st === 'paid' ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-dark' ?>"><?= e(ucfirst($st)) ?></span></td>
                <td class="text-end">
                  <?php if ($st === 'pending'): ?>
                    <form method="post" action="accountant_portal.php?view=ceo_ledger&tab=expenses" class="d-inline">
                      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                      <input type="hidden" name="action" value="mark_paid">
                      <input type="hidden" name="entry_id" value="<?= (int)($en['id'] ?? 0) ?>">
                      <button type="submit" class="btn btn-outline-success btn-sm py-0 px-2">Mark Paid</button>
                    </form>
                  <?php else: ?>
                    <span class="text-secondary">—</span>
                  <?php endif; ?>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    <?php endif; ?>
  </div>
<?php else: ?>
  <?php if (!empty($salesPayments)): ?>
    <div class="sbl-panel mb-4">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-check-circle-fill text-success me-2"></i>Synced Project Payments (from Sales / Manager)</h2>
        <span class="badge bg-success-subtle text-success">₹<?= number_format($totalSalesIn, 2) ?></span>
      </div>
      <div class="table-responsive">
        <table class="table table-sm align-middle small mb-0">
          <thead class="table-light"><tr><th>Project</th><th>Client</th><th>Method</th><th>Note</th><th class="text-end">Collected</th></tr></thead>
          <tbody>
            <?php foreach ($salesPayments as $sp): ?>
              <tr>
                <td class="fw-semibold"><?= e($sp['project_title'] ?? '—') ?></td>
                <td><?= e($sp['client_name'] ?? '—') ?></td>
                <td><span class="badge bg-light text-dark border"><?= e(strtoupper((string)($sp['method'] ?? 'UPI'))) ?></span></td>
                <td class="text-secondary"><?= e($sp['note'] ?? '—') ?></td>
                <td class="text-end fw-bold text-success">₹<?= number_format((float)($sp['amount'] ?? 0), 2) ?></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  <?php endif; ?>

  <div class="sbl-panel">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <h2 class="h6 fw-bold mb-0">Full Accounting Ledger</h2>
      <form method="get" class="d-flex flex-wrap gap-2">
        <input type="hidden" name="view" value="ceo_ledger">
        <input type="hidden" name="tab" value="ledger">
        <select name="type" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Types</option>
          <option value="income" <?= $filterType === 'income' ? 'selected' : '' ?>>Income</option>
          <option value="debit" <?= $filterType === 'debit' ? 'selected' : '' ?>>Payouts</option>
          <option value="expense" <?= $filterType === 'expense' ? 'selected' : '' ?>>Expenses</option>
        </select>
        <select name="status" class="form-select form-select-sm" style="width:auto;" onchange="this.form.submit()">
          <option value="">All Status</option>
          <option value="paid" <?= $filterSt === 'paid' ? 'selected' : '' ?>>Paid</option>
          <option value="pending" <?= $filterSt === 'pending' ? 'selected' : '' ?>>Pending</option>
        </select>
      </form>
    </div>
    <?php if (empty($filteredLedger)): ?>
      <div class="text-center py-4 text-secondary small border rounded-3 bg-light">No accounting entries match your filter yet.</div>
    <?php else: ?>
      <div class="table-responsive">
        <table class="table table-sm table-hover align-middle small mb-0">
          <thead class="table-light"><tr><th>#</th><th>Date</th><th>Type</th><th>Category / Role</th><th>Description</th><th>Method</th><th>Status</th><th class="text-end">Amount</th><th class="text-end">Action</th></tr></thead>
          <tbody>
            <?php foreach ($filteredLedger as $idx => $en):
              $t = (string)($en['type'] ?? 'expense');
              $st = (string)($en['status'] ?? 'paid');
              $tBadge = $t === 'income' ? ['Income', 'bg-success-subtle text-success'] : ($t === 'debit' ? ['Payout', 'bg-primary-subtle text-primary'] : ['Expense', 'bg-danger-subtle text-danger']);
              $rk = (string)($en['role_dept'] ?? '');
              $catLabel = $rk !== '' && isset($payoutRoles[$rk]) ? $payoutRoles[$rk][0] : (string)($en['category'] ?? '—');
            ?>
              <tr>
                <td><?= $idx + 1 ?></td>
                <td class="text-secondary text-nowrap"><?= e($en['entry_date'] ?? substr((string)($en['created_at'] ?? ''), 0, 10)) ?></td>
                <td><span class="badge <?= $tBadge[1] ?>"><?= $tBadge[0] ?></span></td>
                <td><?= e($catLabel) ?></td>
                <td class="fw-semibold"><?= e($en['description'] ?? '—') ?></td>
                <td><?= e($payMethods[$en['payment_method'] ?? 'upi'] ?? strtoupper((string)($en['payment_method'] ?? 'UPI'))) ?></td>
                <td><span class="badge <?= $st === 'paid' ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-dark' ?>"><?= e(ucfirst($st)) ?></span></td>
                <td class="text-end fw-bold <?= $t === 'income' ? 'text-success' : 'text-dark' ?>">
                  <?= $t === 'income' ? '+' : '-' ?>₹<?= number_format((float)($en['amount'] ?? 0), 2) ?>
                </td>
                <td class="text-end">
                  <?php if ($st === 'pending'): ?>
                    <form method="post" action="accountant_portal.php?view=ceo_ledger&tab=ledger" class="d-inline">
                      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                      <input type="hidden" name="action" value="mark_paid">
                      <input type="hidden" name="entry_id" value="<?= (int)($en['id'] ?? 0) ?>">
                      <button type="submit" class="btn btn-outline-success btn-sm py-0 px-2">Mark Paid</button>
                    </form>
                  <?php else: ?>
                    <span class="text-secondary">—</span>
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

<?php require __DIR__ . '/includes/footer.php'; ?>
