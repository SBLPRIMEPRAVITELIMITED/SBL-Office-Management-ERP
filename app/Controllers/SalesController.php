<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class SalesController
{
    public static function pipeline(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $leads = Database::query(
                "SELECT * FROM leads WHERE status IN ('qualified','quoted','negotiation','confirmed','won') ORDER BY id DESC LIMIT 150"
            );
        } catch (\Throwable) {
            $leads = [];
        }
        Response::ok(['pipeline' => $leads]);
    }
}
