<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;

final class MarketingController
{
    public static function index(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        try {
            $campaigns = Database::query('SELECT * FROM campaigns ORDER BY id DESC LIMIT 100');
        } catch (\Throwable) {
            $campaigns = [];
        }
        Response::ok(['campaigns' => $campaigns]);
    }

    public static function store(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        $body = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
        $name = trim((string)($body['name'] ?? ''));
        if ($name === '') {
            Response::error('Campaign name is required.', 422);
        }
        try {
            $id = Database::insert(
                'INSERT INTO campaigns (name, channel, status, created_at) VALUES (:name, :channel, :status, NOW())',
                [
                    ':name'    => $name,
                    ':channel' => (string)($body['channel'] ?? 'meta'),
                    ':status'  => (string)($body['status'] ?? 'active'),
                ]
            );
            Response::ok(['id' => $id], 'Campaign created');
        } catch (\Throwable $e) {
            Response::error('Unable to create campaign: ' . $e->getMessage(), 500);
        }
    }
}
