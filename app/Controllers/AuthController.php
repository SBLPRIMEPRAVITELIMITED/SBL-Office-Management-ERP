<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class AuthController
{
    private static function readJson(): array
    {
        $raw = file_get_contents('php://input');
        $data = $raw ? json_decode($raw, true) : [];
        return is_array($data) ? $data : [];
    }

    public static function login(): void
    {
        $body = self::readJson();
        $identifier = trim((string)($body['email'] ?? $body['username'] ?? ''));
        $password = (string)($body['password'] ?? '');

        if ($identifier === '' || $password === '') {
            Response::error('Username/email and password are required.', 422);
        }

        $user = Database::queryOne(
            'SELECT * FROM users WHERE (LOWER(email) = LOWER(:id) OR LOWER(name) = LOWER(:id2)) AND is_active = 1 LIMIT 1',
            [':id' => $identifier, ':id2' => $identifier]
        );

        if ($user) {
            $hash = (string)($user['password_hash'] ?? $user['password'] ?? '');
            if (str_starts_with($hash, '$2a$') || str_starts_with($hash, '$2b$')) {
                $hash = '$2y$' . substr($hash, 4);
            }
            if (!password_verify($password, $hash)) {
                Response::error('Invalid credentials.', 401);
            }
            $roles = Database::query(
                'SELECT r.slug, r.name, r.dashboard_route FROM roles r INNER JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = :uid',
                [':uid' => $user['id']]
            );
            $roleSlugs = array_column($roles, 'slug');
            $isCeo = in_array('ceo', $roleSlugs, true)
                || in_array('founder', $roleSlugs, true)
                || strcasecmp($identifier, DEFAULT_CEO_USER) === 0;
            session_regenerate_id(true);
            $_SESSION['sbl_ceo_user'] = [
                'id'    => (int)$user['id'],
                'name'  => $user['name'],
                'email' => $user['email'],
                'isCeo' => $isCeo,
                'roles' => $roles,
            ];
            Response::ok(['user' => $_SESSION['sbl_ceo_user']], 'Login successful');
        }

        // Fallback shared company env auth when DB isn't imported yet
        if (
            (strcasecmp($identifier, DEFAULT_CEO_USER) === 0 || strcasecmp($identifier, DEFAULT_CEO_EMAIL) === 0)
            && hash_equals(DEFAULT_CEO_PASS, $password)
        ) {
            session_regenerate_id(true);
            $_SESSION['sbl_ceo_user'] = [
                'id'    => 1,
                'name'  => 'SBL Team',
                'email' => DEFAULT_CEO_EMAIL,
                'isCeo' => true,
                'roles' => [['slug' => 'ceo', 'name' => 'Company Portal', 'dashboard_route' => '/ceo']],
            ];
            Response::ok(['user' => $_SESSION['sbl_ceo_user']], 'Login successful (config mode)');
        }

        Response::error('Invalid username/email or password.', 401);
    }

    public static function me(): void
    {
        $user = $_SESSION['sbl_ceo_user'] ?? null;
        if (!$user) {
            Response::error('Not authenticated.', 401);
        }
        Response::ok(['user' => $user]);
    }

    public static function logout(): void
    {
        $_SESSION = [];
        session_destroy();
        Response::ok([], 'Logged out');
    }
}
