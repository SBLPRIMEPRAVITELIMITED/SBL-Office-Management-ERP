# Phase 01 — Environment & Repository Inspection

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED  
**Project:** ZIPPY ENTERPRISES – AI BUSINESS AUTOMATION & SALES MANAGEMENT SYSTEM  
**Date:** 2026-11-27  
**Phase Status:** Phase 01 (Planning & Architecture — No Implementation Code Written)

---

## 1. Repository & Workspace Inspection

- **Active Workspace:** None was attached at the start of Phase 01.
- **Scratch Root (`C:\Users\madya\.gemini\antigravity\scratch`):** Empty at inspection time (greenfield project; no existing source code, migrations, or `.env` files).
- **Initialized Project Root:** `C:\Users\madya\.gemini\antigravity\scratch\zippy-automation-system` (created exclusively for Phase 01 documentation; recommended to be opened as the active workspace).

---

## 2. Local Development Environment Audit

| Component | Target Requirement | Detected Status | Notes / Action Needed Before Coding |
| :--- | :--- | :--- | :--- |
| **OS** | Windows Dev / Linux Hostinger Prod | Windows (`powershell`) | Ensure case-sensitive file/class naming (`PSR-4`) and forward-slash config paths for Linux Hostinger portability. |
| **PHP (Default PATH)** | PHP 8.3+ | `PHP 8.2.33` on default `PATH` | `C:\Users\madya\AppData\Local\Microsoft\WinGet\Packages\PHP.PHP.8.2_...` is currently first on `PATH` — **below** the 8.3+ requirement. |
| **PHP 8.4 (Installed)** | PHP 8.3+ | `PHP 8.4.28` installed | Installed via WinGet at `C:\Users\madya\AppData\Local\Microsoft\WinGet\Packages\PHP.PHP.8.4_Microsoft.Winget.Source_8wekyb3d8bbwe\php.exe`. Loaded extensions verified: `bcmath`, `ctype`, `curl`, `dom`, `fileinfo`, `gd`, `intl`, `mbstring`, `mysqli`, `openssl`, `pdo_mysql`, `pdo_sqlite`, `sodium`, `tokenizer`, `xml`, `zip`, `zlib`. **Action:** Update `PATH` (or invoke PHP 8.4 explicitly) before Laravel scaffolding. |
| **Composer** | Latest Composer 2.x | Not found on `PATH` | AppData Composer cache directories exist, but `composer` binary / `composer.phar` was not detected. **Action:** Install or verify Composer before Phase 04/scaffolding. |
| **MySQL** | MySQL 8.x | `MySQL Server 8.4` installed | Client/server binaries exist at `C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe`. No active `mysql*` Windows service was detected running during inspection. **Action:** Verify/start MySQL 8.4 service and provision local schema before Phase 02/04 verification. |
| **Git** | Git | Installed (`C:\Windows\Git\cmd\git.exe`) | Ready for repository initialization. |
| **Node.js / npm** | Asset bundling (Vite / Bootstrap 5) | `node v24.19.0` & `npm` installed | Used only for frontend asset compilation (Bootstrap 5 SCSS/JS); **Node.js will NOT be used as a backend**, strictly adhering to PHP 8.3+/Laravel backend rules. |

---

## 3. Hostinger PHP Hosting Compatibility Constraints

Because the target deployment environment is **Hostinger PHP Hosting** (Shared/Business Web Hosting or Cloud/VPS), the architecture enforces the following from Day 1:

1. **PHP Version Alignment:** Target **PHP 8.3 / 8.4** (Laravel 11.x or 12.x compatible; both run cleanly on PHP 8.3+ and Hostinger's hPanel PHP selector).
2. **Document Root Handling:** Hostinger shared hosting typically serves from `public_html/`. The architecture will support either pointing the domain root directly to `/public` (recommended on Hostinger Cloud/VPS/hPanel) or clean `.htaccess` + symlink/entry mapping without exposing `.env`, `storage/`, or `vendor/`.
3. **Background Queues & Cron on Hostinger:**
   - Use **Database Queue Driver** (`QUEUE_CONNECTION=database`) by default so no Redis daemon is strictly required on shared hosting (with optional Redis upgrade path for VPS).
   - Run Laravel's scheduler (`php artisan schedule:run`) every 1 minute via Hostinger Cron Jobs.
   - Process queued jobs reliably via scheduled worker invocation (`queue:work --stop-when-empty --max-time=50`) on shared hosting, or a persistent supervisor worker on Hostinger VPS, ensuring the **10-minute calling SLA monitor**, **webhook processing**, and **API retries** execute reliably without dropping tasks.
4. **Real-Time UI Updates Without Node/WebSockets:**
   - Avoid requiring a separate Node.js WebSocket daemon in production. Use lightweight authenticated JSON polling / Server-Sent Events (SSE) with HTTP caching headers for live countdown timers, new lead alerts, and SLA escalation badges—100% compatible with standard Hostinger PHP hosting.
5. **External Integration Policy:**
   - **Zero simulated integrations:** No fake Meta, Google Ads, or WhatsApp Cloud API responses. All external connectors fail explicitly with structured diagnostic logs if credentials, OAuth tokens, or webhook secrets are missing/invalid.
