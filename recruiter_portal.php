<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_portal('recruiter', null, 'Job Recruiter Portal');

$pageTitle = 'Job Recruiter Portal — ' . APP_NAME;
$activePage = 'recruiter';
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

require __DIR__ . '/includes/header.php';
?>
<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-person-check-fill text-dark me-2"></i>Job Recruiter Portal</h1>
    <p class="small text-secondary mb-0">Hiring, job postings, candidate screening, interviews &amp; staff onboarding.</p>
  </div>
  <div class="d-flex gap-2">
    <a href="create_account.php" class="btn btn-primary btn-sm"><i class="bi bi-person-plus me-1"></i> Onboard Employee</a>
    <?php if (sbl_can_access_portal('manager')): ?>
      <a href="manager_portal.php" class="btn btn-outline-dark btn-sm"><i class="bi bi-arrow-left me-1"></i> Manager Dashboard</a>
    <?php endif; ?>
  </div>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Active Staff</div><div class="h4 fw-bold mb-0"><?= count($staff) ?></div></div></div>
  <div class="col-6 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Hiring Pipeline</div><div class="h6 fw-bold text-primary mb-0 mt-1">Open Roles &amp; Interviews</div></div></div>
  <div class="col-12 col-md-4"><div class="sbl-kpi-card"><div class="small text-secondary">Onboarding</div><div class="h6 fw-bold text-success mb-0 mt-1">Ready</div></div></div>
</div>

<div class="sbl-panel">
  <h2 class="h6 fw-bold mb-3">Team / Onboarded Employees</h2>
  <?php if (empty($staff)): ?>
    <p class="text-secondary small mb-0">No employee records in MySQL yet. Use <strong>Onboard Employee</strong> above to add staff.</p>
  <?php else: ?>
    <div class="table-responsive"><table class="table table-sm small mb-0"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Status</th></tr></thead><tbody>
    <?php foreach ($staff as $u): ?>
      <tr>
        <td class="fw-semibold"><?= e($u['name'] ?? '—') ?></td>
        <td><?= e($u['email'] ?? '—') ?></td>
        <td><?= e($u['phone'] ?? '—') ?></td>
        <td><?= !empty($u['role_names']) ? '<span class="badge bg-dark-subtle text-dark">' . e($u['role_names']) . '</span>' : '<span class="badge bg-danger-subtle text-danger">Unassigned</span>' ?></td>
        <td><span class="badge <?= !empty($u['is_active']) ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary' ?>"><?= !empty($u['is_active']) ? 'Active' : 'Inactive' ?></span></td>
      </tr>
    <?php endforeach; ?>
    </tbody></table></div>
  <?php endif; ?>
</div>
<?php require __DIR__ . '/includes/footer.php'; ?>
