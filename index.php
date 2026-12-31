<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'SBL Office ERP — Select Your Portal';
$activePage = 'home';

require __DIR__ . '/includes/header.php';
?>

<!-- CLEAN ROLE-BASED PORTALS (Matches SBL Air Compressor ERP Home Page) -->
<div class="mb-4">
  <div class="mb-4">
    <h5 class="fw-bold mb-0 text-dark"><i class="bi bi-grid-3x3-gap-fill text-danger me-2"></i>Select Your Portal</h5>
    <small class="text-muted">Choose your department portal to begin work.</small>
  </div>
  <div class="row g-4">
    <?php
    $portals = [
      ['title' => 'Lead Management', 'desc' => 'SBL product leads, calls, quotations & send to team', 'icon' => 'bi-telephone-outbound-fill', 'url' => 'telecaller_portal.php', 'color' => '#2563eb'],
      ['title' => 'Sales Employees Portal', 'desc' => 'Pipeline, quotations, approvals & confirmations', 'icon' => 'bi-cart-check-fill', 'url' => 'sales_portal.php', 'color' => '#c8102e'],
      ['title' => 'Departments Management Portal', 'desc' => 'Website, App, Software, AI Agent & Marketing work', 'icon' => 'bi-diagram-3-fill', 'url' => 'developer_portal.php', 'color' => '#1e293b'],
      ['title' => 'Existing Clients & AMC', 'desc' => 'Active AMC contracts, renewals & support tickets', 'icon' => 'bi-shield-check', 'url' => 'amc_portal.php', 'color' => '#16a34a'],
      ['title' => 'WhatsApp Business API Management', 'desc' => 'Multi-client Cloud API, keys, templates, queue & billing', 'icon' => 'bi-whatsapp', 'url' => 'whatsapp_portal.php', 'color' => '#15803d'],
      ['title' => 'Accountant Portal', 'desc' => 'Payments, salaries, expenses, profit & dues', 'icon' => 'bi-calculator-fill', 'url' => 'accountant_portal.php', 'color' => '#0d9488'],
      ['title' => 'Job Recruiter Portal', 'desc' => 'Hiring, job postings, screening & onboarding', 'icon' => 'bi-person-check-fill', 'url' => 'recruiter_portal.php', 'color' => '#0f172a'],
      ['title' => 'Manager Dashboard', 'desc' => 'Completed project payments & deal closure totals', 'icon' => 'bi-cash-coin', 'url' => 'manager_portal.php', 'color' => '#047857'],
      ['title' => 'CEO Dashboard', 'desc' => 'Total office KPIs, departments & audit logs', 'icon' => 'bi-lock-fill', 'url' => 'dashboard.php', 'color' => '#9f0d24'],
    ];
    foreach ($portals as $p): ?>
      <div class="col-12 col-sm-6 col-lg-4">
        <a href="<?= e($p['url']) ?>" class="text-decoration-none">
          <div class="bg-white border rounded-3 p-4 h-100 d-flex align-items-center gap-3" style="box-shadow:0 1px 3px rgba(15,23,42,.04);transition:transform .15s ease,box-shadow .15s ease;" onmouseover="this.style.transform='translateY(-3px)';this.style.boxShadow='0 10px 24px rgba(15,23,42,.09)';" onmouseout="this.style.transform='none';this.style.boxShadow='0 1px 3px rgba(15,23,42,.04)';">
            <div class="d-flex align-items-center justify-content-center rounded-3 text-white flex-shrink-0" style="width:56px;height:56px;background:<?= e($p['color']) ?>;font-size:1.55rem;">
              <i class="bi <?= e($p['icon']) ?>"></i>
            </div>
            <div>
              <div class="fw-bold text-dark fs-6"><?= e($p['title']) ?></div>
              <div class="text-muted small"><?= e($p['desc']) ?></div>
            </div>
          </div>
        </a>
      </div>
    <?php endforeach; ?>
  </div>
</div>

<?php require __DIR__ . '/includes/footer.php'; ?>
