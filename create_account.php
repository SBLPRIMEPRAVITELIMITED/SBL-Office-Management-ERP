<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$ceoUnlocked = !empty($_SESSION['sbl_ceo_portal_unlocked']);
if (!$ceoUnlocked && !sbl_has_any_role(['manager', 'recruiter'])) {
    if (sbl_is_ceo()) {
        header('Location: dashboard.php');
        exit;
    }
    sbl_render_access_denied('Employee Account Management');
}

$pageTitle = 'Employee Accounts & Roles — ' . APP_NAME;
$activePage = 'create_account';

$catalog = sbl_role_catalog();
$assignableSlugs = sbl_assignable_role_slugs();
$assignableGroups = [];
foreach ($assignableSlugs as $slug) {
    if (!isset($catalog[$slug])) {
        continue;
    }
    $grp = $catalog[$slug]['group'];
    $assignableGroups[$grp][$slug] = $catalog[$slug];
}

$currentUser = sbl_current_user();
$currentUserId = (int)($currentUser['id'] ?? 0);
$pdo = sbl_db();

$error = '';
$flashMsg = '';
$createdPreview = null;

function sbl_audit_account_action(PDO $pdo, int $actorId, string $action, int $targetId): void
{
    try {
        $stmt = $pdo->prepare(
            'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, created_at)
             VALUES (:uid, :action, :etype, :eid, NOW())'
        );
        $stmt->execute([
            ':uid'    => $actorId > 0 ? $actorId : null,
            ':action' => $action,
            ':etype'  => 'user',
            ':eid'    => $targetId,
        ]);
    } catch (Throwable $e) {
        error_log('[SBL Account Audit] ' . $e->getMessage());
    }
}

