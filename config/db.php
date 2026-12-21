<?php
require_once __DIR__ . '/config.php';

/**
 * Singleton PDO MySQL connection with safe error handling.
 */
function sbl_db(): ?PDO {
    static $pdo = null;
    static $attempted = false;

    if ($attempted) {
        return $pdo;
    }
    $attempted = true;

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        DB_HOST,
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
    } catch (Throwable $e) {
        error_log('[SBL PHP DB] Connection failed: ' . $e->getMessage());
        $pdo = null;
    }

    return $pdo;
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
