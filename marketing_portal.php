<?php
require_once __DIR__ . '/includes/auth.php';
sbl_require_ceo();

$pageTitle = 'Digital Marketing Agency & Ad Campaigns — ' . APP_NAME;
$activePage = 'marketing';
$flashMsg = '';
$flashType = 'success';

// Session fallback lists when MySQL is not connected yet
$_SESSION['sbl_mkt_campaigns'] = $_SESSION['sbl_mkt_campaigns'] ?? [];
$_SESSION['sbl_mkt_leads'] = $_SESSION['sbl_mkt_leads'] ?? [];

const SBL_GST_RATE = 0.18;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!sbl_verify_csrf($_POST['csrf_token'] ?? null)) {
        $flashMsg = 'Security token expired. Please refresh and try again.';
        $flashType = 'danger';
    } else {
        $action = (string)($_POST['action'] ?? '');
        $pdo = sbl_db();

        if ($action === 'add_campaign') {
            $name             = trim((string)($_POST['campaign_name'] ?? ''));
            $campaignScope    = trim((string)($_POST['campaign_scope'] ?? 'own_product')) === 'external_client' ? 'external_client' : 'own_product';
            $clientName       = trim((string)($_POST['client_name'] ?? ''));
            $clientPhone      = trim((string)($_POST['client_phone'] ?? ''));
            $clientEmail      = trim((string)($_POST['client_email'] ?? ''));
            $clientGstin      = strtoupper(trim((string)($_POST['client_gstin'] ?? '')));
            $channel          = trim((string)($_POST['channel'] ?? 'Meta Ads (FB + IG)'));
            $objective        = trim((string)($_POST['objective'] ?? 'Leads / Instant Form'));
            $targetLocations  = trim((string)($_POST['target_locations'] ?? ''));
            $targetAge        = trim((string)($_POST['target_age'] ?? '18-65+'));
            $targetGender     = trim((string)($_POST['target_gender'] ?? 'All'));
            $interestsKw      = trim((string)($_POST['interests_keywords'] ?? ''));
            $adHeadline       = trim((string)($_POST['ad_headline'] ?? ''));
            $adPrimaryText    = trim((string)($_POST['ad_primary_text'] ?? ''));
            $cta              = trim((string)($_POST['cta'] ?? 'Send WhatsApp Message'));
            $destinationUrl   = trim((string)($_POST['destination_url'] ?? ''));
            $creativeUrl      = trim((string)($_POST['creative_url'] ?? ''));
            $startDate        = trim((string)($_POST['start_date'] ?? '')) ?: null;
            $endDate          = trim((string)($_POST['end_date'] ?? '')) ?: null;
            $budget           = max(0.0, (float)($_POST['budget'] ?? 0));
            $agencyFee        = max(0.0, (float)($_POST['agency_fee'] ?? 0));
            $subtotal         = $budget + $agencyFee;
            $gstAmount        = round($subtotal * SBL_GST_RATE, 2);
            $totalWithGst     = round($subtotal + $gstAmount, 2);
            $advancePaid      = max(0.0, (float)($_POST['advance_paid'] ?? 0));
            if ($advancePaid > $totalWithGst) {
                $advancePaid = $totalWithGst;
            }
            $balanceDue       = round(max(0.0, $totalWithGst - $advancePaid), 2);
            $paymentStatus    = trim((string)($_POST['payment_status'] ?? 'pending'));
            if ($totalWithGst > 0 && $balanceDue <= 0.0) {
                $paymentStatus = 'paid';
            } elseif ($advancePaid > 0 && $paymentStatus === 'pending') {
                $paymentStatus = 'advance_paid';
            }
            $status           = trim((string)($_POST['status'] ?? 'active'));

            if ($name === '' || $clientName === '' || $clientPhone === '' || $targetLocations === '' || $adHeadline === '') {
                $flashMsg = 'Campaign Name, Client Name, Client Phone, Target Location, and Ad Headline are required.';
                $flashType = 'danger';
            } elseif ($budget <= 0) {
                $flashMsg = 'Please enter a valid Ad Budget greater than ₹0.';
                $flashType = 'danger';
            } else {
                $record = [
                    'name'               => $name,
                    'campaign_scope'     => $campaignScope,
                    'client_name'        => $clientName,
                    'client_phone'       => $clientPhone,
                    'client_email'       => $clientEmail,
                    'client_gstin'       => $clientGstin,
                    'channel'            => $channel,
                    'objective'          => $objective,
                    'target_locations'   => $targetLocations,
                    'target_age'         => $targetAge,
                    'target_gender'      => $targetGender,
                    'interests_keywords' => $interestsKw,
                    'ad_headline'        => $adHeadline,
                    'ad_primary_text'    => $adPrimaryText,
                    'cta'                => $cta,
                    'destination_url'    => $destinationUrl,
                    'creative_url'       => $creativeUrl,
                    'start_date'         => $startDate,
                    'end_date'           => $endDate,
                    'budget'             => $budget,
                    'agency_fee'         => $agencyFee,
                    'gst_amount'         => $gstAmount,
                    'total_with_gst'     => $totalWithGst,
                    'advance_paid'       => $advancePaid,
                    'balance_due'        => $balanceDue,
                    'payment_status'     => $paymentStatus,
                    'status'             => $status,
                    'created_at'         => date('Y-m-d H:i'),
                ];

                $saved = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare(
                            'INSERT INTO campaigns (
                                name, campaign_scope, client_name, client_phone, client_email, client_gstin,
                                channel, objective, target_locations, target_age, target_gender,
                                interests_keywords, ad_headline, ad_primary_text, cta,
                                destination_url, creative_url, start_date, end_date,
                                budget, agency_fee, gst_amount, total_with_gst,
                                advance_paid, balance_due, payment_status, status, created_at
                            ) VALUES (
                                :name, :campaign_scope, :client_name, :client_phone, :client_email, :client_gstin,
                                :channel, :objective, :target_locations, :target_age, :target_gender,
                                :interests_keywords, :ad_headline, :ad_primary_text, :cta,
                                :destination_url, :creative_url, :start_date, :end_date,
                                :budget, :agency_fee, :gst_amount, :total_with_gst,
                                :advance_paid, :balance_due, :payment_status, :status, NOW()
                            )'
                        );
                        $stmt->execute([
                            ':name'               => $record['name'],
                            ':campaign_scope'     => $record['campaign_scope'],
                            ':client_name'        => $record['client_name'],
                            ':client_phone'       => $record['client_phone'],
                            ':client_email'       => $record['client_email'] !== '' ? $record['client_email'] : null,
                            ':client_gstin'       => $record['client_gstin'] !== '' ? $record['client_gstin'] : null,
                            ':channel'            => $record['channel'],
                            ':objective'          => $record['objective'],
                            ':target_locations'   => $record['target_locations'],
                            ':target_age'         => $record['target_age'],
                            ':target_gender'      => $record['target_gender'],
                            ':interests_keywords' => $record['interests_keywords'] !== '' ? $record['interests_keywords'] : null,
                            ':ad_headline'        => $record['ad_headline'],
                            ':ad_primary_text'    => $record['ad_primary_text'] !== '' ? $record['ad_primary_text'] : null,
                            ':cta'                => $record['cta'],
                            ':destination_url'    => $record['destination_url'] !== '' ? $record['destination_url'] : null,
                            ':creative_url'       => $record['creative_url'] !== '' ? $record['creative_url'] : null,
                            ':start_date'         => $record['start_date'],
                            ':end_date'           => $record['end_date'],
                            ':budget'             => $record['budget'],
                            ':agency_fee'         => $record['agency_fee'],
                            ':gst_amount'         => $record['gst_amount'],
                            ':total_with_gst'     => $record['total_with_gst'],
                            ':advance_paid'       => $record['advance_paid'],
                            ':balance_due'        => $record['balance_due'],
                            ':payment_status'     => $record['payment_status'],
                            ':status'             => $record['status'],
                        ]);
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Marketing] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    array_unshift($_SESSION['sbl_mkt_campaigns'], $record);
                }
                $flashMsg = "Campaign '{$name}' saved for {$clientName}. Total: ₹" . number_format($totalWithGst, 2) . " | Advance: ₹" . number_format($advancePaid, 2) . " | Balance: ₹" . number_format($balanceDue, 2);
            }
        } elseif ($action === 'add_lead') {
            $leadName   = trim((string)($_POST['lead_name'] ?? ''));
            $leadPhone  = trim((string)($_POST['lead_phone'] ?? ''));
            $leadSource = trim((string)($_POST['lead_source'] ?? 'Meta Ads (FB + IG)'));
            $leadScope  = trim((string)($_POST['lead_scope'] ?? 'own_product')) === 'external_client' ? 'external_client' : 'own_product';
            $slaDueAt   = date('Y-m-d H:i:s', time() + 600);

            if ($leadName === '' || $leadPhone === '') {
                $flashMsg = 'Lead name and phone number are required.';
                $flashType = 'danger';
            } else {
                $saved = false;
                if ($pdo) {
                    try {
                        $stmt = $pdo->prepare(
                            'INSERT INTO leads (name, phone, source, lead_scope, status, sla_due_at, created_at)
                             VALUES (:n, :p, :s, :sc, :st, :sla, NOW())'
                        );
                        $stmt->execute([':n' => $leadName, ':p' => $leadPhone, ':s' => $leadSource, ':sc' => $leadScope, ':st' => 'new', ':sla' => $slaDueAt]);
                        $leadId = (int)$pdo->lastInsertId();
                        if ($leadId > 0 && $leadScope === 'own_product') {
                            $pdo->prepare(
                                'INSERT INTO calling_tasks (lead_id, due_at, status, created_at) VALUES (:lid, :due, :st, NOW())'
                            )->execute([':lid' => $leadId, ':due' => $slaDueAt, ':st' => 'pending']);
                        }
                        $saved = true;
                    } catch (Throwable $e) {
                        error_log('[SBL Lead] ' . $e->getMessage());
                    }
                }
                if (!$saved) {
                    $newId = count($_SESSION['sbl_mkt_leads']) + 1;
                    array_unshift($_SESSION['sbl_mkt_leads'], [
                        'id'         => $newId,
                        'name'       => $leadName,
                        'phone'      => $leadPhone,
                        'source'     => $leadSource,
                        'lead_scope' => $leadScope,
                        'status'     => 'new',
                        'sla_due_at' => $slaDueAt,
                        'created_at' => date('Y-m-d H:i:s'),
                    ]);
                }
                $flashMsg = $leadScope === 'own_product'
                    ? "Own Product lead '{$leadName}' routed to Leads Management (10-min SLA)."
                    : "External Client lead '{$leadName}' saved (separate from own Leads Management).";
            }
        }
    }
}

