# Phase 03 — UI/UX Design & Company App Home Launcher

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED  
**UI Stack:** Bootstrap 5 · HTML5 / CSS3 / Modular JS · Light & Dark Themes · Chart.js

---

## 1. Company App Home Page ("One-Box Entry" Architecture)

Per the business requirement:
> *"Leads and Sales management anedhi na company app lo edhi vaka option anthe box lo pettu mana home page edhi vaka option ok na."*

The root authenticated Company App Home Page (`/home`) acts as the **Zippy Enterprises Internal App Launcher**:
- Features clean enterprise branding (**ZIPPY ENTERPRISES PRIVATE LIMITED**) with light/dark mode switch, logged-in employee badge & role, and notification bell.
- Displays the **Company Modules Grid** with a prominent interactive **Module Box / Card**:
  - **Box 1 (Primary Active Module): `Leads & Sales Management`**
    - Shows live summary badges (Today's Leads, 10-Min Calls Due, Dev Discussions Pending, Active Projects) and a single click enters the **Leads & Sales Management System** (routing automatically to the user's role workspace or the unified 7-step workflow hub).
  - **Additional Company App Boxes (Configurable Division / Operations Shortcuts):**
    - **Business Divisions & Products** (CEO configurable divisions)
    - **Projects & Handover** (Active projects & delivery status)
    - **Marketing & API Integrations** (Meta, WhatsApp, Google Ads)
    - **Finance & Payments** (Advances & revenue ledger)
    - *(Non-authorized modules gracefully indicate role-based access)*

---

## 2. Role-Specific Dashboards Inside Leads & Sales Management

Inside the **Leads & Sales Management** module, the sidebar reflects both the **7-Step Automation Workflow** and **Role-Authorized Views**:

1. **Workflow Overview Strip (Steps 01 -> Final):** Interactive visual stepper showing live counts at every stage:
   - `Step 01` Digital Marketing -> `Step 02` Enquiry Capture -> `Step 03` WhatsApp AI Qualification -> `Step 04` 10-Min Sales Calling -> `Step 05` Sales Executive -> `Step 06` Developer Dashboard -> `Final` Project Confirmation.
2. **CEO Command Center:** Total/Today's Leads, Channel Breakdown (WhatsApp, FB, IG, Google Ads, Website), Interested Leads, Dev Discussions, Won/Lost, Expected vs Confirmed Revenue, Marketing Spend, Conversion Rate, and full management of Employees, Divisions, Campaigns, Integrations, and Audit Logs.
3. **Digital Marketing Dashboard:** Campaign manager (FB, IG, Google Ads, Website), spend/impressions/clicks/CPL/conversion charts, employee assignment, live Meta/Google sync controls, Integration Health.
4. **Sales Telecaller Dashboard:** Live `MM:SS` countdown timers for **Calls Due Within 10 Minutes**, separate **Overdue Calls** alert panel, New/Pending/Completed/Interested/Not Interested/Callback tabs, Click-to-Call + Call Outcome & Developer Discussion Form (`YES/NO`).
5. **Sales Executive Dashboard:** Qualified & Developer-reviewed leads, Customer interest/price/requirements/dev-discussion status badges, Quotation builder, Negotiation & Project Won/Lost finalization.
6. **Developer Dashboard:** 10-stage Kanban/Table workflow (`New Discussion Request` through `Project Won/Lost`), full Customer + WhatsApp transcript + Telecaller notes view, Discussion logger, and Structured Requirements & Proposal Upload Form.
7. **Finance Dashboard:** Confirmed project values, advance payments, pending balances, and marketing ad-spend tracking.
