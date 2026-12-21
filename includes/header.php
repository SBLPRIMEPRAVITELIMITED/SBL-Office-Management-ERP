<?php
$pageTitle = $pageTitle ?? APP_NAME;
$activePage = $activePage ?? 'dashboard';
$ceo = sbl_current_user();
$dbConnected = sbl_db() !== null;
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?= e($pageTitle) ?></title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
  <link href="assets/css/style.css" rel="stylesheet">
</head>
<body>
  <nav class="navbar navbar-expand-lg navbar-dark sbl-navbar sticky-top">
    <div class="container-fluid px-3 px-lg-4">
      <a class="navbar-brand d-flex align-items-center gap-2 fw-bold" href="dashboard.php">
        <span class="bg-primary text-white rounded-3 d-inline-flex align-items-center justify-content-center" style="width:32px;height:32px;">
          <i class="bi bi-building-gear"></i>
        </span>
        <span style="font-size:0.98rem;">SBL Office ERP</span>
        <span class="badge bg-warning text-dark ms-1" style="font-size:0.62rem;">Founder Portal</span>
      </a>

      <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#sblNav">
        <span class="navbar-toggler-icon"></span>
      </button>

      <div class="collapse navbar-collapse" id="sblNav">
        <ul class="navbar-nav me-auto mb-2 mb-lg-0 ms-lg-3 gap-1">
          <li class="nav-item">
            <a class="nav-link <?= $activePage === 'dashboard' ? 'active fw-semibold' : '' ?>" href="dashboard.php">
              <i class="bi bi-speedometer2 me-1"></i> Operations Dashboard
            </a>
          </li>
          <li class="nav-item">
            <a class="nav-link <?= $activePage === 'home' ? 'active fw-semibold' : '' ?>" href="index.php">
              <i class="bi bi-grid-fill me-1"></i> Office Home
            </a>
          </li>
          <li class="nav-item">
            <a class="nav-link" href="create_account.php">
              <i class="bi bi-person-plus-fill me-1"></i> Create Account
            </a>
          </li>
        </ul>

        <div class="d-flex align-items-center gap-3">
          <span class="small text-white-50 d-none d-md-inline">
            <span class="sbl-status-dot <?= $dbConnected ? 'bg-success' : 'bg-warning' ?> me-1"></span>
            <?= $dbConnected ? 'MySQL Live' : 'Offline / Ready' ?>
          </span>
          <?php if ($ceo): ?>
            <div class="text-end d-none d-sm-block lh-sm">
              <div class="small fw-semibold text-white"><?= e($ceo['name']) ?></div>
              <div class="text-white-50" style="font-size:0.7rem;"><?= e($ceo['role']) ?></div>
            </div>
          <?php endif; ?>
          <a href="logout.php" class="btn btn-outline-light btn-sm">
            <i class="bi bi-box-arrow-right me-1"></i> Logout
          </a>
        </div>
      </div>
    </div>
  </nav>
  <main class="container-fluid px-3 px-lg-4 py-4">
