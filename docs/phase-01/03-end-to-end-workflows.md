# Phase 01 — End-to-End Business & Automation Workflows

**Company:** ZIPPY ENTERPRISES PRIVATE LIMITED

---

## 1. Master End-to-End Lifecycle Diagram

```mermaid
flowchart TD
    A["STEP 1: Digital Marketing<br/>(Meta Ads, Instagram Reels, Google Ads, Website)"] --> B["STEP 2: Enquiry Capture & Deduplication<br/>(WhatsApp, Meta Lead Webhook, Web Form, Manual)"]
    B --> C["STEP 3: WhatsApp AI Guided Qualification<br/>(EN / TE / HI: Division -> Project -> Req -> Budget -> Contact Time)"]
    C --> D["Final Auto-Reply:<br/>'Our Sales Team will contact you within 10 minutes'"]
    D --> E["STEP 4: 10-Minute Calling Task Auto-Created<br/>(Assigned to Telecaller + Live Countdown + Manager Escalation)"]
    E --> F{"STEP 5: Telecaller Outcome<br/>& Customer Interest"}
    F -- "Not Interested / Invalid / DNC" --> G["Closed / Archived with Audit & Consent Update"]
    F -- "Callback / Need Info / No Answer" --> H["Scheduled Follow-up Queue"]
    F -- "Interested + Developer Discussion = NO" --> I["Sales Executive Finalization<br/>(Quotation & Negotiation)"]
    F -- "Interested + Developer Discussion = YES" --> J["STEP 6: Developer Dashboard Task<br/>(WhatsApp History + Telecaller Notes + Budget)"]
    J --> K["Developer Contacts Customer<br/>& Completes Structured Requirements + Proposal"]
    K --> I
    I --> L{"FINAL: Customer Confirmation"}
    L -- "Project Won" --> M["Create Project Record + Finance Advance Tracking + Notify CEO"]
    L -- "Project Lost / Rejected" --> N["Closed Lost with Reason Analytics"]
```

---

## 2. Step-by-Step Detailed Workflow Specification

