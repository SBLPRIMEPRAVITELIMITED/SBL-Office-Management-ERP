<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class TelecallerController
{
    public static function tasks(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $tasks = Database::query('SELECT * FROM calling_tasks ORDER BY due_at ASC LIMIT 100');
        } catch (\Throwable) {
            $tasks = [];
        }
        Response::ok(['tasks' => $tasks]);
    }
}
