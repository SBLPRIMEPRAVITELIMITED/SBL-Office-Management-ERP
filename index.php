<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Office Home — ' . APP_NAME;
$activePage = 'home';

$stats = [
    'leads'     => sbl_count('leads'),
    'projects'  => sbl_count('projects'),
    'employees' => sbl_count('users', 'is_active = 1'),
    'campaigns' => sbl_count('campaigns'),
];

$modules = [
    [
        'title' => 'Total Operations Dashboard',
        'badge' => 'CEO Command Center',
        'icon'  => 'bi-speedometer2',
        'color' => 'primary',
        'desc'  => 'Unified live KPIs across leads, sales SLA, IT development, deals, AMC, startup products, finance & audit logs.',
        'href'  => 'dashboard.php',
        'cta'   => 'Open Dashboard',
    ],
    [
        'title' => 'Digital Marketing & Ad Leads',
        'badge' => 'Step 01 · Campaigns',
        'icon'  => 'bi-megaphone-fill',
        'color' => 'info',
        'desc'  => 'Facebook, Instagram Reels, Google Ads & Website campaign performance with automated lead capture.',
        'href'  => 'dashboard.php#leads',
        'cta'   => 'View in Dashboard',
    ],
    [
        'title' => 'Sales & 10-Min Calling SLA',
        'badge' => 'Step 02–05 · Sales',
        'icon'  => 'bi-telephone-inbound-fill',
        'color' => 'danger',
        'desc'  => 'Monitor 10-minute calling SLA timers, overdue escalations, quotations, approvals & confirmed clients.',
        'href'  => 'dashboard.php#sales',
        'cta'   => 'View SLA Overview',
    ],
    [
        'title' => 'IT Developers & Delivery',
        'badge' => 'Web · App · AI Agent',
        'icon'  => 'bi-code-square',
        'color' => 'success',
        'desc'  => 'Track confirmed client builds across Web, Mobile App & AI Agent tracks through final delivery.',
        'href'  => 'dashboard.php#projects',
        'cta'   => 'View Projects',
    ],
    [
        'title' => 'Existing Clients & AMC',
        'badge' => 'Maintenance',
        'icon'  => 'bi-shield-check',
        'color' => 'warning',
        'desc'  => 'Active AMC contracts, renewal alerts, and client maintenance support tickets.',
        'href'  => 'dashboard.php#amc',
        'cta'   => 'View AMC Status',
    ],
    [
        'title' => 'Job Recruiter & Hiring',
        'badge' => 'Recruitment · HR',
        'icon'  => 'bi-person-check-fill',
        'color' => 'secondary',
        'desc'  => 'Manage job postings, candidate screening, interviews, and onboarding for office roles.',
        'href'  => 'dashboard.php#audit',
        'cta'   => 'Open Recruiter',
    ],
    [
        'title' => 'Employees & Audit Logs',
        'badge' => 'RBAC · Governance',
        'icon'  => 'bi-people-fill',
        'color' => 'dark',
        'desc'  => 'Review active staff accounts, department roles, and immutable system activity logs.',
        'href'  => 'dashboard.php#audit',
        'cta'   => 'View Governance',
    ],
];

require __DIR__ . '/includes/header.php';
?>

<section class="sbl-hero mb-4">
  <div class="row align-items-center g-3">
    <div class="col-lg-8">
      <div class="badge bg-warning text-dark mb-2">CEO Founder Portal · Single Control Hub</div>
      <h1 class="h3 fw-bold mb-2">Welcome to SBL Office Management ERP</h1>
      <p class="mb-3 text-white-50">
        Centralized PHP operations platform for Digital Marketing, Lead Capture, Sales SLA, IT Delivery, AMC Maintenance, Finance &amp; Governance.
      </p>
      <div class="d-flex flex-wrap gap-2">
        <a href="dashboard.php" class="btn btn-light btn-sm fw-semibold">
          <i class="bi bi-speedometer2 me-1"></i> Open Operations Dashboard
        </a>
        <a href="#office-modules" class="btn btn-outline-light btn-sm">
          <i class="bi bi-grid me-1"></i> Explore Office Options
        </a>
      </div>
    </div>
    <div class="col-lg-4">
      <div class="row g-2 text-center">
        <div class="col-6">
          <div class="bg-white bg-opacity-10 rounded-3 p-2">
            <div class="fs-4 fw-bold"><?= number_format($stats['leads']) ?></div>
            <div class="small text-white-50">Total Leads</div>
          </div>
        </div>
        <div class="col-6">
          <div class="bg-white bg-opacity-10 rounded-3 p-2">
            <div class="fs-4 fw-bold"><?= number_format($stats['projects']) ?></div>
            <div class="small text-white-50">Projects</div>
          </div>
        </div>
        <div class="col-6">
          <div class="bg-white bg-opacity-10 rounded-3 p-2">
            <div class="fs-4 fw-bold"><?= number_format($stats['employees']) ?></div>
            <div class="small text-white-50">Active Staff</div>
          </div>
        </div>
        <div class="col-6">
          <div class="bg-white bg-opacity-10 rounded-3 p-2">
            <div class="fs-4 fw-bold"><?= number_format($stats['campaigns']) ?></div>
            <div class="small text-white-50">Campaigns</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<section id="office-modules">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h5 fw-bold mb-0"><i class="bi bi-grid-fill text-primary me-2"></i>Office Management Options</h2>
    <span class="small text-secondary"><?= count($modules) ?> Operations Modules</span>
  </div>
  <div class="row g-3">
    <?php foreach ($modules as $m): ?>
      <div class="col-12 col-md-6 col-xl-4">
        <a href="<?= e($m['href']) ?>" class="sbl-module-tile">
          <div>
            <div class="d-flex justify-content-between align-items-start mb-3">
              <div class="sbl-icon-box bg-<?= e($m['color']) ?>-subtle text-<?= e($m['color']) ?>">
                <i class="bi <?= e($m['icon']) ?>"></i>
              </div>
              <span class="badge bg-<?= e($m['color']) ?>-subtle text-<?= e($m['color']) ?>"><?= e($m['badge']) ?></span>
            </div>
            <h3 class="h6 fw-bold mb-1"><?= e($m['title']) ?></h3>
            <p class="small text-secondary mb-3"><?= e($m['desc']) ?></p>
          </div>
          <div class="pt-2 border-top d-flex justify-content-between align-items-center small fw-semibold text-<?= e($m['color']) ?>">
            <span><?= e($m['cta']) ?></span>
            <i class="bi bi-arrow-right"></i>
          </div>
        </a>
      </div>
    <?php endforeach; ?>
  </div>
</section>

<?php require __DIR__ . '/includes/footer.php'; ?>