$campaigns = sbl_query_all('SELECT * FROM campaigns ORDER BY id DESC LIMIT 50');
if (empty($campaigns)) {
    $campaigns = $_SESSION['sbl_mkt_campaigns'];
}

$leads = sbl_query_all('SELECT id, name, phone, source, status, created_at FROM leads ORDER BY id DESC LIMIT 30');
if (empty($leads)) {
    $leads = $_SESSION['sbl_mkt_leads'];
}

$totalBudgetWithGst = 0.0;
$totalGst = 0.0;
$activeCount = 0;
foreach ($campaigns as $c) {
    $base = (float)($c['budget'] ?? 0) + (float)($c['agency_fee'] ?? 0);
    $gst = isset($c['gst_amount']) && (float)$c['gst_amount'] > 0
        ? (float)$c['gst_amount']
        : round($base * SBL_GST_RATE, 2);
    $total = isset($c['total_with_gst']) && (float)$c['total_with_gst'] > 0
        ? (float)$c['total_with_gst']
        : round($base + $gst, 2);
    $totalGst += $gst;
    $totalBudgetWithGst += $total;
    if (($c['status'] ?? '') === 'active') {
        $activeCount++;
    }
}

$csrf = sbl_csrf_token();
require __DIR__ . '/includes/header.php';
?>

