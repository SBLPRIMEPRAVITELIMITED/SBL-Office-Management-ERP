<?php
declare(strict_types=1);

namespace App\Services\WhatsApp;

use PDO;

/**
 * Dedicated singleton PDO database layer for the WhatsApp Business API Portal.
 * Completely isolated from the main SBL Office Management ERP database (App\Core\Database / sbl_db).
 * Configured via WA_DB_HOST, WA_DB_PORT, WA_DB_DATABASE, WA_DB_USERNAME, WA_DB_PASSWORD.
 * Migrations live in database/Whatsapp business APi/migrations/.
 */
final class WhatsAppDatabase
{
    private static ?PDO $pdo = null;
    private static bool $injected = false;
    private static bool $attempted = false;
    private static string $lastError = '';

    public static function migrationsDir(): string
    {
        return dirname(__DIR__, 3) . '/database/Whatsapp business APi/migrations';
    }

    public static function setConnection(?PDO $pdo): void
    {
        self::$pdo = $pdo;
        self::$injected = $pdo !== null;
        self::$attempted = $pdo !== null;
        self::$lastError = '';
    }

    public static function resetConnection(): void
    {
        self::$pdo = null;
        self::$injected = false;
        self::$attempted = false;
        self::$lastError = '';
    }

    public static function lastError(): string
    {
        return self::$lastError;
    }

    private static function envValue(string $key): string
    {
        if (function_exists('sbl_env')) {
            return sbl_env($key, '');
        }
        $v = getenv($key);
        if ($v !== false && $v !== '') {
            return $v;
        }
        if (isset($_ENV[$key]) && $_ENV[$key] !== '') {
            return (string)$_ENV[$key];
        }
        if (isset($_SERVER[$key]) && $_SERVER[$key] !== '') {
            return (string)$_SERVER[$key];
        }
        return '';
    }

    /**
     * Checks whether separate WA_DB_* env settings are explicitly present.
     */
    public static function hasExplicitConfig(): bool
    {
        foreach (['WA_DB_DATABASE', 'WA_DB_NAME', 'WA_DB_USERNAME', 'WA_DB_USER', 'WA_DB_PASSWORD', 'WA_DB_PASS'] as $k) {
            if (self::envValue($k) !== '') {
                return true;
            }
        }
        return false;
    }

    /**
     * Returns password-free configuration diagnostics for CEO portal troubleshooting.
     * Never returns passwords, usernames, API keys, or tokens.
     *
     * @return array{
     *   root_env_exists:bool,
     *   parent_env_exists:bool,
     *   main_db_env_set:bool,
     *   target_host:string,
     *   target_port:string,
     *   target_database:string,
     *   keys:array<string,bool>
     * }
     */
    public static function envConfigStatus(): array
    {
        $rootDir = dirname(__DIR__, 3);
        return [
            'root_env_exists'   => is_file($rootDir . '/.env'),
            'parent_env_exists' => is_file(dirname($rootDir) . '/.env'),
            'main_db_env_set'   => self::envValue('DB_DATABASE') !== '' || self::envValue('DB_NAME') !== '',
            'target_host'       => defined('WA_DB_HOST') ? WA_DB_HOST : '127.0.0.1',
            'target_port'       => defined('WA_DB_PORT') ? WA_DB_PORT : '3306',
            'target_database'   => defined('WA_DB_NAME') ? WA_DB_NAME : 'sbl_whatsapp_api',
            'keys'              => [
                'WA_DB_HOST'     => self::envValue('WA_DB_HOST') !== '',
                'WA_DB_PORT'     => self::envValue('WA_DB_PORT') !== '',
                'WA_DB_DATABASE' => self::envValue('WA_DB_DATABASE') !== '' || self::envValue('WA_DB_NAME') !== '',
                'WA_DB_USERNAME' => self::envValue('WA_DB_USERNAME') !== '' || self::envValue('WA_DB_USER') !== '',
                'WA_DB_PASSWORD' => self::envValue('WA_DB_PASSWORD') !== '' || self::envValue('WA_DB_PASS') !== '',
            ],
        ];
    }

    /**
     * Lists tables inside the connected separate WhatsApp database with row counts.
     * @return array<string,int>
     */
    public static function tableRowCounts(?PDO $pdo = null): array
    {
        $conn = $pdo ?? self::connection();
        if (!$conn) {
            return [];
        }
        $status = self::migrationStatus($conn);
        $counts = [];
        foreach ($status['tables'] as $table) {
            if (!preg_match('/^[a-zA-Z0-9_]+$/', $table)) {
                continue;
            }
            try {
                $counts[$table] = (int)$conn->query("SELECT COUNT(*) FROM `{$table}`")->fetchColumn();
            } catch (\Throwable $e) {
                $counts[$table] = -1;
            }
        }
        return $counts;
    }

