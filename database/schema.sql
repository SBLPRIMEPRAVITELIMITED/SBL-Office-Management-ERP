-- SBL Office Management ERP — MySQL 8.x Schema
-- Import directly in Hostinger hPanel -> phpMyAdmin

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS `roles` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `slug` VARCHAR(60) NOT NULL UNIQUE,
  `dashboard_route` VARCHAR(120) DEFAULT '/index.php',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(160) NOT NULL UNIQUE,
  `phone` VARCHAR(30) DEFAULT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `user_roles` (
  `user_id` INT UNSIGNED NOT NULL,
  `role_id` INT UNSIGNED NOT NULL,
  PRIMARY KEY (`user_id`, `role_id`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `campaigns` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(180) NOT NULL,
  `campaign_scope` VARCHAR(30) NOT NULL DEFAULT 'own_product',
  `client_name` VARCHAR(160) DEFAULT NULL,
  `client_phone` VARCHAR(30) DEFAULT NULL,
  `client_email` VARCHAR(160) DEFAULT NULL,
  `client_gstin` VARCHAR(25) DEFAULT NULL,
  `channel` VARCHAR(80) NOT NULL DEFAULT 'Meta Ads (FB + IG)',
  `objective` VARCHAR(80) DEFAULT 'Leads / Instant Form',
  `target_locations` VARCHAR(255) DEFAULT NULL,
  `target_age` VARCHAR(40) DEFAULT '18-65+',
  `target_gender` VARCHAR(20) DEFAULT 'All',
  `interests_keywords` TEXT DEFAULT NULL,
  `ad_headline` VARCHAR(200) DEFAULT NULL,
  `ad_primary_text` TEXT DEFAULT NULL,
  `cta` VARCHAR(60) DEFAULT 'Send WhatsApp Message',
  `destination_url` VARCHAR(500) DEFAULT NULL,
  `creative_url` VARCHAR(500) DEFAULT NULL,
  `start_date` DATE DEFAULT NULL,
  `end_date` DATE DEFAULT NULL,
  `budget` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `agency_fee` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `gst_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `total_with_gst` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `advance_paid` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `balance_due` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `payment_status` VARCHAR(30) NOT NULL DEFAULT 'pending',
  `status` VARCHAR(40) NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `leads` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(160) NOT NULL,
  `phone` VARCHAR(30) NOT NULL,
  `email` VARCHAR(160) DEFAULT NULL,
  `service_type` VARCHAR(80) DEFAULT 'Website Development',
  `lead_scope` VARCHAR(30) NOT NULL DEFAULT 'own_product',
  `project_track` VARCHAR(40) DEFAULT 'web',
  `source` VARCHAR(80) NOT NULL DEFAULT 'manual',
  `budget` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `deal_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `advance_paid` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `balance_due` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `assigned_project_id` INT UNSIGNED DEFAULT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'new',
  `call_outcome` VARCHAR(80) DEFAULT NULL,
  `follow_up_at` DATETIME DEFAULT NULL,
  `sla_due_at` DATETIME DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_leads_phone` (`phone`),
  INDEX `idx_leads_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `calling_tasks` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `lead_id` INT UNSIGNED NOT NULL,
  `due_at` DATETIME NOT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'pending',
  `escalated_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_calling_status_due` (`status`, `due_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `projects` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `lead_id` INT UNSIGNED DEFAULT NULL,
  `title` VARCHAR(180) NOT NULL,
  `client_name` VARCHAR(160) DEFAULT NULL,
  `client_phone` VARCHAR(30) DEFAULT NULL,
  `track` VARCHAR(60) NOT NULL DEFAULT 'web',
  `deal_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `collected_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `payment_method` VARCHAR(40) DEFAULT NULL,
  `payment_note` VARCHAR(255) DEFAULT NULL,
  `requirements` TEXT DEFAULT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'ready_to_start',
  `submitted_at` DATETIME DEFAULT NULL,
  `paid_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_projects_track` (`track`),
  INDEX `idx_projects_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `existing_clients` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `client_name` VARCHAR(160) NOT NULL,
  `service_type` VARCHAR(80) DEFAULT NULL,
  `amc_end_date` DATE DEFAULT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `startup_products` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(160) NOT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'idea',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `startup_product_customers` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `product_id` INT UNSIGNED DEFAULT NULL,
  `customer_name` VARCHAR(160) NOT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `payments` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `project_id` INT UNSIGNED DEFAULT NULL,
  `client_name` VARCHAR(160) DEFAULT NULL,
  `project_title` VARCHAR(180) DEFAULT NULL,
  `amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `method` VARCHAR(40) NOT NULL DEFAULT 'upi',
  `note` VARCHAR(255) DEFAULT NULL,
  `status` VARCHAR(40) NOT NULL DEFAULT 'pending',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `accounting_entries` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `description` VARCHAR(220) NOT NULL,
  `type` VARCHAR(30) NOT NULL DEFAULT 'expense',
  `amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `api_integrations` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `provider` VARCHAR(60) NOT NULL,
  `display_name` VARCHAR(180) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `token_expires_at` DATETIME DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED DEFAULT NULL,
  `action` VARCHAR(120) NOT NULL,
  `entity_type` VARCHAR(80) DEFAULT NULL,
  `entity_id` INT UNSIGNED DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Default Department & Granular RBAC Roles
INSERT IGNORE INTO `roles` (`name`, `slug`, `dashboard_route`) VALUES
('CEO / Founder', 'ceo', '/dashboard.php'),
('Manager / Operations', 'manager', '/manager_portal.php'),
('Digital Marketing', 'digital_marketing', '/marketing_portal.php'),
('Leads Telecaller', 'telecaller', '/telecaller_portal.php'),
('Sales Team', 'sales', '/sales_portal.php'),
('WhatsApp API Manager', 'whatsapp', '/whatsapp_portal.php'),
('IT Lead (All Departments)', 'developer', '/developer_portal.php'),
('Website Developer', 'dev_web', '/developer_portal.php?track=web'),
('App Developer', 'dev_app', '/developer_portal.php?track=app'),
('Software Developer', 'dev_erp', '/developer_portal.php?track=erp'),
('AI Agent Developer', 'dev_ai_agent', '/developer_portal.php?track=ai_agent'),
('Digital Marketing Executive', 'dev_marketing', '/developer_portal.php?track=marketing'),
('AMC Head (All Services)', 'amc', '/amc_portal.php'),
('Website AMC Support', 'amc_web', '/amc_portal.php?track=web'),
('App AMC Support', 'amc_app', '/amc_portal.php?track=app'),
('Software AMC Support', 'amc_erp', '/amc_portal.php?track=erp'),
('AI Agent AMC Support', 'amc_ai_agent', '/amc_portal.php?track=ai_agent'),
('Marketing Retainer AMC', 'amc_marketing', '/amc_portal.php?track=marketing'),
('Accountant', 'accountant', '/accountant_portal.php'),
('Job Recruiter', 'recruiter', '/recruiter_portal.php');

SET FOREIGN_KEY_CHECKS = 1;
