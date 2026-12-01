import { Router } from 'express';
import { getDb, withTransaction } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  applyCaseStatusUpdate,
  buildConfirmedClientSyncPayload,
  getDsaAppUrl,
  normalizeDsaCaseRow,
  pushConfirmedClientToDsaApp,
  verifyDsaSyncKey,
} from '../services/dsaLoanService.js';

const router = Router();

async function ensureSyncKeyOrRole(req, res, next) {
  const syncKey = req.get('x-zippy-sync-key') || req.query.sync_key || '';
  if (syncKey && verifyDsaSyncKey(String(syncKey))) {
    req.isZippySyncClient = true;
    return next();
  }
  return authenticate(req, res, () =>
    requireRole('dsa_loan_officer', 'sales_executive', 'sales_manager', 'manager', 'accountant', 'finance_employee')(req, res, next)
  );
}

/**
 * Pull-sync feed consumed by the standalone Zippy DSA Software app
 * so any Sales-confirmed Loan Confirm Client appears automatically.
 */
router.get('/sync-feed', ensureSyncKeyOrRole, async (req, res, next) => {
  try {
    const db = await getDb();
    const since = req.query.since ? String(req.query.since).trim() : '';
    const rows = since
      ? await db.query(
          `SELECT c.*, cu.name AS confirmed_by_name, hu.name AS assigned_handler_name
           FROM dsa_loan_cases c
           LEFT JOIN users cu ON cu.id = c.confirmed_by_user_id
           LEFT JOIN users hu ON hu.id = c.assigned_handler_id
           WHERE c.confirmed_by_sales = 1 AND c.updated_at >= ?
           ORDER BY c.updated_at DESC, c.id DESC
           LIMIT 200`,
          [since]
        )
      : await db.query(
          `SELECT c.*, cu.name AS confirmed_by_name, hu.name AS assigned_handler_name
           FROM dsa_loan_cases c
           LEFT JOIN users cu ON cu.id = c.confirmed_by_user_id
           LEFT JOIN users hu ON hu.id = c.assigned_handler_id
           WHERE c.confirmed_by_sales = 1
           ORDER BY c.updated_at DESC, c.id DESC
           LIMIT 200`
        );

    res.json({
      ok: true,
      dsa_app_url: getDsaAppUrl(),
      confirmed_clients: rows.map(buildConfirmedClientSyncPayload),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Webhook callback invoked by the standalone Zippy DSA Software app whenever
 * Application Form / Bank Sanction / Disbursement / Commission Paid is updated,
 * keeping Accountant DSA Loan Commission Revenue & CEO Stage 8 synced.
 */
router.post('/sync-status', ensureSyncKeyOrRole, async (req, res, next) => {
  try {
    const b = req.body || {};
    const sourceCaseCode = b.source_case_code?.trim() || b.case_code?.trim() || '';
    const sourceCaseId = b.source_case_id ? Number(b.source_case_id) : b.id ? Number(b.id) : null;

    if (!sourceCaseCode && !sourceCaseId) {
      return res.status(422).json({ error: 'source_case_code or source_case_id is required.' });
    }

    const updated = await withTransaction(async (tx) => {
      const existing = sourceCaseCode
        ? await tx.queryOne('SELECT * FROM dsa_loan_cases WHERE case_code = ?', [sourceCaseCode])
        : await tx.queryOne('SELECT * FROM dsa_loan_cases WHERE id = ?', [sourceCaseId]);

      if (!existing) {
        const err = new Error('Confirmed DSA loan case not found for sync update.');
        err.status = 404;
        throw err;
      }

      return applyCaseStatusUpdate(tx, existing, b, req.user?.id || existing.confirmed_by_user_id || null, req);
    });

    res.json({
      ok: true,
      case: updated,
      message: 'Synced loan processing & commission status back to Zippy Software Management App.',
    });
  } catch (err) {
    next(err);
  }
});

router.use(
  authenticate,
  requireRole('dsa_loan_officer', 'sales_executive', 'sales_manager', 'manager', 'accountant', 'finance_employee')
);

router.get('/confirmed', async (_req, res, next) => {
  try {
    const db = await getDb();
    const rows = await db.query(
      `SELECT c.*, cu.name AS confirmed_by_name, hu.name AS assigned_handler_name
       FROM dsa_loan_cases c
       LEFT JOIN users cu ON cu.id = c.confirmed_by_user_id
       LEFT JOIN users hu ON hu.id = c.assigned_handler_id
       WHERE c.confirmed_by_sales = 1
       ORDER BY c.updated_at DESC, c.id DESC
       LIMIT 200`
    );
    res.json({
      dsa_app_url: getDsaAppUrl(),
      confirmed_clients: rows.map(normalizeDsaCaseRow),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/push/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const row = await db.queryOne(
      `SELECT c.*, cu.name AS confirmed_by_name, hu.name AS assigned_handler_name
       FROM dsa_loan_cases c
       LEFT JOIN users cu ON cu.id = c.confirmed_by_user_id
       LEFT JOIN users hu ON hu.id = c.assigned_handler_id
       WHERE c.id = ?`,
      [Number(req.params.id)]
    );
    if (!row) return res.status(404).json({ error: 'Confirmed DSA loan case not found.' });

    const syncResult = await pushConfirmedClientToDsaApp(row);
    res.json({
      ok: syncResult.pushed,
      dsa_app_url: getDsaAppUrl(),
      dsa_sync: syncResult,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