    /**
     * Connects to the dedicated WhatsApp MySQL database without caching failures
     * (used by CLI migrate.php so it can retry immediately after --create-db).
     */
    public static function connectRaw(): ?PDO
    {
        $hostCfg = defined('WA_DB_HOST') ? WA_DB_HOST : '127.0.0.1';
        $port    = defined('WA_DB_PORT') ? WA_DB_PORT : '3306';
        $dbName  = defined('WA_DB_NAME') ? WA_DB_NAME : 'sbl_whatsapp_api';
        $user    = defined('WA_DB_USER') ? WA_DB_USER : 'root';
        $pass    = defined('WA_DB_PASS') ? WA_DB_PASS : '';
        $driver  = defined('WA_DB_DRIVER') ? WA_DB_DRIVER : 'mysql';

        if ($driver !== 'mysql') {
            self::$lastError = "Unsupported WA_DB_CONNECTION '{$driver}'. Use 'mysql'.";
            return null;
        }

        $hosts = [$hostCfg];
        if ($hostCfg !== '127.0.0.1' && $hostCfg !== 'localhost') {
            $hosts[] = '127.0.0.1';
            $hosts[] = 'localhost';
        }

        $err = '';
        foreach ($hosts as $host) {
            $dsn = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', $host, $port, $dbName);
            try {
                $pdo = new PDO($dsn, $user, $pass, [
                    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES   => false,
                    PDO::ATTR_TIMEOUT            => 4,
                ]);
                self::$lastError = '';
                return $pdo;
            } catch (\Throwable $e) {
                $err = $e->getMessage();
                error_log("[SBL WA DB] ({$host}) Connection failed: {$err}");
            }
        }

        if (!self::hasExplicitConfig() && $pass === '' && $user === 'root') {
            self::$lastError = 'Separate WhatsApp database credentials (WA_DB_HOST, WA_DB_PORT, WA_DB_DATABASE, WA_DB_USERNAME, WA_DB_PASSWORD) are not configured in .env yet.';
        } else {
            self::$lastError = $err;
        }
        return null;
    }

    /**
     * Singleton PDO connection for the separate WhatsApp database.
     * Auto-applies pending migrations on MySQL when core tables are missing.
     */
    public static function connection(): ?PDO
    {
        if (self::$injected) {
            return self::$pdo;
        }
        if (self::$attempted) {
            return self::$pdo;
        }
        self::$attempted = true;

        $pdo = self::connectRaw();
        if (!$pdo) {
            self::$pdo = null;
            return null;
        }

        self::$pdo = $pdo;
        self::ensureSchema($pdo);
        return self::$pdo;
    }

    /**
     * Creates the target MySQL database if it does not exist (CLI setup helper).
     * @return array{ok:bool, database?:string, error?:string}
     */
    public static function createDatabaseIfMissing(): array
    {
        $host   = defined('WA_DB_HOST') ? WA_DB_HOST : '127.0.0.1';
        $port   = defined('WA_DB_PORT') ? WA_DB_PORT : '3306';
        $dbName = defined('WA_DB_NAME') ? WA_DB_NAME : 'sbl_whatsapp_api';
        $user   = defined('WA_DB_USER') ? WA_DB_USER : 'root';
        $pass   = defined('WA_DB_PASS') ? WA_DB_PASS : '';

        if (!preg_match('/^[a-zA-Z0-9_]+$/', $dbName)) {
            return ['ok' => false, 'error' => 'Invalid WA_DB_DATABASE name. Only letters, numbers, and underscores are allowed.'];
        }

        $dsn = sprintf('mysql:host=%s;port=%s;charset=utf8mb4', $host, $port);
        try {
            $pdo = new PDO($dsn, $user, $pass, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_TIMEOUT => 5,
            ]);
            $pdo->exec("CREATE DATABASE IF NOT EXISTS `{$dbName}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
            return ['ok' => true, 'database' => $dbName];
        } catch (\Throwable $e) {
            return ['ok' => false, 'error' => $e->getMessage()];
        }
    }

    public static function tableExists(PDO $pdo, string $table): bool
    {
        $driver = (string)$pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        if ($driver === 'sqlite') {
            $stmt = $pdo->prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = :t LIMIT 1");
            $stmt->execute([':t' => $table]);
            return $stmt->fetchColumn() !== false;
        }
        $quoted = $pdo->quote($table);
        return $pdo->query("SHOW TABLES LIKE {$quoted}")->fetchColumn() !== false;
    }