function sbl_fetch_user_role_slugs(PDO $pdo, int $userId): array
{
    $stmt = $pdo->prepare(
        'SELECT r.slug FROM roles r
         INNER JOIN user_roles ur ON ur.role_id = r.id
         WHERE ur.user_id = :uid'
    );
    $stmt->execute([':uid' => $userId]);
    return array_values(array_unique(array_map(
        static fn($s) => strtolower(trim((string)$s)),
        $stmt->fetchAll(PDO::FETCH_COLUMN) ?: []
    )));
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'Security token expired. Please refresh and try again.';
    } elseif (!$pdo) {
        $error = 'MySQL database is not connected yet. Connect public_html/.env first so employee accounts are saved permanently and work across devices.';
    } else {
        sbl_ensure_rbac_roles($pdo);
        $action = (string)($_POST['action'] ?? 'create');

        if ($action === 'create') {
            $name     = trim((string)($_POST['name'] ?? ''));
            $email    = trim((string)($_POST['email'] ?? ''));
            $phone    = trim((string)($_POST['phone'] ?? ''));
            $roleSlug = strtolower(trim((string)($_POST['role_slug'] ?? '')));
            $password = (string)($_POST['password'] ?? '');

            if ($name === '' || $email === '' || $password === '') {
                $error = 'Full name, username/email, and password are required.';
            } elseif (strlen($name) > 120 || strlen($email) > 160 || strlen($phone) > 30) {
                $error = 'One or more fields exceed the allowed length.';
            } elseif (strlen($password) < 8) {
                $error = 'Password must be at least 8 characters long.';
            } elseif (!in_array($roleSlug, $assignableSlugs, true) || !isset($catalog[$roleSlug])) {
                $error = 'Selected department role is invalid or not permitted for your account.';
            } else {
                try {
                    $roleStmt = $pdo->prepare('SELECT id, name FROM roles WHERE slug = :slug LIMIT 1');
                    $roleStmt->execute([':slug' => $roleSlug]);
                    $roleRow = $roleStmt->fetch();
                    if (!$roleRow) {
                        $error = 'Selected role could not be loaded in the database.';
                    } else {
                        $pdo->beginTransaction();
                        $hash = password_hash($password, PASSWORD_BCRYPT);
                        $stmt = $pdo->prepare(
                            'INSERT INTO users (name, email, phone, password_hash, is_active, created_at)
                             VALUES (:name, :email, :phone, :hash, 1, NOW())'
                        );
                        $stmt->execute([
                            ':name'  => $name,
                            ':email' => $email,
                            ':phone' => $phone !== '' ? $phone : null,
                            ':hash'  => $hash,
                        ]);
                        $newUserId = (int)$pdo->lastInsertId();

                        $assignStmt = $pdo->prepare(
                            'INSERT INTO user_roles (user_id, role_id) VALUES (:uid, :rid)'
                        );
                        $assignStmt->execute([
                            ':uid' => $newUserId,
                            ':rid' => (int)$roleRow['id'],
                        ]);
                        $pdo->commit();

                        sbl_audit_account_action($pdo, $currentUserId, 'user_created:' . $roleSlug, $newUserId);

                        // Do NOT overwrite $_SESSION['sbl_ceo_user'] — keep CEO/Manager/Recruiter signed in!
                        $createdPreview = [
                            'id'         => $newUserId,
                            'name'       => $name,
                            'email'      => $email,
                            'phone'      => $phone,
                            'role_label' => $catalog[$roleSlug]['label'],
                            'role_route' => $catalog[$roleSlug]['route'],
                        ];
                        $flashMsg = 'Employee account created and role assigned in MySQL. Your own login session was preserved.';
                    }
                } catch (PDOException $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    $code = (string)$e->getCode();
                    if ($code === '23000' || str_contains($e->getMessage(), '1062')) {
                        $error = 'An account with this username/email already exists.';
                    } else {
                        error_log('[SBL Create Account] ' . $e->getMessage());
                        $error = 'Could not save the employee account. Please try again.';
                    }
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    error_log('[SBL Create Account] ' . $e->getMessage());
                    $error = 'Could not save the employee account. Please try again.';
                }
            }
        } elseif ($action === 'update_role') {
            $targetId = (int)($_POST['target_user_id'] ?? 0);
            $roleSlug = strtolower(trim((string)($_POST['role_slug'] ?? '')));

            if ($targetId <= 0 || !in_array($roleSlug, $assignableSlugs, true) || !isset($catalog[$roleSlug])) {
                $error = 'Invalid employee or department role selection.';
            } else {
                try {
                    $existingSlugs = sbl_fetch_user_role_slugs($pdo, $targetId);
                    if (!sbl_can_manage_target_roles($existingSlugs)) {
                        $error = 'You do not have permission to change this account\'s role.';
                    } else {
                        $roleStmt = $pdo->prepare('SELECT id FROM roles WHERE slug = :slug LIMIT 1');
                        $roleStmt->execute([':slug' => $roleSlug]);
                        $roleId = (int)$roleStmt->fetchColumn();
                        if ($roleId <= 0) {
                            $error = 'Selected role could not be found.';
                        } else {
                            $pdo->beginTransaction();
                            $pdo->prepare('DELETE FROM user_roles WHERE user_id = :uid')->execute([':uid' => $targetId]);
                            $pdo->prepare('INSERT INTO user_roles (user_id, role_id) VALUES (:uid, :rid)')
                                ->execute([':uid' => $targetId, ':rid' => $roleId]);
                            $pdo->commit();

                            sbl_audit_account_action($pdo, $currentUserId, 'user_role_updated:' . $roleSlug, $targetId);
                            $flashMsg = 'Department role updated to ' . $catalog[$roleSlug]['label'] . '. Employee must sign out and back in for changes to apply.';
                        }
                    }
                } catch (Throwable $e) {
                    if ($pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    error_log('[SBL Update Role] ' . $e->getMessage());
                    $error = 'Could not update the employee role.';
                }
            }
        } elseif ($action === 'toggle_active') {
            $targetId  = (int)($_POST['target_user_id'] ?? 0);
            $newStatus = (int)($_POST['new_status'] ?? 0) === 1 ? 1 : 0;

            if ($targetId <= 0) {
                $error = 'Invalid employee account.';
            } elseif ($targetId === $currentUserId && $newStatus === 0) {
                $error = 'You cannot deactivate your own currently signed-in account.';
            } else {
                try {
                    $existingSlugs = sbl_fetch_user_role_slugs($pdo, $targetId);
                    if (!sbl_can_manage_target_roles($existingSlugs)) {
                        $error = 'You do not have permission to modify this account.';
                    } else {
                        $stmt = $pdo->prepare('UPDATE users SET is_active = :st WHERE id = :uid');
                        $stmt->execute([':st' => $newStatus, ':uid' => $targetId]);
                        sbl_audit_account_action($pdo, $currentUserId, $newStatus === 1 ? 'user_activated' : 'user_deactivated', $targetId);
                        $flashMsg = $newStatus === 1 ? 'Employee account reactivated.' : 'Employee account deactivated.';
                    }
                } catch (Throwable $e) {
                    error_log('[SBL Toggle Active] ' . $e->getMessage());
                    $error = 'Could not update account status.';
                }
            }
        }
    }
}

