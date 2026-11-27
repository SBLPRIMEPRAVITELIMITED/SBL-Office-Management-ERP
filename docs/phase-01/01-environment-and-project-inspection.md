# Phase 01 — Environment & Architecture Inspection

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED  
**Project:** ZIPPY ENTERPRISES – AI BUSINESS AUTOMATION & SALES MANAGEMENT SYSTEM  
**Stack:** React.js (Vite + Bootstrap 5 + PWA) · Node.js (Express) · MySQL 8.x  
**Hosting Target:** Hostinger Node.js Web App Hosting

---

## 1. Local & Production Runtime Environment

| Component | Target Requirement | Verified Status |
| :--- | :--- | :--- |
| **Node.js** | Node.js 20+ / 22+ LTS | `v24.19.0` & `npm 10.8.2` verified locally; Hostinger Web App supports Node 20/22. |
| **Frontend** | React.js 18 + Vite + Bootstrap 5 + Chart.js + PWA | Bundled cleanly to `client/dist/` via `npm run build`. |
| **Backend** | Node.js + Express (`server.js`) | Serves REST APIs (`/api/v1/...`), webhooks, background SLA monitor, and built React SPA. |
| **Database** | MySQL 8.x (`mysql2/promise`) | Relational schema auto-initialized idempotently via `backend/src/db/schema.js` & `seeder.js`. |
| **Git** | GitHub (`zippytechsystems/Zippy-Software-Management-App`) | Branch `main` connected for Hostinger Web App Git deployment. |
