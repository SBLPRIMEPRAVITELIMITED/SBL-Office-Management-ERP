# Phase 01 — System Architecture (React.js + Node.js + MySQL 8.x)

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED  
**Stack:** React.js 18 (Vite + Bootstrap 5 + Chart.js + PWA) · Node.js (Express) · MySQL 8.x

---

## 1. High-Level System Architecture

```mermaid
flowchart LR
    subgraph External["External Channels & Official APIs"]
        META["Meta Marketing API<br/>& Lead Ads Webhooks"]
        WA["WhatsApp Business<br/>Cloud API"]
        GADS["Google Ads API"]
        WEB["Company Websites<br/>& Landing Forms"]
    end

    subgraph App["Node.js + Express + React.js Web App (Hostinger Compatible)"]
        direction TB
        UI["React.js SPA + Bootstrap 5 + PWA<br/>(Company Home, 7-Step Hub, Role Dashboards)"]
        GW["Webhook & Public API Layer<br/>(HMAC-SHA256 Verification, Rate Limit, Idempotency)"]
        API["Authenticated REST APIs<br/>(JWT HTTP-only Cookie + RBAC)"]
        SVC["Domain Services<br/>(LeadCapture, WhatsAppBot, CallingSLA, DevWorkflow, Sales)"]
        SLA["60s Background SLA Monitor<br/>(10-Min Overdue Escalation)"]
    end

    subgraph Data["MySQL 8.x & Encrypted Storage"]
        MYSQL[("MySQL 8.x<br/>31 Normalized Tables")]
        FILES["Private Uploads<br/>(Proposals, Call Recordings)"]
    end

    META <--> GW
    WA <--> GW
    GADS <--> SVC
    WEB --> GW
    UI <--> API
    GW --> SVC
    API --> SVC
    SVC <--> MYSQL
    SLA <--> MYSQL
    SVC <--> FILES
```

---

## 2. Modular Directory Layout

```text
├── server.js                      # Hostinger Node.js entry point + 60s SLA monitor
├── package.json                   # Root dependencies + build/start/test scripts
├── backend/
│   ├── src/
│   │   ├── app.js                 # Express app + static React SPA serving
│   │   ├── config/env.js          # Environment & MySQL config
│   │   ├── db/                    # MySQL2 pool, 31-table schema & idempotent seeders
│   │   ├── middleware/auth.js     # JWT auth & 8-role RBAC guard
│   │   ├── routes/                # Modular REST & webhook routers
│   │   ├── services/              # Core automation + Meta/WhatsApp/Google clients
│   │   └── utils/crypto.js        # AES-256-GCM token encryption, bcryptjs, JWT
│   └── tests/workflow.test.js     # Automated end-to-end test suite
└── client/                        # React.js + Vite + Bootstrap 5 + PWA frontend
    ├── public/                    # manifest.webmanifest, sw.js, app icon
    └── src/
        ├── config/zippyModules.js # Extensible Company Home module box registry
        ├── context/AuthContext.jsx
        ├── components/Layout.jsx
        └── pages/                 # Company Home + all department dashboards
```