// Fetch employees with their assigned roles
$employees = [];
if ($pdo) {
    try {
        $rows = $pdo->query(
            'SELECT u.id, u.name, u.email, u.phone, u.is_active, u.created_at,
                    r.slug AS role_slug, r.name AS role_name
             FROM users u
             LEFT JOIN user_roles ur ON ur.user_id = u.id
             LEFT JOIN roles r ON r.id = ur.role_id
             ORDER BY u.id DESC'
        )->fetchAll() ?: [];
        foreach ($rows as $row) {
            $uid = (int)$row['id'];
            if (!isset($employees[$uid])) {
                $employees[$uid] = [
                    'id'         => $uid,
                    'name'       => $row['name'],
                    'email'      => $row['email'],
                    'phone'      => $row['phone'],
                    'is_active'  => (int)$row['is_active'],
                    'created_at' => $row['created_at'],
                    'role_slugs' => [],
                    'role_names' => [],
                ];
            }
            if (!empty($row['role_slug'])) {
                $employees[$uid]['role_slugs'][] = strtolower((string)$row['role_slug']);
                $employees[$uid]['role_names'][] = (string)$row['role_name'];
            }
        }
    } catch (Throwable $e) {
        error_log('[SBL Employee List] ' . $e->getMessage());
    }
}

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-person-plus-fill text-primary me-2"></i>Employee Accounts &amp; Department Roles</h1>
    <p class="small text-secondary mb-0">
      Create individual employee logins with strict per-department permissions. Each employee sees only their own workspace.
    </p>
  </div>
  <div class="d-flex flex-wrap gap-2">
    <?php if ($ceoUnlocked): ?>
      <a href="dashboard.php" class="btn btn-outline-danger btn-sm"><i class="bi bi-speedometer2 me-1"></i> CEO Dashboard</a>
    <?php endif; ?>
    <?php if (sbl_can_access_portal('manager')): ?>
      <a href="manager_portal.php" class="btn btn-outline-success btn-sm"><i class="bi bi-briefcase me-1"></i> Manager Portal</a>
    <?php endif; ?>
    <?php if (sbl_can_access_portal('recruiter')): ?>
      <a href="recruiter_portal.php" class="btn btn-outline-dark btn-sm"><i class="bi bi-person-check me-1"></i> Recruiter Portal</a>
    <?php endif; ?>
  </div>
</div>

<?php if (!$pdo): ?>
  <div class="alert alert-warning small d-flex align-items-start gap-2 mb-4">
    <i class="bi bi-database-exclamation fs-6 mt-0 flex-shrink-0"></i>
    <div>
      <strong>MySQL Database Not Connected Yet.</strong>
      Employee accounts require a live MySQL connection so staff can sign in securely from their own devices. Configure <code>public_html/.env</code> on Hostinger first, then return here to onboard employees.
    </div>
  </div>
<?php endif; ?>

<?php if ($error !== ''): ?>
  <div class="alert alert-danger py-2 px-3 small mb-3 d-flex align-items-center gap-2">
    <i class="bi bi-exclamation-triangle-fill flex-shrink-0"></i>
    <span><?= e($error) ?></span>
  </div>
