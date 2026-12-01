import { getDb } from './client.js';

function adaptSqlForSqlite(sql) {
  return sql
    .replace(/BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT')
    .replace(/BIGINT UNSIGNED/gi, 'INTEGER')
    .replace(/INT UNSIGNED/gi, 'INTEGER')
    .replace(/TINYINT\(1\)/gi, 'INTEGER')
    .replace(/DECIMAL\(\d+,\s*\d+\)/gi, 'REAL')
    .replace(/\bLONGTEXT\b/gi, 'TEXT')
    .replace(/\bDATETIME\b/gi, 'TEXT')
    .replace(/\bDATE\b/gi, 'TEXT')
    .replace(/\bTIME\b/gi, 'TEXT')
    .replace(/\bJSON\b/gi, 'TEXT')
    .replace(/UNIQUE KEY\s+\w+\s*\(/gi, 'UNIQUE (')
    .replace(/,\s*INDEX\s+\w+\s*\([^)]+\)/gi, '')
    .replace(/ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci/gi, '');
}

const TABLES_DDL = [
  `CREATE TABLE IF NOT EXISTS users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    phone VARCHAR(30) NULL,
    password_hash VARCHAR(255) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    preferred_theme VARCHAR(10) NOT NULL DEFAULT 'light',
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS roles (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(255) NULL,
    dashboard_route VARCHAR(120) NOT NULL DEFAULT '/home',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS permissions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(100) NOT NULL UNIQUE,
    module VARCHAR(64) NOT NULL,
    name VARCHAR(120) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS role_user (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    role_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    UNIQUE KEY uniq_role_user (role_id, user_id),
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS permission_role (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    permission_id BIGINT UNSIGNED NOT NULL,
    role_id BIGINT UNSIGNED NOT NULL,
    UNIQUE KEY uniq_perm_role (permission_id, role_id),
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE,
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS business_divisions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(150) NOT NULL UNIQUE,
    description TEXT NULL,
    requires_developer_option TINYINT(1) NOT NULL DEFAULT 1,
    default_sla_minutes INT UNSIGNED NOT NULL DEFAULT 10,
    budget_ranges_json JSON NULL,
    i18n_labels_json JSON NULL,
    sort_order INT UNSIGNED NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS business_models (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    business_division_id BIGINT UNSIGNED NOT NULL,
    code VARCHAR(80) NOT NULL,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(150) NOT NULL,
    description TEXT NULL,
    i18n_labels_json JSON NULL,
    sort_order INT UNSIGNED NOT NULL DEFAULT 0,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_div_model_slug (business_division_id, slug),
    FOREIGN KEY (business_division_id) REFERENCES business_divisions(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS services (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    business_division_id BIGINT UNSIGNED NOT NULL,
    business_model_id BIGINT UNSIGNED NULL,
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(150) NOT NULL,
    base_price DECIMAL(14,2) NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    description TEXT NULL,
    i18n_labels_json JSON NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uniq_div_service_slug (business_division_id, slug),
    FOREIGN KEY (business_division_id) REFERENCES business_divisions(id) ON DELETE CASCADE,
    FOREIGN KEY (business_model_id) REFERENCES business_models(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS employees (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL UNIQUE,
    employee_code VARCHAR(40) NOT NULL UNIQUE,
    department VARCHAR(100) NOT NULL,
    designation VARCHAR(120) NOT NULL,
    primary_division_id BIGINT UNSIGNED NULL,
    is_available_for_calls TINYINT(1) NOT NULL DEFAULT 0,
    is_available_for_dev TINYINT(1) NOT NULL DEFAULT 0,
    shift_start TIME NULL,
    shift_end TIME NULL,
    max_active_leads INT UNSIGNED NOT NULL DEFAULT 25,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (primary_division_id) REFERENCES business_divisions(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS api_integrations (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    provider VARCHAR(60) NOT NULL,
    display_name VARCHAR(150) NOT NULL,
    credentials_encrypted LONGTEXT NULL,
    webhook_secret_encrypted TEXT NULL,
    verify_token_encrypted TEXT NULL,
    token_expires_at DATETIME NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 0,
    last_health_check_at DATETIME NULL,
    last_error TEXT NULL,
    created_by_user_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS marketing_accounts (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    platform VARCHAR(40) NOT NULL,
    account_name VARCHAR(150) NOT NULL,
    external_account_id VARCHAR(120) NULL,
    api_integration_id BIGINT UNSIGNED NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    metadata_json JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (api_integration_id) REFERENCES api_integrations(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS campaigns (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    marketing_account_id BIGINT UNSIGNED NULL,
    business_division_id BIGINT UNSIGNED NULL,
    assigned_employee_id BIGINT UNSIGNED NULL,
    service_track VARCHAR(40) NULL,
    platform VARCHAR(40) NOT NULL,
    external_campaign_id VARCHAR(120) NULL,
    name VARCHAR(200) NOT NULL,
    utm_campaign VARCHAR(150) NULL,
    budget DECIMAL(14,2) NOT NULL DEFAULT 0,
    spend DECIMAL(14,2) NOT NULL DEFAULT 0,
    impressions BIGINT UNSIGNED NOT NULL DEFAULT 0,
    clicks BIGINT UNSIGNED NOT NULL DEFAULT 0,
    leads_count INT UNSIGNED NOT NULL DEFAULT 0,
    conversions_count INT UNSIGNED NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    start_date DATE NULL,
    end_date DATE NULL,
    last_synced_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (marketing_account_id) REFERENCES marketing_accounts(id) ON DELETE SET NULL,
    FOREIGN KEY (business_division_id) REFERENCES business_divisions(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_employee_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS webhook_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    provider VARCHAR(60) NOT NULL,
    event_type VARCHAR(100) NULL,
    idempotency_key VARCHAR(180) NULL,
    signature_valid TINYINT(1) NOT NULL DEFAULT 0,
    http_status INT UNSIGNED NOT NULL DEFAULT 200,
    payload_json JSON NULL,
    processing_status VARCHAR(40) NOT NULL DEFAULT 'received',
    error_message TEXT NULL,
    received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NULL,
    action VARCHAR(120) NOT NULL,
    auditable_type VARCHAR(150) NULL,
    auditable_id BIGINT UNSIGNED NULL,
    old_values_json JSON NULL,
    new_values_json JSON NULL,
    ip_address VARCHAR(45) NULL,
    user_agent TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    category VARCHAR(60) NOT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    action_url VARCHAR(255) NULL,
    meta_json JSON NULL,
    read_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lead_sources (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(60) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    channel_type VARCHAR(60) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS leads (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_code VARCHAR(40) NOT NULL UNIQUE,
    customer_name VARCHAR(160) NOT NULL,
    phone_raw VARCHAR(40) NOT NULL,
    phone_e164 VARCHAR(25) NOT NULL,
    email VARCHAR(160) NULL,
    preferred_language VARCHAR(10) NOT NULL DEFAULT 'en',
    business_division_id BIGINT UNSIGNED NULL,
    business_model_id BIGINT UNSIGNED NULL,
    service_id BIGINT UNSIGNED NULL,
    lead_source_id BIGINT UNSIGNED NOT NULL,
    campaign_id BIGINT UNSIGNED NULL,
    service_track VARCHAR(40) NULL,
    external_lead_id VARCHAR(160) NULL,
    gclid VARCHAR(180) NULL,
    requirements_summary TEXT NULL,
    expected_budget_range VARCHAR(120) NULL,
    expected_budget_amount DECIMAL(14,2) NULL,
    preferred_contact_time VARCHAR(120) NULL,
    qualification_status VARCHAR(40) NOT NULL DEFAULT 'new',
    lead_status VARCHAR(50) NOT NULL DEFAULT 'new',
    developer_discussion_required TINYINT(1) NOT NULL DEFAULT 0,
    assigned_telecaller_id BIGINT UNSIGNED NULL,
    assigned_sales_exec_id BIGINT UNSIGNED NULL,
    assigned_developer_id BIGINT UNSIGNED NULL,
    consent_status VARCHAR(30) NOT NULL DEFAULT 'opted_in',
    enquired_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    qualified_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_leads_phone (phone_e164),
    INDEX idx_leads_status (lead_status),
    FOREIGN KEY (business_division_id) REFERENCES business_divisions(id) ON DELETE SET NULL,
    FOREIGN KEY (business_model_id) REFERENCES business_models(id) ON DELETE SET NULL,
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL,
    FOREIGN KEY (lead_source_id) REFERENCES lead_sources(id),
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_telecaller_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_sales_exec_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_developer_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lead_assignments (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_id BIGINT UNSIGNED NOT NULL,
    assigned_to_user_id BIGINT UNSIGNED NOT NULL,
    assigned_by_user_id BIGINT UNSIGNED NULL,
    role_context VARCHAR(40) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    notes TEXT NULL,
    assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_to_user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS lead_activities (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_id BIGINT UNSIGNED NOT NULL,
    actor_user_id BIGINT UNSIGNED NULL,
    activity_type VARCHAR(60) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    metadata_json JSON NULL,
    occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS customer_consents (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_id BIGINT UNSIGNED NOT NULL,
    phone_e164 VARCHAR(25) NOT NULL,
    channel VARCHAR(40) NOT NULL,
    consent_type VARCHAR(40) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'granted',
    source_reference VARCHAR(200) NULL,
    recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ip_address VARCHAR(45) NULL,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS whatsapp_conversations (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_id BIGINT UNSIGNED NOT NULL,
    wa_phone_number VARCHAR(25) NOT NULL,
    wa_profile_name VARCHAR(160) NULL,
    language VARCHAR(10) NOT NULL DEFAULT 'en',
    bot_state VARCHAR(50) NOT NULL DEFAULT 'welcome',
    state_payload_json JSON NULL,
    last_customer_message_at DATETIME NULL,
    service_window_expires_at DATETIME NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    whatsapp_conversation_id BIGINT UNSIGNED NOT NULL,
    lead_id BIGINT UNSIGNED NOT NULL,
    direction VARCHAR(16) NOT NULL,
    wamid VARCHAR(180) NULL UNIQUE,
    message_type VARCHAR(40) NOT NULL DEFAULT 'text',
    template_name VARCHAR(120) NULL,
    body_text TEXT NULL,
    payload_json JSON NULL,
    delivery_status VARCHAR(30) NOT NULL DEFAULT 'sent',
    error_message TEXT NULL,
    sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (whatsapp_conversation_id) REFERENCES whatsapp_conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS calling_tasks (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_id BIGINT UNSIGNED NOT NULL,
    assigned_telecaller_id BIGINT UNSIGNED NULL,
    qualified_at DATETIME NOT NULL,
    due_at DATETIME NOT NULL,
    call_started_at DATETIME NULL,
    call_completed_at DATETIME NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    is_overdue TINYINT(1) NOT NULL DEFAULT 0,
    escalated_to_manager_id BIGINT UNSIGNED NULL,
    escalated_at DATETIME NULL,
    priority TINYINT UNSIGNED NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_telecaller_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (escalated_to_manager_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS call_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    calling_task_id BIGINT UNSIGNED NOT NULL,
    lead_id BIGINT UNSIGNED NOT NULL,
    telecaller_id BIGINT UNSIGNED NOT NULL,
    outcome VARCHAR(50) NOT NULL,
    is_project_interested TINYINT(1) NULL,
    is_price_acceptable TINYINT(1) NULL,
    expected_budget DECIMAL(14,2) NULL,
    developer_discussion_required TINYINT(1) NOT NULL DEFAULT 0,
    additional_requirements TEXT NULL,
    notes TEXT NULL,
    recording_path VARCHAR(255) NULL,
    started_at DATETIME NULL,
    ended_at DATETIME NULL,
    duration_seconds INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (calling_task_id) REFERENCES calling_tasks(id) ON DELETE CASCADE,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (telecaller_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS sales_followups (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_id BIGINT UNSIGNED NOT NULL,
    user_id BIGINT UNSIGNED NOT NULL,
    followup_type VARCHAR(40) NOT NULL DEFAULT 'call',
    scheduled_at DATETIME NOT NULL,
    completed_at DATETIME NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    notes TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS developer_assignments (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    lead_id BIGINT UNSIGNED NOT NULL,
    developer_id BIGINT UNSIGNED NULL,
    assigned_by_user_id BIGINT UNSIGNED NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'new_discussion_request',
    priority TINYINT UNSIGNED NOT NULL DEFAULT 1,
    assigned_at DATETIME NULL,
    completed_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (developer_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS developer_discussions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    developer_assignment_id BIGINT UNSIGNED NOT NULL,
    lead_id BIGINT UNSIGNED NOT NULL,
    developer_id BIGINT UNSIGNED NOT NULL,
    discussion_channel VARCHAR(40) NOT NULL DEFAULT 'phone',
    summary TEXT NOT NULL,
    technical_notes TEXT NULL,
    discussed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (developer_assignment_id) REFERENCES developer_assignments(id) ON DELETE CASCADE,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (developer_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS project_requirements (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    developer_assignment_id BIGINT UNSIGNED NOT NULL,
    lead_id BIGINT UNSIGNED NOT NULL,
    developer_id BIGINT UNSIGNED NOT NULL,
    customer_name VARCHAR(160) NOT NULL,
    customer_phone VARCHAR(40) NOT NULL,
    business_division_name VARCHAR(150) NOT NULL,
    project_name VARCHAR(200) NOT NULL,
    project_description TEXT NOT NULL,
    required_features_json JSON NULL,
    technology_preferences VARCHAR(255) NULL,
    expected_budget DECIMAL(14,2) NULL,
    delivery_timeline VARCHAR(120) NULL,
    additional_requirements TEXT NULL,
    developer_notes TEXT NULL,
    proposed_price DECIMAL(14,2) NULL,
    proposal_document_path VARCHAR(255) NULL,
    submitted_to_sales_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (developer_assignment_id) REFERENCES developer_assignments(id) ON DELETE CASCADE,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (developer_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS project_proposals (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    project_requirement_id BIGINT UNSIGNED NOT NULL,
    lead_id BIGINT UNSIGNED NOT NULL,
    created_by_user_id BIGINT UNSIGNED NOT NULL,
    version INT UNSIGNED NOT NULL DEFAULT 1,
    title VARCHAR(200) NOT NULL,
    scope_summary TEXT NULL,
    proposed_amount DECIMAL(14,2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    document_path VARCHAR(255) NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'submitted',
    sent_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_requirement_id) REFERENCES project_requirements(id) ON DELETE CASCADE,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS quotations (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    quotation_number VARCHAR(50) NOT NULL UNIQUE,
    lead_id BIGINT UNSIGNED NOT NULL,
    project_proposal_id BIGINT UNSIGNED NULL,
    sales_executive_id BIGINT UNSIGNED NOT NULL,
    proposed_amount DECIMAL(14,2) NOT NULL,
    final_amount DECIMAL(14,2) NOT NULL,
    discount_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
    negotiation_status VARCHAR(40) NOT NULL DEFAULT 'initial',
    customer_approval_status VARCHAR(40) NOT NULL DEFAULT 'pending',
    final_sales_status VARCHAR(40) NOT NULL DEFAULT 'project_pending',
    notes TEXT NULL,
    valid_until DATE NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (project_proposal_id) REFERENCES project_proposals(id) ON DELETE SET NULL,
    FOREIGN KEY (sales_executive_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS projects (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    project_code VARCHAR(40) NOT NULL UNIQUE,
    lead_id BIGINT UNSIGNED NOT NULL UNIQUE,
    business_division_id BIGINT UNSIGNED NOT NULL,
    quotation_id BIGINT UNSIGNED NULL,
    sales_executive_id BIGINT UNSIGNED NOT NULL,
    developer_id BIGINT UNSIGNED NULL,
    service_track VARCHAR(40) NULL,
    project_name VARCHAR(200) NOT NULL,
    requirements_summary TEXT NULL,
    confirmed_amount DECIMAL(14,2) NOT NULL,
    advance_payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid',
    handover_status VARCHAR(40) NOT NULL DEFAULT 'pending_handover',
    confirmed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    handed_over_at DATETIME NULL,
    notes TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (business_division_id) REFERENCES business_divisions(id),
    FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE SET NULL,
    FOREIGN KEY (sales_executive_id) REFERENCES users(id),
    FOREIGN KEY (developer_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS payments (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT UNSIGNED NOT NULL,
    lead_id BIGINT UNSIGNED NOT NULL,
    recorded_by_user_id BIGINT UNSIGNED NOT NULL,
    payment_type VARCHAR(30) NOT NULL DEFAULT 'advance',
    amount DECIMAL(14,2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    payment_method VARCHAR(50) NULL,
    reference_number VARCHAR(100) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'verified',
    paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (recorded_by_user_id) REFERENCES users(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS it_projects (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    project_code VARCHAR(40) NOT NULL UNIQUE,
    linked_project_id BIGINT UNSIGNED NULL,
    service_track VARCHAR(40) NOT NULL,
    business_name VARCHAR(200) NOT NULL,
    client_name VARCHAR(150) NOT NULL,
    client_phone VARCHAR(40) NULL,
    client_email VARCHAR(190) NULL,
    project_title VARCHAR(220) NOT NULL,
    total_requirements TEXT NOT NULL,
    tech_stack VARCHAR(255) NULL,
    delivery_timeline VARCHAR(120) NULL,
    repository_url VARCHAR(500) NULL,
    live_url VARCHAR(500) NULL,
    assigned_developer_id BIGINT UNSIGNED NULL,
    delivery_status VARCHAR(40) NOT NULL DEFAULT 'confirmed_pending_start',
    confirmed_amount DECIMAL(14,2) NULL,
    confirmed_by_user_id BIGINT UNSIGNED NULL,
    confirmed_at DATETIME NULL,
    started_at DATETIME NULL,
    submitted_at DATETIME NULL,
    submission_notes TEXT NULL,
    maintenance_plan VARCHAR(40) NOT NULL DEFAULT 'none',
    maintenance_status VARCHAR(40) NOT NULL DEFAULT 'inactive',
    maintenance_amount DECIMAL(14,2) NULL,
    maintenance_start_date DATE NULL,
    maintenance_renewal_date DATE NULL,
    maintenance_notes TEXT NULL,
    created_by_user_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (linked_project_id) REFERENCES projects(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_developer_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (confirmed_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by_user_id) REFERENCES users(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS it_project_deliverables (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    it_project_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(200) NOT NULL,
    deliverable_type VARCHAR(40) NOT NULL DEFAULT 'deployment',
    artifact_url VARCHAR(500) NULL,
    notes TEXT NULL,
    submitted_by_user_id BIGINT UNSIGNED NOT NULL,
    submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (it_project_id) REFERENCES it_projects(id) ON DELETE CASCADE,
    FOREIGN KEY (submitted_by_user_id) REFERENCES users(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS it_maintenance_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    it_project_id BIGINT UNSIGNED NOT NULL,
    developer_id BIGINT UNSIGNED NULL,
    ticket_type VARCHAR(40) NOT NULL DEFAULT 'general_maintenance',
    priority VARCHAR(20) NOT NULL DEFAULT 'medium',
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    resolution_notes TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'open',
    logged_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME NULL,
    FOREIGN KEY (it_project_id) REFERENCES it_projects(id) ON DELETE CASCADE,
    FOREIGN KEY (developer_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS it_project_milestones (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    it_project_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(220) NOT NULL,
    phase VARCHAR(60) NOT NULL DEFAULT 'development',
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    due_date DATE NULL,
    completed_at DATETIME NULL,
    sort_order INT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (it_project_id) REFERENCES it_projects(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS it_project_environments (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    it_project_id BIGINT UNSIGNED NOT NULL,
    env_type VARCHAR(50) NOT NULL,
    label VARCHAR(160) NOT NULL,
    endpoint_url VARCHAR(500) NULL,
    access_identifier VARCHAR(200) NULL,
    provider_name VARCHAR(150) NULL,
    renewal_date DATE NULL,
    notes TEXT NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (it_project_id) REFERENCES it_projects(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS office_expenses (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    expense_group VARCHAR(40) NOT NULL,
    category_label VARCHAR(120) NOT NULL,
    department_role VARCHAR(80) NULL,
    recipient_user_id BIGINT UNSIGNED NULL,
    recipient_name VARCHAR(160) NULL,
    expense_month VARCHAR(20) NULL,
    amount DECIMAL(14,2) NOT NULL,
    expense_date DATE NOT NULL,
    payment_method VARCHAR(50) NULL,
    reference_number VARCHAR(100) NULL,
    notes TEXT NULL,
    recorded_by_user_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (recorded_by_user_id) REFERENCES users(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS startup_products (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    product_code VARCHAR(40) NOT NULL UNIQUE,
    product_name VARCHAR(200) NOT NULL,
    tagline VARCHAR(240) NULL,
    product_type VARCHAR(40) NOT NULL DEFAULT 'web_saas',
    stage VARCHAR(40) NOT NULL DEFAULT 'idea',
    target_audience VARCHAR(200) NULL,
    problem_statement TEXT NULL,
    core_features TEXT NULL,
    tech_stack VARCHAR(255) NULL,
    pricing_model VARCHAR(40) NOT NULL DEFAULT 'subscription',
    selling_price DECIMAL(14,2) NULL,
    monthly_price DECIMAL(14,2) NULL,
    demo_url VARCHAR(500) NULL,
    landing_page_url VARCHAR(500) NULL,
    repository_url VARCHAR(500) NULL,
    play_store_url VARCHAR(500) NULL,
    lead_developer_id BIGINT UNSIGNED NULL,
    marketing_owner_id BIGINT UNSIGNED NULL,
    sales_owner_id BIGINT UNSIGNED NULL,
    launched_at DATETIME NULL,
    created_by_user_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_developer_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (marketing_owner_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (sales_owner_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS startup_product_sales (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    sale_code VARCHAR(40) NOT NULL UNIQUE,
    startup_product_id BIGINT UNSIGNED NOT NULL,
    linked_lead_id BIGINT UNSIGNED NULL,
    campaign_id BIGINT UNSIGNED NULL,
    buyer_name VARCHAR(160) NOT NULL,
    buyer_business VARCHAR(200) NULL,
    buyer_phone VARCHAR(40) NOT NULL,
    buyer_email VARCHAR(190) NULL,
    plan_type VARCHAR(50) NOT NULL DEFAULT 'subscription',
    seats_or_units INT UNSIGNED NOT NULL DEFAULT 1,
    sale_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
    payment_status VARCHAR(30) NOT NULL DEFAULT 'paid',
    payment_method VARCHAR(50) NULL,
    reference_number VARCHAR(100) NULL,
    sold_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sold_by_user_id BIGINT UNSIGNED NULL,
    notes TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (startup_product_id) REFERENCES startup_products(id) ON DELETE CASCADE,
    FOREIGN KEY (linked_lead_id) REFERENCES leads(id) ON DELETE SET NULL,
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE SET NULL,
    FOREIGN KEY (sold_by_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS startup_product_activities (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    startup_product_id BIGINT UNSIGNED NOT NULL,
    actor_user_id BIGINT UNSIGNED NULL,
    activity_type VARCHAR(50) NOT NULL DEFAULT 'update',
    title VARCHAR(200) NOT NULL,
    notes TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (startup_product_id) REFERENCES startup_products(id) ON DELETE CASCADE,
    FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS startup_product_client_tickets (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    ticket_code VARCHAR(40) NOT NULL UNIQUE,
    sale_id BIGINT UNSIGNED NOT NULL,
    startup_product_id BIGINT UNSIGNED NOT NULL,
    issue_type VARCHAR(40) NOT NULL DEFAULT 'site_issue',
    priority VARCHAR(20) NOT NULL DEFAULT 'medium',
    title VARCHAR(220) NOT NULL,
    description TEXT NULL,
    site_url VARCHAR(500) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'open',
    assigned_developer_id BIGINT UNSIGNED NULL,
    resolution_notes TEXT NULL,
    reported_by_user_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME NULL,
    FOREIGN KEY (sale_id) REFERENCES startup_product_sales(id) ON DELETE CASCADE,
    FOREIGN KEY (startup_product_id) REFERENCES startup_products(id) ON DELETE CASCADE,
    FOREIGN KEY (assigned_developer_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (reported_by_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS dsa_loan_cases (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    case_code VARCHAR(40) NOT NULL UNIQUE,
    linked_lead_id BIGINT UNSIGNED NULL,
    confirmed_by_sales TINYINT(1) NOT NULL DEFAULT 0,
    confirmed_by_user_id BIGINT UNSIGNED NULL,
    confirmed_at DATETIME NULL,
    customer_name VARCHAR(160) NOT NULL,
    customer_phone VARCHAR(40) NOT NULL,
    customer_email VARCHAR(190) NULL,
    city_location VARCHAR(120) NULL,
    employment_type VARCHAR(40) NULL,
    business_or_employer_name VARCHAR(200) NULL,
    loan_type VARCHAR(50) NOT NULL DEFAULT 'personal_loan',
    requested_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
    monthly_income DECIMAL(14,2) NULL,
    cibil_score INT UNSIGNED NULL,
    requirements_notes TEXT NULL,
    required_docs_summary TEXT NULL,
    pan_number VARCHAR(20) NULL,
    aadhaar_last4 VARCHAR(12) NULL,
    date_of_birth DATE NULL,
    residential_address TEXT NULL,
    co_applicant_name VARCHAR(160) NULL,
    co_applicant_phone VARCHAR(40) NULL,
    collateral_details TEXT NULL,
    bank_nbfc_partner VARCHAR(150) NULL,
    bank_application_ref VARCHAR(120) NULL,
    interest_rate DECIMAL(5,2) NULL,
    tenure_months INT UNSIGNED NULL,
    sanctioned_amount DECIMAL(14,2) NULL,
    sanction_letter_ref VARCHAR(120) NULL,
    sanctioned_at DATETIME NULL,
    disbursed_amount DECIMAL(14,2) NULL,
    lan_account_no VARCHAR(120) NULL,
    disbursed_at DATETIME NULL,
    dsa_commission_pct DECIMAL(5,2) NULL,
    dsa_commission_amount DECIMAL(14,2) NULL,
    tds_deduction_amount DECIMAL(14,2) NULL,
    net_commission_amount DECIMAL(14,2) NULL,
    commission_status VARCHAR(30) NOT NULL DEFAULT 'pending',
    commission_payment_method VARCHAR(50) NULL,
    commission_utr VARCHAR(120) NULL,
    commission_received_at DATETIME NULL,
    case_status VARCHAR(40) NOT NULL DEFAULT 'confirmed_client',
    assigned_handler_id BIGINT UNSIGNED NULL,
    source_channel VARCHAR(60) NULL,
    internal_notes TEXT NULL,
    logged_in_at DATETIME NULL,
    created_by_user_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (linked_lead_id) REFERENCES leads(id) ON DELETE SET NULL,
    FOREIGN KEY (confirmed_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_handler_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS dsa_loan_documents (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    dsa_loan_case_id BIGINT UNSIGNED NOT NULL,
    doc_type VARCHAR(50) NOT NULL DEFAULT 'other',
    doc_label VARCHAR(160) NOT NULL,
    doc_status VARCHAR(30) NOT NULL DEFAULT 'pending',
    file_url VARCHAR(500) NULL,
    notes TEXT NULL,
    updated_by_user_id BIGINT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dsa_loan_case_id) REFERENCES dsa_loan_cases(id) ON DELETE CASCADE,
    FOREIGN KEY (updated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS dsa_loan_activities (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    dsa_loan_case_id BIGINT UNSIGNED NOT NULL,
    actor_user_id BIGINT UNSIGNED NULL,
    activity_type VARCHAR(50) NOT NULL DEFAULT 'update',
    title VARCHAR(200) NOT NULL,
    notes TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (dsa_loan_case_id) REFERENCES dsa_loan_cases(id) ON DELETE CASCADE,
    FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
];

async function ensureColumn(db, tableName, columnName, mysqlColDef, sqliteColDef = mysqlColDef) {
  if (db.dialect === 'sqlite') {
    const cols = await db.query(`PRAGMA table_info(${tableName})`);
    if (!cols.some((c) => c.name === columnName)) {
      await db.execRaw(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${sqliteColDef}`);
    }
    return;
  }

  const row = await db.queryOne(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tableName, columnName]
  );
  if (!row) {
    await db.execRaw(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${mysqlColDef}`);
  }
}

async function ensureIndex(db, tableName, indexName, columnsSql) {
  if (db.dialect === 'sqlite') {
    const indexes = await db.query(`PRAGMA index_list(${tableName})`);
    if (!indexes.some((idx) => idx.name === indexName)) {
      await db.execRaw(`CREATE INDEX ${indexName} ON ${tableName} (${columnsSql})`);
    }
    return;
  }

  const row = await db.queryOne(
    `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
    [tableName, indexName]
  );
  if (!row) {
    await db.execRaw(`CREATE INDEX ${indexName} ON ${tableName} (${columnsSql})`);
  }
}

