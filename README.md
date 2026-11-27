# ZIPPY ENTERPRISES PRIVATE LIMITED — AI Business Automation & Sales Management System

Full-stack internal business automation web app built with **React.js (Vite + Bootstrap 5 + PWA)**, **Node.js (Express)**, and **MySQL 8.x**.

## Modules & Workflow
- **Company App Home (`/home`):** Modular launcher featuring **Leads & Sales Management** as a clean box card plus Business Divisions, Meta & Google APIs, Finance, and Project Delivery.
- **Step 01 — Digital Marketing:** Facebook Ads, Instagram Reels, Google Ads & Website campaign management + live Meta/Google API sync.
- **Step 02 — Customer Enquiry Capture:** E.164 phone normalization & deduplication across WhatsApp, Meta Lead Ads, Google Ads, Website Forms, and Manual CRM entry.
- **Step 03 — WhatsApp AI Automation (EN / TE / HI):** Guided Business Division &rarr; Project Model &rarr; Requirements &rarr; Budget &rarr; Preferred Contact Time &rarr; 10-minute auto-reply.
- **Step 04 — 10-Minute Sales Calling SLA:** Live countdown timers, overdue escalation to Sales Manager, Click-to-Call, and 8-outcome + 5-question Call Form with `Developer Discussion Required = YES/NO`.
- **Step 05 — Sales Executive Dashboard:** Quotations, negotiation, customer approval, advance payment tracking & Project Won creation.
- **Step 06 — Developer Dashboard:** 10-stage status workflow, full WhatsApp & telecaller context, discussion logger, and Requirements + Proposal upload.
- **CEO Command Center:** Live KPIs, Chart.js analytics, configurable Business Divisions/Models, 8-role RBAC employee management, and immutable audit logs.

## Scripts
- `npm run build` — Install client dependencies and build React production bundle (`client/dist`)
- `npm start` — Start Node.js server (`server.js`, auto-initializes MySQL schema & seeders)
- `npm test` — Run automated backend & workflow integration tests
