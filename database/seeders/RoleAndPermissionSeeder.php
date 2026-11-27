<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use Illuminate\Database\Seeder;

class RoleAndPermissionSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = [
            ['slug' => 'ceo.dashboard', 'module' => 'ceo', 'name' => 'View CEO Command Center'],
            ['slug' => 'divisions.manage', 'module' => 'divisions', 'name' => 'Manage Business Divisions & Models'],
            ['slug' => 'employees.manage', 'module' => 'employees', 'name' => 'Manage Employees & Roles'],
            ['slug' => 'integrations.manage', 'module' => 'integrations', 'name' => 'Manage API Integrations'],
            ['slug' => 'audit.view', 'module' => 'audit', 'name' => 'View Audit & Webhook Logs'],
            ['slug' => 'marketing.dashboard', 'module' => 'marketing', 'name' => 'View Digital Marketing Dashboard'],
            ['slug' => 'campaigns.manage', 'module' => 'marketing', 'name' => 'Manage Marketing Campaigns'],
            ['slug' => 'leads.view', 'module' => 'leads', 'name' => 'View Leads & Conversations'],
            ['slug' => 'leads.create', 'module' => 'leads', 'name' => 'Create Manual Leads'],
            ['slug' => 'telecaller.dashboard', 'module' => 'telecaller', 'name' => 'Work 10-Min Calling SLA Queue'],
            ['slug' => 'sales.escalations', 'module' => 'sales', 'name' => 'Manage Overdue SLA Escalations & Reassignments'],
            ['slug' => 'sales.dashboard', 'module' => 'sales', 'name' => 'Manage Quotations & Sales Finalization'],
            ['slug' => 'developer.dashboard', 'module' => 'developer', 'name' => 'Handle Developer Discussions & Requirements'],
            ['slug' => 'finance.dashboard', 'module' => 'finance', 'name' => 'Manage Payments & Revenue Ledger'],
        ];

        $permissionMap = [];
        foreach ($permissions as $item) {
            $perm = Permission::updateOrCreate(['slug' => $item['slug']], $item);
            $permissionMap[$item['slug']] = $perm->id;
        }

        $roles = [
            [
                'slug' => 'ceo',
                'name' => 'CEO / Super Admin',
                'description' => 'Full executive control across all departments, divisions, integrations and reports.',
                'dashboard_route' => 'ceo.dashboard',
                'permissions' => array_keys($permissionMap),
            ],
            [
                'slug' => 'digital_marketing_manager',
                'name' => 'Digital Marketing Manager',
                'description' => 'Manages Meta, Google Ads, marketing team assignments and campaign ROI.',
                'dashboard_route' => 'marketing.dashboard',
                'permissions' => ['marketing.dashboard', 'campaigns.manage', 'integrations.manage', 'leads.view'],
            ],
            [
                'slug' => 'digital_marketing_employee',
                'name' => 'Digital Marketing Employee',
                'description' => 'Executes assigned Facebook, Instagram and Google Ads campaigns.',
                'dashboard_route' => 'marketing.dashboard',
                'permissions' => ['marketing.dashboard', 'campaigns.manage', 'leads.view'],
            ],
            [
                'slug' => 'sales_manager',
                'name' => 'Sales Manager',
                'description' => 'Oversees 10-minute SLA compliance, escalations, telecallers and sales pipeline.',
                'dashboard_route' => 'sales.dashboard',
                'permissions' => ['telecaller.dashboard', 'sales.escalations', 'sales.dashboard', 'leads.view', 'leads.create'],
            ],
            [
                'slug' => 'sales_telecaller',
                'name' => 'Sales Telecaller',
                'description' => 'Handles 10-minute calling tasks, logs outcomes and triggers developer discussions.',
                'dashboard_route' => 'telecaller.dashboard',
                'permissions' => ['telecaller.dashboard', 'leads.view', 'leads.create'],
            ],
            [
                'slug' => 'sales_executive',
                'name' => 'Sales Executive',
                'description' => 'Prepares quotations, negotiates deals and confirms winning projects.',
                'dashboard_route' => 'sales.dashboard',
                'permissions' => ['sales.dashboard', 'leads.view', 'leads.create'],
            ],
            [
                'slug' => 'developer',
                'name' => 'Developer',
                'description' => 'Discusses technical scope with customers, documents requirements and submits proposals.',
                'dashboard_route' => 'developer.dashboard',
                'permissions' => ['developer.dashboard', 'leads.view'],
            ],
            [
                'slug' => 'finance_employee',
                'name' => 'Finance Employee',
                'description' => 'Tracks project advances, payments and marketing spend reconciliation.',
                'dashboard_route' => 'finance.dashboard',
                'permissions' => ['finance.dashboard', 'leads.view'],
            ],
        ];

        foreach ($roles as $roleData) {
            $permSlugs = $roleData['permissions'];
            unset($roleData['permissions']);

            $role = Role::updateOrCreate(['slug' => $roleData['slug']], $roleData);
            $role->permissions()->sync(array_map(fn ($s) => $permissionMap[$s], $permSlugs));
        }
    }
}