    /**
     * Auto-runs database/Whatsapp business APi/migrations/*.sql on fresh MySQL databases.
     */
    public static function ensureSchema(PDO $pdo): void
    {
        static $checked = false;
        if ($checked) {
            return;
        }
        $checked = true;

        $driver = (string)$pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        if ($driver !== 'mysql') {
            return;
        }

        try {
            if (self::tableExists($pdo, 'wa_schema_migrations') && self::tableExists($pdo, 'wa_businesses')) {
                return;
            }
            self::runMigrations($pdo);
        } catch (\Throwable $e) {
            self::$lastError = $e->getMessage();
            error_log('[SBL WA Schema] ' . $e->getMessage());
        }
    }

    /**
     * Quote-aware SQL statement splitter handling strings, backticks, and comments.
     * @return list<string>
     */
    public static function splitSqlStatements(string $sql): array
    {
        $statements = [];
        $len = strlen($sql);
        $buf = '';
        $inSingle = false;
        $inDouble = false;
        $inBacktick = false;
        $inLineComment = false;
        $inBlockComment = false;

        for ($i = 0; $i < $len; $i++) {
            $ch = $sql[$i];
            $next = $i + 1 < $len ? $sql[$i + 1] : '';

            if ($inLineComment) {
                if ($ch === "\n") {
                    $inLineComment = false;
                }
                continue;
            }

            if ($inBlockComment) {
                if ($ch === '*' && $next === '/') {
                    $inBlockComment = false;
                    $i++;
                }
                continue;
            }

            if ($inSingle) {
                $buf .= $ch;
                if ($ch === '\\' && $next !== '') {
                    $buf .= $next;
                    $i++;
                } elseif ($ch === "'") {
                    if ($next === "'") {
                        $buf .= $next;
                        $i++;
                    } else {
                        $inSingle = false;
                    }
                }
                continue;
            }

            if ($inDouble) {
                $buf .= $ch;
                if ($ch === '\\' && $next !== '') {
                    $buf .= $next;
                    $i++;
                } elseif ($ch === '"') {
                    if ($next === '"') {
                        $buf .= $next;
                        $i++;
                    } else {
                        $inDouble = false;
                    }
                }
                continue;
            }

            if ($inBacktick) {
                $buf .= $ch;
                if ($ch === '`') {
                    $inBacktick = false;
                }
                continue;
            }

            // Outside quotes/comments
            if ($ch === '-' && $next === '-') {
                $inLineComment = true;
                $i++;
                continue;
            }
            if ($ch === '#') {
                $inLineComment = true;
                continue;
            }
            if ($ch === '/' && $next === '*') {
                $inBlockComment = true;
                $i++;
                continue;
            }

            if ($ch === "'") {
                $inSingle = true;
                $buf .= $ch;
                continue;
            }
            if ($ch === '"') {
                $inDouble = true;
                $buf .= $ch;
                continue;
            }
            if ($ch === '`') {
                $inBacktick = true;
                $buf .= $ch;
                continue;
            }

            if ($ch === ';') {
                $trimmed = trim($buf);
                if ($trimmed !== '') {
                    $statements[] = $trimmed;
                }
                $buf = '';
                continue;
            }

            $buf .= $ch;
        }

        $tail = trim($buf);
        if ($tail !== '') {
            $statements[] = $tail;
        }

        return $statements;
    }

    public static function runSqlFile(PDO $pdo, string $filePath): int
    {
        if (!is_file($filePath) || !is_readable($filePath)) {
            throw new \RuntimeException("SQL file not found or unreadable: {$filePath}");
        }
        $sql = file_get_contents($filePath);
        if ($sql === false) {
            throw new \RuntimeException("Failed to read SQL file: {$filePath}");
        }
        $statements = self::splitSqlStatements($sql);
        $executed = 0;
        foreach ($statements as $stmt) {
            $pdo->exec($stmt);
            $executed++;
        }
        return $executed;
    }

