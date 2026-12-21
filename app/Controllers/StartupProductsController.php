<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class StartupProductsController
{
    public static function dashboard(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $products = Database::query('SELECT * FROM startup_products ORDER BY id DESC LIMIT 100');
        } catch (\Throwable) {
            $products = [];
        }
        Response::ok(['products' => $products]);
    }
}