<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
  <div>
    <h1 class="h4 fw-bold mb-1"><i class="bi bi-megaphone-fill text-warning me-2"></i>Digital Marketing Agency &amp; Ad Campaigns</h1>
    <p class="small text-secondary mb-0">
      Run all client &amp; office ads from our company Meta &amp; Google accounts — complete campaign brief + 18% GST billing in one form.
    </p>
  </div>
  <a href="index.php" class="btn btn-outline-secondary btn-sm"><i class="bi bi-arrow-left me-1"></i> All Portals</a>
</div>

<?php if ($flashMsg !== ''): ?>
  <div class="alert alert-<?= e($flashType) ?> py-2 px-3 small mb-3"><?= e($flashMsg) ?></div>
<?php endif; ?>

<!-- KPI Summary Strip -->
<div class="row g-3 mb-4">
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Total Campaigns</div>
      <div class="h4 fw-bold mb-0"><?= count($campaigns) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;"><?= $activeCount ?> active</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Total Billing (Incl. GST)</div>
      <div class="h4 fw-bold text-success mb-0">₹<?= number_format($totalBudgetWithGst, 2) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Company Ad Account Spend</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">GST Collected (18%)</div>
      <div class="h4 fw-bold text-primary mb-0">₹<?= number_format($totalGst, 2) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">Ready for GST Invoice</div>
    </div>
  </div>
  <div class="col-6 col-xl-3">
    <div class="sbl-kpi-card">
      <div class="small text-secondary">Ad Leads Captured</div>
      <div class="h4 fw-bold text-dark mb-0"><?= count($leads) ?></div>
      <div class="text-secondary" style="font-size:0.72rem;">FB · IG · Google · WA</div>
    </div>
  </div>
