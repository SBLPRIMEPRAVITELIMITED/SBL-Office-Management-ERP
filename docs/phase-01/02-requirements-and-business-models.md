# Phase 01 — Requirements Analysis & Configurable Business Models

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED  
**System:** Centralized AI Lead Management, Digital Marketing, WhatsApp Automation, Sales Calling & Developer Project Management System

---

## 1. Core Architectural Principle

**One Centralized CRM — Zero Disconnected Silos.**  
All 5 current business divisions (and any future divisions added by the CEO) operate on a single unified lead pipeline, single customer identity graph, single conversation store, and configurable workflow rules driven by database records—not hardcoded `if/else` per division.

---

## 2. Configurable Business Division Management

The CEO can **Create, Edit, Reorder, Enable/Disable** Business Divisions, Categories/Models, Services/Products, Budget Tiers, and Division-specific Qualification Questions without code changes.

### Seeded Initial Business Hierarchy

| Code | Division Name | Categories / Models / Services | Key Workflow Behavior |
| :--- | :--- | :--- | :--- |
| `IT_SERVICES` | **IT Services** | Web Development Services, App Development Services, AI Agent Automation Services | Supports full WhatsApp qualification -> 10-min Telecaller SLA -> optional **Developer Discussion & Requirements Collection** -> Proposal -> Sales Finalization. |
| `INNOVATION_HUB` | **Zippy Innovation Hub** | Software Startup Ideas, Founders, Investors, Startup Development Opportunities | Supports founder/investor intake, concept scoping, optional Developer/Architect technical evaluation, and milestone proposal. |
| `DSA_LOAN` | **Zippy DSA Loan Services** | Loan Enquiries, Customer Requirements, Loan Follow-ups | Supports loan eligibility/requirement capture, telecaller follow-ups, document/processing tracking, and sales executive closure (developer step skipped unless custom software/automation requested). |
| `RICE_EXPORTER` | **Zippy Rice Exporter** | Raw Rice, Boiled Rice, Wholesale Enquiries, Export Enquiries | Supports commodity grade, quantity/tonnage, destination/port, budget/pricing quote, telecaller & export executive closure. |
| `SOFTWARE_PRODUCTS` | **Software Products** | Loan Connector, DSA Loan Management Software, Rice Mill Management Software, Construction Management Software | Supports product demo scheduling, licensing/customization scope, optional Developer customization discussion, quotation, and onboarding. |

> **Design Note:** Each `business_division` carries configurable workflow flags (e.g., `requires_developer_option`, `default_sla_minutes = 10`, `budget_tiers_json`, `whatsapp_prompt_translations_json`) so the CEO can add a 6th division (e.g., *Real Estate* or *Solar*) from the admin UI and immediately expose it in WhatsApp menus, web forms, and dashboards.

---

## 3. Employee Role Matrix & Access Control (RBAC)

Every user authenticates via secure Laravel session/token auth with role-based permissions (`spatie/laravel-permission` or native modular policy layer) + audit logging.

| # | Role | Primary Dashboard | Core Capabilities & Boundaries |
| :--- | :--- | :--- | :--- |
| 1 | **CEO / Super Admin** | Executive Command Center | Full visibility across all divisions, employees, campaigns, marketing spend, leads, SLA escalations, developer proposals, confirmed revenue, integrations, audit logs, and RBAC settings. |
| 2 | **Digital Marketing Manager** | Marketing Overview & Attribution | Manage Meta & Google integrations (with CEO approval), campaigns, budgets, employee assignments, spend/CPL/ROAS/conversion analytics across all channels. |
| 3 | **Digital Marketing Employee** | Campaign Execution Dashboard | Manage assigned Facebook/Instagram/Google campaigns, view campaign-level leads, impressions, clicks, spend, website/WhatsApp attribution. Cannot modify system RBAC or finance payouts. |
| 4 | **Sales Manager** | Sales Operations & SLA Monitor | Monitor all telecallers & sales executives, view 10-min SLA compliance, receive **overdue call escalations**, reassign leads, review quotes & pipeline conversion. |
| 5 | **Sales Telecaller** | Telecaller Calling Queue | Work New Leads, 10-min Countdown Queue, Overdue Queue, Callbacks; log call start/end, click-to-call, record call outcome & questionnaire, trigger **Developer Discussion Required = YES**. |
| 6 | **Sales Executive** | Sales Finalization & Proposals | Review developer-submitted requirements/proposals, prepare/send final quotations, manage price negotiation, record customer approval, advance payment status, and project win/loss handover. |
| 7 | **Developer** | Developer Discussion & Requirements | View assigned **Developer Discussion Requests** (with full WhatsApp history, telecaller notes, budget), contact customer, update 10-stage status, fill structured Requirements Form, propose price & upload proposal doc. |
| 8 | **Finance Employee** | Revenue & Payments Ledger | Track confirmed project values, advance payments, pending invoices, marketing ad-spend reconciliation, and revenue reports. Cannot alter technical requirements or marketing webhooks. |

---

## 4. Multilingual, Compliance & Messaging Rules

1. **Languages Supported:** **English (`en`)**, **Telugu (`te`)**, and **Hindi (`hi`)** across WhatsApp guided flows, localized template messages, and stored conversation transcripts (preserving original text + structured selected option values).
2. **Consent & Policy Enforcement (`customer_consents`):**
   - Track explicit opt-in source, timestamp, channel (`whatsapp`, `web_form`, `meta_lead_ad`, `manual`), and `do_not_contact` / `opted_out` flags.
   - Automatic blocking of outbound automated WhatsApp messages or calling queue triggers if `do_not_contact = true` or consent is revoked.
   - Enforce Meta's **24-hour Customer Service Window**: free-form interactive messages inside the active window; **pre-approved WhatsApp Message Templates** strictly required outside the 24-hour window.
3. **Telephony Readiness:**
   - Phase 1–10 uses **Click-to-Call (`tel:` / softphone URI)** + manual call start/end logging + optional call recording metadata upload.
   - No unauthorized auto-dialing. Service interface (`TelephonyProviderInterface`) is isolated so an authorized provider (Exotel, Twilio, Knowlarity, CloudTalk) can be plugged in cleanly later.
