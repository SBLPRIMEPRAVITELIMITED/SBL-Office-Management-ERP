import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { getDsaAppUrl } from '../services/dsaLoanService.js';
import { enrichMaintenanceComputedFields, getAllowedSalesTracksForUser } from '../utils/trackAccess.js';

const router = Router();

const LEADS_SALES_ROLES = [
  'digital_marketing_manager',
  'digital_marketing_employee',
  'sales_manager',
  'sales_telecaller',
  'sales_executive',
  'dsa_loan_officer',
  'web_sales',
  'app_sales',
  'ai_agent_sales',
  'finance_employee',
];

router.get('/home/summary', authenticate, async (req, res, next) => {
  try {
    const db = await getDb();
    const todayPrefix = new Date().toISOString().slice(0, 10);

    const [
      todayLeads,
      totalLeads,
      callsDue10m,
      overdueCalls,
      interestedLeads,
      activeProjects,
      activeCampaigns,
      divisionsCount,
      itTotal,
      itWeb,
      itApp,
      itAi,
      itStartup,
      itPendingStart,
      itInDev,
      itOpenMaint,
      submittedPendingClosure,
      submittedTotal,
      closedDealsCount,
      existingClientsAll,
      allLeadsForTrackSummary,
      officeExpensesRow,
      startupProductsAll,
      startupProductSalesAll,
      zippyInternalAll,
      startupClientTicketsOpenRow,
      dsaLoanCasesAll,
    ] = await Promise.all([
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads WHERE enquired_at LIKE ?', [`${todayPrefix}%`]),
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM calling_tasks WHERE status IN ('pending', 'in_progress')"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM calling_tasks WHERE status = 'overdue'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM leads WHERE lead_status IN ('interested', 'highly_interested', 'proposal_sent', 'negotiation')"),
      db.queryOne('SELECT COUNT(*) AS cnt FROM projects'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM campaigns WHERE status = 'active'"),
      db.queryOne('SELECT COUNT(*) AS cnt FROM business_divisions WHERE is_active = 1'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE COALESCE(project_scope, 'client') != 'zippy_internal'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = 'web_developer' AND COALESCE(project_scope, 'client') != 'zippy_internal'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = 'app_developer' AND COALESCE(project_scope, 'client') != 'zippy_internal'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = 'ai_agent_developer' AND COALESCE(project_scope, 'client') != 'zippy_internal'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = 'startup_product' AND COALESCE(project_scope, 'client') != 'zippy_internal'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE delivery_status IN ('confirmed_pending_start', 'intake') AND COALESCE(project_scope, 'client') != 'zippy_internal'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE delivery_status IN ('in_development', 'testing_qa', 'client_review') AND COALESCE(project_scope, 'client') != 'zippy_internal'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_maintenance_logs WHERE status IN ('open', 'in_progress')"),
      db.queryOne(
        `SELECT COUNT(*) AS cnt
         FROM it_projects ip
         LEFT JOIN projects p ON p.id = ip.linked_project_id
         WHERE COALESCE(ip.project_scope, 'client') != 'zippy_internal'
           AND (ip.delivery_status IN ('submitted_delivered', 'maintenance_active', 'completed') OR ip.submitted_at IS NOT NULL)
           AND COALESCE(p.advance_payment_status, 'unpaid') != 'paid'`
      ),
      db.queryOne(
        `SELECT COUNT(*) AS cnt
         FROM it_projects ip
         WHERE COALESCE(ip.project_scope, 'client') != 'zippy_internal'
           AND (ip.delivery_status IN ('submitted_delivered', 'maintenance_active', 'completed') OR ip.submitted_at IS NOT NULL)`
      ),
      db.queryOne("SELECT COUNT(*) AS cnt FROM projects WHERE advance_payment_status = 'paid'"),
      db.query(
        `SELECT id, service_track, maintenance_status, maintenance_renewal_date
         FROM it_projects
         WHERE COALESCE(project_scope, 'client') != 'zippy_internal'
           AND (delivery_status IN ('submitted_delivered', 'maintenance_active', 'completed') OR submitted_at IS NOT NULL)`
      ),
      db.query(
        `SELECT l.id, l.service_track, l.lead_status, l.startup_product_id, ls.code AS source_code, p.service_track AS project_track
         FROM leads l
         LEFT JOIN lead_sources ls ON ls.id = l.lead_source_id
         LEFT JOIN projects p ON p.lead_id = l.id`
      ),
      db.queryOne('SELECT COALESCE(SUM(amount), 0) AS total FROM office_expenses'),
      db.query('SELECT id, stage, product_type, maintenance_check_enabled FROM startup_products'),
      db.query("SELECT id, sale_amount, payment_status, maintenance_status FROM startup_product_sales"),
      db.query("SELECT id, delivery_status, manager_expense_status, ceo_review_status FROM it_projects WHERE project_scope = 'zippy_internal'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM startup_product_client_tickets WHERE status IN ('open', 'in_progress')"),
      db.query('SELECT id, confirmed_by_sales, case_status, requested_amount, sanctioned_amount, disbursed_amount, dsa_commission_amount, net_commission_amount, commission_status FROM dsa_loan_cases'),
    ]);

    const totalRevenueRow = await db.queryOne("SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'verified'");
    const startupProductRev = startupProductSalesAll
      .filter((s) => s.payment_status === 'paid')
      .reduce((sum, s) => sum + Number(s.sale_amount || 0), 0);
    const dsaReceivedComm = dsaLoanCasesAll
      .filter((d) => d.commission_status === 'received')
      .reduce((sum, d) => sum + Number(d.net_commission_amount ?? d.dsa_commission_amount ?? 0), 0);
    const totalCollectedRev = Number(totalRevenueRow?.total || 0) + startupProductRev + dsaReceivedComm;
    const totalOfficeExp = Number(officeExpensesRow?.total || 0);

    const enrichedExisting = existingClientsAll.map(enrichMaintenanceComputedFields);
    const existingActiveMaint = enrichedExisting.filter(
      (r) => r.maintenance_expiry_state === 'active' || r.maintenance_expiry_state === 'expiring_soon'
    ).length;
    const existingExpiringSoon = enrichedExisting.filter(
      (r) => r.maintenance_expiry_state === 'expiring_soon'
    ).length;
    const existingExpired = enrichedExisting.filter(
      (r) => r.maintenance_expiry_state === 'expired'
    ).length;

    res.json({
      dsa_app_url: getDsaAppUrl(),
      summary: {
        today_leads: Number(todayLeads.cnt),
        total_leads: Number(totalLeads.cnt),
        calls_due_10m: Number(callsDue10m.cnt),
        overdue_calls: Number(overdueCalls.cnt),
        interested_leads: Number(interestedLeads.cnt),
        confirmed_clients: Number(activeProjects.cnt),
        active_projects: Number(activeProjects.cnt),
        submitted_pending_closure: Number(submittedPendingClosure.cnt),
        submitted_total: Number(submittedTotal.cnt),
        closed_deals_count: Number(closedDealsCount.cnt),
        active_campaigns: Number(activeCampaigns.cnt),
        divisions_count: Number(divisionsCount.cnt),
        it_developers: {
          total: Number(itTotal.cnt),
          web: Number(itWeb.cnt),
          app: Number(itApp.cnt),
          ai_agent: Number(itAi.cnt),
          startup_product: Number(itStartup.cnt),
          zippy_internal: zippyInternalAll.length,
          confirmed_pending_start: Number(itPendingStart.cnt),
          in_development: Number(itInDev.cnt),
          open_maintenance: Number(itOpenMaint.cnt),
        },
        existing_clients: {
          total: existingClientsAll.length,
          websites: existingClientsAll.filter((r) => r.service_track === 'web_developer').length,
          apps: existingClientsAll.filter((r) => r.service_track === 'app_developer').length,
          ai_agents: existingClientsAll.filter((r) => r.service_track === 'ai_agent_developer').length,
          startup_products: existingClientsAll.filter((r) => r.service_track === 'startup_product').length,
          active_maintenance: existingActiveMaint,
          expiring_soon: existingExpiringSoon,
          expired: existingExpired,
        },
        marketing: {
          campaigns: Number(activeCampaigns.cnt),
          total_ad_leads: allLeadsForTrackSummary.filter((l) =>
            ['facebook_lead_ad', 'instagram_lead_ad', 'google_ads', 'website_form', 'whatsapp'].includes(l.source_code)
          ).length,
          web_leads: allLeadsForTrackSummary.filter((l) => (l.project_track || l.service_track) === 'web_developer').length,
          app_leads: allLeadsForTrackSummary.filter((l) => (l.project_track || l.service_track) === 'app_developer').length,
          ai_agent_leads: allLeadsForTrackSummary.filter((l) => (l.project_track || l.service_track) === 'ai_agent_developer').length,
          startup_product_leads: allLeadsForTrackSummary.filter((l) => (l.project_track || l.service_track) === 'startup_product' || Boolean(l.startup_product_id)).length,
          dsa_loan_leads: allLeadsForTrackSummary.filter((l) => (l.project_track || l.service_track) === 'dsa_loan').length,
        },
        startup_products: {
          total: startupProductsAll.length,
          ideas: startupProductsAll.filter((p) => ['idea', 'validation'].includes(p.stage)).length,
          building: startupProductsAll.filter((p) => p.stage === 'mvp_building').length,
          selling: startupProductsAll.filter((p) => ['ready_to_sell', 'live_selling', 'scaling'].includes(p.stage)).length,
          product_leads: allLeadsForTrackSummary.filter((l) => (l.project_track || l.service_track) === 'startup_product' || Boolean(l.startup_product_id)).length,
          sales_count: startupProductSalesAll.length,
          revenue: startupProductRev,
          zippy_internal_total: zippyInternalAll.length,
          ceo_approved: zippyInternalAll.filter((z) => z.ceo_review_status === 'approved').length,
          maintenance_checking: startupProductsAll.filter((p) => Boolean(p.maintenance_check_enabled)).length,
        },
        startup_client_maintenance: {
          total_customers: startupProductSalesAll.length,
          active_support: startupProductSalesAll.filter((s) => (s.maintenance_status || 'active') === 'active').length,
          open_tickets: Number(startupClientTicketsOpenRow?.cnt || 0),
        },
        dsa_loans: {
          confirmed_clients: dsaLoanCasesAll.filter((d) => Boolean(d.confirmed_by_sales)).length,
          in_processing: dsaLoanCasesAll.filter((d) => Boolean(d.confirmed_by_sales) && ['confirmed_client', 'application_submitted', 'logged_in_bank'].includes(d.case_status)).length,
          sanctioned: dsaLoanCasesAll.filter((d) => d.case_status === 'sanctioned').length,
          disbursed: dsaLoanCasesAll.filter((d) => ['disbursed', 'closed'].includes(d.case_status)).length,
          requested_volume: dsaLoanCasesAll.reduce((sum, d) => sum + Number(d.requested_amount || 0), 0),
          sanctioned_volume: dsaLoanCasesAll.reduce((sum, d) => sum + Number(d.sanctioned_amount || 0), 0),
          disbursed_volume: dsaLoanCasesAll.reduce((sum, d) => sum + Number(d.disbursed_amount || 0), 0),
          expected_commission: dsaLoanCasesAll.reduce((sum, d) => sum + Number(d.net_commission_amount ?? d.dsa_commission_amount ?? 0), 0),
          received_commission: dsaReceivedComm,
          dsa_loan_leads: allLeadsForTrackSummary.filter((l) => (l.project_track || l.service_track) === 'dsa_loan').length,
        },
        sales: (() => {
          const allowedSalesTracks = getAllowedSalesTracksForUser(req.user);
          const activeSalesLeads = allLeadsForTrackSummary.filter(
            (l) => !['not_interested', 'do_not_contact'].includes(l.lead_status)
          );
          const trackAllowed = (t) => allowedSalesTracks === null || allowedSalesTracks.includes(t);
          const webCnt = trackAllowed('web_developer')
            ? activeSalesLeads.filter((l) => (l.project_track || l.service_track) === 'web_developer').length
            : 0;
          const appCnt = trackAllowed('app_developer')
            ? activeSalesLeads.filter((l) => (l.project_track || l.service_track) === 'app_developer').length
            : 0;
          const aiCnt = trackAllowed('ai_agent_developer')
            ? activeSalesLeads.filter((l) => (l.project_track || l.service_track) === 'ai_agent_developer').length
            : 0;
          const spCnt = allowedSalesTracks === null
            ? activeSalesLeads.filter((l) => (l.project_track || l.service_track) === 'startup_product').length
            : 0;
          const dsaCnt = trackAllowed('dsa_loan')
            ? activeSalesLeads.filter((l) => (l.project_track || l.service_track) === 'dsa_loan').length
            : 0;
          return {
            pipeline_leads:
              allowedSalesTracks === null
                ? activeSalesLeads.length
                : activeSalesLeads.filter((l) => allowedSalesTracks.includes(l.project_track || l.service_track)).length,
            web_leads: webCnt,
            app_leads: appCnt,
            ai_agent_leads: aiCnt,
            startup_product_leads: spCnt,
            dsa_loan_leads: dsaCnt,
          };
        })(),
        accountant: {
          client_revenue: totalCollectedRev,
          startup_product_revenue: startupProductRev,
          dsa_commission_revenue: dsaReceivedComm,
          office_expenses: totalOfficeExp,
          net_remaining: totalCollectedRev - totalOfficeExp,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/leads-sales/overview', authenticate, requireRole(...LEADS_SALES_ROLES), async (req, res, next) => {
  try {
    const db = await getDb();
    const [
      step1Campaigns,
      step2Leads,
      step3WhatsappQualified,
      step4CallingPending,
      step4CallingOverdue,
      step5SalesInterested,
      confirmedClientsToDev,
      finalProjectsWon,
      submittedPendingClosure,
      recentLeads,
    ] = await Promise.all([
      db.queryOne("SELECT COUNT(*) AS cnt FROM campaigns WHERE status = 'active'"),
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM leads WHERE qualification_status = 'qualified'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM calling_tasks WHERE status IN ('pending', 'in_progress', 'overdue')"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM calling_tasks WHERE status = 'overdue'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM leads WHERE lead_status IN ('interested', 'highly_interested', 'proposal_sent', 'negotiation')"),
      db.queryOne('SELECT COUNT(*) AS cnt FROM it_projects WHERE linked_project_id IS NOT NULL'),
      db.queryOne('SELECT COUNT(*) AS cnt FROM projects'),
      db.queryOne(
        `SELECT COUNT(*) AS cnt
         FROM it_projects ip
         LEFT JOIN projects p ON p.id = ip.linked_project_id
         WHERE (ip.delivery_status IN ('submitted_delivered', 'maintenance_active', 'completed') OR ip.submitted_at IS NOT NULL)
           AND COALESCE(p.advance_payment_status, 'unpaid') != 'paid'`
      ),
      db.query(
        `SELECT l.*, d.name AS division_name, m.name AS model_name, s.name AS source_name, c.name AS campaign_name,
                p.project_code AS confirmed_project_code, p.service_track AS confirmed_service_track,
                ip.project_code AS it_project_code, ip.delivery_status AS it_delivery_status
         FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         LEFT JOIN lead_sources s ON s.id = l.lead_source_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
         LEFT JOIN projects p ON p.lead_id = l.id
         LEFT JOIN it_projects ip ON ip.linked_project_id = p.id
         ORDER BY l.enquired_at DESC LIMIT 12`
      ),
    ]);

    res.json({
      pipeline: {
        step1_campaigns: Number(step1Campaigns.cnt),
        step2_leads: Number(step2Leads.cnt),
        step3_whatsapp_qualified: Number(step3WhatsappQualified.cnt),
        step4_calling_pending: Number(step4CallingPending.cnt),
        step4_calling_overdue: Number(step4CallingOverdue.cnt),
        step5_sales_interested: Number(step5SalesInterested.cnt),
        confirmed_clients_to_dev: Number(confirmedClientsToDev.cnt),
        final_projects_won: Number(finalProjectsWon.cnt),
        submitted_pending_closure: Number(submittedPendingClosure.cnt),
      },
      recent_leads: recentLeads,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
