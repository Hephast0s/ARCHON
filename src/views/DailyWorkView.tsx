import React, { useEffect, useState } from 'react';
import { Briefcase, CalendarClock, CheckCircle2, ClipboardList, Terminal } from 'lucide-react';
import type { ChallengeDefinition } from '../../shared/types';
import { apiFetch } from '../lib/api';

interface DailyWorkState {
  scenario: {
    id: string;
    title: string;
    role: string;
    org_name: string;
    industry: string;
    current_day: number;
    shift_summary: string;
  };
  tickets: Array<{
    id: string;
    day_introduced: number;
    title: string;
    category: string;
    priority: string;
    requester: string;
    description: string;
    acceptance_criteria_json: string;
    status: 'open' | 'in_progress' | 'completed';
    resolution_notes: string | null;
    linked_challenge_id: string | null;
  }>;
  activities: Array<{
    id: string;
    day_introduced: number;
    activity_type: string;
    title: string;
    stakeholder: string;
    details: string;
    status: 'pending' | 'acknowledged' | 'completed';
    response_notes: string | null;
  }>;
  handovers: Array<{
    id: number;
    day_number: number;
    handover_notes: string;
    open_ticket_count: number;
    completed_ticket_count: number;
    created_at: string;
  }>;
}

export const DailyWorkView: React.FC<{
  challenges: ChallengeDefinition[];
  onOpenChallenge: (c: ChallengeDefinition) => void;
  onStateChanged: () => void;
}> = ({ challenges, onOpenChallenge, onStateChanged }) => {
  const [state, setState] = useState<DailyWorkState | null>(null);
  const [handoverNotes, setHandoverNotes] = useState('');
  const [ticketNotes, setTicketNotes] = useState<Record<string, string>>({});
  const [activityNotes, setActivityNotes] = useState<Record<string, string>>({});

  const load = () => {
    apiFetch<DailyWorkState>('/api/daily-work').then(setState);
  };

  useEffect(() => {
    load();
  }, []);

  const handleUpdateTicket = async (
    ticketId: string,
    status: 'open' | 'in_progress' | 'completed'
  ) => {
    const res = await apiFetch<DailyWorkState>(
      `/api/daily-work/tickets/${encodeURIComponent(ticketId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          resolutionNotes: ticketNotes[ticketId] || undefined,
        }),
      }
    );
    setState(res);
    onStateChanged();
  };

  const handleUpdateActivity = async (
    activityId: string,
    status: 'pending' | 'acknowledged' | 'completed'
  ) => {
    const res = await apiFetch<DailyWorkState>(
      `/api/daily-work/activities/${encodeURIComponent(activityId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          responseNotes: activityNotes[activityId] || undefined,
        }),
      }
    );
    setState(res);
    onStateChanged();
  };

  const handleAdvanceDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state || handoverNotes.trim().length < 5) return;
    const res = await apiFetch<DailyWorkState>('/api/daily-work/advance-day', {
      method: 'POST',
      body: JSON.stringify({ scenarioId: state.scenario.id, handoverNotes }),
    });
    setState(res);
    setHandoverNotes('');
    onStateChanged();
  };

  if (!state) {
    return <div className="sys-panel rounded-md p-6 text-xs text-slate-400">Loading workday shift...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="sys-panel-active rounded-md p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-sky-400">
            {state.scenario.org_name} · {state.scenario.role}
          </div>
          <h2 className="text-lg font-semibold text-slate-100 mt-0.5">
            {state.scenario.title} — Day {state.scenario.current_day}
          </h2>
          <p className="text-xs text-slate-300 mt-1">{state.scenario.shift_summary}</p>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs">
          <div className="bg-slate-950 border border-slate-800 rounded px-3 py-2">
            Open: {state.tickets.filter((t) => t.status !== 'completed').length}
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded px-3 py-2 text-emerald-300">
            Completed: {state.tickets.filter((t) => t.status === 'completed').length}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-5">
          {/* Engineering Tickets */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-sky-400" />
              Persistent Shift Ticket Queue
            </h3>
            {state.tickets.map((t) => {
              const criteria = JSON.parse(t.acceptance_criteria_json) as string[];
              const linked = t.linked_challenge_id
                ? challenges.find((c) => c.id === t.linked_challenge_id)
                : undefined;
              return (
                <div key={t.id} className="sys-panel rounded-md p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-400 font-mono">
                        {t.id} · Day {t.day_introduced} · {t.priority} · Requested by {t.requester}
                      </div>
                      <h4 className="text-sm font-semibold text-slate-100 mt-0.5">{t.title}</h4>
                    </div>
                    <span
                      className={`text-xs font-mono ${
                        t.status === 'completed'
                          ? 'text-emerald-400'
                          : t.status === 'in_progress'
                            ? 'text-sky-400'
                            : 'text-amber-300'
                      }`}
                    >
                      {t.status.replace('_', ' ')}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300">{t.description}</p>
                  <ul className="text-xs text-slate-400 list-disc pl-4 space-y-0.5">
                    {criteria.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      placeholder="Add engineering resolution note..."
                      value={ticketNotes[t.id] ?? t.resolution_notes ?? ''}
                      onChange={(e) => setTicketNotes((m) => ({ ...m, [t.id]: e.target.value }))}
                      className="flex-1 min-w-[200px] bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                    />
                    {linked && (
                      <button
                        type="button"
                        onClick={() => onOpenChallenge(linked)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
                      >
                        <Terminal className="w-3.5 h-3.5" />
                        Open Lab
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleUpdateTicket(t.id, 'in_progress')}
                      className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                    >
                      In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateTicket(t.id, 'completed')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-medium"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Close Ticket
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Meetings, Change Requests & Peer Reviews */}
          {state.activities && state.activities.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-sky-400" />
                Operational Activities (Standups, CAB Reviews, PR Audits)
              </h3>
              {state.activities.map((act) => (
                <div key={act.id} className="sys-panel rounded-md p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-sky-400 mr-2">
                        [{act.activity_type.replace('_', ' ').toUpperCase()}]
                      </span>
                      <span className="font-semibold text-slate-100">{act.title}</span>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Day {act.day_introduced} · Stakeholder: {act.stakeholder}
                      </div>
                    </div>
                    <span className={`font-mono ${act.status === 'completed' ? 'text-emerald-400' : 'text-amber-300'}`}>
                      {act.status}
                    </span>
                  </div>
                  <p className="text-slate-300">{act.details}</p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      placeholder="Meeting / review sign-off note..."
                      value={activityNotes[act.id] ?? act.response_notes ?? ''}
                      onChange={(e) => setActivityNotes((m) => ({ ...m, [act.id]: e.target.value }))}
                      className="flex-1 min-w-[200px] bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateActivity(act.id, 'acknowledged')}
                      className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                    >
                      Acknowledge
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateActivity(act.id, 'completed')}
                      className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                    >
                      Sign Off
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-4">
          <form onSubmit={handleAdvanceDay} className="sys-panel rounded-md p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-sky-400" />
              End Workday &amp; Handover
            </h3>
            <p className="text-xs text-slate-400">
              All open tickets and completed operational reviews persist across shifts. Advancing day unlocks next-shift work items.
            </p>
            <textarea
              rows={3}
              required
              value={handoverNotes}
              onChange={(e) => setHandoverNotes(e.target.value)}
              placeholder="Summarize completed fixes, active incidents, and blockers for next shift..."
              className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-xs text-slate-100"
            />
            <button
              type="submit"
              className="w-full py-2 px-4 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
            >
              End Day {state.scenario.current_day} &amp; Advance Shift
            </button>
          </form>

          <div className="sys-panel rounded-md p-4 space-y-2.5">
            <h4 className="text-xs font-semibold text-slate-200">Handover History</h4>
            {state.handovers.length === 0 ? (
              <p className="text-xs text-slate-400">No shift handovers recorded yet.</p>
            ) : (
              state.handovers.map((h) => (
                <div key={h.id} className="p-2.5 rounded bg-slate-950/70 border border-slate-800 text-xs space-y-1">
                  <div className="font-mono text-sky-400">
                    Day {h.day_number} · Open {h.open_ticket_count} · Closed {h.completed_ticket_count}
                  </div>
                  <p className="text-slate-300">{h.handover_notes}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