</div>

<!-- Full Meta & Google Ads Campaign Requirements Form -->
<div class="sbl-panel mb-4 border-warning">
  <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
    <div>
      <h2 class="h6 fw-bold mb-0"><i class="bi bi-plus-circle-fill text-warning me-2"></i>Create Client / Office Ad Campaign (Meta &amp; Google Requirements)</h2>
      <div class="text-secondary" style="font-size:0.76rem;">Collect every Meta Ads &amp; Google Ads detail once — no waiting for client ad account access.</div>
    </div>
    <span class="badge bg-warning-subtle text-dark border">Agency Account + 18% GST</span>
  </div>

  <form method="post" action="marketing_portal.php" id="campaignForm">
    <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
    <input type="hidden" name="action" value="add_campaign">

    <!-- Section 1: Client & GST Billing -->
    <div class="small fw-bold text-uppercase text-primary mb-2">1. Client &amp; GST Billing Details</div>
    <div class="row g-2 mb-3 pb-3 border-bottom">
      <div class="col-md-4">
        <label class="form-label small fw-semibold text-secondary mb-1">Client / Business Name *</label>
        <input type="text" name="client_name" class="form-control form-control-sm" placeholder="e.g. Sri Sai Motors / Own Office" required>
      </div>
      <div class="col-md-4">
        <label class="form-label small fw-semibold text-secondary mb-1">Client Phone / WhatsApp *</label>
        <input type="text" name="client_phone" class="form-control form-control-sm" placeholder="+91 9876543210" required>
      </div>
      <div class="col-md-4">
        <label class="form-label small fw-semibold text-secondary mb-1">Client Email</label>
        <input type="email" name="client_email" class="form-control form-control-sm" placeholder="client@example.com">
      </div>
    </div>

    <!-- Section 2: Platform & Campaign Setup -->
    <div class="small fw-bold text-uppercase text-primary mb-2">2. Platform, Objective &amp; Schedule</div>
    <div class="row g-2 mb-3 pb-3 border-bottom">
      <div class="col-md-4">
        <label class="form-label small fw-semibold text-secondary mb-1">Campaign Name *</label>
        <input type="text" name="campaign_name" class="form-control form-control-sm" placeholder="e.g. Hyderabad Reels Lead Gen" required>
      </div>
      <div class="col-md-3">
        <label class="form-label small fw-semibold text-secondary mb-1">Platform / Channel *</label>
        <select name="channel" class="form-select form-select-sm">
          <option>Meta Ads (FB + IG)</option>
          <option>Facebook Ads</option>
          <option>Instagram Reels</option>
          <option>Google Search Ads</option>
          <option>Google Display / YouTube</option>
          <option>Both Meta + Google Ads</option>
          <option>WhatsApp Broadcast</option>
        </select>
      </div>
      <div class="col-md-3">
        <label class="form-label small fw-semibold text-secondary mb-1">Campaign Objective *</label>
        <select name="objective" class="form-select form-select-sm">
          <option>Leads / Instant Form</option>
          <option>WhatsApp Messages</option>
          <option>Phone Calls</option>
          <option>Website Traffic / Conversions</option>
          <option>Brand Awareness / Reach</option>
          <option>App Installs</option>
        </select>
      </div>
      <div class="col-md-2">
        <label class="form-label small fw-semibold text-secondary mb-1">Campaign Status</label>
        <select name="status" class="form-select form-select-sm">
          <option value="draft">Draft / Ready</option>
          <option value="active" selected>Active</option>
          <option value="paused">Paused</option>
          <option value="completed">Completed</option>
        </select>
      </div>
      <div class="col-md-3">
        <label class="form-label small fw-semibold text-secondary mb-1">Start Date</label>
        <input type="date" name="start_date" class="form-control form-control-sm" value="<?= date('Y-m-d') ?>">
      </div>
      <div class="col-md-3">
        <label class="form-label small fw-semibold text-secondary mb-1">End Date</label>
        <input type="date" name="end_date" class="form-control form-control-sm">
      </div>
      <div class="col-md-3">
        <label class="form-label small fw-semibold text-secondary mb-1">Campaign Type *</label>
        <select name="campaign_scope" class="form-select form-select-sm">
          <option value="own_product" selected>Own Office / Product (→ Leads Mgmt)</option>
          <option value="external_client">External Client Ad Campaign</option>
        </select>
      </div>
      <div class="col-md-3">
        <label class="form-label small fw-semibold text-secondary mb-1">Payment Status</label>
        <select name="payment_status" class="form-select form-select-sm">
          <option value="pending">Pending Collection</option>
          <option value="advance_paid">Advance Paid</option>
          <option value="paid">Paid (With GST)</option>
        </select>
      </div>
    </div>

    <!-- Section 3: Targeting & Keywords -->
    <div class="small fw-bold text-uppercase text-primary mb-2">3. Audience Targeting (Meta) &amp; Keywords (Google)</div>
    <div class="row g-2 mb-3 pb-3 border-bottom">
      <div class="col-md-6">
        <label class="form-label small fw-semibold text-secondary mb-1">Target Locations / Radius *</label>
        <input type="text" name="target_locations" class="form-control form-control-sm" placeholder="e.g. Hyderabad, Secunderabad (+25 km radius)" required>
      </div>
      <div class="col-6 col-md-3">
        <label class="form-label small fw-semibold text-secondary mb-1">Age Group</label>
        <input type="text" name="target_age" class="form-control form-control-sm" value="18-65+" placeholder="e.g. 22-45">
      </div>
      <div class="col-6 col-md-3">
        <label class="form-label small fw-semibold text-secondary mb-1">Gender</label>
        <select name="target_gender" class="form-select form-select-sm">
          <option value="All">All</option>
          <option value="Male">Male</option>
          <option value="Female">Female</option>
        </select>
      </div>
      <div class="col-12">
        <label class="form-label small fw-semibold text-secondary mb-1">Meta Interests / Google Search Keywords</label>
        <textarea name="interests_keywords" class="form-control form-control-sm" rows="2" placeholder="e.g. air compressor dealer, industrial machinery, rice mill owners, small business loans..."></textarea>
      </div>
    </div>

    <!-- Section 4: Ad Creative & CTA -->
    <div class="small fw-bold text-uppercase text-primary mb-2">4. Ad Creative, Copy &amp; Destination</div>
    <div class="row g-2 mb-3 pb-3 border-bottom">
      <div class="col-md-8">
        <label class="form-label small fw-semibold text-secondary mb-1">Ad Headline *</label>
        <input type="text" name="ad_headline" class="form-control form-control-sm" placeholder="e.g. Best Offer — Get Instant Free Quote Today!" required>
      </div>
      <div class="col-md-4">
        <label class="form-label small fw-semibold text-secondary mb-1">Call To Action (CTA)</label>
        <select name="cta" class="form-select form-select-sm">
          <option>Send WhatsApp Message</option>
          <option>Call Now</option>
          <option>Get Quote</option>
          <option>Learn More</option>
          <option>Sign Up</option>
          <option>Apply Now</option>
        </select>
      </div>
      <div class="col-12">
        <label class="form-label small fw-semibold text-secondary mb-1">Primary Ad Text / Description</label>
        <textarea name="ad_primary_text" class="form-control form-control-sm" rows="2" placeholder="Main caption / offer details shown above or below the ad..."></textarea>
      </div>
    </div>

    <!-- Section 5: Live 18% GST & Advance Payment Calculator -->
    <div class="small fw-bold text-uppercase text-success mb-2">5. Ad Budget, 18% GST &amp; Advance Payment</div>
    <div class="row g-2 align-items-end">
      <div class="col-6 col-md-2">
        <label class="form-label small fw-semibold text-secondary mb-1">Ad Spend Budget (₹) *</label>
        <input type="number" step="0.01" min="0" name="budget" id="adBudget" class="form-control form-control-sm" placeholder="10000" required>
      </div>
      <div class="col-6 col-md-2">
        <label class="form-label small fw-semibold text-secondary mb-1">Agency Fee (₹)</label>
        <input type="number" step="0.01" min="0" name="agency_fee" id="agencyFee" class="form-control form-control-sm" value="0" placeholder="2000">
      </div>
      <div class="col-6 col-md-2">
        <label class="form-label small fw-semibold text-secondary mb-1">Advance Paid (₹)</label>
        <input type="number" step="0.01" min="0" name="advance_paid" id="advancePaid" class="form-control form-control-sm" value="0" placeholder="5000">
      </div>
      <div class="col-6 col-md-2">
        <div class="bg-light border rounded-2 p-2 text-center">
          <div class="text-secondary" style="font-size:0.68rem;">Subtotal</div>
          <div class="fw-bold small" id="calcSubtotal">₹0.00</div>
        </div>
      </div>
      <div class="col-4 col-md-2">
        <div class="bg-primary-subtle border border-primary-subtle rounded-2 p-2 text-center">
          <div class="text-primary" style="font-size:0.68rem;">GST (18%)</div>
          <div class="fw-bold small text-primary" id="calcGst">₹0.00</div>
        </div>
      </div>
      <div class="col-4 col-md-2">
        <div class="bg-success-subtle border border-success-subtle rounded-2 p-2 text-center">
          <div class="text-success" style="font-size:0.68rem;">Total With GST</div>
          <div class="fw-bold small text-success" id="calcTotal">₹0.00</div>
        </div>
      </div>
      <div class="col-4 col-md-6">
        <div class="bg-warning-subtle border border-warning-subtle rounded-2 p-2 d-flex justify-content-between align-items-center px-3">
          <span class="small fw-semibold text-dark">Balance Due</span>
          <span class="fw-bold text-danger" id="calcBalance">₹0.00</span>
        </div>
      </div>
      <div class="col-12 col-md-6">
        <button type="submit" class="btn btn-warning btn-sm fw-bold w-100 py-2">
          <i class="bi bi-check2-circle me-1"></i> Save Campaign
        </button>
      </div>
    </div>
  </form>
