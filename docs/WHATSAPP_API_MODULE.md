# WhatsApp Business API Management Module — Integration & Deployment Guide

Centralized, reusable, multi-client official **Meta WhatsApp Cloud API** platform integrated into **SBL Prime Enterprises Office Management Software** (`whatsapp_portal.php` + `/api/v1/whatsapp/*`).

## Supported Client ERP Projects
- Gold Loan ERP
- Rice Mill ERP
- Petrol Bunk ERP
- School ERP
- Fertilizer ERP
- Accountant Software
- E-commerce Software
- Office ERP & all future client software projects

## Architecture
- **Database Migration:** `database/migrations/002_whatsapp_module.sql` (15 tables, auto-applied idempotently by `config/install_schema.php` when MySQL connects).
- **Services (`app/Services/WhatsApp/`):**
  - `Crypto.php` — AES-256-GCM encryption at rest, SHA-256 API key hashing, HMAC-SHA256 webhook signature verification.
  - `PhoneHelper.php` — E.164 normalization.
  - `TemplateRenderer.php` — Dynamic placeholder extraction & Meta component builder.
  - `MockWhatsAppProvider.php` — Safe local/testing mock provider (phone ending `0000` simulates failure for retry testing).
  - `MetaCloudProvider.php` — Official Meta Graph API (`v21.0`) HTTPS provider. No unofficial WhatsApp Web automation.
  - `WhatsAppService.php` — Isolation, auth, rate limit, monthly quota, opt-out enforcement, idempotency, queue/retry, scheduler, webhook handler, configurable billing & audit logger.
- **REST API Controller:** `app/Controllers/WhatsAppApiController.php` wired in `public/index.php`.
- **Background Worker (Cron):** `cron/whatsapp_worker.php`
- **Management UI (16 sidebar sections):** `whatsapp_portal.php` + `whatsapp/views/*.php` + `whatsapp/actions.php` + `assets/css/whatsapp.css`.
- **Automated Test Suite:** `tests/whatsapp_test.php` (isolated in-memory SQLite + mock provider).

## Environment Variables (`.env`)
```env
WA_MODE=mock
WA_GRAPH_VERSION=v21.0
WA_ENCRYPTION_KEY=generate-a-64-char-random-aes-256-key
WA_WEBHOOK_VERIFY_TOKEN=your-meta-verify-token
WA_APP_SECRET=your-meta-app-secret
WA_DEFAULT_RATE_LIMIT=60
WA_TAX_RATE=18
```

## REST API Endpoints
- `POST /api/v1/whatsapp/messages/send` (`X-SBL-API-Key`)
- `POST /api/v1/whatsapp/messages/schedule`
- `GET /api/v1/whatsapp/messages/:id`
- `GET /api/v1/whatsapp/messages`
- `GET /api/v1/whatsapp/templates`
- `POST /api/v1/whatsapp/contacts/opt-out`
- `POST /api/v1/whatsapp/contacts/opt-in`
- `GET /api/v1/whatsapp/usage`
- `GET /api/v1/whatsapp/webhook` (Meta verification handshake)
- `POST /api/v1/whatsapp/webhook` (Meta delivery statuses & inbound STOP opt-outs)

## Local Testing (Mock Mode)
```bash
php tests/whatsapp_test.php
```

## Production Deployment (Hostinger)
1. Upload / deploy repository via Hostinger **Advanced → Git → Deploy**.
2. Set `WA_MODE=live`, `WA_ENCRYPTION_KEY`, `WA_WEBHOOK_VERIFY_TOKEN`, and `WA_APP_SECRET` in `public_html/.env`.
3. Add Hostinger Cron Job (every minute):
   ```bash
   * * * * * php /home/USER/public_html/cron/whatsapp_worker.php
   ```
4. Register callback URL `https://YOUR_DOMAIN/api/v1/whatsapp/webhook` inside Meta Developer App → WhatsApp → Configuration, subscribe to `messages`.
5. Configure client subscription plans & per-message rates in **Subscriptions** before generating invoices (**no hardcoded Meta prices**).
6. Switch individual WABA accounts from `MOCK` to `LIVE` once credentials are saved in **API Credentials**.
