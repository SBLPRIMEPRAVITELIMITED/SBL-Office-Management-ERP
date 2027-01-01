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
            sbl_ensure_campaign_columns($pdo);
            sbl_ensure_lead_columns($pdo);
            sbl_ensure_project_columns($pdo);
            sbl_ensure_payment_columns($pdo);
            sbl_ensure_amc_schema($pdo);
            sbl_ensure_accounting_columns($pdo);
            sbl_ensure_manager_schema($pdo);
            sbl_ensure_rbac_roles($pdo);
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

    sbl_ensure_campaign_columns($pdo);
    sbl_ensure_lead_columns($pdo);
    sbl_ensure_project_columns($pdo);
    sbl_ensure_payment_columns($pdo);
    sbl_ensure_amc_schema($pdo);
    sbl_ensure_accounting_columns($pdo);
    sbl_ensure_manager_schema($pdo);
    sbl_ensure_rbac_roles($pdo);
}

/**
 * Safely adds newer Meta/Google campaign brief & GST billing columns
 * to an existing `campaigns` table without losing any records.
 */
function sbl_ensure_campaign_columns(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    $columns = [
        'campaign_scope'     => "VARCHAR(30) NOT NULL DEFAULT 'own_product'",
        'client_name'        => 'VARCHAR(160) DEFAULT NULL',
        'client_phone'       => 'VARCHAR(30) DEFAULT NULL',
        'client_email'       => 'VARCHAR(160) DEFAULT NULL',
        'client_gstin'       => 'VARCHAR(25) DEFAULT NULL',
        'objective'          => "VARCHAR(80) DEFAULT 'Leads / Instant Form'",
        'target_locations'   => 'VARCHAR(255) DEFAULT NULL',
        'target_age'         => "VARCHAR(40) DEFAULT '18-65+'",
        'target_gender'      => "VARCHAR(20) DEFAULT 'All'",
        'interests_keywords' => 'TEXT DEFAULT NULL',
        'ad_headline'        => 'VARCHAR(200) DEFAULT NULL',
        'ad_primary_text'    => 'TEXT DEFAULT NULL',
        'cta'                => "VARCHAR(60) DEFAULT 'Send WhatsApp Message'",
        'destination_url'    => 'VARCHAR(500) DEFAULT NULL',
        'creative_url'       => 'VARCHAR(500) DEFAULT NULL',
        'start_date'         => 'DATE DEFAULT NULL',
        'end_date'           => 'DATE DEFAULT NULL',
        'agency_fee'         => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'gst_amount'         => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'total_with_gst'     => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'advance_paid'       => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'balance_due'        => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'payment_status'     => "VARCHAR(30) NOT NULL DEFAULT 'pending'",
    ];

    try {
        $existingRows = $pdo->query('SHOW COLUMNS FROM `campaigns`')->fetchAll(PDO::FETCH_COLUMN);
        if (!is_array($existingRows)) {
            return;
        }
        $existing = array_flip($existingRows);
        foreach ($columns as $col => $def) {
            if (!isset($existing[$col])) {
                $pdo->exec("ALTER TABLE `campaigns` ADD COLUMN `{$col}` {$def}");
            }
        }
    } catch (Throwable $e) {
        error_log('[SBL Campaign Columns] ' . $e->getMessage());
    }
}

/**
 * Safely adds newer Leads Management & 10-Min Calling SLA columns
 * to an existing `leads` table without losing any records.
 */
function sbl_ensure_lead_columns(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    $columns = [
        'service_type'        => "VARCHAR(80) DEFAULT 'Website Development'",
        'lead_scope'          => "VARCHAR(30) NOT NULL DEFAULT 'own_product'",
        'project_track'       => "VARCHAR(40) DEFAULT 'web'",
        'budget'              => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'deal_amount'         => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'advance_paid'        => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'balance_due'         => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'assigned_project_id' => 'INT UNSIGNED DEFAULT NULL',
        'call_outcome'        => 'VARCHAR(80) DEFAULT NULL',
        'follow_up_at'        => 'DATETIME DEFAULT NULL',
        'sla_due_at'          => 'DATETIME DEFAULT NULL',
        'notes'               => 'TEXT DEFAULT NULL',
    ];

    try {
        $existingRows = $pdo->query('SHOW COLUMNS FROM `leads`')->fetchAll(PDO::FETCH_COLUMN);
        if (!is_array($existingRows)) {
            return;
        }
        $existing = array_flip($existingRows);
        foreach ($columns as $col => $def) {
            if (!isset($existing[$col])) {
                $pdo->exec("ALTER TABLE `leads` ADD COLUMN `{$col}` {$def}");
            }
        }
    } catch (Throwable $e) {
        error_log('[SBL Lead Columns] ' . $e->getMessage());
    }
}

