<?php
declare(strict_types=1);

namespace App\Services;

use PDO;

/**
 * Shared ingestion, persistence, and sync-key store for external website
 * instant enquiry forms (e.g. happy-paleturquoise-penguin-45.hostingersite.com).
 *
 * - Writes directly to MySQL (`leads` + `calling_tasks`) when connected.
 * - Falls back seamlessly to flock-locked `storage/website_leads.json` when MySQL
 *   is offline so server-to-server form submissions are never lost.
 * - Auto-syncs buffered file leads into MySQL once connected.
 * - Fail-closed API key authentication (reads .env WEBSITE_LEAD_API_KEY /
 *   ZIPPY_PUBLIC_API_KEY, or CEO-generated key in storage/website_sync.json).
 */
final class WebsiteLeadStore
{
    private const MAX_FILE_LEADS = 1000;
    private const RATE_LIMIT_MAX = 30;
    private const RATE_LIMIT_WINDOW = 600; // 10 minutes
    private const DEDUP_WINDOW = 120;      // 2 minutes for retries without external_lead_id
    private const FILE_ID_START = 10001;

    private static ?string $storageDirOverride = null;

    public static function setStorageDir(?string $dir): void
    {
        self::$storageDirOverride = $dir;
    }

    public static function storageDir(): string
    {
        if (self::$storageDirOverride !== null && self::$storageDirOverride !== '') {
            return rtrim(self::$storageDirOverride, "/\\");
        }
        return dirname(__DIR__, 2) . '/storage';
    }

    private static function leadsFile(): string
    {
        return self::storageDir() . '/website_leads.json';
    }

    private static function syncConfigFile(): string
    {
        return self::storageDir() . '/website_sync.json';
    }

    private static function rateLimitFile(): string
    {
        return self::storageDir() . '/website_rate_limit.json';
    }

    private static function ensureStorageDir(): bool
    {
        $dir = self::storageDir();
        if (is_dir($dir)) {
            return is_writable($dir);
        }
        return @mkdir($dir, 0750, true) || is_dir($dir);
    }

    /** @return array<string, mixed> */
    private static function readJsonFile(string $path): array
    {
        if (!is_file($path) || !is_readable($path)) {
            return [];
        }
        $fp = @fopen($path, 'rb');
        if ($fp === false) {
            return [];
        }
        @flock($fp, LOCK_SH);
        $raw = stream_get_contents($fp);
        @flock($fp, LOCK_UN);
        fclose($fp);
        if (!is_string($raw) || trim($raw) === '') {
            return [];
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }

    private static function writeJsonFile(string $path, array $data): bool
    {
        if (!self::ensureStorageDir()) {
            return false;
        }
        $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false) {
            return false;
        }
        $tmp = $path . '.tmp.' . bin2hex(random_bytes(4));
        $fp = @fopen($tmp, 'wb');
        if ($fp === false) {
            return false;
        }
        $locked = @flock($fp, LOCK_EX);
        if ($locked) {
            fwrite($fp, $json);
            fflush($fp);
            @flock($fp, LOCK_UN);
        }
        fclose($fp);
        if (!$locked || !@rename($tmp, $path)) {
            @unlink($tmp);
            return false;
        }
        @chmod($path, 0640);
        return true;
    }

    /** @return array<string, mixed> */
    public static function syncConfig(): array
    {
        return self::readJsonFile(self::syncConfigFile());
    }

    public static function envApiKey(): string
    {
        foreach (['SBL_WEBSITE_WEBHOOK_KEY', 'WEBSITE_LEAD_API_KEY'] as $constName) {
            if (defined($constName) && trim((string)constant($constName)) !== '') {
                return trim((string)constant($constName));
            }
        }
        foreach (['SBL_WEBSITE_WEBHOOK_KEY', 'WEBSITE_LEAD_API_KEY', 'ZIPPY_PUBLIC_API_KEY'] as $envName) {
            $envVal = getenv($envName);
            if (is_string($envVal) && trim($envVal) !== '') {
                return trim($envVal);
            }
            if (isset($_ENV[$envName]) && trim((string)$_ENV[$envName]) !== '') {
                return trim((string)$_ENV[$envName]);
            }
        }
        return '';
    }

