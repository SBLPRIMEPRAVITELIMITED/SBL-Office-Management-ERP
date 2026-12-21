<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class HomeController
{
    public static function summary(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }

        $safeCount = static function (string $table, string $where = '1=1'): int {
            try {
                $row = Database::queryOne("SELECT COUNT(*) AS cnt FROM `{$table}` WHERE {$where}");
                return (int)($row['cnt'] ?? 0);
            } catch (\Throwable) {
                return 0;
            }
        };

        Response::ok([
            'summary' => [
                'today_leads'       => $safeCount('leads', 'DATE(created_at) = CURDATE()'),
                'total_leads'       => $safeCount('leads'),
                'confirmed_clients' => $safeCount('clients'),
                'active_projects'   => $safeCount('projects'),
                'campaigns'         => $safeCount('campaigns'),
                'active_staff'      => $safeCount('users', 'is_active = 1'),
                'startup_products'  => $safeCount('startup_products'),
                'existing_clients'  => $safeCount('existing_clients'),
            ],
            'roles' => $_SESSION['sbl_ceo_user']['roles'] ?? [],
        ]);
    }
}
