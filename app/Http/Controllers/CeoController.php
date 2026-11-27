<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\BusinessDivision;
use App\Models\BusinessModel;
use App\Models\Campaign;
use App\Models\DeveloperAssignment;
use App\Models\Employee;
use App\Models\Lead;
use App\Models\Project;
use App\Models\Role;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\View\View;

class CeoController extends Controller
{
    public function dashboard(): View
    {
        $totalLeads = Lead::count();
        $wonProjectsCount = Project::count();
        $lostLeadsCount = Lead::where('lead_status', 'project_lost')->count();

        $sourceCounts = Lead::query()
            ->join('lead_sources', 'leads.lead_source_id', '=', 'lead_sources.id')
            ->select('lead_sources.code', DB::raw('COUNT(*) as total'))
            ->groupBy('lead_sources.code')
            ->pluck('total', 'code');

        $stats = [
            'total_leads' => $totalLeads,
            'today_leads' => Lead::whereDate('enquired_at', today())->count(),
            'whatsapp_leads' => (int) ($sourceCounts['whatsapp'] ?? 0),
            'facebook_leads' => (int) ($sourceCounts['facebook_lead_ad'] ?? 0),
            'instagram_leads' => (int) ($sourceCounts['instagram_lead_ad'] ?? 0),
            'google_leads' => (int) ($sourceCounts['google_ads'] ?? 0),
            'website_leads' => (int) ($sourceCounts['website_form'] ?? 0),
            'interested_leads' => Lead::whereIn('lead_status', ['interested', 'highly_interested', 'developer_discussion_requested', 'proposal_sent', 'negotiation', 'project_won'])->count(),
            'dev_discussion_requests' => DeveloperAssignment::count(),
            'projects_won' => $wonProjectsCount,
            'projects_lost' => $lostLeadsCount,
            'expected_revenue' => (float) Lead::whereNotIn('lead_status', ['not_interested', 'do_not_contact', 'project_lost'])->sum('expected_budget_amount'),
            'confirmed_revenue' => (float) Project::sum('confirmed_amount'),
            'marketing_expenses' => (float) Campaign::sum('spend'),
            'conversion_rate' => $totalLeads > 0 ? round(($wonProjectsCount / $totalLeads) * 100, 2) : 0.0,
        ];

        $divisionBreakdown = BusinessDivision::withCount('leads')
            ->withSum('leads', 'expected_budget_amount')
            ->orderBy('sort_order')
            ->get();

        $recentProjects = Project::with(['lead', 'division', 'salesExecutive', 'developer'])->latest('confirmed_at')->limit(8)->get();

        return view('ceo.dashboard', compact('stats', 'divisionBreakdown', 'recentProjects'));
    }

    public function divisions(): View
    {
        $divisions = BusinessDivision::with('models')->orderBy('sort_order')->get();

        return view('ceo.divisions', compact('divisions'));
    }