    public static function getApiKey(): string
    {
        $envKey = self::envApiKey();
        if ($envKey !== '') {
            return $envKey;
        }
        $cfg = self::syncConfig();
        return trim((string)($cfg['api_key'] ?? ''));
    }

    public static function apiKeySource(): string
    {
        if (self::envApiKey() !== '') {
            return 'env';
        }
        $cfg = self::syncConfig();
        if (trim((string)($cfg['api_key'] ?? '')) !== '') {
            return 'portal';
        }
        return 'unset';
    }

    public static function maskKey(string $key): string
    {
        $len = strlen($key);
        if ($len === 0) {
            return '';
        }
        if ($len <= 12) {
            return str_repeat('•', $len);
        }
        return substr($key, 0, 8) . '••••' . substr($key, -4);
    }

    public static function generateAndSaveKey(string $allowedOrigin = ''): string
    {
        $newKey = 'sbl_web_' . bin2hex(random_bytes(24));
        $cfg = self::syncConfig();
        $cfg['api_key'] = $newKey;
        $cfg['key_updated_at'] = date('Y-m-d H:i:s');
        if ($allowedOrigin !== '') {
            $cfg['allowed_origin'] = $allowedOrigin;
        } elseif (empty($cfg['allowed_origin'])) {
            $cfg['allowed_origin'] = defined('WEBSITE_LEAD_SOURCE_URL')
                ? (string)WEBSITE_LEAD_SOURCE_URL
                : 'https://happy-paleturquoise-penguin-45.hostingersite.com/';
        }
        self::writeJsonFile(self::syncConfigFile(), $cfg);
        return $newKey;
    }

    public static function verifyApiKey(string $provided): bool
    {
        $expected = self::getApiKey();
        $provided = trim($provided);
        if ($expected === '' || $provided === '') {
            return false;
        }
        return hash_equals($expected, $provided);
    }

    public static function checkRateLimit(string $ip): bool
    {
        $ip = trim($ip) !== '' ? trim($ip) : 'unknown';
        $ipKey = hash('sha256', $ip);
        $now = time();
        $cutoff = $now - self::RATE_LIMIT_WINDOW;
        $state = self::readJsonFile(self::rateLimitFile());
        $cleaned = [];
        foreach ($state as $k => $timestamps) {
            if (!is_array($timestamps)) {
                continue;
            }
            $fresh = array_values(array_filter(
                $timestamps,
                static fn($ts): bool => is_int($ts) && $ts >= $cutoff
            ));
            if (!empty($fresh)) {
                $cleaned[(string)$k] = $fresh;
            }
        }
        if (count($cleaned) > 500) {
            $cleaned = array_slice($cleaned, -250, 250, true);
        }
        $bucket = $cleaned[$ipKey] ?? [];
        if (count($bucket) >= self::RATE_LIMIT_MAX) {
            self::writeJsonFile(self::rateLimitFile(), $cleaned);
            return false;
        }
        $bucket[] = $now;
        $cleaned[$ipKey] = $bucket;
        self::writeJsonFile(self::rateLimitFile(), $cleaned);
        return true;
    }

    public static function normalizeSourceLabel(string $rawSource): string
    {
        $s = strtolower(trim($rawSource));
        return match ($s) {
            '', 'website_instant_form', 'instant_form', 'instant' => 'Website Instant Form',
            'website_consultation_form', 'consultation_form'  => 'Website Consultation Form',
            'google_ads', 'google'                              => 'Website (Google Ads)',
            'meta_ads', 'meta', 'facebook', 'instagram'         => 'Website (Meta Ads)',
            default                                             => substr(trim($rawSource), 0, 80),
        };
    }