</div>

<!-- Campaigns Table -->
<div class="sbl-panel mb-4">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-bold mb-0"><i class="bi bi-list-check text-warning me-2"></i>All Client &amp; Office Campaigns</h2>
    <span class="badge bg-light text-dark border"><?= count($campaigns) ?> campaigns</span>
  </div>
  <?php if (empty($campaigns)): ?>
    <p class="text-secondary small mb-0">No campaigns added yet. Fill out the requirements form above to launch your first campaign.</p>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-sm table-hover align-middle small mb-0">
        <thead class="table-light">
          <tr>
            <th>Campaign / Client</th>
            <th>Platform &amp; Objective</th>
            <th>Location</th>
            <th>Ad + Fee</th>
            <th>GST (18%)</th>
            <th>Total Payable</th>
            <th>Advance / Balance</th>
            <th>Payment</th>
            <th>Status</th>
            <th class="text-end">Brief</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($campaigns as $idx => $c):
            $base = (float)($c['budget'] ?? 0) + (float)($c['agency_fee'] ?? 0);
            $gst = isset($c['gst_amount']) && (float)$c['gst_amount'] > 0
                ? (float)$c['gst_amount']
                : round($base * SBL_GST_RATE, 2);
            $total = isset($c['total_with_gst']) && (float)$c['total_with_gst'] > 0
                ? (float)$c['total_with_gst']
                : round($base + $gst, 2);
            $adv = max(0.0, (float)($c['advance_paid'] ?? 0));
            $bal = isset($c['balance_due']) ? max(0.0, (float)$c['balance_due']) : max(0.0, $total - $adv);
            $payStatus = $c['payment_status'] ?? 'pending';
            $payBadge = $payStatus === 'paid' ? 'bg-success-subtle text-success' : ($payStatus === 'advance_paid' ? 'bg-info-subtle text-info' : 'bg-danger-subtle text-danger');
            $briefJson = json_encode([
                'name'               => $c['name'] ?? '',
                'client_name'        => $c['client_name'] ?? '—',
                'client_phone'       => $c['client_phone'] ?? '—',
                'client_email'       => $c['client_email'] ?? '—',
                'client_gstin'       => $c['client_gstin'] ?? '—',
                'channel'            => $c['channel'] ?? '',
                'objective'          => $c['objective'] ?? '—',
                'start_date'         => $c['start_date'] ?? '—',
                'end_date'           => $c['end_date'] ?? '—',
                'target_locations'   => $c['target_locations'] ?? '—',
                'target_age'         => $c['target_age'] ?? '18-65+',
                'target_gender'      => $c['target_gender'] ?? 'All',
                'interests_keywords' => $c['interests_keywords'] ?? '—',
                'ad_headline'        => $c['ad_headline'] ?? '—',
                'ad_primary_text'    => $c['ad_primary_text'] ?? '—',
                'cta'                => $c['cta'] ?? '—',
                'destination_url'    => $c['destination_url'] ?? '—',
                'creative_url'       => $c['creative_url'] ?? '—',
                'budget'             => number_format((float)($c['budget'] ?? 0), 2),
                'agency_fee'         => number_format((float)($c['agency_fee'] ?? 0), 2),
                'gst_amount'         => number_format($gst, 2),
                'total_with_gst'     => number_format($total, 2),
                'advance_paid'       => number_format($adv, 2),
                'balance_due'        => number_format($bal, 2),
            ], JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT);
          ?>
            <tr>
              <td>
                <div class="fw-semibold"><?= e($c['name'] ?? '—') ?></div>
                <div class="text-secondary" style="font-size:0.72rem;">
                  <?= e($c['client_name'] ?? 'Office') ?>
                  <?php if (!empty($c['client_phone'])): ?> · <?= e($c['client_phone']) ?><?php endif; ?>
                </div>
              </td>
              <td>
                <div><?= e($c['channel'] ?? '—') ?></div>
                <div class="text-secondary" style="font-size:0.72rem;"><?= e($c['objective'] ?? '—') ?></div>
              </td>
              <td><?= e($c['target_locations'] ?? '—') ?></td>
              <td>₹<?= number_format($base, 2) ?></td>
              <td class="text-primary">₹<?= number_format($gst, 2) ?></td>
              <td class="fw-bold text-success">₹<?= number_format($total, 2) ?></td>
              <td>
                <div class="text-success" style="font-size:0.74rem;">Adv: ₹<?= number_format($adv, 2) ?></div>
                <div class="text-danger fw-semibold" style="font-size:0.74rem;">Bal: ₹<?= number_format($bal, 2) ?></div>
              </td>
              <td><span class="badge <?= $payBadge ?>"><?= e(ucwords(str_replace('_', ' ', $payStatus))) ?></span></td>
              <td><span class="badge bg-success-subtle text-success"><?= e(ucfirst($c['status'] ?? 'active')) ?></span></td>
              <td class="text-end">
                <button type="button" class="btn btn-outline-dark btn-sm py-0 px-2" data-brief="<?= e($briefJson) ?>" onclick="showBrief(this)">
                  <i class="bi bi-eye"></i> Brief
                </button>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<!-- Quick Ad Lead Capture + Latest Leads -->