    public function storeDivision(Request $request, AuditLogger $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'code' => ['required', 'string', 'max:50', 'unique:business_divisions,code'],
            'description' => ['nullable', 'string'],
            'default_sla_minutes' => ['required', 'integer', 'min:1', 'max:120'],
            'requires_developer_option' => ['nullable', 'boolean'],
            'budget_ranges_text' => ['nullable', 'string'],
        ]);

        $budgetRanges = array_values(array_filter(array_map('trim', explode("\n", (string) ($validated['budget_ranges_text'] ?? '')))));

        $division = BusinessDivision::create([
            'code' => strtoupper(Str::slug($validated['code'], '_')),
            'name' => $validated['name'],
            'slug' => Str::slug($validated['name']),
            'description' => $validated['description'] ?? null,
            'default_sla_minutes' => $validated['default_sla_minutes'],
            'requires_developer_option' => $request->boolean('requires_developer_option'),
            'budget_ranges_json' => $budgetRanges ?: ['₹25,000 - ₹1,00,000', '₹1,00,000+'],
            'i18n_labels_json' => ['en' => $validated['name'], 'te' => $validated['name'], 'hi' => $validated['name']],
            'sort_order' => (BusinessDivision::max('sort_order') ?? 0) + 1,
            'is_active' => true,
        ]);

        $audit->logAudit('division.created', $division, [], $division->toArray());

        return back()->with('success', "Business Division '{$division->name}' added.");
    }

    public function toggleDivision(BusinessDivision $division, AuditLogger $audit): RedirectResponse
    {
        $old = ['is_active' => $division->is_active];
        $division->update(['is_active' => ! $division->is_active]);
        $audit->logAudit('division.toggled', $division, $old, ['is_active' => $division->is_active]);

        return back()->with('success', "Division '{$division->name}' status updated.");
    }

    public function storeBusinessModel(Request $request, AuditLogger $audit): RedirectResponse
    {
        $validated = $request->validate([
            'business_division_id' => ['required', 'exists:business_divisions,id'],
            'name' => ['required', 'string', 'max:150'],
            'description' => ['nullable', 'string'],
        ]);

        $model = BusinessModel::create([
            'business_division_id' => $validated['business_division_id'],
            'code' => strtoupper(Str::slug($validated['name'], '_')),
            'name' => $validated['name'],
            'slug' => Str::slug($validated['name']),
            'description' => $validated['description'] ?? null,
            'i18n_labels_json' => ['en' => $validated['name'], 'te' => $validated['name'], 'hi' => $validated['name']],
            'sort_order' => 99,
            'is_active' => true,
        ]);

        $audit->logAudit('business_model.created', $model, [], $model->toArray());

        return back()->with('success', "Project Category / Model '{$model->name}' added.");
    }

    public function employees(): View
    {
        $users = User::with(['roles', 'employee.primaryDivision'])->orderBy('id')->get();
        $roles = Role::orderBy('id')->get();
        $divisions = BusinessDivision::where('is_active', true)->orderBy('sort_order')->get();

        return view('ceo.employees', compact('users', 'roles', 'divisions'));
    }

    public function storeEmployee(Request $request, AuditLogger $audit): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'email' => ['required', 'email', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:30'],
            'password' => ['required', 'string', 'min:8'],
            'role_slug' => ['required', 'exists:roles,slug'],
            'department' => ['required', 'string', 'max:100'],
            'designation' => ['required', 'string', 'max:120'],
            'primary_division_id' => ['nullable', 'exists:business_divisions,id'],
            'is_available_for_calls' => ['nullable', 'boolean'],
            'is_available_for_dev' => ['nullable', 'boolean'],
        ]);

        $user = DB::transaction(function () use ($validated, $request) {
            $user = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'phone' => $validated['phone'] ?? null,
                'password' => Hash::make($validated['password']),
                'is_active' => true,
            ]);

            $role = Role::where('slug', $validated['role_slug'])->firstOrFail();
            $user->roles()->sync([$role->id]);

            Employee::create([
                'user_id' => $user->id,
                'employee_code' => sprintf('ZIP-EMP-%03d', $user->id),
                'department' => $validated['department'],
                'designation' => $validated['designation'],
                'primary_division_id' => $validated['primary_division_id'] ?? null,
                'is_available_for_calls' => $request->boolean('is_available_for_calls'),
                'is_available_for_dev' => $request->boolean('is_available_for_dev'),
            ]);

            return $user;
        });

        $audit->logAudit('employee.created', $user, [], ['email' => $user->email, 'role' => $validated['role_slug']]);

        return back()->with('success', "Employee '{$user->name}' created.");
    }

    public function toggleEmployee(User $user, AuditLogger $audit): RedirectResponse
    {
        $user->update(['is_active' => ! $user->is_active]);
        $audit->logAudit('employee.toggled', $user, [], ['is_active' => $user->is_active]);

        return back()->with('success', "Employee '{$user->name}' status updated.");
    }

    public function auditLogs(): View
    {
        $logs = AuditLog::with('user')->latest('created_at')->paginate(30);

        return view('ceo.audit_logs', compact('logs'));
    }
}
