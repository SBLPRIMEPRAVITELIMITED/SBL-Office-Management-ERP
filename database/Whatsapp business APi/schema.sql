-- SBL Prime Enterprises — Separate WhatsApp Business API Portal Database
-- Standalone combined MySQL 8.x / MariaDB schema for direct phpMyAdmin import.
-- Import this ONLY into the dedicated WhatsApp database (e.g., sbl_whatsapp_api / uXXXX_sbl_whatsapp).
-- Do NOT import into the main SBL Office ERP database.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `wa_schema_migrations` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `migration` VARCHAR(180) NOT NULL UNIQUE,
  `applied_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_subscription_plans` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `plan_name` VARCHAR(120) NOT NULL,
  `plan_code` VARCHAR(60) NOT NULL UNIQUE,
  `description` VARCHAR(255) DEFAULT NULL,
  `price_monthly` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `price_utility` DECIMAL(10,4) NOT NULL DEFAULT 0.0000,
  `price_marketing` DECIMAL(10,4) NOT NULL DEFAULT 0.0000,
  `price_authentication` DECIMAL(10,4) NOT NULL DEFAULT 0.0000,
  `price_service` DECIMAL(10,4) NOT NULL DEFAULT 0.0000,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'INR',
  `monthly_message_limit` INT UNSIGNED NOT NULL DEFAULT 1000,
  `rate_limit_per_min` INT UNSIGNED NOT NULL DEFAULT 60,
  `max_businesses` INT UNSIGNED NOT NULL DEFAULT 1,
  `max_numbers` INT UNSIGNED NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_client_subscriptions` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `plan_id` INT UNSIGNED NOT NULL,
  `status` VARCHAR(30) NOT NULL DEFAULT 'active',
  `period_start` DATE DEFAULT NULL,
  `period_end` DATE DEFAULT NULL,
  `custom_monthly_limit` INT UNSIGNED DEFAULT NULL,
  `custom_price_monthly` DECIMAL(12,2) DEFAULT NULL,
  `custom_price_utility` DECIMAL(10,4) DEFAULT NULL,
  `custom_price_marketing` DECIMAL(10,4) DEFAULT NULL,
  `custom_price_auth` DECIMAL(10,4) DEFAULT NULL,
  `custom_price_service` DECIMAL(10,4) DEFAULT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_wa_sub_client` (`client_id`),
  INDEX `idx_wa_sub_status` (`status`),
  FOREIGN KEY (`plan_id`) REFERENCES `wa_subscription_plans`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_businesses` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_name` VARCHAR(160) NOT NULL,
  `business_code` VARCHAR(60) NOT NULL UNIQUE,
  `erp_type` VARCHAR(80) NOT NULL DEFAULT 'Custom ERP',
  `contact_name` VARCHAR(120) DEFAULT NULL,
  `contact_phone` VARCHAR(30) DEFAULT NULL,
  `contact_email` VARCHAR(160) DEFAULT NULL,
  `gstin` VARCHAR(25) DEFAULT NULL,
  `timezone` VARCHAR(60) NOT NULL DEFAULT 'Asia/Kolkata',
  `status` VARCHAR(30) NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_wa_biz_client` (`client_id`),
  INDEX `idx_wa_biz_erp` (`erp_type`),
  INDEX `idx_wa_biz_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_accounts` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_id` INT UNSIGNED NOT NULL,
  `waba_id` VARCHAR(80) NOT NULL,
  `display_name` VARCHAR(160) NOT NULL,
  `api_mode` VARCHAR(20) NOT NULL DEFAULT 'mock',
  `graph_version` VARCHAR(20) NOT NULL DEFAULT 'v21.0',
  `webhook_verify_token_enc` TEXT DEFAULT NULL,
  `status` VARCHAR(30) NOT NULL DEFAULT 'active',
  `last_health_check_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_wa_acc_client` (`client_id`),
  INDEX `idx_wa_acc_biz` (`business_id`),
  INDEX `idx_wa_acc_waba` (`waba_id`),
  FOREIGN KEY (`business_id`) REFERENCES `wa_businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_phone_numbers` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_id` INT UNSIGNED NOT NULL,
  `account_id` INT UNSIGNED NOT NULL,
  `phone_number_id` VARCHAR(80) NOT NULL,
  `display_phone_number` VARCHAR(40) NOT NULL,
  `verified_name` VARCHAR(160) DEFAULT NULL,
  `quality_rating` VARCHAR(30) DEFAULT 'UNKNOWN',
  `is_default` TINYINT(1) NOT NULL DEFAULT 0,
  `status` VARCHAR(30) NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_wa_phone_number_id` (`phone_number_id`),
  INDEX `idx_wa_num_biz` (`business_id`),
  INDEX `idx_wa_num_acc` (`account_id`),
  FOREIGN KEY (`account_id`) REFERENCES `wa_accounts`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`business_id`) REFERENCES `wa_businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_credentials` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_id` INT UNSIGNED NOT NULL,
  `account_id` INT UNSIGNED NOT NULL,
  `app_id` VARCHAR(80) DEFAULT NULL,
  `access_token_enc` TEXT NOT NULL,
  `app_secret_enc` TEXT DEFAULT NULL,
  `token_preview` VARCHAR(40) DEFAULT NULL,
  `token_expires_at` DATETIME DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `rotated_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_wa_cred_acc` (`account_id`),
  INDEX `idx_wa_cred_biz` (`business_id`),
  FOREIGN KEY (`account_id`) REFERENCES `wa_accounts`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_api_keys` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_id` INT UNSIGNED NOT NULL,
  `key_name` VARCHAR(120) NOT NULL,
  `key_prefix` VARCHAR(24) NOT NULL,
  `key_hash` VARCHAR(64) NOT NULL UNIQUE,
  `monthly_limit` INT UNSIGNED NOT NULL DEFAULT 1000,
  `rate_limit_per_min` INT UNSIGNED NOT NULL DEFAULT 60,
  `allowed_ips` VARCHAR(255) DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `last_used_at` DATETIME DEFAULT NULL,
  `expires_at` DATETIME DEFAULT NULL,
  `created_by` VARCHAR(120) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_wa_key_client` (`client_id`),
  INDEX `idx_wa_key_biz` (`business_id`),
  FOREIGN KEY (`business_id`) REFERENCES `wa_businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_contacts` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_id` INT UNSIGNED NOT NULL,
  `phone_e164` VARCHAR(25) NOT NULL,
  `name` VARCHAR(160) DEFAULT NULL,
  `consent_status` VARCHAR(20) NOT NULL DEFAULT 'opted_in',
  `consent_source` VARCHAR(80) DEFAULT 'manual',
  `consent_at` DATETIME DEFAULT NULL,
  `opt_out_at` DATETIME DEFAULT NULL,
  `opt_out_reason` VARCHAR(255) DEFAULT NULL,
  `tags` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_wa_biz_phone` (`business_id`, `phone_e164`),
  INDEX `idx_wa_contact_client` (`client_id`),
  INDEX `idx_wa_contact_consent` (`consent_status`),
  FOREIGN KEY (`business_id`) REFERENCES `wa_businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_templates` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_id` INT UNSIGNED NOT NULL,
  `template_name` VARCHAR(120) NOT NULL,
  `meta_template_name` VARCHAR(120) NOT NULL,
  `category` VARCHAR(30) NOT NULL DEFAULT 'utility',
  `language_code` VARCHAR(15) NOT NULL DEFAULT 'en',
  `header_text` VARCHAR(255) DEFAULT NULL,
  `body_text` TEXT NOT NULL,
  `footer_text` VARCHAR(255) DEFAULT NULL,
  `variables_json` TEXT DEFAULT NULL,
  `approval_status` VARCHAR(30) NOT NULL DEFAULT 'approved',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_wa_biz_tpl` (`business_id`, `template_name`, `language_code`),
  INDEX `idx_wa_tpl_client` (`client_id`),
  INDEX `idx_wa_tpl_status` (`approval_status`),
  FOREIGN KEY (`business_id`) REFERENCES `wa_businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_messages` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_id` INT UNSIGNED NOT NULL,
  `phone_number_id_ref` INT UNSIGNED DEFAULT NULL,
  `contact_id` INT UNSIGNED DEFAULT NULL,
  `template_id` INT UNSIGNED DEFAULT NULL,
  `recipient_phone` VARCHAR(25) NOT NULL,
  `direction` VARCHAR(15) NOT NULL DEFAULT 'outbound',
  `message_type` VARCHAR(20) NOT NULL DEFAULT 'template',
  `category` VARCHAR(30) NOT NULL DEFAULT 'utility',
  `rendered_body` TEXT DEFAULT NULL,
  `variables_json` TEXT DEFAULT NULL,
  `api_mode` VARCHAR(20) NOT NULL DEFAULT 'mock',
  `meta_message_id` VARCHAR(160) DEFAULT NULL,
  `status` VARCHAR(25) NOT NULL DEFAULT 'queued',
  `unit_price` DECIMAL(10,4) NOT NULL DEFAULT 0.0000,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'INR',
  `error_code` VARCHAR(60) DEFAULT NULL,
  `error_message` TEXT DEFAULT NULL,
  `idempotency_key` VARCHAR(120) DEFAULT NULL,
  `source_erp` VARCHAR(80) DEFAULT 'office_ui',
  `scheduled_job_id` INT UNSIGNED DEFAULT NULL,
  `sent_at` DATETIME DEFAULT NULL,
  `delivered_at` DATETIME DEFAULT NULL,
  `read_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_wa_msg_client` (`client_id`),
  INDEX `idx_wa_msg_biz_created` (`business_id`, `created_at`),
  INDEX `idx_wa_msg_meta_id` (`meta_message_id`),
  INDEX `idx_wa_msg_status` (`status`),
  INDEX `idx_wa_msg_idem` (`business_id`, `idempotency_key`),
  FOREIGN KEY (`business_id`) REFERENCES `wa_businesses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_message_queue` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_id` INT UNSIGNED NOT NULL,
  `message_id` INT UNSIGNED NOT NULL,
  `payload_json` TEXT NOT NULL,
  `status` VARCHAR(25) NOT NULL DEFAULT 'pending',
  `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
  `max_attempts` INT UNSIGNED NOT NULL DEFAULT 3,
  `next_run_at` DATETIME NOT NULL,
  `locked_at` DATETIME DEFAULT NULL,
  `last_error` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_wa_q_status_next` (`status`, `next_run_at`),
  INDEX `idx_wa_q_msg` (`message_id`),
  FOREIGN KEY (`message_id`) REFERENCES `wa_messages`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_scheduled_jobs` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED NOT NULL,
  `business_id` INT UNSIGNED NOT NULL,
  `phone_number_id_ref` INT UNSIGNED DEFAULT NULL,
  `template_id` INT UNSIGNED NOT NULL,
  `recipient_phone` VARCHAR(25) NOT NULL,
  `variables_json` TEXT DEFAULT NULL,
  `schedule_type` VARCHAR(20) NOT NULL DEFAULT 'once',
  `run_at` DATETIME NOT NULL,
  `next_run_at` DATETIME DEFAULT NULL,
  `last_run_at` DATETIME DEFAULT NULL,
  `status` VARCHAR(25) NOT NULL DEFAULT 'active',
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_by` VARCHAR(120) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_wa_sched_status_next` (`status`, `next_run_at`),
  INDEX `idx_wa_sched_biz` (`business_id`),
  FOREIGN KEY (`business_id`) REFERENCES `wa_businesses`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`template_id`) REFERENCES `wa_templates`(`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_webhook_events` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED DEFAULT NULL,
  `business_id` INT UNSIGNED DEFAULT NULL,
  `event_type` VARCHAR(60) NOT NULL DEFAULT 'status',
  `meta_message_id` VARCHAR(160) DEFAULT NULL,
  `signature_valid` TINYINT(1) NOT NULL DEFAULT 0,
  `payload_json` TEXT NOT NULL,
  `processing_status` VARCHAR(30) NOT NULL DEFAULT 'processed',
  `error_message` TEXT DEFAULT NULL,
  `received_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_wa_wh_meta_id` (`meta_message_id`),
  INDEX `idx_wa_wh_biz` (`business_id`),
  INDEX `idx_wa_wh_received` (`received_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_invoices` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `invoice_no` VARCHAR(60) NOT NULL UNIQUE,
  `client_id` INT UNSIGNED NOT NULL,
  `subscription_id` INT UNSIGNED DEFAULT NULL,
  `billing_period` VARCHAR(20) NOT NULL,
  `subscription_charge` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `messages_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `usage_charge` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `subtotal` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `tax_rate` DECIMAL(5,2) NOT NULL DEFAULT 18.00,
  `tax_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'INR',
  `payment_status` VARCHAR(25) NOT NULL DEFAULT 'pending',
  `paid_at` DATETIME DEFAULT NULL,
  `payment_ref` VARCHAR(120) DEFAULT NULL,
  `notes` VARCHAR(255) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_wa_inv_client` (`client_id`),
  INDEX `idx_wa_inv_period` (`billing_period`),
  INDEX `idx_wa_inv_status` (`payment_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wa_system_logs` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_id` INT UNSIGNED DEFAULT NULL,
  `business_id` INT UNSIGNED DEFAULT NULL,
  `actor` VARCHAR(120) DEFAULT 'system',
  `level` VARCHAR(20) NOT NULL DEFAULT 'info',
  `action` VARCHAR(120) NOT NULL,
  `endpoint` VARCHAR(180) DEFAULT NULL,
  `http_status` INT DEFAULT NULL,
  `context_json` TEXT DEFAULT NULL,
  `ip_address` VARCHAR(60) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_wa_log_level` (`level`),
  INDEX `idx_wa_log_biz` (`business_id`),
  INDEX `idx_wa_log_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `wa_subscription_plans`
(`plan_name`, `plan_code`, `description`, `price_monthly`, `price_utility`, `price_marketing`, `price_authentication`, `price_service`, `monthly_message_limit`, `rate_limit_per_min`, `max_businesses`, `max_numbers`) VALUES
('Starter Plan', 'starter', 'Configure custom per-message rates in Subscriptions before billing.', 0.00, 0.0000, 0.0000, 0.0000, 0.0000, 2000, 30, 1, 1),
('Growth Plan', 'growth', 'Multi-business plan with custom configurable usage pricing.', 0.00, 0.0000, 0.0000, 0.0000, 0.0000, 10000, 60, 3, 3),
('Enterprise ERP Plan', 'enterprise', 'High-volume multi-ERP plan with custom SLA and limits.', 0.00, 0.0000, 0.0000, 0.0000, 0.0000, 50000, 120, 10, 10);

INSERT IGNORE INTO `wa_schema_migrations` (`migration`) VALUES
('001_create_whatsapp_schema.sql'),
('002_seed_default_plans.sql');

SET FOREIGN_KEY_CHECKS = 1;
