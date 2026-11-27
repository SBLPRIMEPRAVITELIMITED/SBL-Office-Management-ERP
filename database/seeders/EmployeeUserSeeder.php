<?php

namespace Database\Seeders;

use App\Models\BusinessDivision;
use App\Models\Employee;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class EmployeeUserSeeder extends Seeder
{
    public function run(): void
    {
        $itDivisionId = BusinessDivision::where('code', 'IT_SERVICES')->value('id');

        $staff = [
            [
                'name' => 'Zippy CEO',
                'email' => 'ceo@zippyenterprises.in',
                'phone' => '+919000000001',
                'role' => 'ceo',
                'code' => 'ZIP-EMP-001',
                'department' => 'Executive',
                'designation' => 'Chief Executive Officer',
                'calls' => false,
                'dev' => false,
            ],
            [
                'name' => 'Marketing Manager',
                'email' => 'marketing.manager@zippyenterprises.in',
                'phone' => '+919000000002',
                'role' => 'digital_marketing_manager',
                'code' => 'ZIP-EMP-002',
                'department' => 'Digital Marketing',
                'designation' => 'Digital Marketing Manager',
                'calls' => false,
                'dev' => false,
            ],
            [
                'name' => 'Marketing Specialist',
                'email' => 'marketing@zippyenterprises.in',
                'phone' => '+919000000003',
                'role' => 'digital_marketing_employee',
                'code' => 'ZIP-EMP-003',
                'department' => 'Digital Marketing',
                'designation' => 'Performance Marketer',
                'calls' => false,
                'dev' => false,
            ],
            [
                'name' => 'Sales Manager',
                'email' => 'sales.manager@zippyenterprises.in',
                'phone' => '+919000000004',
                'role' => 'sales_manager',
                'code' => 'ZIP-EMP-004',
                'department' => 'Sales',
                'designation' => 'Sales Operations Manager',
                'calls' => true,
                'dev' => false,
            ],
            [
                'name' => 'Telecaller Team Member',
                'email' => 'telecaller@zippyenterprises.in',
                'phone' => '+919000000005',
                'role' => 'sales_telecaller',
                'code' => 'ZIP-EMP-005',
                'department' => 'Sales Calling',
                'designation' => 'Sales Telecaller',
                'calls' => true,
                'dev' => false,
            ],
            [
                'name' => 'Sales Executive',
                'email' => 'sales.exec@zippyenterprises.in',
                'phone' => '+919000000006',
                'role' => 'sales_executive',
                'code' => 'ZIP-EMP-006',
                'department' => 'Sales',
                'designation' => 'Senior Sales Executive',
                'calls' => false,
                'dev' => false,
            ],
            [
                'name' => 'Lead Software Developer',
                'email' => 'developer@zippyenterprises.in',
                'phone' => '+919000000007',
                'role' => 'developer',
                'code' => 'ZIP-EMP-007',
                'department' => 'Engineering',
                'designation' => 'Senior Solution Developer',
                'calls' => false,
                'dev' => true,
            ],
            [
                'name' => 'Finance Officer',
                'email' => 'finance@zippyenterprises.in',
                'phone' => '+919000000008',
                'role' => 'finance_employee',
                'code' => 'ZIP-EMP-008',
                'department' => 'Finance',
                'designation' => 'Accounts & Finance Executive',
                'calls' => false,
                'dev' => false,
            ],
        ];

        foreach ($staff as $member) {
            $user = User::updateOrCreate(
                ['email' => $member['email']],
                [
                    'name' => $member['name'],
                    'phone' => $member['phone'],
                    'password' => Hash::make('Zippy@2026!'),
                    'is_active' => true,
                    'preferred_theme' => 'light',
                ]
            );

            $role = Role::where('slug', $member['role'])->first();
            if ($role) {
                $user->roles()->sync([$role->id]);
            }

            Employee::updateOrCreate(
                ['user_id' => $user->id],
                [
                    'employee_code' => $member['code'],
                    'department' => $member['department'],
                    'designation' => $member['designation'],
                    'primary_division_id' => $itDivisionId,
                    'is_available_for_calls' => $member['calls'],
                    'is_available_for_dev' => $member['dev'],
                    'shift_start' => '09:00:00',
                    'shift_end' => '21:00:00',
                    'max_active_leads' => 25,
                ]
            );
        }
    }
}
