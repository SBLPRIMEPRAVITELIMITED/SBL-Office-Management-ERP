# Hostinger Deployment Guide (React.js + Node.js + MySQL 8.x)

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED  
**Stack:** React.js (Vite + Bootstrap 5 + PWA) · Node.js (Express) · MySQL 8.x

## 1. Hostinger Web App (Node.js) Configuration
1. Choose **Web App (Node.js)** in Hostinger hPanel and connect `https://github.com/sblprimeofficeprojects/SBL-Office-Management-Software-OS.git` (`main`).
2. **Node.js Version:** `20` or `22` (LTS).
3. **Root Directory:** `/` (or the folder containing `package.json` and `server.js`).
4. **Build Command:** `npm run build` (installs `client/` dependencies including Vite even under `NODE_ENV=production` and builds `client/dist/`). Note: `postinstall` also builds `client/dist/` automatically during `npm install`.
5. **Output Directory:** **Leave empty** for Express/Node.js apps so Hostinger runs `server.js` instead of bypassing Express.
6. **Start / Entry File:** `server.js` (`npm start` -> `node server.js`).

## 2. Environment Variables on Hostinger
Configure these environment variables in Hostinger's Web App settings:
- `NODE_ENV=production`
- `APP_URL=https://<your-domain>`
- `JWT_SECRET=<64-char-random-secret>`
- `APP_ENCRYPTION_KEY=<64-char-random-secret>`
- `DB_CONNECTION=mysql`
- `DB_HOST=127.0.0.1` *(or `srv1555.hstgr.io` / Hostinger MySQL host)*
- `DB_PORT=3306`
- `DB_DATABASE=u914601002_zippy_crm` *(also accepts `DB_NAME`)*
- `DB_USERNAME=u914601002_zippy_crm_u` *(also accepts `DB_USER`)*
- `DB_PASSWORD=<your-mysql-password>`
- `ZIPPY_PUBLIC_API_KEY=<random-key>`
- Optional Meta/WhatsApp/Google credentials (`META_*`, `WHATSAPP_*`, `GOOGLE_ADS_*`) — can also be configured encrypted inside the app's **API Integrations** page (`/integrations`).

## 3. Auto-Migration & Background 10-Min SLA Monitor
- On startup, `server.js` automatically runs idempotent `CREATE TABLE IF NOT EXISTS` migrations and seeds initial roles, business divisions, lead sources, and staff accounts.
- `server.js` also runs the 10-minute Calling SLA overdue escalation check every 60 seconds automatically.

## 4. Official Webhook Endpoints
- **Meta Lead Ads Webhook:** `https://<your-domain>/api/v1/webhooks/meta`
- **WhatsApp Cloud API Webhook:** `https://<your-domain>/api/v1/webhooks/whatsapp`
- **Website / Google Ads Form API:** `POST https://<your-domain>/api/v1/public/enquiries` with header `X-Zippy-Api-Key`
