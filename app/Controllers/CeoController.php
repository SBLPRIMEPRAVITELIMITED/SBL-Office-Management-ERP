<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class CeoController
{
    private static function guardCeo(): void
    {
        $user = $_SESSION['sbl_ceo_user'] ?? null;
        if (!$user || empty($user['isCeo'])) {
            Response::error('CEO authorization required.', 403);
        }
    }

    public static function dashboard(): void
    {
        self::guardCeo();

        $safeQuery = static function (string $sql): array {
            try {
                return Database::query($sql);
            } catch (\Throwable) {
                return [];
            }
        };

        Response::ok([
            'recent_leads' => $safeQuery('SELECT id, name, phone, source, status, created_at FROM leads ORDER BY id DESC LIMIT 10'),
            'departments'  => $safeQuery(
                'SELECT r.id, r.name, r.slug, COUNT(ur.user_id) AS member_count
                 FROM roles r LEFT JOIN user_roles ur ON ur.role_id = r.id
                 GROUP BY r.id, r.name, r.slug ORDER BY member_count DESC'
            ),
            'audit_logs'   => $safeQuery('SELECT id, action, entity_type, created_at FROM audit_logs ORDER BY id DESC LIMIT 10'),
        ]);
    }

    public static function employees(): void
    {
        self::guardCeo();
        try {
            $users = Database::query('SELECT id, name, email, phone, is_active, created_at FROM users ORDER BY id DESC');
        } catch (\Throwable) {
            $users = [];
        }
        Response::ok(['employees' => $users]);
    }

    public static function auditLogs(): void
    {
        self::guardCeo();
        try {
            $logs = Database::query('SELECT id, user_id, action, entity_type, entity_id, created_at FROM audit_logs ORDER BY id DESC LIMIT 100');
        } catch (\Throwable) {
            $logs = [];
        }
        Response::ok(['logs' => $logs]);
    }
}
