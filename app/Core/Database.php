<?php
declare(strict_types=1);

namespace App\Core;

use PDO;

/**
 * Singleton PDO wrapper sharing config/db.php (auto-migrations + localhost fallback).
 * Supports setConnection() for isolated automated tests (e.g., SQLite in-memory).
 */
final class Database
{
    private static ?PDO $pdo = null;
    private static bool $injected = false;

    public static function setConnection(?PDO $pdo): void
    {
        self::$pdo = $pdo;
        self::$injected = $pdo !== null;
    }

    public static function connection(): ?PDO
    {
        if (self::$injected) {
            return self::$pdo;
        }
        if (self::$pdo !== null) {
            return self::$pdo;
        }
        if (!function_exists('sbl_db')) {
            $dbFile = __DIR__ . '/../../config/db.php';
            if (is_file($dbFile)) {
                require_once $dbFile;
            }
        }
        if (function_exists('sbl_db')) {
            self::$pdo = sbl_db();
        }
        return self::$pdo;
    }

    public static function query(string $sql, array $params = []): array
    {
        $pdo = self::connection();
        if (!$pdo) {
            return [];
        }
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll() ?: [];
    }

    public static function queryOne(string $sql, array $params = []): ?array
    {
        $rows = self::query($sql, $params);
        return $rows[0] ?? null;
    }

    public static function execute(string $sql, array $params = []): int
    {
        $pdo = self::connection();
        if (!$pdo) {
            return 0;
        }
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->rowCount();
    }

    public static function insert(string $sql, array $params = []): int
    {
        $pdo = self::connection();
        if (!$pdo) {
            return 0;
        }
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return (int)$pdo->lastInsertId();
    }

    public static function transaction(callable $callback): mixed
    {
        $pdo = self::connection();
        if (!$pdo) {
            throw new \RuntimeException('Database connection unavailable.');
        }
        $pdo->beginTransaction();
        try {
            $result = $callback($pdo);
            $pdo->commit();
            return $result;
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }
}
