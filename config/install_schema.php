<?php
declare(strict_types=1);

/**
 * Automatic, idempotent MySQL schema installer for SBL Office Management ERP.
 * Runs only when the `roles` table is missing (fresh empty database), so no
 * manual phpMyAdmin SQL import is required after connecting `.env` on Hostinger.
 */
function sbl_ensure_schema(PDO $pdo): void
{
    static $checked = false;
    if ($checked) {
        return;
    }
    $checked = true;

    try {
        $exists = $pdo->query("SHOW TABLES LIKE 'roles'")->fetchColumn();
        if ($exists) {
            return;
        }
    } catch (Throwable $e) {
        error_log('[SBL Schema Check] ' . $e->getMessage());
        return;
    }

    $schemaFile = __DIR__ . '/../database/schema.sql';
    if (!is_file($schemaFile) || !is_readable($schemaFile)) {
        error_log('[SBL Schema] database/schema.sql not found.');
        return;
    }

    $sql = file_get_contents($schemaFile);
    if ($sql === false) {
        return;
    }

    // Strip SQL line comments and split statements safely
    $lines = preg_split('/\r\n|\r|\n/', $sql) ?: [];
    $clean = [];
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '--')) {
            continue;
        }
        $clean[] = $line;
    }
    $statements = array_filter(array_map('trim', explode(';', implode("\n", $clean))));

    foreach ($statements as $statement) {
        try {
            $pdo->exec($statement);
        } catch (Throwable $e) {
            error_log('[SBL Schema Exec] ' . $e->getMessage());
        }
    }

    // Seed primary login account if users table is empty
    try {
        $userCount = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
        if ($userCount === 0 && defined('DEFAULT_CEO_EMAIL') && defined('DEFAULT_CEO_PASS')) {
            $hash = password_hash(DEFAULT_CEO_PASS, PASSWORD_BCRYPT);
            $stmt = $pdo->prepare(
                'INSERT IGNORE INTO users (name, email, password_hash, is_active, created_at)
                 VALUES (:name, :email, :hash, 1, NOW())'
            );
            $stmt->execute([
                ':name'  => 'SBL Team',
                ':email' => DEFAULT_CEO_EMAIL,
                ':hash'  => $hash,
            ]);
            $uid = (int)$pdo->lastInsertId();
            if ($uid > 0) {
                $rid = (int)$pdo->query("SELECT id FROM roles WHERE slug = 'ceo' LIMIT 1")->fetchColumn();
                if ($rid > 0) {
                    $pdo->prepare('INSERT IGNORE INTO user_roles (user_id, role_id) VALUES (:u, :r)')
                        ->execute([':u' => $uid, ':r' => $rid]);
                }
            }
        }
    } catch (Throwable $e) {
        error_log('[SBL Schema Seed User] ' . $e->getMessage());
    }
}
