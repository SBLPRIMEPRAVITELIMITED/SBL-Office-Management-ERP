# SBL Office Management ERP — PHP 8.x Edition (CEO Founder Portal)

Core **PHP 8.x + MySQL (PDO) + Bootstrap 5** version of the SBL Office Management ERP, designed for one-click deployment on **XAMPP, WAMP, cPanel, or Hostinger shared hosting**.

## What's Included
- **`login.php`** — Single **CEO Login · Founder Portal** (staff/other role logins removed).
- **`dashboard.php`** — **Total Office Management Operations Dashboard** with live KPIs (Leads, Campaigns, Projects, Staff, AMC, Startup Products, Audit Events), Recent Enquiries, Departments/Roles, Audit Logs, and System Status.
- **`index.php`** — **Office Home** launcher with clean corporate hero banner and office management module cards.
- **`config/config.php` & `config/db.php`** — Reads `.env` automatically and connects to MySQL via PDO (with safe offline fallback if DB isn't configured yet).
- **`includes/auth.php`** — Secure PHP session auth, CSRF protection, and `bcryptjs` (`$2a$`/`$2b$`) password verification compatible with existing Node.js user hashes.

## Quick Run (XAMPP / Local PHP)
```bash
cd php
php -S localhost:8080
```
Open: `http://localhost:8080/login.php`

## Deploy to Hostinger / cPanel
1. Upload the contents of `php/` to `public_html/`.
2. Create a `.env` file (or edit `config/config.php`) with your MySQL credentials:
   ```env
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=your_db_name
   DB_USERNAME=your_db_user
   DB_PASSWORD=your_db_password
   CEO_USERNAME=ZippyEnterprises
   CEO_EMAIL=ceo@zippyenterprises.in
   CEO_PASSWORD=ChangeMe@2026
   ```
3. Visit your domain — it opens the **CEO Founder Portal** login page.
