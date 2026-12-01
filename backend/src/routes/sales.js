import { Router } from 'express';
import { getDb, withTransaction } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { confirmOrSaveDsaLoanClient, getDsaAppUrl, normalizeDsaCaseRow, pushConfirmedClientToDsaApp } from '../services/dsaLoanService.js';
import { createStartupProductSale } from '../services/startupProductService.js';
import {
  confirmDirectClient,
  finalizeSalesLead,
  listTrackDevelopers,
  sendProjectToDeveloper,
} from '../services/salesFinalizationService.js';
import {
  DSA_LOAN_TRACK,
  VALID_SERVICE_TRACKS,
  VALID_TRACKS,
  canAccessSalesTrack,
  denyTrackError,
  getAllowedSalesTracksForUser,
} from '../utils/trackAccess.js';

const router = Router();
router.use(
  authenticate,
  requireRole('sales_executive', 'sales_manager', 'web_sales', 'app_sales', 'ai_agent_sales', 'dsa_loan_officer')
);

const CONFIRMED_PROJECTS_SQL = `
  SELECT p.*,
         l.lead_code, l.customer_name, l.phone_e164, l.email, l.requirements_summary AS lead_requirements,
         d.name AS division_name, d.code AS division_code,
         m.name AS model_name, m.code AS model_code,
         su.name AS sales_exec_name,
         du.name AS developer_name,
         ip.id AS it_project_id,
         ip.project_code AS it_project_code,
         ip.service_track AS it_service_track,
         ip.delivery_status AS it_delivery_status,
         ip.started_at AS it_started_at,
         ip.total_requirements AS it_total_requirements,
         ip.business_name AS it_business_name,
         ip.maintenance_plan AS it_maintenance_plan,
         ip.maintenance_status AS it_maintenance_status,
         ip.maintenance_amount AS it_maintenance_amount,
         ip.maintenance_start_date AS it_maintenance_start_date,
         ip.maintenance_renewal_date AS it_maintenance_renewal_date,
         idu.name AS assigned_dev_name
  FROM projects p
  LEFT JOIN leads l ON l.id = p.lead_id
  LEFT JOIN business_divisions d ON d.id = p.business_division_id
  LEFT JOIN business_models m ON m.id = l.business_model_id
  LEFT JOIN users su ON su.id = p.sales_executive_id
  LEFT JOIN users du ON du.id = p.developer_id
  LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
  LEFT JOIN users idu ON idu.id = ip.assigned_developer_id
  ORDER BY p.confirmed_at DESC, p.id DESC
`;

function canViewTelecallerEscalations(user) {
  if (!user) return false;
  if (user.isCeo) return true;
  return (user.roles || []).some((r) => r.slug === 'sales_manager');
}

function filterDevsForTracks(developers, allowedTracks) {
  if (allowedTracks === null) return developers;
  return developers.filter((d) => d.role_slug === 'developer' || allowedTracks.includes(d.role_slug));
}

function filterProjectsForTracks(projects, allowedTracks, explicitTrack = '') {
  return projects.filter((p) => {
    const resolved = p.it_service_track || p.service_track || null;
    if (allowedTracks !== null && (!resolved || !allowedTracks.includes(resolved))) return false;
    if (explicitTrack && VALID_TRACKS.includes(explicitTrack) && resolved !== explicitTrack) return false;
    return true;
  });
}