<div class="row g-3">
  <div class="col-lg-4">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-person-plus-fill text-success me-2"></i>Capture Ad Lead</h2>
      <form method="post" action="marketing_portal.php" class="row g-2">
        <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
        <input type="hidden" name="action" value="add_lead">
        <div class="col-12">
          <input type="text" name="lead_name" class="form-control form-control-sm" placeholder="Customer Name" required>
        </div>
        <div class="col-12">
          <input type="text" name="lead_phone" class="form-control form-control-sm" placeholder="Phone (+91...)" required>
        </div>
        <div class="col-12">
          <select name="lead_source" class="form-select form-select-sm">
            <option>Meta Ads (FB + IG)</option>
            <option>Facebook Ads</option>
            <option>Instagram Reels</option>
            <option>Google Search Ads</option>
            <option>Google Display / YouTube</option>
            <option>WhatsApp</option>
            <option>Website</option>
          </select>
        </div>
        <div class="col-12">
          <select name="lead_scope" class="form-select form-select-sm">
            <option value="own_product" selected>Own Product / Office Enquiry (→ Leads Mgmt)</option>
            <option value="external_client">External Client Lead (Client Only)</option>
          </select>
        </div>
        <div class="col-12">
          <button type="submit" class="btn btn-success btn-sm fw-semibold w-100">
            <i class="bi bi-send me-1"></i> Save Lead
          </button>
        </div>
      </form>
    </div>
  </div>

  <div class="col-lg-8">
    <div class="sbl-panel">
      <h2 class="h6 fw-bold mb-3"><i class="bi bi-people-fill text-dark me-2"></i>Latest Ad Leads</h2>
      <?php if (empty($leads)): ?>
        <p class="text-secondary small mb-0">No ad leads captured yet.</p>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm table-hover small mb-0">
            <thead class="table-light"><tr><th>Name</th><th>Phone</th><th>Source</th><th>Status</th></tr></thead>
            <tbody>
              <?php foreach ($leads as $l): ?>
                <tr>
                  <td class="fw-semibold"><?= e($l['name'] ?? '—') ?></td>
                  <td><?= e($l['phone'] ?? '—') ?></td>
                  <td><span class="badge bg-light text-dark border"><?= e($l['source'] ?? 'ad') ?></span></td>
                  <td><span class="badge bg-info-subtle text-info"><?= e($l['status'] ?? 'new') ?></span></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
          </table>
        </div>
      <?php endif; ?>
    </div>
  </div>