<?php endif; ?>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-success py-2 px-3 small mb-3">
    <div class="d-flex align-items-center gap-2 fw-semibold">
      <i class="bi bi-check-circle-fill flex-shrink-0"></i>
      <span><?= e($flashMsg) ?></span>
    </div>
    <?php if ($createdPreview !== null): ?>
      <div class="mt-2 pt-2 border-top border-success-subtle d-flex flex-wrap gap-3 small text-dark">
        <span><strong>Name:</strong> <?= e($createdPreview['name']) ?></span>
        <span><strong>Login:</strong> <?= e($createdPreview['email']) ?></span>
        <span><strong>Role:</strong> <?= e($createdPreview['role_label']) ?></span>
        <span><strong>Workspace:</strong> <code><?= e($createdPreview['role_route']) ?></code></span>
      </div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<div class="row g-4">
  <!-- Create Employee Form -->
  <div class="col-12 col-lg-4">
    <div class="sbl-panel h-100">
      <h2 class="h6 fw-bold mb-1"><i class="bi bi-person-plus text-primary me-1"></i> Create New Employee Login</h2>
      <p class="small text-secondary mb-3">
        <?php if ($ceoUnlocked): ?>
          CEO mode: you can assign any department or management role.
        <?php elseif (sbl_has_any_role(['manager'])): ?>
          Manager mode: you can onboard any employee role except CEO.
        <?php else: ?>
          Recruiter mode: you can onboard staff roles (CEO &amp; Manager restricted).
        <?php endif; ?>
      </p>

      <form method="post" action="create_account.php" autocomplete="off">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="create">

        <div class="mb-2">
          <label for="name" class="form-label small fw-semibold text-secondary mb-1">Full Name</label>
          <input type="text" class="form-control form-control-sm" id="name" name="name" maxlength="120" placeholder="e.g. Ravi Kumar" required>
        </div>
        <div class="mb-2">
          <label for="email" class="form-label small fw-semibold text-secondary mb-1">Username / Email</label>
          <input type="text" class="form-control form-control-sm" id="email" name="email" maxlength="160" placeholder="ravi@sblprime.com" required>
        </div>
        <div class="mb-2">
          <label for="phone" class="form-label small fw-semibold text-secondary mb-1">Phone Number</label>
          <input type="text" class="form-control form-control-sm" id="phone" name="phone" maxlength="30" placeholder="+91 9876543210">
        </div>
        <div class="mb-2">
          <label for="role_slug" class="form-label small fw-semibold text-secondary mb-1">Department / Role Permission</label>
          <select class="form-select form-select-sm" id="role_slug" name="role_slug" required>
            <?php foreach ($assignableGroups as $groupName => $items): ?>
              <optgroup label="<?= e($groupName) ?>">
                <?php foreach ($items as $slug => $meta): ?>
                  <option value="<?= e($slug) ?>"><?= e($meta['label']) ?></option>
                <?php endforeach; ?>
              </optgroup>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="mb-3">
          <label for="password" class="form-label small fw-semibold text-secondary mb-1">Initial Password (min 8 chars)</label>
          <input type="password" class="form-control form-control-sm" id="password" name="password" minlength="8" placeholder="Create strong password" required>
        </div>

        <button type="submit" class="btn btn-dark btn-sm w-100 fw-semibold py-2" <?= !$pdo ? 'disabled' : '' ?>>
          <i class="bi bi-check2-circle me-1"></i> Create Employee Account
        </button>
      </form>
    </div>
  </div>

  <!-- Employee Directory & Role Assignment -->
  <div class="col-12 col-lg-8">
    <div class="sbl-panel h-100">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="h6 fw-bold mb-0"><i class="bi bi-people-fill text-dark me-1"></i> Active Team &amp; Assigned Permissions</h2>
        <span class="badge bg-light text-dark border"><?= count($employees) ?> accounts</span>
      </div>

      <?php if (empty($employees)): ?>
        <div class="text-center py-5 text-secondary small border rounded-3 bg-light">
          <?= $pdo ? 'No employee accounts in MySQL yet. Create your first employee login using the form.' : 'Connect MySQL to view and manage employee accounts.' ?>
        </div>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm table-hover align-middle small mb-0">
            <thead class="table-light">
              <tr>
                <th>Employee</th>
                <th>Login / Phone</th>
                <th>Assigned Role</th>
                <th>Status</th>
                <th class="text-end">Manage</th>
              </tr>
            </thead>
            <tbody>
              <?php foreach ($employees as $emp):
                $primarySlug = $emp['role_slugs'][0] ?? '';
                $canManage = sbl_can_manage_target_roles($emp['role_slugs']);
                $isSelf = $emp['id'] === $currentUserId;
              ?>
                <tr>
                  <td class="fw-semibold">
                    <?= e($emp['name']) ?>
                    <?php if ($isSelf): ?>
                      <span class="badge bg-primary-subtle text-primary ms-1">You</span>
                    <?php endif; ?>
                  </td>
                  <td>
                    <div><?= e($emp['email']) ?></div>
                    <?php if (!empty($emp['phone'])): ?>
                      <div class="text-secondary" style="font-size:0.75rem;"><?= e($emp['phone']) ?></div>
                    <?php endif; ?>
                  </td>
                  <td>
                    <?php if (empty($emp['role_slugs'])): ?>
                      <span class="badge bg-danger-subtle text-danger">Unassigned</span>
                    <?php else: ?>
                      <?php foreach ($emp['role_slugs'] as $rSlug):
                        $rMeta = $catalog[$rSlug] ?? ['label' => $rSlug, 'color' => 'secondary'];
                      ?>
                        <span class="badge bg-<?= e($rMeta['color']) ?>-subtle text-<?= e($rMeta['color']) === 'info' || e($rMeta['color']) === 'warning' ? 'dark' : e($rMeta['color']) ?> mb-1"><?= e($rMeta['label']) ?></span>
                      <?php endforeach; ?>
                    <?php endif; ?>
                  </td>
                  <td>
                    <?php if ($emp['is_active']): ?>
                      <span class="badge bg-success-subtle text-success">Active</span>
                    <?php else: ?>
                      <span class="badge bg-secondary-subtle text-secondary">Disabled</span>
                    <?php endif; ?>
                  </td>
                  <td class="text-end">
                    <?php if ($canManage): ?>
                      <div class="d-inline-flex flex-wrap justify-content-end gap-1">
                        <form method="post" action="create_account.php" class="d-inline-flex align-items-center gap-1">
                          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                          <input type="hidden" name="action" value="update_role">
                          <input type="hidden" name="target_user_id" value="<?= $emp['id'] ?>">
                          <select name="role_slug" class="form-select form-select-sm py-0" style="width:155px;font-size:0.72rem;" aria-label="Change role for <?= e($emp['name']) ?>">
                            <?php foreach ($assignableGroups as $groupName => $items): ?>
                              <optgroup label="<?= e($groupName) ?>">
                                <?php foreach ($items as $slug => $meta): ?>
                                  <option value="<?= e($slug) ?>" <?= $slug === $primarySlug ? 'selected' : '' ?>><?= e($meta['label']) ?></option>
                                <?php endforeach; ?>
                              </optgroup>
                            <?php endforeach; ?>
                          </select>
                          <button type="submit" class="btn btn-outline-primary btn-sm py-0 px-2" style="font-size:0.72rem;">Save</button>
                        </form>
                        <?php if (!$isSelf): ?>
                          <form method="post" action="create_account.php" class="d-inline">
                            <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                            <input type="hidden" name="action" value="toggle_active">
                            <input type="hidden" name="target_user_id" value="<?= $emp['id'] ?>">
                            <input type="hidden" name="new_status" value="<?= $emp['is_active'] ? '0' : '1' ?>">
                            <button type="submit" class="btn btn-outline-<?= $emp['is_active'] ? 'danger' : 'success' ?> btn-sm py-0 px-2" style="font-size:0.72rem;">
                              <?= $emp['is_active'] ? 'Disable' : 'Enable' ?>
                            </button>
                          </form>
                        <?php endif; ?>
                      </div>
                    <?php else: ?>
                      <span class="text-secondary" style="font-size:0.72rem;">Protected</span>
                    <?php endif; ?>
                  </td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    </div>
  </div>
</div>

<?php require __DIR__ . '/includes/footer.php'; ?>
