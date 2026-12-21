<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class IntegrationsController
{
    public static function index(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $items = Database::query('SELECT id, provider, display_name, is_active, token_expires_at FROM api_integrations ORDER BY id DESC');
        } catch (\Throwable) {
            $items = [];
        }
        Response::ok(['integrations' => $items]);
    }
}
