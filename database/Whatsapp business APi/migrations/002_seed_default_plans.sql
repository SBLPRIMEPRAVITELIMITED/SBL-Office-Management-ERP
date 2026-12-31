-- SBL Prime Enterprises — Separate WhatsApp Business API Portal Database
-- Migration 002: Default configurable subscription plans (no hardcoded Meta prices)

INSERT IGNORE INTO `wa_subscription_plans`
(`plan_name`, `plan_code`, `description`, `price_monthly`, `price_utility`, `price_marketing`, `price_authentication`, `price_service`, `monthly_message_limit`, `rate_limit_per_min`, `max_businesses`, `max_numbers`) VALUES
('Starter Plan', 'starter', 'Configure custom per-message rates in Subscriptions before billing.', 0.00, 0.0000, 0.0000, 0.0000, 0.0000, 2000, 30, 1, 1),
('Growth Plan', 'growth', 'Multi-business plan with custom configurable usage pricing.', 0.00, 0.0000, 0.0000, 0.0000, 0.0000, 10000, 60, 3, 3),
('Enterprise ERP Plan', 'enterprise', 'High-volume multi-ERP plan with custom SLA and limits.', 0.00, 0.0000, 0.0000, 0.0000, 0.0000, 50000, 120, 10, 10);