    private static function ensureMigrationsTable(PDO $pdo): void
    {
        $driver = (string)$pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        if ($driver === 'sqlite') {
            $pdo->exec(
                'CREATE TABLE IF NOT EXISTS wa_schema_migrations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    migration TEXT NOT NULL UNIQUE,
                    applied_at TEXT DEFAULT CURRENT_TIMESTAMP
                )'
            );
            return;
        }
        $pdo->exec(
            'CREATE TABLE IF NOT EXISTS `wa_schema_migrations` (
                `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                `migration` VARCHAR(180) NOT NULL UNIQUE,
                `applied_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
        );
    }

    /**
     * Runs pending SQL migration files in sorted filename order and tracks them in wa_schema_migrations.
     * @return array{applied:list<string>, skipped:list<string>}
     */
    public static function runMigrations(PDO $pdo, ?string $migrationsDir = null): array
    {
        $dir = $migrationsDir ?? self::migrationsDir();
        if (!is_dir($dir)) {
            throw new \RuntimeException("Migrations directory not found: {$dir}");
        }

        self::ensureMigrationsTable($pdo);

        $appliedRows = $pdo->query('SELECT migration FROM wa_schema_migrations')->fetchAll(PDO::FETCH_COLUMN) ?: [];
        $appliedSet = array_flip(array_map('strval', $appliedRows));

        $files = glob($dir . '/*.sql') ?: [];
        sort($files, SORT_STRING);

        $applied = [];
        $skipped = [];
        $driver = (string)$pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
        $insertSql = $driver === 'sqlite'
            ? 'INSERT OR IGNORE INTO wa_schema_migrations (migration) VALUES (:m)'
            : 'INSERT IGNORE INTO wa_schema_migrations (migration) VALUES (:m)';

        foreach ($files as $file) {
            $name = basename($file);
            if (isset($appliedSet[$name])) {
                $skipped[] = $name;
                continue;
            }
            self::runSqlFile($pdo, $file);
            $stmt = $pdo->prepare($insertSql);
            $stmt->execute([':m' => $name]);
            $applied[] = $name;
        }

        return ['applied' => $applied, 'skipped' => $skipped];
    }

    /**
     * Reports tables and applied/pending migrations for the separate WhatsApp database.
     * @return array{tables:list<string>, applied:list<string>, pending:list<string>}
     */
    public static function migrationStatus(?PDO $pdo = null, ?string $migrationsDir = null): array
    {
        $conn = $pdo ?? self::connection();
        $dir = $migrationsDir ?? self::migrationsDir();
        $files = is_dir($dir) ? array_map('basename', glob($dir . '/*.sql') ?: []) : [];
        sort($files, SORT_STRING);

        if (!$conn) {
            return ['tables' => [], 'applied' => [], 'pending' => $files];
        }

        $driver = (string)$conn->getAttribute(PDO::ATTR_DRIVER_NAME);
        if ($driver === 'sqlite') {
            $tables = $conn->query("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'wa_%' ORDER BY name ASC")
                ->fetchAll(PDO::FETCH_COLUMN) ?: [];
        } else {
            $tables = $conn->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) ?: [];
        }
        $tables = array_values(array_map('strval', $tables));

        $applied = [];
        if (self::tableExists($conn, 'wa_schema_migrations')) {
            $rows = $conn->query('SELECT migration FROM wa_schema_migrations ORDER BY migration ASC')
                ->fetchAll(PDO::FETCH_COLUMN) ?: [];
            $applied = array_values(array_map('strval', $rows));
        }

        $pending = array_values(array_diff($files, $applied));
        return ['tables' => $tables, 'applied' => $applied, 'pending' => $pending];
    }

    /**
     * Safe health summary (no passwords, usernames, or internal host details).
     * @return array{connected:bool, database_configured:bool, tables_count:int, migrations_applied:int, migrations_pending:int}
     */
    public static function healthCheck(): array
    {
        $conn = self::connection();
        if (!$conn) {
            return [
                'connected'           => false,
                'database_configured' => self::hasExplicitConfig(),
                'tables_count'        => 0,
                'migrations_applied'  => 0,
                'migrations_pending'  => 0,
            ];
        }
        $status = self::migrationStatus($conn);
        return [
            'connected'           => true,
            'database_configured' => true,
            'tables_count'        => count($status['tables']),
            'migrations_applied'  => count($status['applied']),
            'migrations_pending'  => count($status['pending']),
        ];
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

    /**
     * Safe read-only helper for UI views — returns [] if DB or table is not ready yet.
     */
    public static function safeQuery(string $sql, array $params = []): array
    {
        $pdo = self::connection();
        if (!$pdo) {
            return [];
        }
        try {
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            return $stmt->fetchAll() ?: [];
        } catch (\Throwable $e) {
            error_log('[SBL WA Query] ' . $e->getMessage());
            return [];
        }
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
            throw new \RuntimeException('Separate WhatsApp database connection unavailable.');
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
