<?php
declare(strict_types=1);

namespace App\Controllers;

use App\Core\Database;
use App\Core\Response;
use App\Services\WebsiteLeadStore;

final class LeadsController
{
    public static function index(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        $pdo = Database::connection();
        $leads = WebsiteLeadStore::mergedLeads($pdo, $_SESSION['sbl_mkt_leads'] ?? [], 'all');
        Response::ok(['leads' => $leads]);
    }

    public static function show(array $params): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        $id = (int)($params['id'] ?? 0);
        $lead = Database::queryOne('SELECT * FROM leads WHERE id = :id LIMIT 1', [':id' => $id]);
        if (!$lead) {
            Response::error('Lead not found.', 404);
        }
        Response::ok(['lead' => $lead]);
    }

    public static function store(): void
    {
        if (empty($_SESSION['sbl_ceo_user'])) {
            Response::error('Authentication required.', 401);
        }
        $body = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
        $name = trim((string)($body['name'] ?? ''));
        $phone = trim((string)($body['phone'] ?? ''));
        if ($name === '' || $phone === '') {
            Response::error('Lead name and phone are required.', 422);
        }
        try {
            $id = Database::insert(
                'INSERT INTO leads (name, phone, email, source, status, created_at) VALUES (:name, :phone, :email, :source, :status, NOW())',
                [
                    ':name'   => $name,
                    ':phone'  => $phone,
                    ':email'  => (string)($body['email'] ?? ''),
                    ':source' => (string)($body['source'] ?? 'manual'),
                    ':status' => (string)($body['status'] ?? 'new'),
                ]
            );
            Response::ok(['id' => $id], 'Lead created');
        } catch (\Throwable $e) {
            Response::error('Unable to create lead: ' . $e->getMessage(), 500);
        }
    }
}
