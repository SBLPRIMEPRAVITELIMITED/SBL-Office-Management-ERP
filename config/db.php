<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/install_schema.php';

/**
 * Returns the last safe (password-free) database connection error message.
 */
function sbl_db_error(?string $set = null): string {
    static $error = '';
    if ($set !== null) {
        $error = $set;
    }
    return $error;
}

/**
 * Singleton PDO MySQL connection with safe error handling & auto-schema setup.
 */
function sbl_db(): ?PDO {
    static $pdo = null;
    static $attempted = false;

    if ($attempted) {
        return $pdo;
    }
    $attempted = true;

    $hosts = [DB_HOST];
    if (DB_HOST !== '127.0.0.1' && DB_HOST !== 'localhost') {
        $hosts[] = '127.0.0.1';
        $hosts[] = 'localhost';
    }

    $lastErr = '';
    foreach ($hosts as $host) {
        $dsn = sprintf(
            'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
            $host,
            DB_PORT,
            DB_NAME
        );
        try {
            $pdo = new PDO($dsn, DB_USER, DB_PASS, [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES   => false,
                PDO::ATTR_TIMEOUT            => 4,
            ]);
            sbl_db_error('');
            sbl_ensure_schema($pdo);
            return $pdo;
        } catch (Throwable $e) {
            $lastErr = $e->getMessage();
            error_log("[SBL PHP DB] ({$host}) Connection failed: {$lastErr}");
            $pdo = null;
        }
    }

    // Store password-free diagnostic for CEO Dashboard
    if (DB_PASS === '' && DB_USER === 'root' && DB_NAME === 'sbl_office_erp') {
        sbl_db_error('Missing .env file on server (DB credentials not configured yet).');
    } else {
        sbl_db_error($lastErr);
    }

    return null;
}

/**
 * Safely count rows in a table; returns 0 if DB or table is unavailable.
 */
function sbl_count(string $table, string $where = '1=1', array $params = []): int {
    $pdo = sbl_db();
    if (!$pdo) {
        return 0;
    }
    try {
        $sql = "SELECT COUNT(*) AS cnt FROM `{$table}` WHERE {$where}";
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch();
        return (int)($row['cnt'] ?? 0);
    } catch (Throwable $e) {
        return 0;
    }
}

/**
 * Safely fetch rows; returns empty array if DB or table is unavailable.
 */
function sbl_query_all(string $sql, array $params = []): array {
    $pdo = sbl_db();
    if (!$pdo) {
        return [];
    }
    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll() ?: [];
    } catch (Throwable $e) {
        return [];
    }
}
