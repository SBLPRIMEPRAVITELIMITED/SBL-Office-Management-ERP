<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class FinanceController
{
    public static function dashboard(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $txns = Database::query('SELECT * FROM payments ORDER BY id DESC LIMIT 100');
        } catch (\Throwable) {
            $txns = [];
        }
        Response::ok(['payments' => $txns]);
    }
}
