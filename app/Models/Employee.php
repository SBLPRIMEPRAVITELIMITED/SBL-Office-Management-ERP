<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Employee extends Model
{
    protected $fillable = [
        'user_id',
        'employee_code',
        'department',
        'designation',
        'primary_division_id',
        'is_available_for_calls',
        'is_available_for_dev',
        'shift_start',
        'shift_end',
        'max_active_leads',
    ];

    protected function casts(): array
    {
        return [
            'is_available_for_calls' => 'boolean',
            'is_available_for_dev' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function primaryDivision(): BelongsTo
    {
        return $this->belongsTo(BusinessDivision::class, 'primary_division_id');
    }
}