</div>

<!-- Campaign Brief Modal -->
<div class="modal fade" id="briefModal" tabindex="-1" aria-hidden="true">
  <div class="modal-dialog modal-lg modal-dialog-scrollable">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title fw-bold" id="briefTitle">Campaign Brief</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
      </div>
      <div class="modal-body small" id="briefBody"></div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline-primary btn-sm" id="copyBriefBtn"><i class="bi bi-clipboard me-1"></i> Copy Full Brief</button>
        <button type="button" class="btn btn-secondary btn-sm" data-bs-dismiss="modal">Close</button>
      </div>
    </div>
  </div>
</div>

<script>
  // Live 18% GST & Advance Balance Calculator
  const adBudgetEl = document.getElementById('adBudget');
  const agencyFeeEl = document.getElementById('agencyFee');
  const advancePaidEl = document.getElementById('advancePaid');
  const fmt = (n) => '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function updateGstCalc() {
    const budget = Math.max(0, parseFloat(adBudgetEl?.value || '0') || 0);
    const fee = Math.max(0, parseFloat(agencyFeeEl?.value || '0') || 0);
    const adv = Math.max(0, parseFloat(advancePaidEl?.value || '0') || 0);
    const sub = budget + fee;
    const gst = Math.round(sub * 0.18 * 100) / 100;
    const total = Math.round((sub + gst) * 100) / 100;
    const bal = Math.max(0, Math.round((total - adv) * 100) / 100);
    document.getElementById('calcSubtotal').textContent = fmt(sub);
    document.getElementById('calcGst').textContent = fmt(gst);
    document.getElementById('calcTotal').textContent = fmt(total);
    document.getElementById('calcBalance').textContent = fmt(bal);
  }
  adBudgetEl?.addEventListener('input', updateGstCalc);
  agencyFeeEl?.addEventListener('input', updateGstCalc);
  advancePaidEl?.addEventListener('input', updateGstCalc);
  updateGstCalc();

  // Campaign Brief Modal
  let lastBriefText = '';
  function escHtml(v) {
    return String(v ?? '—').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  window.showBrief = function (btn) {
    const d = JSON.parse(btn.getAttribute('data-brief') || '{}');
    document.getElementById('briefTitle').textContent = 'Campaign Brief: ' + (d.name || '');
    const rows = [
      ['Client', d.client_name],
      ['Phone / WhatsApp', d.client_phone],
      ['Email', d.client_email],
      ['Platform', d.channel],
      ['Objective', d.objective],
      ['Schedule', (d.start_date || '—') + ' to ' + (d.end_date || '—')],
      ['Locations / Radius', d.target_locations],
      ['Age & Gender', (d.target_age || '18-65+') + ' · ' + (d.target_gender || 'All')],
      ['Interests / Keywords', d.interests_keywords],
      ['Ad Headline', d.ad_headline],
      ['Primary Ad Text', d.ad_primary_text],
      ['CTA', d.cta],
      ['Ad Spend Budget', '₹' + d.budget],
      ['Agency Fee', '₹' + d.agency_fee],
      ['GST (18%)', '₹' + d.gst_amount],
      ['Total With GST', '₹' + d.total_with_gst],
      ['Advance Paid', '₹' + d.advance_paid],
      ['Balance Due', '₹' + d.balance_due],
    ];
    lastBriefText = rows.map(([k, v]) => k + ': ' + v).join('\n');
    document.getElementById('briefBody').innerHTML =
      '<div class="table-responsive"><table class="table table-sm table-bordered mb-0"><tbody>' +
      rows.map(([k, v]) => '<tr><th class="bg-light w-25">' + escHtml(k) + '</th><td>' + escHtml(v) + '</td></tr>').join('') +
      '</tbody></table></div>';
    new bootstrap.Modal(document.getElementById('briefModal')).show();
  };
  document.getElementById('copyBriefBtn')?.addEventListener('click', () => {
    if (!lastBriefText) return;
    navigator.clipboard?.writeText(lastBriefText).then(() => {
      const btn = document.getElementById('copyBriefBtn');
      btn.innerHTML = '<i class="bi bi-check2 me-1"></i> Copied!';
      setTimeout(() => { btn.innerHTML = '<i class="bi bi-clipboard me-1"></i> Copy Full Brief'; }, 1500);
    });
  });
</script>

<?php require __DIR__ . '/includes/footer.php'; ?>
