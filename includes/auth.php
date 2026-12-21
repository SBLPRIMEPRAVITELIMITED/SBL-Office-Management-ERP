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
 * Verify password against bcrypt ($2a$/$2b$/$2y$) hashes from Node.js or PHP.
 */
function sbl_verify_password(string $plain, string $hash): bool {
    if (str_starts_with($hash, '$2a$') || str_starts_with($hash, '$2b$')) {
        $hash = '$2y$' . substr($hash, 4);
    }
    return password_verify($plain, $hash);
}

/**
 * CEO Founder Portal ONLY authentication.
 * Checks MySQL `users` table first (restricting to CEO/Founder account),
 * and falls back to configured env credentials if DB is not yet connected.
 */
function sbl_attempt_ceo_login(string $identifier, string $password): array {
    $identifier = trim($identifier);
    if ($identifier === '' || $password === '') {
        return ['ok' => false, 'error' => 'Please enter your CEO username/email and password.'];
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
                    return ['ok' => false, 'error' => 'Invalid CEO credentials.'];
                }

                // Ensure the user has CEO / Founder role
                $roleStmt = $pdo->prepare(
                    'SELECT r.slug FROM roles r
                     INNER JOIN user_roles ur ON ur.role_id = r.id
                     WHERE ur.user_id = :uid'
                );
                $roleStmt->execute([':uid' => $user['id']]);
                $slugs = array_column($roleStmt->fetchAll(), 'slug');

                $isCeo = in_array('ceo', $slugs, true)
                    || in_array('founder', $slugs, true)
                    || strcasecmp($identifier, DEFAULT_CEO_USER) === 0;

                if (!$isCeo) {
                    return [
                        'ok'    => false,
                        'error' => 'Access denied. This portal is restricted to CEO / Founder only.',
                    ];
                }

                session_regenerate_id(true);
                $_SESSION['sbl_ceo_user'] = [
                    'id'    => $user['id'],
                    'name'  => $user['name'] ?? 'CEO / Founder',
                    'email' => $user['email'] ?? $identifier,
                    'role'  => 'CEO · Founder',
                    'mode'  => 'mysql',
                ];
                return ['ok' => true];
            }
        } catch (Throwable $e) {
            error_log('[SBL PHP Auth] DB lookup failed: ' . $e->getMessage());
        }
    }

    // Fallback check against configured CEO credentials
    $matchesUser = strcasecmp($identifier, DEFAULT_CEO_USER) === 0
        || strcasecmp($identifier, DEFAULT_CEO_EMAIL) === 0;

    if ($matchesUser && hash_equals(DEFAULT_CEO_PASS, $password)) {
        session_regenerate_id(true);
        $_SESSION['sbl_ceo_user'] = [
            'id'    => 1,
            'name'  => 'CEO / Founder',
            'email' => DEFAULT_CEO_EMAIL,
            'role'  => 'CEO · Founder',
            'mode'  => $pdo ? 'config' : 'offline',
        ];
        return ['ok' => true];
    }

    return ['ok' => false, 'error' => 'Invalid CEO / Founder login credentials.'];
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