/**
 * Safely adds newer Sales-to-Developer project handoff columns
 * to an existing `projects` table without losing any records.
 */
function sbl_ensure_project_columns(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    $columns = [
        'lead_id'          => 'INT UNSIGNED DEFAULT NULL',
        'client_name'      => 'VARCHAR(160) DEFAULT NULL',
        'client_phone'     => 'VARCHAR(30) DEFAULT NULL',
        'deal_amount'      => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'collected_amount' => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'payment_method'   => 'VARCHAR(40) DEFAULT NULL',
        'payment_note'     => 'VARCHAR(255) DEFAULT NULL',
        'requirements'     => 'TEXT DEFAULT NULL',
        'submitted_at'     => 'DATETIME DEFAULT NULL',
        'customer_sent_at' => 'DATETIME DEFAULT NULL',
        'paid_at'          => 'DATETIME DEFAULT NULL',
        'updated_at'       => 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
    ];

    try {
        $existingRows = $pdo->query('SHOW COLUMNS FROM `projects`')->fetchAll(PDO::FETCH_COLUMN);
        if (!is_array($existingRows)) {
            return;
        }
        $existing = array_flip($existingRows);
        foreach ($columns as $col => $def) {
            if (!isset($existing[$col])) {
                $pdo->exec("ALTER TABLE `projects` ADD COLUMN `{$col}` {$def}");
            }
        }
    } catch (Throwable $e) {
        error_log('[SBL Project Columns] ' . $e->getMessage());
    }
}

/**
 * Safely adds newer project payment tracking columns to `payments`.
 */
function sbl_ensure_payment_columns(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    $columns = [
        'project_id'    => 'INT UNSIGNED DEFAULT NULL',
        'client_name'   => 'VARCHAR(160) DEFAULT NULL',
        'project_title' => 'VARCHAR(180) DEFAULT NULL',
        'note'          => 'VARCHAR(255) DEFAULT NULL',
    ];

    try {
        $existingRows = $pdo->query('SHOW COLUMNS FROM `payments`')->fetchAll(PDO::FETCH_COLUMN);
        if (!is_array($existingRows)) {
            return;
        }
        $existing = array_flip($existingRows);
        foreach ($columns as $col => $def) {
            if (!isset($existing[$col])) {
                $pdo->exec("ALTER TABLE `payments` ADD COLUMN `{$col}` {$def}");
            }
        }
    } catch (Throwable $e) {
        error_log('[SBL Payment Columns] ' . $e->getMessage());
    }
}

/**
 * Safely adds department-scoped AMC columns to `existing_clients`
 * and creates `amc_tickets` if missing (idempotent, zero data loss).
 */