export async function runSchemaMigrations() {
  const db = await getDb();
  for (const ddl of TABLES_DDL) {
    const sql = db.dialect === 'sqlite' ? adaptSqlForSqlite(ddl) : ddl;
    await db.execRaw(sql);
  }

  // Idempotent additive columns for existing MySQL / SQLite deployments
  await ensureColumn(db, 'projects', 'service_track', 'VARCHAR(40) NULL');
  await ensureColumn(db, 'projects', 'requirements_summary', 'TEXT NULL');

  await ensureColumn(db, 'it_projects', 'delivery_timeline', 'VARCHAR(120) NULL');
  await ensureColumn(db, 'it_projects', 'confirmed_amount', 'DECIMAL(14,2) NULL', 'REAL NULL');
  await ensureColumn(db, 'it_projects', 'confirmed_by_user_id', 'BIGINT UNSIGNED NULL', 'INTEGER NULL');
  await ensureColumn(db, 'it_projects', 'confirmed_at', 'DATETIME NULL', 'TEXT NULL');
  await ensureColumn(db, 'it_projects', 'started_at', 'DATETIME NULL', 'TEXT NULL');
  await ensureColumn(db, 'it_projects', 'maintenance_amount', 'DECIMAL(14,2) NULL', 'REAL NULL');
  await ensureColumn(db, 'it_projects', 'project_scope', "VARCHAR(30) NOT NULL DEFAULT 'client'", "TEXT NOT NULL DEFAULT 'client'");
  await ensureColumn(db, 'it_projects', 'startup_product_id', 'BIGINT UNSIGNED NULL', 'INTEGER NULL');
  await ensureColumn(db, 'it_projects', 'internal_expense_amount', 'DECIMAL(14,2) NULL', 'REAL NULL');
  await ensureColumn(db, 'it_projects', 'internal_expense_notes', 'TEXT NULL');
  await ensureColumn(db, 'it_projects', 'manager_expense_status', 'VARCHAR(30) NULL', 'TEXT NULL');
  await ensureColumn(db, 'it_projects', 'manager_checked_at', 'DATETIME NULL', 'TEXT NULL');
  await ensureColumn(db, 'it_projects', 'manager_checked_by_user_id', 'BIGINT UNSIGNED NULL', 'INTEGER NULL');
  await ensureColumn(db, 'it_projects', 'ceo_review_status', 'VARCHAR(30) NULL', 'TEXT NULL');
  await ensureColumn(db, 'it_projects', 'ceo_reviewed_at', 'DATETIME NULL', 'TEXT NULL');
  await ensureColumn(db, 'it_projects', 'ceo_reviewed_by_user_id', 'BIGINT UNSIGNED NULL', 'INTEGER NULL');
  await ensureColumn(db, 'it_projects', 'ceo_review_notes', 'TEXT NULL');

  await ensureColumn(db, 'campaigns', 'service_track', 'VARCHAR(40) NULL', 'TEXT NULL');
  await ensureColumn(db, 'campaigns', 'startup_product_id', 'BIGINT UNSIGNED NULL', 'INTEGER NULL');
  await ensureColumn(db, 'leads', 'service_track', 'VARCHAR(40) NULL', 'TEXT NULL');
  await ensureColumn(db, 'leads', 'startup_product_id', 'BIGINT UNSIGNED NULL', 'INTEGER NULL');

  await ensureColumn(db, 'startup_products', 'linked_it_project_id', 'BIGINT UNSIGNED NULL', 'INTEGER NULL');
  await ensureColumn(db, 'startup_products', 'maintenance_check_enabled', 'TINYINT(1) NOT NULL DEFAULT 0', 'INTEGER NOT NULL DEFAULT 0');

  await ensureColumn(db, 'startup_product_sales', 'customer_site_url', 'VARCHAR(500) NULL', 'TEXT NULL');
  await ensureColumn(db, 'startup_product_sales', 'maintenance_status', "VARCHAR(30) NOT NULL DEFAULT 'active'", "TEXT NOT NULL DEFAULT 'active'");
  await ensureColumn(db, 'startup_product_sales', 'maintenance_renewal_date', 'DATE NULL', 'TEXT NULL');

  // Upgrade legacy dsa_loan_cases tables created prior to sales confirmation & payout sync
  await ensureColumn(db, 'dsa_loan_cases', 'confirmed_by_sales', 'TINYINT(1) NOT NULL DEFAULT 0', 'INTEGER NOT NULL DEFAULT 0');
  await ensureColumn(db, 'dsa_loan_cases', 'confirmed_by_user_id', 'BIGINT UNSIGNED NULL', 'INTEGER NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'confirmed_at', 'DATETIME NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'required_docs_summary', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'pan_number', 'VARCHAR(20) NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'aadhaar_last4', 'VARCHAR(12) NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'date_of_birth', 'DATE NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'residential_address', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'co_applicant_name', 'VARCHAR(160) NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'co_applicant_phone', 'VARCHAR(40) NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'collateral_details', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'bank_application_ref', 'VARCHAR(120) NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'sanction_letter_ref', 'VARCHAR(120) NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'lan_account_no', 'VARCHAR(120) NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'tds_deduction_amount', 'DECIMAL(14,2) NULL', 'REAL NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'net_commission_amount', 'DECIMAL(14,2) NULL', 'REAL NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'commission_payment_method', 'VARCHAR(50) NULL', 'TEXT NULL');
  await ensureColumn(db, 'dsa_loan_cases', 'commission_utr', 'VARCHAR(120) NULL', 'TEXT NULL');

  // Performance indexes for snappy dashboards & zero full-table scans
  const indexes = [
    ['leads', 'idx_leads_enquired_at', 'enquired_at'],
    ['leads', 'idx_leads_updated_at', 'updated_at'],
    ['leads', 'idx_leads_track_div', 'service_track, business_division_id'],
    ['leads', 'idx_leads_startup_prod', 'startup_product_id'],
    ['leads', 'idx_leads_campaign', 'campaign_id'],
    ['calling_tasks', 'idx_calling_tasks_status_due', 'status, due_at'],
    ['calling_tasks', 'idx_calling_tasks_lead', 'lead_id'],
    ['campaigns', 'idx_campaigns_track_prod', 'service_track, startup_product_id'],
    ['projects', 'idx_projects_lead_track', 'lead_id, service_track'],
    ['projects', 'idx_projects_confirmed', 'confirmed_at'],
    ['payments', 'idx_payments_proj_status', 'project_id, status'],
    ['it_projects', 'idx_it_proj_scope_track', 'project_scope, service_track, delivery_status'],
    ['it_projects', 'idx_it_proj_linked', 'linked_project_id'],
    ['it_projects', 'idx_it_proj_startup', 'startup_product_id'],
    ['it_projects', 'idx_it_proj_maint', 'maintenance_status, maintenance_renewal_date'],
    ['it_project_deliverables', 'idx_it_deliv_proj', 'it_project_id, submitted_at'],
    ['it_maintenance_logs', 'idx_it_maint_proj_status', 'it_project_id, status'],
    ['notifications', 'idx_notif_user_read', 'user_id, read_at, id'],
    ['role_user', 'idx_role_user_uid', 'user_id, role_id'],
    ['startup_products', 'idx_sp_stage_type', 'stage, product_type'],
    ['startup_product_sales', 'idx_sp_sales_prod_paid', 'startup_product_id, payment_status'],
    ['startup_product_sales', 'idx_sp_sales_lead', 'linked_lead_id'],
    ['startup_product_client_tickets', 'idx_sp_tickets_sale_status', 'sale_id, status'],
    ['office_expenses', 'idx_office_exp_group_date', 'expense_group, expense_date'],
    ['audit_logs', 'idx_audit_logs_created', 'created_at'],
    ['dsa_loan_cases', 'idx_dsa_cases_status_conf', 'confirmed_by_sales, case_status, commission_status'],
    ['dsa_loan_cases', 'idx_dsa_cases_lead', 'linked_lead_id'],
    ['dsa_loan_cases', 'idx_dsa_cases_type', 'loan_type'],
    ['dsa_loan_documents', 'idx_dsa_docs_case', 'dsa_loan_case_id, doc_status'],
    ['dsa_loan_activities', 'idx_dsa_act_case', 'dsa_loan_case_id, created_at'],
  ];

  for (const [tableName, indexName, colsSql] of indexes) {
    await ensureIndex(db, tableName, indexName, colsSql);
  }
}