router.get('/dashboard', async (req, res, next) => {
  try {
    const db = await getDb();
    const allowedTracks = getAllowedSalesTracksForUser(req.user);
    const trackFilter = req.query.track ? String(req.query.track) : '';

    if (trackFilter && allowedTracks !== null && !allowedTracks.includes(trackFilter)) {
      return denyTrackError(res, 'You are not authorized to view leads for another sales project role.');
    }

    const [allPipelineLeads, overdueEscalations, allProjects, allDevelopers] = await Promise.all([
      db.query(
        `SELECT l.*, d.name AS division_name, d.code AS division_code, m.name AS model_name, m.code AS model_code,
                ls.code AS source_code, ls.name AS source_name,
                c.name AS campaign_name, c.platform AS campaign_platform,
                p.project_code AS confirmed_project_code, p.service_track AS confirmed_service_track,
                COALESCE(
                  p.service_track,
                  ip.service_track,
                  l.service_track,
                  CASE
                    WHEN d.code = 'DSA_LOAN' THEN 'dsa_loan'
                    WHEN d.code = 'SOFTWARE_PRODUCTS' THEN 'startup_product'
                    ELSE NULL
                  END
                ) AS resolved_service_track,
                ip.project_code AS it_project_code, ip.delivery_status AS it_delivery_status,
                (SELECT dlc.case_code FROM dsa_loan_cases dlc WHERE dlc.linked_lead_id = l.id ORDER BY dlc.id DESC LIMIT 1) AS dsa_case_code,
                (SELECT dlc.case_status FROM dsa_loan_cases dlc WHERE dlc.linked_lead_id = l.id ORDER BY dlc.id DESC LIMIT 1) AS dsa_case_status,
                (SELECT q.final_amount FROM quotations q WHERE q.lead_id = l.id ORDER BY q.id DESC LIMIT 1) AS latest_quote_amount
         FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
         LEFT JOIN projects p ON p.lead_id = l.id
         LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
         WHERE l.lead_status NOT IN ('not_interested', 'do_not_contact')
         ORDER BY l.updated_at DESC, l.id DESC`
      ),
      canViewTelecallerEscalations(req.user)
        ? db.query(
            `SELECT ct.*, l.lead_code, l.customer_name, u.name AS telecaller_name
             FROM calling_tasks ct
             INNER JOIN leads l ON l.id = ct.lead_id
             LEFT JOIN users u ON u.id = ct.assigned_telecaller_id
             WHERE ct.status = 'overdue' ORDER BY ct.due_at DESC`
          )
        : Promise.resolve([]),
      db.query(CONFIRMED_PROJECTS_SQL),
      listTrackDevelopers(db),
    ]);

    const scopedLeads =
      allowedTracks === null
        ? allPipelineLeads
        : allPipelineLeads.filter((l) => allowedTracks.includes(l.resolved_service_track));

    const roleCounts = {
      all: scopedLeads.length,
      web_developer: scopedLeads.filter((l) => l.resolved_service_track === 'web_developer').length,
      app_developer: scopedLeads.filter((l) => l.resolved_service_track === 'app_developer').length,
      ai_agent_developer: scopedLeads.filter((l) => l.resolved_service_track === 'ai_agent_developer').length,
      startup_product: allowedTracks === null ? scopedLeads.filter((l) => l.resolved_service_track === 'startup_product').length : 0,
      dsa_loan:
        allowedTracks === null || allowedTracks.includes(DSA_LOAN_TRACK)
          ? scopedLeads.filter((l) => l.resolved_service_track === DSA_LOAN_TRACK).length
          : 0,
      unassigned: scopedLeads.filter((l) => !l.resolved_service_track).length,
    };

    const effectiveTrackFilter =
      trackFilter || (allowedTracks !== null && allowedTracks.length === 1 ? allowedTracks[0] : '');

    const filteredLeads = VALID_SERVICE_TRACKS.includes(effectiveTrackFilter)
      ? scopedLeads.filter((l) => l.resolved_service_track === effectiveTrackFilter)
      : effectiveTrackFilter === 'unassigned'
        ? scopedLeads.filter((l) => !l.resolved_service_track)
        : scopedLeads;

    const canAccessDsaLoans = allowedTracks === null || allowedTracks.includes(DSA_LOAN_TRACK);

    const [startupProducts, startupConfirmedClients, dsaLoanCasesRaw, dsaStaff] = await Promise.all([
      allowedTracks === null
        ? db.query('SELECT id, product_code, product_name, product_type, stage, pricing_model, selling_price, monthly_price, landing_page_url, demo_url FROM startup_products ORDER BY id DESC')
        : Promise.resolve([]),
      allowedTracks === null
        ? db.query(
            `SELECT s.*, sp.product_name, sp.product_code, sp.product_type, u.name AS sold_by_name
             FROM startup_product_sales s
             INNER JOIN startup_products sp ON sp.id = s.startup_product_id
             LEFT JOIN users u ON u.id = s.sold_by_user_id
             ORDER BY s.sold_at DESC, s.id DESC
             LIMIT 100`
          )
        : Promise.resolve([]),
      canAccessDsaLoans
        ? db.query(
            `SELECT c.*, u.name AS confirmed_by_name, hu.name AS assigned_handler_name
             FROM dsa_loan_cases c
             LEFT JOIN users u ON u.id = c.confirmed_by_user_id
             LEFT JOIN users hu ON hu.id = c.assigned_handler_id
             WHERE c.confirmed_by_sales = 1
             ORDER BY c.updated_at DESC, c.id DESC
             LIMIT 100`
          )
        : Promise.resolve([]),
      canAccessDsaLoans
        ? db.query(
            `SELECT DISTINCT u.id, u.name, r.slug AS role_slug, r.name AS role_name
             FROM users u
             INNER JOIN role_user ru ON ru.user_id = u.id
             INNER JOIN roles r ON r.id = ru.role_id
             WHERE u.is_active = 1 AND r.slug IN ('dsa_loan_officer', 'sales_executive', 'sales_manager')
             ORDER BY u.name ASC`
          )
        : Promise.resolve([]),
    ]);

    res.json({
      can_see_all_tracks: allowedTracks === null,
      allowed_tracks: allowedTracks || VALID_SERVICE_TRACKS,
      active_track: effectiveTrackFilter || null,
      pipeline_leads: filteredLeads,
      role_counts: roleCounts,
      overdue_escalations: overdueEscalations,
      projects: filterProjectsForTracks(allProjects, allowedTracks, effectiveTrackFilter),
      developers: filterDevsForTracks(allDevelopers, allowedTracks),
      startup_products: startupProducts,
      startup_confirmed_clients: startupConfirmedClients,
      dsa_loan_cases: dsaLoanCasesRaw.map(normalizeDsaCaseRow),
      dsa_staff: dsaStaff,
      dsa_app_url: getDsaAppUrl(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/leads/:id', async (req, res, next) => {
  try {
    const db = await getDb();
    const allowedTracks = getAllowedSalesTracksForUser(req.user);

    const lead = await db.queryOne(
      `SELECT l.*, d.name AS division_name, d.code AS division_code, m.name AS model_name, m.code AS model_code,
              ls.name AS source_name, ls.code AS source_code, c.name AS campaign_name, c.platform AS campaign_platform
       FROM leads l
       LEFT JOIN business_divisions d ON d.id = l.business_division_id
       LEFT JOIN business_models m ON m.id = l.business_model_id
       LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
       LEFT JOIN campaigns c ON c.id = l.campaign_id
       WHERE l.id = ?`,
      [req.params.id]
    );
    if (!lead) return res.status(404).json({ error: 'Lead not found.' });

    const [callLogs, quotations, project, allDevelopers] = await Promise.all([
      db.query(
        `SELECT cl.*, u.name AS telecaller_name FROM call_logs cl
         LEFT JOIN users u ON u.id = cl.telecaller_id
         WHERE cl.lead_id = ? ORDER BY cl.created_at DESC`,
        [lead.id]
      ),
      db.query('SELECT * FROM quotations WHERE lead_id = ? ORDER BY id DESC', [lead.id]),
      db.queryOne('SELECT * FROM projects WHERE lead_id = ?', [lead.id]),
      listTrackDevelopers(db),
    ]);

    const itProject = project
      ? await db.queryOne(
          `SELECT ip.*, u.name AS assigned_dev_name
           FROM it_projects ip
           LEFT JOIN users u ON u.id = ip.assigned_developer_id
           WHERE ip.linked_project_id = ?`,
          [project.id]
        )
      : null;

    const resolvedLeadTrack = itProject?.service_track || project?.service_track || lead.service_track || null;
    if (allowedTracks !== null && (!resolvedLeadTrack || !allowedTracks.includes(resolvedLeadTrack))) {
      return denyTrackError(res, 'You are not authorized to access leads belonging to another sales role.');
    }

    res.json({
      can_see_all_tracks: allowedTracks === null,
      allowed_tracks: allowedTracks || VALID_TRACKS,
      lead,
      call_logs: callLogs,
      quotations,
      project,
      it_project: itProject,
      developers: filterDevsForTracks(allDevelopers, allowedTracks),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/leads/:id/finalize', async (req, res, next) => {
  try {
    const db = await getDb();
    const allowedTracks = getAllowedSalesTracksForUser(req.user);
    const body = { ...(req.body || {}) };
    if (body.final_amount === undefined || !body.final_sales_status) {
      return res.status(422).json({ error: 'final_amount and final_sales_status are required.' });
    }

    const row = await db.queryOne(
      `SELECT l.id, l.customer_name, l.phone_e164, l.email, l.requirements_summary, l.expected_budget_amount,
              l.service_track, p.service_track AS project_track, ip.service_track AS it_track
       FROM leads l
       LEFT JOIN projects p ON p.lead_id = l.id
       LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
       WHERE l.id = ?`,
      [req.params.id]
    );
    if (!row) return res.status(404).json({ error: 'Lead not found.' });

    const existingTrack = row.it_track || row.project_track || row.service_track || null;
    if (allowedTracks !== null) {
      if (!existingTrack || !allowedTracks.includes(existingTrack)) {
        return denyTrackError(res, 'You are not authorized to finalize leads for another sales role.');
      }
      const targetTrack = body.service_track || existingTrack;
      if (targetTrack === 'none' || !allowedTracks.includes(targetTrack)) {
        return denyTrackError(res, 'You can only confirm clients within your assigned sales project role.');
      }
      body.service_track = targetTrack;
    }

    const resolvedTrack = body.service_track || existingTrack;
    if (resolvedTrack === DSA_LOAN_TRACK && body.final_sales_status === 'project_won') {
      const saved = await withTransaction(async (tx) =>
        confirmOrSaveDsaLoanClient(
          tx,
          {
            linked_lead_id: row.id,
            customer_name: body.customer_name || body.client_name || body.business_name || row.customer_name,
            customer_phone: body.customer_phone || body.client_phone || row.phone_e164,
            customer_email: body.customer_email || body.client_email || row.email,
            loan_type: body.loan_type || body.dsa_loan_type || 'home_loan',
            requested_amount: body.requested_amount ?? body.dsa_requested_amount ?? body.final_amount ?? row.expected_budget_amount,
            dsa_commission_pct: body.dsa_commission_pct ?? 1.5,
            dsa_commission_amount: body.dsa_commission_amount ?? null,
            bank_nbfc_partner: body.bank_nbfc_partner || body.dsa_bank_nbfc_partner || null,
            employment_type: body.employment_type || body.dsa_employment_type || null,
            monthly_income: body.monthly_income ?? body.dsa_monthly_income ?? null,
            city_location: body.city_location || body.dsa_city_location || null,
            requirements_notes: body.requirements_notes || body.dsa_requirements_notes || body.total_requirements || row.requirements_summary || 'Sales confirmed DSA loan lead',
            required_docs_summary: body.required_docs_summary || body.dsa_required_docs_summary || 'PAN, Aadhaar, 6-Mo Bank Statement, ITR',
          },
          req.user,
          req
        )
      );
      const syncResult = await pushConfirmedClientToDsaApp(saved);
      const dsaAppUrl = getDsaAppUrl();
      return res.json({
        ok: true,
        case: saved,
        dsa_app_url: dsaAppUrl,
        dsa_sync: syncResult,
        message: syncResult.pushed
          ? `DSA Loan client ${saved.case_code} (${saved.customer_name}) confirmed & pushed live to Zippy DSA Software App -> Loan Confirm Clients.`
          : `DSA Loan client ${saved.case_code} (${saved.customer_name}) confirmed & queued for Zippy DSA Software App -> Loan Confirm Clients.`,
      });
    }

    const result = await finalizeSalesLead(Number(req.params.id), req.user, body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

async function getConfirmClientsPayload(db, user, explicitTrack = '') {
  const allowedTracks = getAllowedSalesTracksForUser(user);
  const [allProjects, allDevelopers, divisions] = await Promise.all([
    db.query(CONFIRMED_PROJECTS_SQL),
    listTrackDevelopers(db),
    db.query('SELECT id, code, name FROM business_divisions WHERE is_active = 1 ORDER BY sort_order ASC'),
  ]);
  const effectiveTrack =
    explicitTrack || (allowedTracks !== null && allowedTracks.length === 1 ? allowedTracks[0] : '');

  return {
    can_see_all_tracks: allowedTracks === null,
    allowed_tracks: allowedTracks || VALID_TRACKS,
    active_track: effectiveTrack || null,
    projects: filterProjectsForTracks(allProjects, allowedTracks, effectiveTrack),
    developers: filterDevsForTracks(allDevelopers, allowedTracks),
    divisions,
  };
}

router.get('/projects', async (req, res, next) => {
  try {
    const trackFilter = req.query.track ? String(req.query.track) : '';
    if (trackFilter && !canAccessSalesTrack(req.user, trackFilter)) {
      return denyTrackError(res, 'You are not authorized to view confirmed projects for another sales role.');
    }
    const db = await getDb();
    res.json(await getConfirmClientsPayload(db, req.user, trackFilter));
  } catch (err) {
    next(err);
  }
});

router.get('/confirm-clients', async (req, res, next) => {
  try {
    const trackFilter = req.query.track ? String(req.query.track) : '';
    if (trackFilter && !canAccessSalesTrack(req.user, trackFilter)) {
      return denyTrackError(res, 'You are not authorized to view confirmed clients for another sales role.');
    }
    const db = await getDb();
    res.json(await getConfirmClientsPayload(db, req.user, trackFilter));
  } catch (err) {
    next(err);
  }
});

router.post('/confirm-clients', async (req, res, next) => {
  try {
    const allowedTracks = getAllowedSalesTracksForUser(req.user);
    const body = { ...(req.body || {}) };
    if (allowedTracks !== null) {
      const requestedTrack = body.service_track || allowedTracks[0];
      if (!allowedTracks.includes(requestedTrack)) {
        return denyTrackError(res, 'You can only confirm clients for your assigned sales project role.');
      }
      body.service_track = requestedTrack;
    }
    if (body.service_track === DSA_LOAN_TRACK) {
      const saved = await withTransaction(async (tx) =>
        confirmOrSaveDsaLoanClient(
          tx,
          {
            ...body,
            customer_name: body.customer_name || body.client_name || body.business_name,
            customer_phone: body.customer_phone || body.client_phone,
            customer_email: body.customer_email || body.client_email,
            requested_amount: body.requested_amount ?? body.confirmed_amount,
            requirements_notes: body.requirements_notes || body.total_requirements,
          },
          req.user,
          req
        )
      );
      const syncResult = await pushConfirmedClientToDsaApp(saved);
      return res.status(201).json({
        ok: true,
        case: saved,
        dsa_app_url: getDsaAppUrl(),
        dsa_sync: syncResult,
        message: syncResult.pushed
          ? `DSA Loan client ${saved.case_code} (${saved.customer_name}) confirmed & pushed live to Zippy DSA Software App -> Loan Confirm Clients.`
          : `DSA Loan client ${saved.case_code} (${saved.customer_name}) confirmed & queued for Zippy DSA Software App -> Loan Confirm Clients.`,
      });
    }
    const result = await confirmDirectClient(req.user, body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:id/send-to-developer', async (req, res, next) => {
  try {
    const allowedTracks = getAllowedSalesTracksForUser(req.user);
    const body = { ...(req.body || {}) };
    if (allowedTracks !== null) {
      const db = await getDb();
      const proj = await db.queryOne('SELECT service_track FROM projects WHERE id = ?', [req.params.id]);
      if (!proj) return res.status(404).json({ error: 'Confirmed project not found.' });
      const targetTrack = body.service_track || proj.service_track;
      if ((proj.service_track && !allowedTracks.includes(proj.service_track)) || !allowedTracks.includes(targetTrack)) {
        return denyTrackError(res, 'You can only send projects within your assigned sales project role.');
      }
      body.service_track = targetTrack;
    }
    const result = await sendProjectToDeveloper(Number(req.params.id), req.user, body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/startup-product-clients', async (req, res, next) => {
  try {
    const allowedTracks = getAllowedSalesTracksForUser(req.user);
    if (allowedTracks !== null) {
      return denyTrackError(res, 'Only Sales Executive, Sales Manager, or CEO can confirm Startup Product buyers.');
    }

    const b = req.body || {};
    const productId = Number(b.startup_product_id);
    if (!productId) {
      return res.status(422).json({ error: 'Please select a Startup Product / App / Website.' });
    }

    const result = await withTransaction(async (tx) => {
      const product = await tx.queryOne('SELECT * FROM startup_products WHERE id = ?', [productId]);
      if (!product) {
        const err = new Error('Selected Startup Product not found.');
        err.status = 404;
        throw err;
      }

      const sale = await createStartupProductSale(tx, {
        product,
        body: b,
        actorUser: req.user,
        req,
      });

      return { sale, product };
    });

    res.status(201).json({
      sale: result.sale,
      product: result.product,
      message: `Confirmed product client ${result.sale.sale_code} (${result.sale.buyer_business || result.sale.buyer_name}) for ${result.product.product_name} — saved in Startup Product Confirm Clients & Startup Product Clients Maintenance.`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/dsa-loan-clients', async (req, res, next) => {
  try {
    if (!canAccessSalesTrack(req.user, DSA_LOAN_TRACK)) {
      return denyTrackError(res, 'Only DSA Loan Sales Executive, Sales Executive, Sales Manager, or CEO can confirm DSA Loan clients.');
    }

    const saved = await withTransaction(async (tx) => confirmOrSaveDsaLoanClient(tx, req.body || {}, req.user, req));
    const syncResult = await pushConfirmedClientToDsaApp(saved);
    const dsaAppUrl = getDsaAppUrl();
    res.status(201).json({
      case: saved,
      dsa_app_url: dsaAppUrl,
      dsa_sync: syncResult,
      message: syncResult.pushed
        ? `DSA Loan client ${saved.case_code} (${saved.customer_name}) confirmed & pushed live to Zippy DSA Software App -> Loan Confirm Clients.`
        : `DSA Loan client ${saved.case_code} (${saved.customer_name}) confirmed & queued for Zippy DSA Software App -> Loan Confirm Clients.`,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
