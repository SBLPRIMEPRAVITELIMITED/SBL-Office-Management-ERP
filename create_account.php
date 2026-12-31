<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

// Restrict Create Account to unlocked CEO / Manager portal only
if (empty($_SESSION['sbl_ceo_portal_unlocked'])) {
    header('Location: dashboard.php');
    exit;
}

$error = '';
$preview = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'Security token expired. Please try again.';
    } else {
        $action = (string)($_POST['action'] ?? 'create');

        if ($action === 'continue') {
            header('Location: index.php');
            exit;
        }

        $name = trim((string)($_POST['name'] ?? ''));
        $email = trim((string)($_POST['email'] ?? ''));
        $phone = trim((string)($_POST['phone'] ?? ''));
        $department = trim((string)($_POST['department'] ?? 'Operations'));
        $password = (string)($_POST['password'] ?? '');

        if ($name === '' || $email === '' || $password === '') {
            $error = 'Name, username/email, and password are required.';
        } else {
            // Save to MySQL if connected
            $pdo = sbl_db();
            if ($pdo) {
                try {
                    $hash = password_hash($password, PASSWORD_BCRYPT);
                    $stmt = $pdo->prepare(
                        'INSERT INTO users (name, email, phone, password_hash, is_active, created_at)
                         VALUES (:name, :email, :phone, :hash, 1, NOW())'
                    );
                    $stmt->execute([
                        ':name'  => $name,
                        ':email' => $email,
                        ':phone' => $phone,
                        ':hash'  => $hash,
                    ]);
                } catch (Throwable $e) {
                    error_log('[SBL Create Account] ' . $e->getMessage());
                }
            }

            session_regenerate_id(true);
            $_SESSION['sbl_ceo_user'] = [
                'id'         => 1,
                'name'       => $name,
                'email'      => $email,
                'phone'      => $phone,
                'role'       => $department,
                'mode'       => $pdo ? 'mysql' : 'session',
            ];
            $preview = $_SESSION['sbl_ceo_user'];
        }
    }
}

$csrf = sbl_csrf_token();
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Create Account — <?= e(APP_NAME) ?></title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
  <link href="assets/css/style.css" rel="stylesheet">
</head>
<body class="sbl-login-body">
  <div class="sbl-login-shell">
    <div class="sbl-login-card">
      <?php if ($preview !== null): ?>
        <div class="text-center mb-3">
          <div class="sbl-brand-badge mx-auto mb-2 bg-success">
            <i class="bi bi-check-lg"></i>
          </div>
          <h1 class="h5 fw-bold mb-1">Account Created!</h1>
          <p class="small text-secondary mb-0">Preview your profile details before opening the Home Page.</p>
        </div>

        <ul class="list-group list-group-flush small mb-3 border rounded-3">
          <li class="list-group-item d-flex justify-content-between">
            <span class="text-secondary">Full Name</span>
            <span class="fw-semibold"><?= e($preview['name']) ?></span>
          </li>
          <li class="list-group-item d-flex justify-content-between">
            <span class="text-secondary">Username / Email</span>
            <span class="fw-semibold"><?= e($preview['email']) ?></span>
          </li>
          <li class="list-group-item d-flex justify-content-between">
            <span class="text-secondary">Phone</span>
            <span class="fw-semibold"><?= e($preview['phone'] ?: '—') ?></span>
          </li>
          <li class="list-group-item d-flex justify-content-between">
            <span class="text-secondary">Department / Role</span>
            <span class="badge bg-primary-subtle text-primary"><?= e($preview['role']) ?></span>
          </li>
        </ul>

        <form method="post" action="create_account.php">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="continue">
          <button type="submit" class="btn btn-primary btn-sm w-100 fw-semibold py-2">
            <i class="bi bi-grid-fill me-1"></i> Open Home Page &amp; Portals
          </button>
        </form>
      <?php else: ?>
        <div class="text-center mb-3">
          <div class="sbl-brand-badge mx-auto mb-2">
            <i class="bi bi-person-plus-fill"></i>
          </div>
          <div class="sbl-founder-pill mb-2">Create Account</div>
          <h1 class="h5 fw-bold mb-1 text-dark"><?= e(APP_NAME) ?></h1>
          <p class="small text-secondary mb-0">Register your account to access all office portals</p>
        </div>

        <?php if ($error !== ''): ?>
          <div class="alert alert-danger py-2 px-3 small mb-3"><?= e($error) ?></div>
        <?php endif; ?>

        <form method="post" action="create_account.php">
          <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
          <input type="hidden" name="action" value="create">

          <div class="mb-2">
            <label for="name" class="form-label small fw-semibold text-secondary mb-1">Full Name</label>
            <input type="text" class="form-control form-control-sm" id="name" name="name" placeholder="Enter your full name" required autofocus>
          </div>
          <div class="mb-2">
            <label for="email" class="form-label small fw-semibold text-secondary mb-1">Username / Email</label>
            <input type="text" class="form-control form-control-sm" id="email" name="email" placeholder="username or email" required>
          </div>
          <div class="mb-2">
            <label for="phone" class="form-label small fw-semibold text-secondary mb-1">Phone Number</label>
            <input type="text" class="form-control form-control-sm" id="phone" name="phone" placeholder="+91 9876543210">
          </div>
          <div class="mb-2">
            <label for="department" class="form-label small fw-semibold text-secondary mb-1">Department / Role</label>
            <select class="form-select form-select-sm" id="department" name="department">
              <option value="Management / CEO">Management / CEO</option>
              <option value="Digital Marketing">Digital Marketing</option>
              <option value="Sales & Telecaller">Sales &amp; Telecaller</option>
              <option value="IT Developers">IT Developers</option>
              <option value="Job Recruiter">Job Recruiter</option>
              <option value="Accountant / Finance">Accountant / Finance</option>
              <option value="Maintenance & AMC">Maintenance &amp; AMC</option>
            </select>
          </div>
          <div class="mb-3">
            <label for="password" class="form-label small fw-semibold text-secondary mb-1">Password</label>
            <input type="password" class="form-control form-control-sm" id="password" name="password" placeholder="Create password" required>
          </div>

          <button type="submit" class="btn btn-dark btn-sm w-100 fw-semibold py-2">
            <i class="bi bi-check2-circle me-1"></i> Create Account &amp; Preview
          </button>
        </form>

        <div class="text-center mt-3 small">
          <a href="login.php" class="text-decoration-none text-secondary">
            <i class="bi bi-arrow-left me-1"></i> Back to Sign In
          </a>
        </div>
      <?php endif; ?>
    </div>
  </div>
</body>
</html>