### STEP 01 — Digital Marketing & Campaign Attribution
1. Marketing Manager connects official **Meta Business (Marketing API + Lead Ads Webhooks + WhatsApp Business Cloud API)** and **Google Ads API** accounts via OAuth 2.0 in the Integration Hub.
2. Marketing Employees create/sync campaigns, assign tracking URLs / UTM parameters (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`) or Meta `referral` payload (Click-to-WhatsApp ads from Reels/Posts), and link campaigns to a Business Division.
3. Scheduled sync jobs pull real campaign metrics (**impressions, clicks, ad spend, leads**) from Meta Marketing API and Google Ads API—never simulated.

### STEP 02 — Customer Enquiry Capture & Duplicate Prevention
1. **Ingress Channels:**
   - WhatsApp Cloud API incoming webhook (`messages`, including Click-to-WhatsApp `referral` ad metadata).
   - Facebook & Instagram Lead Ads webhooks (`leadgen` event -> Graph API lead fetch).
   - Company Website & Google Ads landing page REST API (`POST /api/v1/public/enquiries` with HMAC/API key + honeypot/rate-limit).
   - Manual CRM entry by authorized staff.
2. **Phone Normalization & Deduplication:**
   - Normalize all phone numbers to **E.164** format (e.g., `+91XXXXXXXXXX`).
   - Match active open leads on `(normalized_phone, business_division_id)` within a configurable window (e.g., 30 days) or exact `external_lead_id` (Meta `leadgen_id` / WhatsApp `wamid` idempotency):
     - **New match:** Generate unique human-readable Lead Code (e.g., `ZIP-2026-000142`), store source & campaign attribution, create initial `lead_activities` & `customer_consents` records.
     - **Existing open lead:** Attach the new enquiry/campaign touchpoint to `lead_sources` / `lead_activities` without creating duplicate telecaller tickets, and alert the assigned owner.

### STEP 03 — WhatsApp AI Guided Qualification (EN / TE / HI)
When a customer initiates via WhatsApp (or opts into WhatsApp follow-up from a Meta/Web lead via an approved template):

```mermaid
sequenceDiagram
    autonumber
    participant C as Customer (WhatsApp)
    participant W as Meta WhatsApp Cloud API
    participant Z as Zippy Automation Engine
    participant DB as MySQL CRM + Queue

    C->>W: Sends Reel/Ad enquiry message
    W->>Z: POST /api/webhooks/whatsapp (X-Hub-Signature-256 verified)
    Z->>DB: Store inbound message (idempotent wamid) + Create/Match Lead
    Z->>W: Language Check / Greeting + Interactive List: Select Business Division (1-5)
    C->>W: Selects e.g. "1. IT Services"
    Z->>DB: Update lead.business_division_id + log message
    Z->>W: Interactive List/Buttons: Select Project Category (e.g. Website / App / AI Agent)
    C->>W: Selects Project Category
    Z->>W: Ask: "Please briefly explain your project requirements."
    C->>W: Replies with text/voice-note summary
    Z->>DB: Store requirements summary (AI-assisted cleanup/translation metadata optional, original preserved)
    Z->>W: Interactive List: Select Approximate Budget (configured ranges + Custom Budget)
    C->>W: Selects or enters Custom Budget
    Z->>W: Ask: "Would you like to discuss this project with our sales team?" + Preferred Contact Time
    C->>W: Confirms Yes / Time
    Z->>DB: Mark qualification_status = COMPLETED
    Z->>DB: Dispatch CreateTenMinuteCallingTaskJob
    Z->>W: Send Final Auto-Reply ("...Our Sales Team will contact you within 10 minutes...")
```

**WhatsApp Message Rules:**
- Every inbound & outbound payload (including delivery/read status webhooks) is stored in `whatsapp_messages` linked to `whatsapp_conversations` and `leads`.
- Interactive **Reply Buttons** (up to 3 options) and **List Messages** (up to 10 options) are used for Division, Project, Budget, and Confirmation steps in the user's chosen language (**English / Telugu / Hindi**).
- Free-form text responses (like project requirements or custom budget) are captured cleanly; optional AI structuring extracts key bullet points without overwriting the customer's verbatim message.

### STEP 04 — Automatic 10-Minute Sales Calling & SLA Escalation
1. **Immediate Task Creation:** The moment Step 03 finishes (or a qualified web/Meta lead enters), the system creates a `calling_tasks` row with:
   - `qualified_at = now()`
   - `due_at = qualified_at + 10 minutes` (configurable per division, default `10`)
   - `status = pending`
2. **Smart Assignment:** Round-robin / load-balanced assignment among **active, on-shift, available Sales Telecallers** (with optional division specialization). Fallback to Sales Manager queue if no telecaller is online.
3. **Live Countdown & Overdue Handling:**
   - Telecaller Dashboard displays live `MM:SS` countdown timers (`due_at - now()`) sorted by urgency.
   - At `T - 2 min` (8 min elapsed): visual amber warning + dashboard sound/toast alert.
   - At `T > 10 min` (`now() > due_at` and call not started):
     - Scheduled job flags `is_overdue = true`, moves lead to the **Overdue Calls** tab, and sends an **SLA Escalation Notification** to the **Sales Manager** (and visible in CEO SLA metrics).
4. **Call Execution & Logging:**
   - Telecaller clicks **Start Call** (records `call_started_at`, pauses SLA breach clock if started within 10 min, launches Click-to-Call link).
   - Upon completion, telecaller submits the **Call Outcome Form** (`call_completed_at` recorded).

### STEP 05 — Telecaller Outcome & Sales / Developer Handoff
Telecaller records:
- **Outcome (1–8):** `Interested`, `Highly Interested`, `Need More Information`, `Callback Required`, `Not Interested`, `No Answer`, `Invalid Number`, `Do Not Contact`.
- **Mandatory Qualification Answers:**
  1. Is the customer interested in the selected project?
  2. Is the proposed/indicative price acceptable?
  3. What is the customer's expected budget?
  4. **Does the customer want to discuss with our developer? (`developer_discussion_required`: YES / NO)**
  5. What additional requirements did the customer mention?

**Branching Logic:**
- If `developer_discussion_required == YES`:
  - Lead status automatically updates to `developer_discussion_requested`.
  - System creates `developer_assignments` record, assigns an available **Developer** (or places in Developer unassigned queue per Sales Manager/auto-assign rule), and fires a **real-time dashboard notification**.
  - Both **Sales Executive Dashboard** and **Developer Dashboard** prominently badge **"Developer Discussion Requested"**.
- If `developer_discussion_required == NO` and customer is `Interested` / `Highly Interested`:
  - Moves directly to **Sales Executive Dashboard** for final quotation & negotiation.

### STEP 06 — Developer Discussion, Requirements & Proposal
1. Developer opens the assigned discussion card and sees **full context in one view**: Customer Name, Phone, Business Division, Project Category, full WhatsApp transcript, Telecaller notes, Expected Budget, and Initial Requirements.
2. Developer updates live statuses across the **10 required stages**:
   1. `New Discussion Request`
   2. `Assigned`
   3. `Contacting Customer`
   4. `Requirement Collection`
   5. `Requirements Completed`
   6. `Proposal Preparation`
   7. `Proposal Sent`
   8. `Customer Confirmation Pending`
   9. `Project Won`
   10. `Project Lost`
3. Developer logs every customer discussion in `developer_discussions` and submits the **Developer Requirements Management Form**:
   - Customer Name & Phone, Business Division, Project Name, Project Description, Required Features, Technology Preferences, Expected Budget, Delivery Timeline, Additional Requirements, Developer Notes, Proposed Price, Proposal Document (PDF/DOCX upload), and Discussion History.
4. On submission, **Sales Executive** and **Sales Manager** are notified to review the proposed price and finalize with the customer.

### FINAL — Sales Finalization, Project Creation & CEO Notification
1. Sales Executive manages:
   - Final Quotation (`quotations` record, versioned)
   - Negotiation Status & Customer Approval
   - Final Status: `Project Won`, `Project Pending`, `Price Negotiation`, `Customer Rejected`, `Follow-up Required`
   - Advance Payment Status (`payments` ledger synced with Finance role) & Project Handover Status
2. When marked **`Project Won`**:
   - Transactional creation of **`projects`** record linking Lead, Campaign Source, Telecaller, Sales Executive, Developer, Requirements, and Accepted Quotation.
   - Instant **CEO Notification** + dashboard revenue update (`Confirmed Sales Revenue`).
   - Complete immutable audit trail preserved from first ad click to project handover.
