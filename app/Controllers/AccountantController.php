<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class AccountantController
{
    public static function summary(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $entries = Database::query('SELECT * FROM accounting_entries ORDER BY id DESC LIMIT 100');
        } catch (\Throwable) {
            $entries = [];
        }
        Response::ok(['entries' => $entries]);
    }
}
