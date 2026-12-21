<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class ManagerController
{
    public static function dashboard(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $submitted = Database::query("SELECT * FROM projects WHERE status IN ('submitted','completed','closed') ORDER BY id DESC LIMIT 100");
        } catch (\Throwable) {
            $submitted = [];
        }
        Response::ok(['projects' => $submitted]);
    }
}
