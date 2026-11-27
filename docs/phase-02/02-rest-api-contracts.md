# Phase 02 — REST API & Webhook Contracts

**Base Path:** `/api/v1`

## 1. Public & Webhook Endpoints (External Integrations)

| Method | Endpoint | Auth / Verification | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/webhooks/meta` | `hub.verify_token` | Meta Lead Ads & WhatsApp webhook verification handshake |
| `POST` | `/api/v1/webhooks/meta` | `X-Hub-Signature-256` HMAC-SHA256 | Receive Facebook/Instagram `leadgen` events & dispatch fetch job |
| `GET` | `/api/v1/webhooks/whatsapp` | `hub.verify_token` | WhatsApp Cloud API webhook verification |
| `POST` | `/api/v1/webhooks/whatsapp` | `X-Hub-Signature-256` HMAC-SHA256 | Receive WhatsApp messages, button/list selections & status updates |
| `POST` | `/api/v1/public/enquiries` | `X-Zippy-Api-Key` + Rate Limit | Capture Company Website & Google Ads landing page forms (`gclid`, `utm_*`) |

## 2. Internal Authenticated REST APIs (Sanctum / Session Auth + RBAC)

| Module | Method & Route | Description |
| :--- | :--- | :--- |
| **Company App Hub** | `GET /api/v1/home/summary` | Module summary card metrics for Company Home ("Leads & Sales Management" box) |
| **Divisions** | `GET/POST/PATCH /api/v1/divisions` | CEO-configurable Business Divisions, Models, Services, Budget Tiers |
| **Campaigns** | `GET/POST/PATCH /api/v1/campaigns`, `POST /api/v1/campaigns/sync` | Digital Marketing campaigns & live Meta/Google API metric sync |
| **Leads** | `GET/POST /api/v1/leads`, `GET /api/v1/leads/{id}` | Centralized CRM search, filter, manual creation & full unified timeline |
| **Calling SLA** | `GET /api/v1/calling-tasks/queue`, `POST /api/v1/calling-tasks/{id}/start`, `POST /api/v1/calling-tasks/{id}/complete` | Live 10-min countdown queue, Start Call, Outcome + Dev Discussion trigger |
| **Developer** | `GET /api/v1/developer/assignments`, `PATCH /api/v1/developer/assignments/{id}/status`, `POST /api/v1/developer/assignments/{id}/discussions`, `POST /api/v1/developer/assignments/{id}/requirements` | 10-stage developer discussion, notes, structured requirements & proposal upload |
| **Sales & Projects** | `POST /api/v1/sales/quotations`, `POST /api/v1/sales/leads/{id}/finalize`, `GET /api/v1/projects` | Quotation, negotiation, Project Won handover & CEO alert |
| **Integrations** | `GET/POST /api/v1/integrations`, `POST /api/v1/integrations/{id}/test` | Encrypted API config, real live connection test, webhook & API logs |
| **CEO Analytics** | `GET /api/v1/ceo/analytics` | Real-time KPIs across divisions, campaigns, SLA, dev pipeline & revenue |