    /**
     * Captures an inbound website enquiry into MySQL (if connected) or atomic JSON file storage.
     *
     * @param array<string, mixed> $input
     * @return array{ok:bool, status_code:int, status?:string, error?:string, lead_id?:int, erp_synced?:bool, track?:string, service?:string, storage?:string, duplicate?:bool, spam_ignored?:bool, data?:array<string,mixed>}
     */
    public static function captureLead(array $input, string $remoteIp = '', ?PDO $pdo = null, bool $isInternalTest = false): array
    {
        // Spam honeypot check — silently accept without persisting
        $honeypot = trim((string)($input['website'] ?? $input['hp_website'] ?? ''));
        if ($honeypot !== '') {
            return [
                'ok'           => true,
                'status_code'  => 200,
                'status'       => 'success',
                'spam_ignored' => true,
                'data'         => ['erp_synced' => true, 'spam_ignored' => true],
            ];
        }

        $name = trim((string)($input['full_name'] ?? $input['name'] ?? ''));
        $phone = trim((string)($input['phone'] ?? $input['mobile'] ?? $input['phone_number'] ?? ''));
        $email = trim((string)($input['email'] ?? ''));
        $service = trim((string)($input['service'] ?? $input['service_type'] ?? 'Web Development'));
        $requirement = trim((string)($input['requirement'] ?? $input['message'] ?? $input['notes'] ?? $input['project_details'] ?? ''));
        $rawSource = trim((string)($input['source'] ?? 'website_instant_form'));
        $sourceLabel = self::normalizeSourceLabel($rawSource);
        $budget = max(0.0, (float)($input['budget'] ?? 0));
        $externalId = trim((string)($input['website_lead_id'] ?? $input['external_lead_id'] ?? $input['lead_id'] ?? ''));

        $phoneDigits = preg_replace('/[^0-9]/', '', $phone) ?? '';
        if (mb_strlen($name) < 2) {
            return ['ok' => false, 'status_code' => 422, 'error' => 'Full name is required (at least 2 characters).'];
        }
        if (strlen($phoneDigits) < 7 || strlen($phoneDigits) > 15) {
            return ['ok' => false, 'status_code' => 422, 'error' => 'A valid phone number (7 to 15 digits) is required.'];
        }
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $email = '';
        }
        if ($service === '') {
            $service = 'Web Development';
        }

        // Append attribution metadata cleanly into notes if provided
        $metaParts = [];
        foreach (['page_url' => 'Page', 'utm_source' => 'UTM Source', 'utm_medium' => 'UTM Medium', 'utm_campaign' => 'Campaign', 'gclid' => 'GCLID'] as $k => $lbl) {
            $v = trim((string)($input[$k] ?? ''));
            if ($v !== '') {
                $metaParts[] = "{$lbl}: " . substr($v, 0, 120);
            }
        }
        if ($externalId !== '') {
            $metaParts[] = 'Website Lead #' . substr($externalId, 0, 40);
        }
        if ($isInternalTest) {
            $metaParts[] = '[Test Submission]';
        }
        $notes = $requirement;
        if (!empty($metaParts)) {
            $notes = ($notes !== '' ? $notes . "\n" : '') . '[' . implode(' · ', $metaParts) . ']';
        }

        if (!function_exists('sbl_track_from_service')) {
            require_once dirname(__DIR__, 2) . '/config/tracks.php';
        }
        $track = sbl_track_from_service($service);
        $now = date('Y-m-d H:i:s');
        $slaDueAt = date('Y-m-d H:i:s', time() + 600);
        $dedupKey = $externalId !== ''
            ? 'ext:' . strtolower(substr($externalId, 0, 80))
            : 'sig:' . hash('sha256', $phoneDigits . '|' . strtolower($service) . '|' . strtolower(substr($requirement, 0, 120)));

