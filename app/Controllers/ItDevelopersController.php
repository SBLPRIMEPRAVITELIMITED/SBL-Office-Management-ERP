<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class ItDevelopersController
{
    public static function tracks(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $projects = Database::query('SELECT * FROM projects ORDER BY id DESC LIMIT 150');
        } catch (\Throwable) {
            $projects = [];
        }
        Response::ok(['projects' => $projects]);
    }
}
