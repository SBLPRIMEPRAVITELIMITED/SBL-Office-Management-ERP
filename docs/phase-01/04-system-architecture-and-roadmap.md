# Phase 01 — System Architecture & 12-Phase Roadmap

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED  
**Stack:** PHP 8.3+ / Laravel (Modular MVC) · MySQL 8.x · HTML5 / CSS3 / JS / Bootstrap 5 · REST APIs · Laravel Queues & Scheduler

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    subgraph External["External Channels & Official APIs"]
        META["Meta Marketing API<br/>& Lead Ads Webhooks"]
        WA["WhatsApp Business<br/>Cloud API"]
        GADS["Google Ads API<br/>& Conversion API"]
        WEB["Company Websites<br/>& Landing Forms"]
    end

    subgraph App["Laravel Modular MVC Application (PHP 8.3+ / Hostinger Compatible)"]
        direction TB
        GW["Ingress & Webhook Layer<br/>(Signature Verification, Rate Limit, Idempotency)"]
        API["Internal REST API & Auth Layer<br/>(Sanctum / Session RBAC, Policies)"]
        DOM["Core Domain Modules<br/>(Divisions, Leads, WhatsApp Bot, SLA, Dev, Sales, CEO)"]
        INT["Integration Adapters<br/>(MetaClient, WhatsAppClient, GoogleAdsClient)"]
        JOBS["Laravel Queue Workers & Scheduler<br/>(10-min SLA Monitor, Webhook Dispatch, Sync, Token Expiry)"]
    end

    subgraph Data["Persistence & Storage"]
        MYSQL[("MySQL 8.x<br/>30+ Normalized Tables")]
        FILES["Private Storage<br/>(Proposals, Recordings, Exports)"]
        LOG["Encrypted Tokens & Audit Logs"]
    end

    META <--> GW
    WA <--> GW
    GADS <--> INT
    WEB --> GW

    GW --> JOBS
    GW --> DOM
    API --> DOM
    DOM <--> INT
    DOM <--> MYSQL
    JOBS <--> MYSQL
    DOM <--> FILES
    INT <--> LOG
