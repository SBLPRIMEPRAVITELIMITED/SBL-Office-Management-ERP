<?php
require_once __DIR__ . '/includes/auth.php';

if (sbl_is_logged_in()) {
    header('Location: dashboard.php');
    exit;
}

$error = '';
$username = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'Security token expired. Please refresh and try again.';
    } else {
        $username = trim($_POST['username'] ?? '');
        $password = (string)($_POST['password'] ?? '');
        $res = sbl_attempt_ceo_login($username, $password);
        if ($res['ok']) {
            header('Location: dashboard.php');
            exit;
        }
        $error = $res['error'] ?? 'Unable to sign in.';
    }
}
$csrf = sbl_csrf_token();
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sign In — <?= e(APP_NAME) ?></title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
  <link href="assets/css/style.css" rel="stylesheet">
</head>
<body class="sbl-login-body">
  <div class="sbl-login-shell">
    <div class="sbl-login-card">
      <div class="text-center mb-3">
        <div class="sbl-brand-badge mx-auto mb-2">
          <i class="bi bi-shield-lock-fill"></i>
        </div>
        <div class="sbl-founder-pill mb-2">Employee &amp; Management Portal</div>
        <h1 class="h5 fw-bold mb-1 text-dark"><?= e(APP_NAME) ?></h1>
        <p class="small text-secondary mb-0">Sign in to access your department workspace</p>
      </div>

      <?php if ($error !== ''): ?>
        <div class="alert alert-danger py-2 px-3 small d-flex align-items-center gap-2 mb-3">
          <i class="bi bi-exclamation-circle-fill flex-shrink-0"></i>
          <span><?= e($error) ?></span>
        </div>
      <?php endif; ?>

      <form method="post" action="login.php" autocomplete="on">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">

        <div class="mb-3">
          <label for="username" class="form-label small fw-semibold text-secondary mb-1">Username / Email</label>
          <div class="input-group input-group-sm">
            <span class="input-group-text bg-light text-secondary"><i class="bi bi-person-badge"></i></span>
            <input
              type="text"
              class="form-control"
              id="username"
              name="username"
              value="<?= e($username) ?>"
              placeholder="Enter username or email"
              autocomplete="username"
              required
              autofocus
            >
          </div>
        </div>

        <div class="mb-3">
          <label for="password" class="form-label small fw-semibold text-secondary mb-1">Password</label>
          <div class="input-group input-group-sm">
            <span class="input-group-text bg-light text-secondary"><i class="bi bi-key"></i></span>
            <input
              type="password"
              class="form-control"
              id="password"
              name="password"
              placeholder="Enter password"
              autocomplete="current-password"
              required
            >
            <button type="button" class="btn btn-outline-secondary" id="togglePwd" aria-label="Toggle password">
              <i class="bi bi-eye"></i>
            </button>
          </div>
        </div>

        <button type="submit" class="btn btn-dark btn-sm w-100 fw-semibold py-2">
          <i class="bi bi-box-arrow-in-right me-1"></i> Sign In
        </button>
      </form>

      <div class="text-center mt-3">
        <a href="create_account.php" class="btn btn-outline-primary btn-sm w-100 fw-semibold">
          <i class="bi bi-person-plus me-1"></i> Create Account
        </a>
      </div>

      <div class="text-center text-secondary mt-3 pt-3 border-top" style="font-size: 0.72rem;">
        <i class="bi bi-shield-check text-primary me-1"></i>
        SBL Office Portal · Encrypted PHP Session
      </div>
    </div>
  </div>

  <script>
    const toggle = document.getElementById('togglePwd');
    const pwd = document.getElementById('password');
    toggle.addEventListener('click', () => {
      const isHidden = pwd.type === 'password';
      pwd.type = isHidden ? 'text' : 'password';
      toggle.innerHTML = isHidden ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
    });
  </script>
</body>
</html>
