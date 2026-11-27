# Phase 12 — Hostinger PHP Hosting Deployment Guide

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED  
**Runtime:** PHP 8.3+ / 8.4 · Laravel 13 · MySQL 8.x

## 1. Hostinger Environment Setup
1. In **Hostinger hPanel -> Advanced -> PHP Configuration**, select **PHP 8.3** or **PHP 8.4** and ensure extensions `pdo_mysql`, `mbstring`, `openssl`, `curl`, `intl`, `fileinfo`, `bcmath`, `sodium`, `zip` are enabled.
2. Create a **MySQL 8.x database** (`zippy_automation`) and user in Hostinger hPanel.
3. Upload project files outside `public_html` (e.g. `~/zippy-app/`) and point the domain document root to `~/zippy-app/public` (or symlink `public_html -> ~/zippy-app/public`).
4. Copy `.env.example` to `.env`, configure `DB_CONNECTION=mysql`, `DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `APP_URL`, and run:
   ```bash
   php artisan key:generate
   php artisan migrate --force
   php artisan db:seed --force
   php artisan config:cache
   php artisan route:cache
   php artisan view:cache
   ```

## 2. Hostinger Cron Jobs (Required for 10-Min SLA & Queues)
Add **one** Cron Job in Hostinger hPanel running **every minute (`* * * * *`)**:
```bash
/usr/bin/php /home/<username>/zippy-app/artisan schedule:run >> /dev/null 2>&1
```
This runs:
- `zippy:check-calling-sla` every minute (marks overdue 10-min calls & escalates to Sales Manager)
- `queue:work --stop-when-empty --max-time=50` every minute
- `zippy:monitor-tokens` daily at `08:30`

## 3. Official Webhook URLs to Register
- **Meta Lead Ads Webhook:** `https://<your-domain>/api/v1/webhooks/meta`
- **WhatsApp Cloud API Webhook:** `https://<your-domain>/api/v1/webhooks/whatsapp`
- **Website / Google Ads Form API:** `POST https://<your-domain>/api/v1/public/enquiries` with header `X-Zippy-Api-Key`

## 4. Google Play Store Packaging (PWA -> TWA)
The app includes `/manifest.webmanifest` and `/sw.js`. Once deployed on HTTPS on Hostinger, wrap the live URL using Google's official **Bubblewrap CLI** (`npx @bubblewrap/cli init --manifest https://<your-domain>/manifest.webmanifest`) to generate a signed `.aab` for Google Play Store upload.
