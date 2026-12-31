<?php
if (!defined('SBL_WA_APP')) exit;
$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$baseUrl = "{$scheme}://" . ($_SERVER['HTTP_HOST'] ?? 'yourdomain.com');
?>
<div class="sbl-panel mb-3">
  <h2 class="h6 fw-bold mb-2"><i class="bi bi-book-fill text-primary me-2"></i>REST API Integration Documentation (All Client ERPs)</h2>
  <p class="small text-secondary mb-3">
    Connect <strong>Gold Loan ERP, Rice Mill ERP, Petrol Bunk ERP, School ERP, Fertilizer ERP, Accountant Software, E-commerce Software</strong> &amp; future projects using a single unified REST API with <code>X-SBL-API-Key</code> authentication.
  </p>

  <div class="table-responsive mb-4">
    <table class="table table-sm table-hover align-middle small mb-0">
      <thead><tr><th>Method</th><th>Endpoint</th><th>Description</th></tr></thead>
      <tbody>
        <tr><td><span class="badge bg-primary">GET</span></td><td><code>/api/v1/whatsapp/health</code></td><td>Verify separate WhatsApp database connection, table count &amp; migrations</td></tr>
        <tr><td><span class="badge bg-success">POST</span></td><td><code>/api/v1/whatsapp/messages/send</code></td><td>Send template or text message immediately (or <code>"queue": true</code>)</td></tr>
        <tr><td><span class="badge bg-success">POST</span></td><td><code>/api/v1/whatsapp/messages/schedule</code></td><td>Schedule automatic message (<code>once|daily|weekly|monthly</code>)</td></tr>
        <tr><td><span class="badge bg-primary">GET</span></td><td><code>/api/v1/whatsapp/messages/:id</code></td><td>Check delivery status (isolated to your API key's business)</td></tr>
        <tr><td><span class="badge bg-primary">GET</span></td><td><code>/api/v1/whatsapp/messages</code></td><td>List recent messages for this business</td></tr>
        <tr><td><span class="badge bg-primary">GET</span></td><td><code>/api/v1/whatsapp/templates</code></td><td>Fetch approved templates &amp; dynamic variable names</td></tr>
        <tr><td><span class="badge bg-success">POST</span></td><td><code>/api/v1/whatsapp/contacts/opt-out</code></td><td>Register customer opt-out (blocks future sends)</td></tr>
        <tr><td><span class="badge bg-success">POST</span></td><td><code>/api/v1/whatsapp/contacts/opt-in</code></td><td>Restore customer WhatsApp consent</td></tr>
        <tr><td><span class="badge bg-primary">GET</span></td><td><code>/api/v1/whatsapp/usage</code></td><td>Current month quota, sent/delivered counts &amp; charges</td></tr>
        <tr><td><span class="badge bg-secondary">GET/POST</span></td><td><code>/api/v1/whatsapp/webhook</code></td><td>Official Meta Cloud API verification &amp; delivery status callback</td></tr>
      </tbody>
    </table>
  </div>

  <div class="sbl-wa-code-wrap mb-3">
    <div class="sbl-wa-code-bar">
      <span>cURL · Gold Loan ERP EMI Reminder</span>
      <button type="button" class="sbl-wa-copy-btn" data-wa-copy="waCodeCurl"><i class="bi bi-clipboard me-1"></i>Copy</button>
    </div>
    <pre id="waCodeCurl" class="sbl-wa-code">curl -X POST "<?= e($baseUrl) ?>/api/v1/whatsapp/messages/send" \
  -H "Content-Type: application/json" \
  -H "X-SBL-API-Key: sbl_wa_YOUR_CLIENT_KEY" \
  -d '{
    "to": "+919876543210",
    "template_name": "loan_emi_reminder",
    "language": "en",
    "variables": { "customer_name": "Ravi", "amount": "5500", "due_date": "05 Jan" },
    "idempotency_key": "gold-emi-1042",
    "source_erp": "Gold Loan ERP",
    "queue": false
  }'</pre>
  </div>

  <div class="sbl-wa-code-wrap mb-3">
    <div class="sbl-wa-code-bar">
      <span>PHP Client Helper · Rice Mill / Petrol Bunk / School / E-commerce</span>
      <button type="button" class="sbl-wa-copy-btn" data-wa-copy="waCodePhp"><i class="bi bi-clipboard me-1"></i>Copy</button>
    </div>
    <pre id="waCodePhp" class="sbl-wa-code">&lt;?php
function sblSendWhatsApp(string $apiKey, array $payload): array {
    $ch = curl_init('<?= e($baseUrl) ?>/api/v1/whatsapp/messages/send');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'X-SBL-API-Key: ' . $apiKey,
        ],
        CURLOPT_POSTFIELDS => json_encode($payload),
    ]);
    $res = curl_exec($ch);
    curl_close($ch);
    return json_decode($res ?: '{}', true) ?: [];
}</pre>
  </div>

  <div class="sbl-wa-code-wrap">
    <div class="sbl-wa-code-bar">
      <span>Hostinger CLI · Separate Database Setup &amp; Cron Worker</span>
      <button type="button" class="sbl-wa-copy-btn" data-wa-copy="waCodeCron"><i class="bi bi-clipboard me-1"></i>Copy</button>
    </div>
    <pre id="waCodeCron" class="sbl-wa-code">php "/home/USER/public_html/database/Whatsapp business APi/migrate.php" --seed
* * * * * php /home/USER/public_html/cron/whatsapp_worker.php</pre>
  </div>
</div>
