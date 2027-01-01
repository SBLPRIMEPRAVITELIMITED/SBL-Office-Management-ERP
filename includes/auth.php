<?php
require_once __DIR__ . '/../config/db.php';

function sbl_csrf_token(): string {
    if (empty($_SESSION['sbl_csrf'])) {
        $_SESSION['sbl_csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['sbl_csrf'];
}

function sbl_verify_csrf(?string $token): bool {
    return is_string($token)
        && !empty($_SESSION['sbl_csrf'])
        && hash_equals($_SESSION['sbl_csrf'], $token);
}

function sbl_current_user(): ?array {
    return $_SESSION['sbl_ceo_user'] ?? null;
}

function sbl_is_logged_in(): bool {
    return !empty($_SESSION['sbl_ceo_user']);
}

function sbl_require_ceo(): void {
    if (!sbl_is_logged_in()) {
        header('Location: login.php');
        exit;
    }
}

/**
 * Single source of truth for all office RBAC roles.
 */
function sbl_role_catalog(): array {
    return [
        'ceo'               => ['label' => 'CEO / Founder (Full Access)', 'group' => 'Management', 'route' => 'dashboard.php', 'color' => 'danger'],
        'manager'           => ['label' => 'Manager / Operations', 'group' => 'Management', 'route' => 'manager_portal.php', 'color' => 'success'],
        'telecaller'        => ['label' => 'Lead Management / Telecaller', 'group' => 'Sales & Marketing', 'route' => 'telecaller_portal.php', 'color' => 'primary'],
        'sales'             => ['label' => 'Sales Team', 'group' => 'Sales & Marketing', 'route' => 'sales_portal.php', 'color' => 'danger'],
        'digital_marketing' => ['label' => 'Digital Marketing (Campaigns & Ads)', 'group' => 'Sales & Marketing', 'route' => 'marketing_portal.php', 'color' => 'warning'],
        'whatsapp'          => ['label' => 'WhatsApp Business API Manager', 'group' => 'Sales & Marketing', 'route' => 'whatsapp_portal.php', 'color' => 'success'],
        'dev_web'           => ['label' => 'Website Development', 'group' => 'IT Development (Private)', 'route' => 'developer_portal.php?track=web', 'color' => 'primary'],
        'dev_app'           => ['label' => 'App Development', 'group' => 'IT Development (Private)', 'route' => 'developer_portal.php?track=app', 'color' => 'success'],
        'dev_erp'           => ['label' => 'Software Development (ERP / CRM)', 'group' => 'IT Development (Private)', 'route' => 'developer_portal.php?track=erp', 'color' => 'dark'],
        'dev_ai_agent'      => ['label' => 'AI Agent Automation', 'group' => 'IT Development (Private)', 'route' => 'developer_portal.php?track=ai_agent', 'color' => 'info'],
        'dev_marketing'     => ['label' => 'Digital Marketing Executive', 'group' => 'IT Development (Private)', 'route' => 'developer_portal.php?track=marketing', 'color' => 'warning'],
        'developer'         => ['label' => 'IT Lead (All 5 Departments)', 'group' => 'IT Development (Private)', 'route' => 'developer_portal.php', 'color' => 'dark'],
        'amc_web'           => ['label' => 'Website AMC Support', 'group' => 'Existing Clients & AMC (Private)', 'route' => 'amc_portal.php?track=web', 'color' => 'primary'],
        'amc_app'           => ['label' => 'App AMC Support', 'group' => 'Existing Clients & AMC (Private)', 'route' => 'amc_portal.php?track=app', 'color' => 'success'],
        'amc_erp'           => ['label' => 'Software AMC Support', 'group' => 'Existing Clients & AMC (Private)', 'route' => 'amc_portal.php?track=erp', 'color' => 'dark'],
        'amc_ai_agent'      => ['label' => 'AI Agent AMC Support', 'group' => 'Existing Clients & AMC (Private)', 'route' => 'amc_portal.php?track=ai_agent', 'color' => 'info'],
        'amc_marketing'     => ['label' => 'Marketing Retainer AMC', 'group' => 'Existing Clients & AMC (Private)', 'route' => 'amc_portal.php?track=marketing', 'color' => 'warning'],
        'amc'               => ['label' => 'AMC Head (All 5 Services)', 'group' => 'Existing Clients & AMC (Private)', 'route' => 'amc_portal.php', 'color' => 'success'],
        'accountant'        => ['label' => 'Accountant / Finance (Data Entry Only)', 'group' => 'Finance & HR', 'route' => 'accountant_portal.php', 'color' => 'info'],
        'recruiter'         => ['label' => 'Job Recruiter / HR', 'group' => 'Finance & HR', 'route' => 'recruiter_portal.php', 'color' => 'secondary'],
    ];
}

function sbl_user_roles(): array {
    $user = sbl_current_user();
    if (!$user) {
        return [];
    }
    $roles = [];
    if (!empty($user['roles']) && is_array($user['roles'])) {
        foreach ($user['roles'] as $slug) {
            $clean = strtolower(trim((string)$slug));
            if ($clean !== '') {
                $roles[] = $clean;
            }
        }
    }
    if (!empty($user['isCeo'])) {
        $roles[] = 'ceo';
    }
    return array_values(array_unique($roles));
}

function sbl_has_any_role(array $allowedSlugs): bool {
    $userRoles = sbl_user_roles();
    foreach ($allowedSlugs as $slug) {
        if (in_array(strtolower($slug), $userRoles, true)) {
            return true;
        }
    }
    return false;
}

function sbl_is_ceo(): bool {
    if (!sbl_is_logged_in()) {
        return false;
    }
    if (!empty($_SESSION['sbl_ceo_portal_unlocked'])) {
        return true;
    }
    return sbl_has_any_role(['ceo', 'founder']);
}

function sbl_allowed_dev_tracks(): array {
    $all = ['web', 'app', 'erp', 'ai_agent', 'marketing'];
    if (sbl_is_ceo() || sbl_has_any_role(['developer'])) {
        return $all;
    }
    $roles = sbl_user_roles();
    $allowed = [];
    foreach ($all as $t) {
        if (in_array('dev_' . $t, $roles, true)) {
            $allowed[] = $t;
        }
    }
    return $allowed;
}

function sbl_allowed_amc_tracks(): array {
    $all = ['web', 'app', 'erp', 'ai_agent', 'marketing'];
    if (sbl_is_ceo() || sbl_has_any_role(['amc'])) {
        return $all;
    }
    $roles = sbl_user_roles();
    $allowed = [];
    foreach ($all as $t) {
        if (in_array('amc_' . $t, $roles, true)) {
            $allowed[] = $t;
        }
    }
    return $allowed;
}

/**
 * Checks whether the current logged-in user can access a portal (and optional department track).
 * Fails closed for users with no assigned role.
 */
function sbl_can_access_portal(string $portal, ?string $track = null): bool {
    if (!sbl_is_logged_in()) {
        return false;
    }
    $portal = strtolower(trim($portal));
    if ($portal === 'home') {
        return true;
    }
    if (sbl_is_ceo()) {
        return true;
    }
    $roles = sbl_user_roles();
    if (empty($roles)) {
        return false;
    }

    return match ($portal) {
        'dashboard'      => false,
        'manager'        => in_array('manager', $roles, true),
        'recruiter'      => in_array('recruiter', $roles, true) || in_array('manager', $roles, true),
        'create_account' => in_array('manager', $roles, true) || in_array('recruiter', $roles, true),
        'accountant'     => in_array('accountant', $roles, true),
        'telecaller'     => in_array('telecaller', $roles, true),
        'sales'          => in_array('sales', $roles, true),
        'marketing'      => in_array('digital_marketing', $roles, true),
        'whatsapp'       => in_array('whatsapp', $roles, true),
        'developer'      => $track !== null && $track !== ''
            ? in_array($track, sbl_allowed_dev_tracks(), true)
            : !empty(sbl_allowed_dev_tracks()),
        'amc'            => $track !== null && $track !== ''
            ? in_array($track, sbl_allowed_amc_tracks(), true)
            : !empty(sbl_allowed_amc_tracks()),
        default          => false,
    };
}

/**
 * Returns which role slugs the current user is permitted to assign when onboarding/editing staff.
 * Unlocked CEO can assign any role; Manager cannot assign CEO; Recruiter cannot assign CEO/Manager.
 */
function sbl_assignable_role_slugs(): array {
    $all = array_keys(sbl_role_catalog());
    if (!empty($_SESSION['sbl_ceo_portal_unlocked'])) {
        return $all;
    }
    if (sbl_has_any_role(['manager'])) {
        return array_values(array_diff($all, ['ceo']));
    }
    if (sbl_has_any_role(['recruiter'])) {
        return array_values(array_diff($all, ['ceo', 'manager']));
    }
    return [];
}

/**
 * Prevents lower-privileged accounts from editing or deactivating higher-privileged accounts.
 */
function sbl_can_manage_target_roles(array $targetRoleSlugs): bool {
    if (!empty($_SESSION['sbl_ceo_portal_unlocked'])) {
        return true;
    }
    $norm = array_map(static fn($r) => strtolower(trim((string)$r)), $targetRoleSlugs);
    if (in_array('ceo', $norm, true) || in_array('founder', $norm, true)) {
        return false;
    }
    if (sbl_has_any_role(['manager'])) {
        return true;
    }
    if (sbl_has_any_role(['recruiter'])) {
        return !in_array('manager', $norm, true);
    }
    return false;
}

/**
 * Returns the best landing URL for the current user after sign-in or on error pages.
 */
function sbl_home_url(): string {
    if (!sbl_is_logged_in() || sbl_is_ceo()) {
        return 'index.php';
    }
    $urls = [];
    if (sbl_can_access_portal('telecaller')) {
        $urls[] = 'telecaller_portal.php';
    }
    if (sbl_can_access_portal('sales')) {
        $urls[] = 'sales_portal.php';
    }
    if (sbl_can_access_portal('marketing')) {
        $urls[] = 'marketing_portal.php';
    }
    if (sbl_can_access_portal('whatsapp')) {
        $urls[] = 'whatsapp_portal.php';
    }
    if (sbl_can_access_portal('accountant')) {
        $urls[] = 'accountant_portal.php';
    }
    if (sbl_can_access_portal('manager')) {
        $urls[] = 'manager_portal.php';
    } elseif (sbl_can_access_portal('recruiter')) {
        $urls[] = 'recruiter_portal.php';
    }
    $devTracks = sbl_allowed_dev_tracks();
    if (sbl_has_any_role(['developer'])) {
        $urls[] = 'developer_portal.php';
    } elseif (count($devTracks) === 1) {
        $urls[] = 'developer_portal.php?track=' . $devTracks[0];
    } elseif (count($devTracks) > 1) {
        $urls[] = 'index.php';
    }
    $amcTracks = sbl_allowed_amc_tracks();
    if (sbl_has_any_role(['amc'])) {
        $urls[] = 'amc_portal.php';
    } elseif (count($amcTracks) === 1) {
        $urls[] = 'amc_portal.php?track=' . $amcTracks[0];
    } elseif (count($amcTracks) > 1) {
        $urls[] = 'index.php';
    }

    $urls = array_values(array_unique($urls));
    return count($urls) === 1 ? $urls[0] : 'index.php';
}

function sbl_render_access_denied(string $areaLabel = 'this portal'): void {
    http_response_code(403);
    $user = sbl_current_user();
    $homeUrl = sbl_home_url();
    $pageTitle = 'Access Denied — ' . APP_NAME;
    $activePage = 'denied';
    require __DIR__ . '/header.php';
    ?>
    <div class="d-flex align-items-center justify-content-center py-5">
      <div class="bg-white border rounded-4 p-4 p-md-5 text-center shadow-sm" style="max-width:460px;width:100%;">
        <div class="mx-auto mb-3 d-flex align-items-center justify-content-center rounded-circle bg-danger-subtle text-danger" style="width:60px;height:60px;font-size:1.75rem;">
          <i class="bi bi-shield-x"></i>
        </div>
        <h1 class="h5 fw-bold text-dark mb-2">Access Restricted (403)</h1>
        <p class="small text-secondary mb-3">
          Your account does not have permission to open <strong><?= e($areaLabel) ?></strong>.
          Each department's data is kept private to its assigned team.
        </p>
        <?php if ($user): ?>
          <div class="bg-light border rounded-3 px-3 py-2 small text-secondary mb-3">
            Signed in as <strong class="text-dark"><?= e($user['name'] ?? 'User') ?></strong>
            · Role: <span class="badge bg-dark-subtle text-dark"><?= e($user['role'] ?? 'Unassigned') ?></span>
          </div>
        <?php endif; ?>
        <div class="d-flex flex-wrap justify-content-center gap-2">
          <a href="<?= e($homeUrl) ?>" class="btn btn-dark btn-sm fw-semibold">
            <i class="bi bi-arrow-left me-1"></i> Go to My Workspace
          </a>
          <a href="index.php" class="btn btn-outline-secondary btn-sm">
            <i class="bi bi-grid-fill me-1"></i> Select Portal
          </a>
        </div>
      </div>
    </div>
    <?php
    require __DIR__ . '/footer.php';
    exit;
}

function sbl_require_portal(string $portal, ?string $track = null, string $areaLabel = 'this portal'): void {
    sbl_require_ceo();
    if (!sbl_can_access_portal($portal, $track)) {
        sbl_render_access_denied($areaLabel);
    }
}

/**
 * Verify password against bcrypt ($2a$/$2b$/$2y$) hashes from Node.js or PHP.
 */
function sbl_verify_password(string $plain, string $hash): bool {
    if (str_starts_with($hash, '$2a$') || str_starts_with($hash, '$2b$')) {
        $hash = '$2y$' . substr($hash, 4);
    }
    return password_verify($plain, $hash);
}

/**
 * Unified Company Login authentication.
 * Checks MySQL `users` table first (any active company employee/manager/admin),
 * and falls back to the configured shared company credentials if DB is not yet connected.
 */
function sbl_attempt_ceo_login(string $identifier, string $password): array {
    $identifier = trim($identifier);
    if ($identifier === '' || $password === '') {
        return ['ok' => false, 'error' => 'Please enter your username/email and password.'];
    }

    $pdo = sbl_db();
    if ($pdo) {
        try {
            $sql = 'SELECT u.* FROM users u
                    WHERE (LOWER(u.email) = LOWER(:id) OR LOWER(u.name) = LOWER(:id2))
                      AND u.is_active = 1
                    LIMIT 1';
            $stmt = $pdo->prepare($sql);
            $stmt->execute([':id' => $identifier, ':id2' => $identifier]);
            $user = $stmt->fetch();

            if ($user) {
                $hash = $user['password_hash'] ?? $user['password'] ?? '';
                if (!sbl_verify_password($password, $hash)) {
                    return ['ok' => false, 'error' => 'Invalid username or password.'];
                }

                $roleStmt = $pdo->prepare(
                    'SELECT r.name, r.slug FROM roles r
                     INNER JOIN user_roles ur ON ur.role_id = r.id
                     WHERE ur.user_id = :uid'
                );
                $roleStmt->execute([':uid' => $user['id']]);
                $roleRows = $roleStmt->fetchAll() ?: [];
                $roleNames = array_column($roleRows, 'name');
                $roleSlugs = array_values(array_unique(array_map(
                    static fn($s) => strtolower(trim((string)$s)),
                    array_column($roleRows, 'slug')
                )));

                session_regenerate_id(true);
                unset($_SESSION['sbl_ceo_portal_unlocked']);
                $_SESSION['sbl_ceo_user'] = [
                    'id'    => (int)$user['id'],
                    'name'  => $user['name'] ?? $identifier,
                    'email' => $user['email'] ?? $identifier,
                    'role'  => $roleNames[0] ?? 'Unassigned',
                    'roles' => $roleSlugs,
                    'isCeo' => in_array('ceo', $roleSlugs, true) || in_array('founder', $roleSlugs, true),
                    'mode'  => 'mysql',
                ];
                return ['ok' => true];
            }
        } catch (Throwable $e) {
            error_log('[SBL PHP Auth] DB lookup failed: ' . $e->getMessage());
        }
    }

    // Fallback check against configured shared company credentials
    $matchesUser = strcasecmp($identifier, DEFAULT_CEO_USER) === 0
        || strcasecmp($identifier, DEFAULT_CEO_EMAIL) === 0;

    if ($matchesUser && hash_equals(DEFAULT_CEO_PASS, $password)) {
        session_regenerate_id(true);
        unset($_SESSION['sbl_ceo_portal_unlocked']);
        $_SESSION['sbl_ceo_user'] = [
            'id'    => 1,
            'name'  => 'SBL Team',
            'email' => DEFAULT_CEO_EMAIL,
            'role'  => 'CEO / Founder',
            'roles' => ['ceo'],
            'isCeo' => true,
            'mode'  => $pdo ? 'config' : 'offline',
        ];
        return ['ok' => true];
    }

    return ['ok' => false, 'error' => 'Invalid username/email or password.'];
}

function sbl_logout(): void {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
    }
    session_destroy();
}

function e(string|int|float|null $val): string {
    return htmlspecialchars((string)$val, ENT_QUOTES, 'UTF-8');
}
