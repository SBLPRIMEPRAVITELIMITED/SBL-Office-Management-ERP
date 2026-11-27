import { Router } from 'express';
import { getDb } from '../db/client.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/home/summary', authenticate, async (req, res, next) => {
  try {
    const db = await getDb();
    const todayPrefix = new Date().toISOString().slice(0, 10);

    const [
      todayLeads,
      totalLeads,
      callsDue10m,
      overdueCalls,
      devDiscussions,
      activeProjects,
      activeCampaigns,
      divisionsCount,
      itTotal,
      itWeb,
      itApp,
      itAi,
      itOpenMaint,
    ] = await Promise.all([
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads WHERE enquired_at LIKE ?', [`${todayPrefix}%`]),
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM calling_tasks WHERE status IN ('pending', 'in_progress')"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM calling_tasks WHERE status = 'overdue'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM developer_assignments WHERE status NOT IN ('project_won', 'project_lost')"),
      db.queryOne('SELECT COUNT(*) AS cnt FROM projects'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM campaigns WHERE status = 'active'"),
      db.queryOne('SELECT COUNT(*) AS cnt FROM business_divisions WHERE is_active = 1'),
      db.queryOne('SELECT COUNT(*) AS cnt FROM it_projects'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = 'web_developer'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = 'app_developer'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_projects WHERE service_track = 'ai_agent_developer'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM it_maintenance_logs WHERE status IN ('open', 'in_progress')"),
    ]);

    res.json({
      summary: {
        today_leads: Number(todayLeads.cnt),
        total_leads: Number(totalLeads.cnt),
        calls_due_10m: Number(callsDue10m.cnt),
        overdue_calls: Number(overdueCalls.cnt),
        dev_discussions: Number(devDiscussions.cnt),
        active_projects: Number(activeProjects.cnt),
        active_campaigns: Number(activeCampaigns.cnt),
        divisions_count: Number(divisionsCount.cnt),
        it_developers: {
          total: Number(itTotal.cnt),
          web: Number(itWeb.cnt),
          app: Number(itApp.cnt),
          ai_agent: Number(itAi.cnt),
          open_maintenance: Number(itOpenMaint.cnt),
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/leads-sales/overview', authenticate, async (req, res, next) => {
  try {
    const db = await getDb();
    const [
      step1Campaigns,
      step2Leads,
      step3WhatsappQualified,
      step4CallingPending,
      step4CallingOverdue,
      step5SalesInterested,
      step6DevRequests,
      finalProjectsWon,
      recentLeads,
    ] = await Promise.all([
      db.queryOne("SELECT COUNT(*) AS cnt FROM campaigns WHERE status = 'active'"),
      db.queryOne('SELECT COUNT(*) AS cnt FROM leads'),
      db.queryOne("SELECT COUNT(*) AS cnt FROM leads WHERE qualification_status = 'qualified'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM calling_tasks WHERE status IN ('pending', 'in_progress', 'overdue')"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM calling_tasks WHERE status = 'overdue'"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM leads WHERE lead_status IN ('interested', 'highly_interested', 'proposal_sent', 'negotiation')"),
      db.queryOne("SELECT COUNT(*) AS cnt FROM developer_assignments WHERE status NOT IN ('project_won', 'project_lost')"),
      db.queryOne('SELECT COUNT(*) AS cnt FROM projects'),
      db.query(
        `SELECT l.*, d.name AS division_name, m.name AS model_name, s.name AS source_name, c.name AS campaign_name
         FROM leads l
         LEFT JOIN business_divisions d ON d.id = l.business_division_id
         LEFT JOIN business_models m ON m.id = l.business_model_id
         LEFT JOIN lead_sources s ON s.id = l.lead_source_id
         LEFT JOIN campaigns c ON c.id = l.campaign_id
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
        step6_dev_requests: Number(step6DevRequests.cnt),
        final_projects_won: Number(finalProjectsWon.cnt),
      },
      recent_leads: recentLeads,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