function sbl_ensure_amc_schema(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    $columns = [
        'track'   => "VARCHAR(40) DEFAULT 'web'",
        'phone'   => 'VARCHAR(30) DEFAULT NULL',
        'amc_fee' => 'DECIMAL(12,2) NOT NULL DEFAULT 0.00',
        'notes'   => 'TEXT DEFAULT NULL',
    ];

    try {
        $existingRows = $pdo->query('SHOW COLUMNS FROM `existing_clients`')->fetchAll(PDO::FETCH_COLUMN);
        if (is_array($existingRows)) {
            $existing = array_flip($existingRows);
            foreach ($columns as $col => $def) {
                if (!isset($existing[$col])) {
                    $pdo->exec("ALTER TABLE `existing_clients` ADD COLUMN `{$col}` {$def}");
                }
            }
        }
    } catch (Throwable $e) {
        error_log('[SBL AMC Columns] ' . $e->getMessage());
    }

    try {
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS `amc_tickets` (
                `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                `client_id` INT UNSIGNED DEFAULT NULL,
                `client_name` VARCHAR(160) NOT NULL,
                `track` VARCHAR(40) NOT NULL DEFAULT 'web',
                `subject` VARCHAR(200) NOT NULL,
                `priority` VARCHAR(20) NOT NULL DEFAULT 'medium',
                `status` VARCHAR(30) NOT NULL DEFAULT 'open',
                `notes` TEXT DEFAULT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_amc_tickets_track` (`track`),
                INDEX `idx_amc_tickets_status` (`status`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
        );
    } catch (Throwable $e) {
        error_log('[SBL AMC Tickets Table] ' . $e->getMessage());
    }
}

/**
 * Safely adds payout role, category, payment method, billing month & status columns
 * to `accounting_entries` without losing existing records.
 */
function sbl_ensure_accounting_columns(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    $columns = [
        'category'       => "VARCHAR(80) DEFAULT 'General'",
        'role_dept'      => 'VARCHAR(60) DEFAULT NULL',
        'payee_name'     => 'VARCHAR(160) DEFAULT NULL',
        'payment_method' => "VARCHAR(30) DEFAULT 'upi'",
        'payment_ref'    => 'VARCHAR(120) DEFAULT NULL',
        'billing_month'  => 'VARCHAR(10) DEFAULT NULL',
        'entry_date'     => 'DATE DEFAULT NULL',
        'status'         => "VARCHAR(20) NOT NULL DEFAULT 'paid'",
        'notes'          => 'TEXT DEFAULT NULL',
    ];

    try {
        $existingRows = $pdo->query('SHOW COLUMNS FROM `accounting_entries`')->fetchAll(PDO::FETCH_COLUMN);
        if (!is_array($existingRows)) {
            return;
        }
        $existing = array_flip($existingRows);
        foreach ($columns as $col => $def) {
            if (!isset($existing[$col])) {
                $pdo->exec("ALTER TABLE `accounting_entries` ADD COLUMN `{$col}` {$def}");
            }
        }
    } catch (Throwable $e) {
        error_log('[SBL Accounting Columns] ' . $e->getMessage());
    }
}

/**
 * Creates `manager_tasks` table idempotently for Manager action items & follow-ups.
 */
function sbl_ensure_manager_schema(PDO $pdo): void
{
    static $migrated = false;
    if ($migrated) {
        return;
    }
    $migrated = true;

    try {
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS `manager_tasks` (
                `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                `title` VARCHAR(200) NOT NULL,
                `department` VARCHAR(60) NOT NULL DEFAULT 'general',
                `priority` VARCHAR(20) NOT NULL DEFAULT 'medium',
                `due_date` DATE DEFAULT NULL,
                `status` VARCHAR(25) NOT NULL DEFAULT 'pending',
                `notes` TEXT DEFAULT NULL,
                `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX `idx_mgr_tasks_status` (`status`),
                INDEX `idx_mgr_tasks_dept` (`department`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
        );
    } catch (Throwable $e) {
        error_log('[SBL Manager Schema] ' . $e->getMessage());
    }
}

/**
 * Ensures all granular RBAC department roles exist idempotently.
 */
function sbl_ensure_rbac_roles(PDO $pdo): void
{
    static $seeded = false;
    if ($seeded) {
        return;
    }
    $seeded = true;

    $roles = [
        ['CEO / Founder', 'ceo', '/dashboard.php'],
        ['Manager / Operations', 'manager', '/manager_portal.php'],
        ['Digital Marketing', 'digital_marketing', '/marketing_portal.php'],
        ['Leads Telecaller', 'telecaller', '/telecaller_portal.php'],
        ['Sales Team', 'sales', '/sales_portal.php'],
        ['WhatsApp API Manager', 'whatsapp', '/whatsapp_portal.php'],
        ['IT Lead (All Departments)', 'developer', '/developer_portal.php'],
        ['Website Developer', 'dev_web', '/developer_portal.php?track=web'],
        ['App Developer', 'dev_app', '/developer_portal.php?track=app'],
        ['Software Developer', 'dev_erp', '/developer_portal.php?track=erp'],
        ['AI Agent Developer', 'dev_ai_agent', '/developer_portal.php?track=ai_agent'],
        ['Digital Marketing Executive', 'dev_marketing', '/developer_portal.php?track=marketing'],
        ['AMC Head (All Services)', 'amc', '/amc_portal.php'],
        ['Website AMC Support', 'amc_web', '/amc_portal.php?track=web'],
        ['App AMC Support', 'amc_app', '/amc_portal.php?track=app'],
        ['Software AMC Support', 'amc_erp', '/amc_portal.php?track=erp'],
        ['AI Agent AMC Support', 'amc_ai_agent', '/amc_portal.php?track=ai_agent'],
        ['Marketing Retainer AMC', 'amc_marketing', '/amc_portal.php?track=marketing'],
        ['Accountant', 'accountant', '/accountant_portal.php'],
        ['Job Recruiter', 'recruiter', '/recruiter_portal.php'],
    ];

    try {
        $stmt = $pdo->prepare(
            'INSERT IGNORE INTO `roles` (`name`, `slug`, `dashboard_route`) VALUES (:name, :slug, :route)'
        );
        foreach ($roles as [$name, $slug, $route]) {
            $stmt->execute([':name' => $name, ':slug' => $slug, ':route' => $route]);
        }
    } catch (Throwable $e) {
        error_log('[SBL RBAC Roles Seed] ' . $e->getMessage());
    }
}