        // Record in MySQL when available
        $activePdo = $pdo;
        if ($activePdo === null && class_exists(\App\Core\Database::class)) {
            $activePdo = \App\Core\Database::connection();
        } elseif ($activePdo === null && function_exists('sbl_db')) {
            $activePdo = sbl_db();
        }
        if ($activePdo instanceof PDO) {
            try {
                // Opportunistically flush any previously buffered file leads first
                self::syncBufferedToMysql($activePdo);

                // Duplicate guard inside MySQL (check last 10 min for identical phone + service + notes)
                $dupStmt = $activePdo->prepare(
                    "SELECT id FROM leads WHERE phone = :ph AND service_type = :sv AND created_at >= DATE_SUB(NOW(), INTERVAL 2 MINUTE) ORDER BY id DESC LIMIT 1"
                );
                $dupStmt->execute([':ph' => $phone, ':sv' => $service]);
                $existingId = (int)($dupStmt->fetchColumn() ?: 0);
                if ($existingId > 0) {
                    return self::buildSuccessPayload($existingId, $track, $service, 'mysql', true);
                }

                $stmt = $activePdo->prepare(
                    "INSERT INTO leads (name, phone, email, service_type, lead_scope, project_track, source, budget, status, sla_due_at, notes, created_at)
                     VALUES (:n, :p, :e, :sv, 'own_product', :tr, :s, :b, 'new', :sla, :nt, NOW())"
                );
                $stmt->execute([
                    ':n'   => substr($name, 0, 160),
                    ':p'   => substr($phone, 0, 30),
                    ':e'   => $email !== '' ? substr($email, 0, 160) : null,
                    ':sv'  => substr($service, 0, 80),
                    ':tr'  => $track,
                    ':s'   => $sourceLabel,
                    ':b'   => $budget,
                    ':sla' => $slaDueAt,
                    ':nt'  => $notes !== '' ? substr($notes, 0, 2000) : null,
                ]);
                $leadId = (int)$activePdo->lastInsertId();
                if ($leadId > 0) {
                    $activePdo->prepare(
                        "INSERT INTO calling_tasks (lead_id, due_at, status, created_at) VALUES (:lid, :due, 'pending', NOW())"
                    )->execute([':lid' => $leadId, ':due' => $slaDueAt]);
                }
                self::recordSyncActivity($sourceLabel, 'mysql');
                return self::buildSuccessPayload($leadId, $track, $service, 'mysql', false);
            } catch (\Throwable $e) {
                error_log('[SBL WebsiteLead MySQL] ' . $e->getMessage());
                // Fall through cleanly to protected JSON file buffer so lead is NEVER lost
            }
        }

        // File fallback (atomic, flock-protected)
        $rows = self::readJsonFile(self::leadsFile());
        $nowTs = time();
        foreach ($rows as $row) {
            if (!is_array($row)) {
                continue;
            }
            $rowDedup = (string)($row['dedup_key'] ?? '');
            $rowTs = strtotime((string)($row['created_at'] ?? '')) ?: 0;
            if ($rowDedup !== '' && $rowDedup === $dedupKey && ($externalId !== '' || ($nowTs - $rowTs) <= self::DEDUP_WINDOW)) {
                return self::buildSuccessPayload((int)($row['id'] ?? 0), $track, $service, 'file', true);
            }
        }

        $maxId = self::FILE_ID_START - 1;
        foreach ($rows as $row) {
            $rid = (int)($row['id'] ?? 0);
            if ($rid > $maxId) {
                $maxId = $rid;
            }
        }
        $leadId = $maxId + 1;

        $newLead = [
            'id'                  => $leadId,
            'name'                => substr($name, 0, 160),
            'phone'               => substr($phone, 0, 30),
            'email'               => $email !== '' ? substr($email, 0, 160) : '',
            'service_type'        => substr($service, 0, 80),
            'lead_scope'          => 'own_product',
            'project_track'       => $track,
            'source'              => $sourceLabel,
            'budget'              => $budget,
            'deal_amount'         => 0.0,
            'advance_paid'        => 0.0,
            'balance_due'         => 0.0,
            'assigned_project_id' => null,
            'status'              => 'new',
            'call_outcome'        => '',
            'follow_up_at'        => '',
            'sla_due_at'          => $slaDueAt,
            'notes'               => substr($notes, 0, 2000),
            'external_lead_id'    => $externalId,
            'dedup_key'           => $dedupKey,
            'synced_to_mysql'     => false,
            'origin_ip_hash'      => $remoteIp !== '' ? substr(hash('sha256', $remoteIp), 0, 12) : '',
            'created_at'          => $now,
        ];

        array_unshift($rows, $newLead);
        if (count($rows) > self::MAX_FILE_LEADS) {
            $rows = array_slice($rows, 0, self::MAX_FILE_LEADS);
        }
        if (!self::writeJsonFile(self::leadsFile(), $rows)) {
            return ['ok' => false, 'status_code' => 500, 'error' => 'Unable to persist website lead to server storage.'];
        }

