<?php

namespace App\Http\Controllers;

use App\Models\CallingTask;
use App\Models\Lead;
use App\Services\CallingSlaService;
use App\Services\Integrations\TelephonyProviderInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class TelecallerController extends Controller
{
    public function dashboard(Request $request): View
    {
        $user = $request->user();
        $isManagerOrCeo = $user->hasAnyRole(['ceo', 'sales_manager']);

        $baseQuery = CallingTask::with(['lead.division', 'lead.businessModel', 'lead.source', 'lead.campaign', 'telecaller'])
            ->when(! $isManagerOrCeo, fn ($q) => $q->where('assigned_telecaller_id', $user->id));

        $dueWithin10Min = (clone $baseQuery)->whereIn('status', ['pending', 'in_progress'])->where('is_overdue', false)->orderBy('due_at')->get();
        $overdueCalls = (clone $baseQuery)->where('status', 'overdue')->orderBy('due_at')->get();
        $completedCalls = (clone $baseQuery)->where('status', 'completed')->latest('call_completed_at')->limit(25)->get();

        $leadsBase = Lead::with(['division', 'businessModel', 'source'])
            ->when(! $isManagerOrCeo, fn ($q) => $q->where('assigned_telecaller_id', $user->id));

        $counts = [
            'new_leads' => (clone $leadsBase)->whereIn('lead_status', ['new', 'whatsapp_qualified'])->count(),
            'pending_calls' => $dueWithin10Min->count(),
            'overdue_calls' => $overdueCalls->count(),
            'completed_calls' => (clone $baseQuery)->where('status', 'completed')->count(),
            'interested' => (clone $leadsBase)->whereIn('lead_status', ['interested', 'highly_interested', 'developer_discussion_requested'])->count(),
            'not_interested' => (clone $leadsBase)->where('lead_status', 'not_interested')->count(),
            'callbacks' => (clone $leadsBase)->where('lead_status', 'callback_required')->count(),
        ];

        $callbackLeads = (clone $leadsBase)->where('lead_status', 'callback_required')->latest('updated_at')->limit(15)->get();
        $interestedLeads = (clone $leadsBase)->whereIn('lead_status', ['interested', 'highly_interested', 'developer_discussion_requested'])->latest('updated_at')->limit(15)->get();

        return view('telecaller.dashboard', compact('dueWithin10Min', 'overdueCalls', 'completedCalls', 'counts', 'callbackLeads', 'interestedLeads'));
    }

    public function queueJson(Request $request): JsonResponse
    {
        $user = $request->user();
        $isManagerOrCeo = $user->hasAnyRole(['ceo', 'sales_manager']);

        $tasks = CallingTask::with('lead')
            ->when(! $isManagerOrCeo, fn ($q) => $q->where('assigned_telecaller_id', $user->id))
            ->whereIn('status', ['pending', 'in_progress', 'overdue'])
            ->orderBy('due_at')
            ->get()
            ->map(fn ($t) => [
                'id' => $t->id,
                'lead_code' => $t->lead->lead_code,
                'customer_name' => $t->lead->customer_name,
                'due_at_iso' => $t->due_at->toIso8601String(),
                'remaining_seconds' => $t->remainingSeconds(),
                'status' => $t->status,
                'is_overdue' => $t->is_overdue,
            ]);

        return response()->json(['tasks' => $tasks]);
    }

    public function showLead(Lead $lead, TelephonyProviderInterface $telephony): View
    {
        $lead->load([
            'division',
            'businessModel',
            'source',
            'campaign',
            'whatsappMessages',
            'callingTasks' => fn ($q) => $q->latest('id'),
            'callLogs.telecaller',
        ]);

        $activeTask = $lead->callingTasks->firstWhere('status', '!=', 'completed') ?? $lead->callingTasks->first();
        $clickToCallUri = $telephony->buildClickToCallUri($lead->phone_e164);

        return view('telecaller.lead', compact('lead', 'activeTask', 'clickToCallUri'));
    }

    public function startCall(CallingTask $task, Request $request, CallingSlaService $sla): RedirectResponse
    {
        $sla->startCall($task, $request->user());

        return back()->with('success', 'Call timer started. Please log the call outcome after speaking with the customer.');
    }

    public function completeCall(CallingTask $task, Request $request, CallingSlaService $sla): RedirectResponse
    {
        $validated = $request->validate([
            'outcome' => ['required', 'in:interested,highly_interested,need_more_info,callback_required,not_interested,no_answer,invalid_number,do_not_contact'],
            'is_project_interested' => ['nullable', 'boolean'],
            'is_price_acceptable' => ['nullable', 'boolean'],
            'expected_budget' => ['nullable', 'numeric', 'min:0'],
            'developer_discussion_required' => ['required', 'boolean'],
            'additional_requirements' => ['nullable', 'string'],
            'notes' => ['nullable', 'string'],
            'callback_at' => ['nullable', 'date'],
            'recording_file' => ['nullable', 'file', 'mimes:mp3,wav,m4a,ogg', 'max:20480'],
        ]);

        if ($request->hasFile('recording_file')) {
            $validated['recording_path'] = $request->file('recording_file')->store('call-recordings', 'local');
        }

        $sla->completeCall($task, $request->user(), $validated);

        $msg = $validated['developer_discussion_required']
            ? 'Call logged! Lead automatically escalated to Developer Dashboard (Developer Discussion Requested).'
            : 'Call outcome recorded successfully.';

        return redirect()->route('telecaller.dashboard')->with('success', $msg);
    }
}
