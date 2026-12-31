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
- **Separate Database (`database/Whatsapp business APi/`):**
  - `migrations/001_create_whatsapp_schema.sql` & `002_seed_default_plans.sql` (16 tables incl. `wa_schema_migrations`, completely isolated from the main ERP database).
  - `schema.sql` (combined standalone phpMyAdmin import SQL) & `seed.sql` (optional starter plans).
  - `migrate.php` — Real CLI migration runner (`--create-db`, `--seed`, `--status`).
  - `app/Services/WhatsApp/WhatsAppDatabase.php` — Dedicated singleton PDO wrapper strictly reading `WA_DB_*` env vars.
- **Services (`app/Services/WhatsApp/`):**
  - `Crypto.php` — AES-256-GCM encryption at rest, SHA-256 API key hashing, HMAC-SHA256 webhook signature verification.
  - `PhoneHelper.php` — E.164 normalization.
  - `TemplateRenderer.php` — Dynamic placeholder extraction & Meta component builder.
  - `MockWhatsAppProvider.php` — Safe local/testing mock provider (phone ending `0000` simulates failure for retry testing).
  - `MetaCloudProvider.php` — Official Meta Graph API (`v21.0`) HTTPS provider. No unofficial WhatsApp Web automation.
  - `WhatsAppService.php` — Isolation, auth, rate limit, monthly quota, opt-out enforcement, idempotency, queue/retry, scheduler, webhook handler, configurable billing & audit logger.
- **REST API Controller:** `app/Controllers/WhatsAppApiController.php` wired in `public/index.php`.
- **Background Worker (Cron):** `cron/whatsapp_worker.php`
- **Management UI (16 dropdown options):** `whatsapp_portal.php` + `whatsapp/views/*.php` + `whatsapp/actions.php` + `assets/css/whatsapp.css`.
- **Automated Test Suite:** `tests/whatsapp_test.php` (isolated in-memory SQLite + mock provider).

## Environment Variables (`.env`)
```env
WA_DB_CONNECTION=mysql
WA_DB_HOST=127.0.0.1
WA_DB_PORT=3306
WA_DB_DATABASE=uXXXX_sbl_whatsapp
WA_DB_USERNAME=uXXXX_sbl_wa_user
WA_DB_PASSWORD=your_strong_password

WA_MODE=mock
WA_GRAPH_VERSION=v21.0
WA_ENCRYPTION_KEY=generate-a-64-char-random-aes-256-key
WA_WEBHOOK_VERIFY_TOKEN=your-meta-verify-token
WA_APP_SECRET=your-meta-app-secret
WA_DEFAULT_RATE_LIMIT=60
WA_TAX_RATE=18
```

## REST API Endpoints
- `GET /api/v1/whatsapp/health` (separate DB status, table count, migrations & mode)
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
2. Create a **separate MySQL database** in Hostinger hPanel and configure `WA_DB_HOST`, `WA_DB_PORT`, `WA_DB_DATABASE`, `WA_DB_USERNAME`, and `WA_DB_PASSWORD` in `public_html/.env`.
3. Run `php "database/Whatsapp business APi/migrate.php" --seed` (or import `database/Whatsapp business APi/schema.sql` into the separate DB in phpMyAdmin). Verify via `GET /api/v1/whatsapp/health`.
4. Set `WA_MODE=live`, `WA_ENCRYPTION_KEY`, `WA_WEBHOOK_VERIFY_TOKEN`, and `WA_APP_SECRET` in `public_html/.env`.
5. Add Hostinger Cron Job (every minute):
   ```bash
   * * * * * php /home/USER/public_html/cron/whatsapp_worker.php
   ```
6. Register callback URL `https://YOUR_DOMAIN/api/v1/whatsapp/webhook` inside Meta Developer App → WhatsApp → Configuration, subscribe to `messages`.
7. Configure client subscription plans & per-message rates in **Subscriptions** before generating invoices (**no hardcoded Meta prices**).
8. Switch individual WABA accounts from `MOCK` to `LIVE` once credentials are saved in **API Credentials**.