        self::recordSyncActivity($sourceLabel, 'file');
        return self::buildSuccessPayload($leadId, $track, $service, 'file', false);
    }

    /** @return array<string, mixed> */
    private static function buildSuccessPayload(int $leadId, string $track, string $service, string $storage, bool $duplicate): array
    {
        return [
            'ok'          => true,
            'synced'      => true,
            'configured'  => true,
            'status_code' => $duplicate ? 200 : 201,
            'status'      => 'success',
            'lead_id'     => $leadId,
            'erp_lead_id' => $leadId,
            'erp_synced'  => true,
            'track'       => $track,
            'service'     => $service,
            'storage'     => $storage,
            'duplicate'   => $duplicate,
            'message'     => $duplicate ? 'Lead already recorded.' : 'Lead received and synced to SBL Lead Management.',
            'data'        => [
                'lead_id'     => $leadId,
                'erp_lead_id' => $leadId,
                'erp_synced'  => true,
                'synced'      => true,
                'configured'  => true,
                'track'       => $track,
                'service'     => $service,
                'storage'     => $storage,
                'duplicate'   => $duplicate,
            ],
        ];
    }

    private static function recordSyncActivity(string $sourceLabel, string $storage): void
    {
        $cfg = self::syncConfig();
        $cfg['last_received_at'] = date('Y-m-d H:i:s');
        $cfg['last_source'] = $sourceLabel;
        $cfg['last_storage'] = $storage;
        $cfg['total_received'] = (int)($cfg['total_received'] ?? 0) + 1;
        self::writeJsonFile(self::syncConfigFile(), $cfg);
    }

    /** @return list<array<string, mixed>> */
    public static function allFileLeads(): array
    {
        $rows = self::readJsonFile(self::leadsFile());
        return array_values(array_filter($rows, static fn($r): bool => is_array($r)));
    }

    /**
     * Flushes any unsynced file-buffered website leads into MySQL once connected.
     */
    public static function syncBufferedToMysql(PDO $pdo): int
    {
        $rows = self::allFileLeads();
        if (empty($rows)) {
            return 0;
        }
        $syncedCount = 0;
        $changed = false;
        foreach ($rows as &$row) {
            if (!empty($row['synced_to_mysql'])) {
                continue;
            }
            try {
                $stmt = $pdo->prepare(
                    "INSERT INTO leads (name, phone, email, service_type, lead_scope, project_track, source, budget, deal_amount, advance_paid, balance_due, status, call_outcome, follow_up_at, sla_due_at, notes, created_at)
                     VALUES (:n, :p, :e, :sv, :sc, :tr, :s, :b, :da, :ap, :bd, :st, :co, :fu, :sla, :nt, :ca)"
                );
                $stmt->execute([
                    ':n'   => (string)($row['name'] ?? ''),
                    ':p'   => (string)($row['phone'] ?? ''),
                    ':e'   => ($row['email'] ?? '') !== '' ? (string)$row['email'] : null,
                    ':sv'  => (string)($row['service_type'] ?? 'Web Development'),
                    ':sc'  => (string)($row['lead_scope'] ?? 'own_product'),
                    ':tr'  => (string)($row['project_track'] ?? 'web'),
                    ':s'   => (string)($row['source'] ?? 'Website Instant Form'),
                    ':b'   => (float)($row['budget'] ?? 0),
                    ':da'  => (float)($row['deal_amount'] ?? 0),
                    ':ap'  => (float)($row['advance_paid'] ?? 0),
                    ':bd'  => (float)($row['balance_due'] ?? 0),
                    ':st'  => (string)($row['status'] ?? 'new'),
                    ':co'  => ($row['call_outcome'] ?? '') !== '' ? (string)$row['call_outcome'] : null,
                    ':fu'  => ($row['follow_up_at'] ?? '') !== '' ? (string)$row['follow_up_at'] : null,
                    ':sla' => ($row['sla_due_at'] ?? '') !== '' ? (string)$row['sla_due_at'] : null,
                    ':nt'  => ($row['notes'] ?? '') !== '' ? (string)$row['notes'] : null,
                    ':ca'  => (string)($row['created_at'] ?? date('Y-m-d H:i:s')),
                ]);
                $newDbId = (int)$pdo->lastInsertId();
                if ($newDbId > 0 && ($row['status'] ?? 'new') === 'new' && !empty($row['sla_due_at'])) {
                    $pdo->prepare("INSERT INTO calling_tasks (lead_id, due_at, status, created_at) VALUES (:lid, :due, 'pending', NOW())")
                        ->execute([':lid' => $newDbId, ':due' => (string)$row['sla_due_at']]);
                }
                $row['synced_to_mysql'] = true;
                $row['mysql_lead_id'] = $newDbId;
                $syncedCount++;
                $changed = true;
            } catch (\Throwable $e) {
                error_log('[SBL WebsiteLead Sync] ' . $e->getMessage());
            }
        }
        unset($row);
        if ($changed) {
            self::writeJsonFile(self::leadsFile(), $rows);
        }
        return $syncedCount;
    }

    /**
     * Updates a file-backed website lead during quote/confirm/call/dispatch workflows.
     * @param array<string, mixed> $fields
     */
    public static function updateFileLead(int $leadId, array $fields): bool
    {
        if ($leadId <= 0) {
            return false;
        }
        $rows = self::allFileLeads();
        $found = false;
        foreach ($rows as &$row) {
            if ((int)($row['id'] ?? 0) === $leadId) {
                foreach ($fields as $k => $v) {
                    $row[$k] = $v;
                }
                $found = true;
                break;
            }
        }
        unset($row);
        if ($found) {
            return self::writeJsonFile(self::leadsFile(), $rows);
        }
        return false;
    }

    /**
     * Returns unified leads across MySQL (flushing buffered leads first) OR
     * file-stored website leads + session fallback leads when DB is offline.
     *
     * @param list<array<string, mixed>> $sessionLeads
     * @return list<array<string, mixed>>
     */
    public static function mergedLeads(?PDO $pdo, array $sessionLeads = [], string $scope = 'all'): array
    {
        if ($pdo instanceof PDO) {
            self::syncBufferedToMysql($pdo);
            try {
                if ($scope === 'own_product') {
                    $rows = $pdo->query("SELECT * FROM leads WHERE (lead_scope = 'own_product' OR lead_scope IS NULL) ORDER BY id DESC LIMIT 300")->fetchAll() ?: [];
                } elseif ($scope === 'confirmed_won') {
                    $rows = $pdo->query("SELECT * FROM leads WHERE status IN ('confirmed', 'won') ORDER BY id DESC LIMIT 200")->fetchAll() ?: [];
                } else {
                    $rows = $pdo->query("SELECT * FROM leads ORDER BY id DESC LIMIT 300")->fetchAll() ?: [];
                }
                $unsynced = array_values(array_filter(
                    self::allFileLeads(),
                    static fn(array $r): bool => empty($r['synced_to_mysql'])
                ));
                if (!empty($unsynced)) {
                    $rows = array_merge($unsynced, $rows);
                }
                return $rows;
            } catch (\Throwable $e) {
                error_log('[SBL MergedLeads MySQL] ' . $e->getMessage());
            }
        }

        // Offline / fallback: combine file-backed website leads + session leads
        $fileLeads = self::allFileLeads();
        $combined = [];
        $seen = [];
        foreach (array_merge($fileLeads, $sessionLeads) as $lead) {
            if (!is_array($lead)) {
                continue;
            }
            $id = (int)($lead['id'] ?? 0);
            if ($id > 0 && isset($seen[$id])) {
                continue;
            }
            if ($id > 0) {
                $seen[$id] = true;
            }
            if ($scope === 'own_product' && ($lead['lead_scope'] ?? 'own_product') !== 'own_product') {
                continue;
            }
            if ($scope === 'confirmed_won' && !in_array((string)($lead['status'] ?? ''), ['confirmed', 'won'], true)) {
                continue;
            }
            $combined[] = $lead;
        }

        usort($combined, static function (array $a, array $b): int {
            $ta = strtotime((string)($a['created_at'] ?? '')) ?: 0;
            $tb = strtotime((string)($b['created_at'] ?? '')) ?: 0;
            if ($ta !== $tb) {
                return $tb <=> $ta;
            }
            return (int)($b['id'] ?? 0) <=> (int)($a['id'] ?? 0);
        });

        return $combined;
    }
}
