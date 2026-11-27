<?php

namespace App\Http\Controllers;

use App\Models\BusinessDivision;
use App\Models\CallingTask;
use App\Models\Campaign;
use App\Models\DeveloperAssignment;
use App\Models\Lead;
use App\Models\Project;
use Illuminate\Http\Request;
use Illuminate\View\View;

class HomeController extends Controller
{
    /**
     * Company App Home Page with "Leads & Sales Management" as a clean module box option.
     */
    public function companyHome(Request $request): View
    {
        $user = $request->user()->load('roles', 'employee');

        $summary = [
            'today_leads' => Lead::whereDate('enquired_at', today())->count(),
            'total_leads' => Lead::count(),
            'calls_due_10m' => CallingTask::whereIn('status', ['pending', 'in_progress'])->count(),
            'overdue_calls' => CallingTask::where('status', 'overdue')->count(),
            'dev_discussions' => DeveloperAssignment::whereNotIn('status', ['project_won', 'project_lost'])->count(),
            'active_projects' => Project::count(),
            'active_campaigns' => Campaign::where('status', 'active')->count(),
            'divisions_count' => BusinessDivision::where('is_active', true)->count(),
        ];

        $roleDashboardRoute = $user->primaryRole()?->dashboard_route ?? 'leads.automation';
        $extraModules = collect(config('zippy_modules.modules', []))
            ->filter(fn (array $mod) => $mod['key'] !== 'leads_sales')
            ->filter(fn (array $mod) => in_array('*', $mod['roles'] ?? [], true) || $user->isCeo() || $user->hasAnyRole($mod['roles'] ?? []))
            ->values();

        return view('home.company', compact('user', 'summary', 'roleDashboardRoute', 'extraModules'));
    }

    /**
     * Entry hub inside the "Leads & Sales Management" module showing the 7-Step Automation Workflow.
     */
    public function leadsAutomationHub(Request $request): View
    {
        $user = $request->user()->load('roles');

        $pipeline = [
            'step1_campaigns' => Campaign::where('status', 'active')->count(),
            'step2_leads' => Lead::count(),
            'step3_whatsapp_qualified' => Lead::where('qualification_status', 'qualified')->count(),
            'step4_calling_pending' => CallingTask::whereIn('status', ['pending', 'in_progress', 'overdue'])->count(),
            'step4_calling_overdue' => CallingTask::where('status', 'overdue')->count(),
            'step5_sales_interested' => Lead::whereIn('lead_status', ['interested', 'highly_interested', 'proposal_sent', 'negotiation'])->count(),
            'step6_dev_requests' => DeveloperAssignment::whereNotIn('status', ['project_won', 'project_lost'])->count(),
            'final_projects_won' => Project::count(),
        ];

        $recentLeads = Lead::with(['division', 'businessModel', 'source', 'campaign'])
            ->latest('enquired_at')
            ->limit(10)
            ->get();

        return view('home.leads_hub', compact('user', 'pipeline', 'recentLeads'));
    }
}
