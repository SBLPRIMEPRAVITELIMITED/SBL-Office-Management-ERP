# Phase 02 — Relational MySQL 8.x Database Architecture

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED  
**Database Engine:** MySQL 8.x (`utf8mb4_unicode_ci`, InnoDB)  
**Design Principle:** Single Centralized CRM + Configurable Business Divisions + Immutable Traceability

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    users ||--o| employees : "profile"
    roles ||--o{ role_user : "assigned"
    users ||--o{ role_user : "has"
    roles ||--o{ permission_role : "grants"
    permissions ||--o{ permission_role : "mapped"

    business_divisions ||--o{ business_models : "contains"
    business_models ||--o{ services : "offers"
    business_divisions ||--o{ campaigns : "promotes"
    marketing_accounts ||--o{ campaigns : "owns"

    leads }o--|| business_divisions : "division"
    leads }o--o| business_models : "model"
    leads }o--o| services : "service"
    leads }o--o| lead_sources : "primary_source"
    leads }o--o| campaigns : "campaign"
    leads ||--o{ lead_assignments : "history"
    leads ||--o{ lead_activities : "timeline"
    leads ||--o{ customer_consents : "consent"

    leads ||--o{ whatsapp_conversations : "chats"
    whatsapp_conversations ||--o{ whatsapp_messages : "messages"

    leads ||--o{ calling_tasks : "10min_sla"
    calling_tasks ||--o{ call_logs : "calls"
    leads ||--o{ sales_followups : "followups"

    leads ||--o{ developer_assignments : "dev_handoff"
    developer_assignments ||--o{ developer_discussions : "discussions"
    developer_assignments ||--o| project_requirements : "requirements"
    project_requirements ||--o{ project_proposals : "proposals"

    leads ||--o{ quotations : "quotes"
    leads ||--o| projects : "won_project"
    projects ||--o{ payments : "payments"
```

---

## 2. Core Table Specifications (30 Domain Tables + Laravel Queue/Session Tables)

1. **`users`**: `id`, `name`, `email` (unique), `phone`, `password`, `is_active`, `preferred_theme` (`light`/`dark`), `last_login_at`, timestamps.
2. **`roles`**: `id`, `slug` (unique: `ceo`, `digital_marketing_manager`, `digital_marketing_employee`, `sales_manager`, `sales_telecaller`, `sales_executive`, `developer`, `finance_employee`), `name`, `description`, `dashboard_route`, timestamps.
3. **`permissions`**: `id`, `slug` (unique), `module`, `name`, timestamps.
4. **`role_user`** & **`permission_role`**: Pivot tables for RBAC.
5. **`employees`**: `id`, `user_id` (FK), `employee_code` (unique), `department`, `designation`, `primary_division_id` (nullable FK), `is_available_for_calls`, `is_available_for_dev`, `shift_start`, `shift_end`, `max_active_leads`, timestamps.
6. **`business_divisions`**: `id`, `code` (unique), `name`, `slug` (unique), `description`, `requires_developer_option` (bool), `default_sla_minutes` (int, default 10), `budget_ranges_json`, `i18n_labels_json` (EN/TE/HI), `sort_order`, `is_active`, timestamps.
7. **`business_models`**: `id`, `business_division_id` (FK), `code`, `name`, `slug`, `description`, `i18n_labels_json`, `sort_order`, `is_active`, timestamps.
8. **`services`**: `id`, `business_division_id` (FK), `business_model_id` (nullable FK), `name`, `slug`, `base_price`, `currency`, `description`, `i18n_labels_json`, `is_active`, timestamps.
9. **`marketing_accounts`**: `id`, `platform` (`meta`, `google_ads`, `whatsapp_cloud`), `account_name`, `external_account_id`, `api_integration_id` (FK), `status`, `metadata_json`, timestamps.
10. **`campaigns`**: `id`, `marketing_account_id` (nullable FK), `business_division_id` (nullable FK), `assigned_employee_id` (nullable FK), `platform` (`facebook`, `instagram`, `google_ads`, `website`, `whatsapp`), `external_campaign_id`, `name`, `utm_campaign`, `budget`, `spend`, `impressions`, `clicks`, `leads_count`, `conversions_count`, `status`, `start_date`, `end_date`, `last_synced_at`, timestamps.
11. **`lead_sources`**: `id`, `code` (unique: `whatsapp`, `facebook_lead_ad`, `instagram_lead_ad`, `google_ads`, `website_form`, `manual`), `name`, `channel_type`, `is_active`, timestamps.
12. **`leads`**: `id`, `lead_code` (unique e.g. `ZIP-2026-000001`), `customer_name`, `phone_raw`, `phone_e164` (indexed), `email`, `preferred_language` (`en`, `te`, `hi`), `business_division_id` (FK), `business_model_id` (nullable FK), `service_id` (nullable FK), `lead_source_id` (FK), `campaign_id` (nullable FK), `external_lead_id` (nullable unique per source), `requirements_summary`, `expected_budget_range`, `expected_budget_amount`, `preferred_contact_time`, `qualification_status` (`new`, `bot_in_progress`, `qualified`, `unqualified`), `lead_status` (`new`, `whatsapp_qualified`, `calling_pending`, `calling_overdue`, `interested`, `highly_interested`, `callback_required`, `developer_discussion_requested`, `developer_assigned`, `proposal_sent`, `negotiation`, `project_won`, `project_lost`, `not_interested`, `do_not_contact`), `developer_discussion_required` (bool), `assigned_telecaller_id` (nullable FK), `assigned_sales_exec_id` (nullable FK), `assigned_developer_id` (nullable FK), `consent_status` (`opted_in`, `pending`, `opted_out`, `do_not_contact`), `enquired_at`, `qualified_at`, timestamps, softDeletes.
13. **`lead_assignments`**: `id`, `lead_id` (FK), `assigned_to_user_id` (FK), `assigned_by_user_id` (nullable FK), `role_context` (`telecaller`, `sales_executive`, `developer`), `status` (`active`, `reassigned`, `completed`), `notes`, `assigned_at`, timestamps.
14. **`lead_activities`**: `id`, `lead_id` (FK), `actor_user_id` (nullable FK), `activity_type`, `title`, `description`, `metadata_json`, `occurred_at`, timestamps.
15. **`customer_consents`**: `id`, `lead_id` (FK), `phone_e164` (indexed), `channel`, `consent_type` (`marketing`, `whatsapp`, `calling`), `status` (`granted`, `revoked`, `dnc`), `source_reference`, `recorded_at`, `ip_address`, timestamps.
16. **`whatsapp_conversations`**: `id`, `lead_id` (FK), `wa_phone_number`, `wa_profile_name`, `language` (`en`, `te`, `hi`), `bot_state` (`welcome`, `awaiting_division`, `awaiting_model`, `awaiting_requirements`, `awaiting_budget`, `awaiting_sales_confirm`, `awaiting_contact_time`, `completed`), `state_payload_json`, `last_customer_message_at`, `service_window_expires_at`, `status` (`active`, `completed`, `closed`), timestamps.
17. **`whatsapp_messages`**: `id`, `whatsapp_conversation_id` (FK), `lead_id` (FK), `direction` (`inbound`, `outbound`), `wamid` (unique nullable), `message_type` (`text`, `interactive_list`, `interactive_button`, `template`, `media`), `template_name`, `body_text`, `payload_json`, `delivery_status` (`queued`, `sent`, `delivered`, `read`, `failed`), `error_message`, `sent_at`, timestamps.
18. **`calling_tasks`**: `id`, `lead_id` (FK), `assigned_telecaller_id` (nullable FK), `qualified_at`, `due_at` (indexed), `call_started_at`, `call_completed_at`, `status` (`pending`, `in_progress`, `completed`, `overdue`, `escalated`, `cancelled`), `is_overdue` (bool), `escalated_to_manager_id` (nullable FK), `escalated_at`, `priority`, timestamps.
19. **`call_logs`**: `id`, `calling_task_id` (FK), `lead_id` (FK), `telecaller_id` (FK), `outcome` (`interested`, `highly_interested`, `need_more_info`, `callback_required`, `not_interested`, `no_answer`, `invalid_number`, `do_not_contact`), `is_project_interested` (nullable bool), `is_price_acceptable` (nullable bool), `expected_budget`, `developer_discussion_required` (bool), `additional_requirements`, `notes`, `recording_path`, `started_at`, `ended_at`, `duration_seconds`, timestamps.
20. **`sales_followups`**: `id`, `lead_id` (FK), `user_id` (FK), `followup_type` (`call`, `meeting`, `quote_review`, `payment`), `scheduled_at`, `completed_at`, `status` (`pending`, `completed`, `missed`), `notes`, timestamps.
21. **`developer_assignments`**: `id`, `lead_id` (FK), `developer_id` (nullable FK), `assigned_by_user_id` (nullable FK), `status` (`new_discussion_request`, `assigned`, `contacting_customer`, `requirement_collection`, `requirements_completed`, `proposal_preparation`, `proposal_sent`, `customer_confirmation_pending`, `project_won`, `project_lost`), `priority`, `assigned_at`, `completed_at`, timestamps.
22. **`developer_discussions`**: `id`, `developer_assignment_id` (FK), `lead_id` (FK), `developer_id` (FK), `discussion_channel` (`phone`, `video`, `whatsapp`, `in_person`), `summary`, `technical_notes`, `discussed_at`, timestamps.
23. **`project_requirements`**: `id`, `developer_assignment_id` (FK), `lead_id` (FK), `developer_id` (FK), `customer_name`, `customer_phone`, `business_division_name`, `project_name`, `project_description`, `required_features_json`, `technology_preferences`, `expected_budget`, `delivery_timeline`, `additional_requirements`, `developer_notes`, `proposed_price`, `proposal_document_path`, `submitted_to_sales_at`, timestamps.
24. **`project_proposals`**: `id`, `project_requirement_id` (FK), `lead_id` (FK), `created_by_user_id` (FK), `version`, `title`, `scope_summary`, `proposed_amount`, `currency`, `document_path`, `status` (`draft`, `submitted`, `sent_to_customer`, `approved`, `rejected`), `sent_at`, timestamps.
25. **`quotations`**: `id`, `quotation_number` (unique), `lead_id` (FK), `project_proposal_id` (nullable FK), `sales_executive_id` (FK), `proposed_amount`, `final_amount`, `discount_amount`, `negotiation_status` (`initial`, `negotiating`, `agreed`, `rejected`), `customer_approval_status` (`pending`, `approved`, `rejected`), `final_sales_status` (`project_won`, `project_pending`, `price_negotiation`, `customer_rejected`, `followup_required`), `notes`, `valid_until`, timestamps.
26. **`projects`**: `id`, `project_code` (unique e.g. `PRJ-2026-0001`), `lead_id` (unique FK), `business_division_id` (FK), `quotation_id` (nullable FK), `sales_executive_id` (FK), `developer_id` (nullable FK), `project_name`, `confirmed_amount`, `advance_payment_status` (`unpaid`, `partial`, `paid`), `handover_status` (`pending_handover`, `handed_over`, `in_delivery`, `completed`), `confirmed_at`, `handed_over_at`, `notes`, timestamps.
27. **`payments`**: `id`, `project_id` (FK), `lead_id` (FK), `recorded_by_user_id` (FK), `payment_type` (`advance`, `milestone`, `final`, `refund`), `amount`, `currency`, `payment_method`, `reference_number`, `status` (`pending`, `verified`, `failed`), `paid_at`, `notes`, timestamps.
28. **`notifications`**: `id` (UUID), `type`, `notifiable_type`, `notifiable_id`, `data`, `read_at`, timestamps (standard Laravel notifications).
29. **`api_integrations`**: `id`, `provider` (`meta_marketing`, `meta_lead_ads`, `whatsapp_cloud`, `google_ads`, `telephony`), `display_name`, `credentials_encrypted` (encrypted JSON via Laravel `Crypt`), `webhook_secret_encrypted`, `verify_token_encrypted`, `token_expires_at`, `is_active`, `last_health_check_at`, `last_error`, `created_by_user_id` (FK), timestamps.
30. **`webhook_logs`**: `id`, `provider`, `event_type`, `idempotency_key` (indexed), `signature_valid` (bool), `http_status`, `payload_json`, `processing_status` (`received`, `processed`, `duplicate_ignored`, `failed`), `error_message`, `received_at`, timestamps.
31. **`audit_logs`**: `id`, `user_id` (nullable FK), `action`, `auditable_type`, `auditable_id`, `old_values_json`, `new_values_json`, `ip_address`, `user_agent`, `created_at`.