```

---

## 2. Modular Laravel Directory Architecture

To keep the codebase clean, scalable, and strictly maintainable under Laravel MVC:

```text
app/
├── Http/
│   ├── Controllers/
│   │   ├── Auth/                 # Login, password reset, profile
│   │   ├── Ceo/                  # CEO Command Center, Division Config, RBAC, Audit
│   │   ├── Marketing/            # Campaigns, Integrations, Attribution Reports
│   │   ├── Telecaller/           # Calling Queue, 10-Min SLA, Call Outcome Form
│   │   ├── Sales/                # Sales Executive Finalization, Quotations, Projects
│   │   ├── Developer/            # Discussion Requests, Requirements, Proposals
│   │   ├── Finance/              # Payments, Advances, Ad-Spend Reconciliation
│   │   └── Api/V1/               # Webhooks (Meta, WhatsApp), Public Forms, Internal APIs
│   ├── Middleware/               # RoleMiddleware, VerifyMetaWebhookSignature, ApiKeyAuth
│   └── Requests/                 # FormRequest validation classes per action
├── Modules/                      # Clean Domain Services (Fat Service / Thin Controller)
│   ├── BusinessDivisions/        # Configurable divisions, models, services, budget tiers
│   ├── Leads/                    # Capture, E.164 normalization, deduplication, timeline
│   ├── WhatsApp/                 # State machine (EN/TE/HI), interactive lists, template sender
│   ├── CallingSla/               # Auto-assignment, 10-min countdown, overdue escalation
│   ├── DeveloperWorkflow/        # 10-stage status flow, requirements & proposal service
│   ├── SalesFinalization/        # Quotes, negotiation, Project Won creation, CEO alerts
│   ├── Analytics/                # Campaign ROI, CPL, SLA metrics, revenue aggregation
│   └── Integrations/
│       ├── Meta/                 # Meta Marketing & Lead Ads OAuth + Graph API client
│       ├── WhatsAppCloud/        # Official Graph API WhatsApp client
│       ├── GoogleAds/            # Google Ads API OAuth2 + campaign sync / conversions
│       └── Telephony/            # TelephonyProviderInterface (Click-to-Call + future SIP/API)
├── Models/                       # Eloquent models with strict relationships & casts
├── Jobs/                         # ProcessWhatsAppWebhook, CheckCallingSla, SyncCampaignMetrics, etc.
├── Notifications/                # Database + Dashboard real-time alert payloads
└── Policies/                     # Granular authorization policies per resource & role
```

---

## 3. Official API Integration & Security Architecture

### A. Meta Ecosystem (Official Graph API)
- **Authentication:** OAuth 2.0 App ID + App Secret (`env` / encrypted DB settings) -> System User / Long-Lived Page & Business Tokens stored encrypted via Laravel `Crypt::encryptString()`.
- **Webhooks (`GET/POST /api/v1/webhooks/meta` & `/whatsapp`):**
  - `GET` handles Meta `hub.verify_token` challenge.
  - `POST` verifies `X-Hub-Signature-256` using HMAC-SHA256 with the App Secret **before** parsing or queueing.
  - All payloads logged to `webhook_logs` with `idempotency_key` (`wamid` / `leadgen_id`) to prevent duplicate processing.
- **WhatsApp Business Cloud API:**
  - Supports interactive `list` & `button` messages, text messages, and pre-approved template messages outside the 24-hour customer service window.
  - Tracks `24h` window expiry (`last_customer_message_at`) on `whatsapp_conversations`.

### B. Google Ads API
- **Authentication:** OAuth 2.0 (`client_id`, `client_secret`, `refresh_token`) + Developer Token + Customer ID stored encrypted in `api_integrations`.
- **Operations:** Scheduled sync of campaign metadata, impressions, clicks, cost/spend, and optional offline conversion upload (`GCLID` captured on website landing forms).

### C. Operational Resilience
- **Token Expiration Monitoring:** Daily scheduled command checks `expires_at` on all tokens in `api_integrations` and notifies CEO + Marketing Manager 7 days before expiry.
- **Retries & Circuit Safety:** Exponential backoff (`$tries = 5`, `$backoff = [10, 30, 120, 300]`) on transient 429/5xx API failures; permanent 4xx errors logged cleanly to `api_integrations` / `webhook_logs` and surfaced in the Integration Health dashboard.
- **Zero Hardcoded Secrets:** `.env` + Laravel's `APP_KEY` encrypted database fields for multi-account integration credentials.

---

## 4. UI/UX Architecture (Bootstrap 5 SaaS Enterprise Dashboard)

- **Framework:** Bootstrap 5 (SCSS customized with Zippy Enterprises branding) + Vanilla JS / modular ES modules + Chart.js for interactive analytics.
- **Theme Support:** Persistent Light & Dark mode toggle (`data-bs-theme="light|dark"`).
- **Layout:** Collapsible role-aware sidebar, top notification bell with unread SLA/handoff alerts, global search & multi-filter tables, lead detail drawer/view with unified chronological activity timeline (Ads -> WhatsApp -> Telecaller -> Developer -> Proposal -> Project).
- **Live Updates (Hostinger Safe):** Lightweight polling endpoints (`every 10–15s` on active queues) driving client-side `MM:SS` SLA countdown clocks without needing a Node WebSocket server.

---

## 5. Strict 12-Phase Execution Plan

| Phase | Scope & Deliverables | Gate Criteria |
| :--- | :--- | :--- |
| **Phase 01 (Current)** | Environment inspection, complete requirements, end-to-end workflows, system architecture, 12-phase roadmap | **User Approval Required** |
| **Phase 02** | Complete 30-table MySQL 8.x schema design, ER diagram, indexes/FKs, REST API contract & Laravel project plan | User Approval |
| **Phase 03** | UI/UX design system, Bootstrap 5 layouts (Light/Dark), role-specific dashboard wireframes/views | User Approval |
| **Phase 04** | Laravel project setup (PHP 8.4 + MySQL 8.4), Auth, 8 Roles, Permissions, Audit Logs, CEO User Management | Verified tests |
| **Phase 05** | Configurable Business Divisions/Models/Services & Centralized Lead CRUD + Deduplication | Verified tests |
| **Phase 06** | Integration Hub (OAuth/encrypted tokens), Meta Marketing & Lead Ads Webhooks, Google Ads sync, Web Enquiry API | Verified API & signature tests |
| **Phase 07** | WhatsApp Business Cloud API & Multilingual (EN/TE/HI) AI Guided Qualification State Machine | Verified webhook & state tests |
| **Phase 08** | Sales Telecaller Dashboard, Auto-Assignment, 10-Min Countdown SLA, Escalations & Call Outcome Form | Verified SLA job & UI tests |
| **Phase 09** | Developer Discussion Workflow (10 statuses), Requirements Form, Proposal Upload & History | Verified handoff & form tests |
| **Phase 10** | Sales Finalization, Quotations, Project Won Creation, Finance Ledger & CEO Command Center | Verified E2E business flow |
| **Phase 11** | Full integration testing across Frontend + Backend + MySQL + Meta/WhatsApp/Google API connectors | All integration suites pass |
| **Phase 12** | Security audit (OWASP, CSRF, XSS, SQLi, webhook HMAC, RBAC), performance tuning, Hostinger deployment package | Production sign-off |
