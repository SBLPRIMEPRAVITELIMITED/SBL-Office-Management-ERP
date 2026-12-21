<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class ExistingClientsController
{
    public static function index(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $clients = Database::query('SELECT * FROM existing_clients ORDER BY id DESC LIMIT 150');
        } catch (\Throwable) {
            $clients = [];
        }
        Response::ok(['clients' => $clients]);
    }
}
