# Separate WhatsApp Business API Portal Database (`database/Whatsapp business APi/`)

This folder holds the **dedicated, isolated MySQL 8.x / MariaDB database** for the WhatsApp Business API Management portal (`whatsapp_portal.php`, `/api/v1/whatsapp/*`, and `cron/whatsapp_worker.php`).

It is completely separate from the main SBL Office Management ERP database (`database/schema.sql`).

## Folder Contents
- `migrations/001_create_whatsapp_schema.sql` — Creates all 15 `wa_*` tables plus `wa_schema_migrations`.
- `migrations/002_seed_default_plans.sql` — Seeds configurable starter plans (`starter`, `growth`, `enterprise`) with zero hardcoded Meta prices.
- `schema.sql` — Combined standalone SQL file for direct one-click **phpMyAdmin** import.
- `seed.sql` — Standalone idempotent seed SQL (optional when using `migrate.php --seed`).
- `migrate.php` — Real CLI migration & status runner (`--create-db`, `--seed`, `--status`).
- `.htaccess` — Blocks direct HTTP access to SQL and migration files on Apache / Hostinger.

## Environment Variables (`.env`)
Add these separate variables to `.env` (do not overwrite your main ERP `DB_*` variables):

```env
WA_DB_CONNECTION=mysql
WA_DB_HOST=127.0.0.1
WA_DB_PORT=3306
WA_DB_DATABASE=uXXXX_whatsappapi
WA_DB_USERNAME=uXXXX_whatsappapi_user
WA_DB_PASSWORD=your_strong_password
```

## Setup on Hostinger
1. In **hPanel → Databases → Management**, create a **new separate MySQL database** (for example `uXXXX_whatsappapi`) and user.
2. Add the `WA_DB_*` variables above to `public_html/.env` (use `127.0.0.1` or your Hostinger MySQL host).
3. Either:
   - **Option A (CLI / SSH):** Run:
     ```bash
     php "database/Whatsapp business APi/migrate.php" --seed
     php "database/Whatsapp business APi/migrate.php" --status
     ```
   - **Option B (phpMyAdmin):** Open the new database in phpMyAdmin and import `database/Whatsapp business APi/schema.sql`.
4. Verify the backend health endpoint:
   ```
   GET https://YOUR_DOMAIN/api/v1/whatsapp/health
   ```
5. Open `whatsapp_portal.php` — the status indicator will show **Separate DB: CONNECTED** and a collapsible **Database Inspector** showing every table and row count.

## Setup Locally (MySQL 8.x / XAMPP / WAMP)
1. Ensure MySQL is running locally (`127.0.0.1:3306`).
2. Add `WA_DB_HOST`, `WA_DB_PORT`, `WA_DB_DATABASE=sbl_whatsapp_api`, `WA_DB_USERNAME`, and `WA_DB_PASSWORD` to `.env` (or pass them as environment variables).
3. Run:
   ```bash
   php "database/Whatsapp business APi/migrate.php" --create-db --seed
   php "database/Whatsapp business APi/migrate.php" --status
   ```
4. Note: `whatsapp_portal.php` also auto-runs pending migrations from `database/Whatsapp business APi/migrations/` on first connection if `wa_schema_migrations` or `wa_businesses` is missing.

## Tables (16 total)
`wa_schema_migrations`, `wa_subscription_plans`, `wa_client_subscriptions`, `wa_businesses`, `wa_accounts`, `wa_phone_numbers`, `wa_credentials`, `wa_api_keys`, `wa_contacts`, `wa_templates`, `wa_messages`, `wa_message_queue`, `wa_scheduled_jobs`, `wa_webhook_events`, `wa_invoices`, `wa_system_logs`.

## Security Notes
- Never commit `.env` or database passwords to Git.
- Access tokens and app secrets inside `wa_credentials` are encrypted at rest with AES-256-GCM (`WA_ENCRYPTION_KEY`).
- Client API keys inside `wa_api_keys` are stored only as SHA-256 hashes.
- Optional cross-lookup of `existing_clients` in `whatsapp_portal.php` is read-only from the main ERP database and degrades gracefully if the main ERP DB is offline.
