<?php

namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\Payment;
use App\Models\Project;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class FinanceController extends Controller
{
    public function dashboard(): View
    {
        $projects = Project::with(['lead', 'division', 'payments'])->latest('confirmed_at')->get();
        $payments = Payment::with(['project', 'lead', 'recorder'])->latest('paid_at')->limit(25)->get();

        $totals = [
            'confirmed_revenue' => (float) $projects->sum('confirmed_amount'),
            'received_payments' => (float) Payment::where('status', 'verified')->sum('amount'),
            'marketing_spend' => (float) Campaign::sum('spend'),
        ];
        $totals['pending_receivables'] = max(0, $totals['confirmed_revenue'] - $totals['received_payments']);

        return view('finance.dashboard', compact('projects', 'payments', 'totals'));
    }

    public function recordPayment(Request $request, AuditLogger $audit): RedirectResponse
    {
        $validated = $request->validate([
            'project_id' => ['required', 'exists:projects,id'],
            'payment_type' => ['required', 'in:advance,milestone,final,refund'],
            'amount' => ['required', 'numeric', 'min:1'],
            'payment_method' => ['required', 'string', 'max:50'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string'],
        ]);

        $project = Project::findOrFail($validated['project_id']);

        $payment = Payment::create($validated + [
            'lead_id' => $project->lead_id,
            'recorded_by_user_id' => $request->user()->id,
            'currency' => 'INR',
            'status' => 'verified',
            'paid_at' => now(),
        ]);

        $paidTotal = (float) $project->payments()->where('status', 'verified')->sum('amount');
        $project->update([
            'advance_payment_status' => $paidTotal >= (float) $project->confirmed_amount ? 'paid' : 'partial',
        ]);

        $audit->logLeadActivity(
            $project->lead,
            'payment_recorded',
            'Payment recorded: ₹'.number_format((float) $payment->amount, 2),
            "Type: {$payment->payment_type} ({$payment->payment_method})"
        );

        return back()->with('success', 'Payment recorded and project payment status updated.');
    }
}
