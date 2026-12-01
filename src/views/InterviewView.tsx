import React, { useEffect, useState } from 'react';
import { MessageSquare, Play, Send } from 'lucide-react';
import type { SeniorityLevel } from '../../shared/types';
import { apiFetch } from '../lib/api';

interface InterviewTurn {
  id: number;
  turn_index: number;
  question_type: string;
  prompt: string;
  user_answer: string | null;
  score: number | null;
  feedback: string | null;
  follow_up_reason: string | null;
}

interface InterviewSession {
  id: string;
  domain_id: string;
  role: string;
  seniority: SeniorityLevel;
  mode: string;
  status: 'in_progress' | 'completed';
  current_turn: number;
  total_turns: number;
  overall_score: number | null;
  weaknesses: string[];
  dimensions?: {
    technicalCorrectness: number;
    depth: number;
    reasoning: number;
    communication: number;
    securityAwareness: number;
    problemSolving: number;
  } | null;
  report_summary: string | null;
  turns: InterviewTurn[];
}

export const InterviewView: React.FC<{ domains: Array<{ id: string; name: string }> }> = ({
  domains,
}) => {
  const [domainId, setDomainId] = useState('linux');
  const [role, setRole] = useState('Site Reliability Engineer');
  const [seniority, setSeniority] = useState<SeniorityLevel>('Senior');
  const [mode, setMode] = useState<'full' | 'theoretical' | 'practical' | 'role_specific' | 'troubleshooting'>('full');
  const [sessions, setSessions] = useState<
    Array<{ id: string; domain_id: string; role: string; seniority: string; status: string; overall_score: number | null }>
  >([]);
  const [active, setActive] = useState<InterviewSession | null>(null);
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);

  const loadHistory = () => {
    apiFetch<{ sessions: typeof sessions }>('/api/interviews').then((r) => setSessions(r.sessions));
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ session: InterviewSession }>('/api/interviews/start', {
        method: 'POST',
        body: JSON.stringify({ domainId, role, seniority, mode }),
      });
      setActive(res.session);
      setAnswer('');
      loadHistory();
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitTurn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !answer.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ session: InterviewSession }>(
        `/api/interviews/${encodeURIComponent(active.id)}/answer`,
        {
          method: 'POST',
          body: JSON.stringify({ answer }),
        }
      );
      setActive(res.session);
      setAnswer('');
      loadHistory();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="sys-panel rounded-md p-5">
        <h2 className="text-lg font-semibold text-slate-100 mb-1">Technical Interview Simulator</h2>
        <p className="text-xs text-slate-400 mb-4">
          Adaptive 4–6 turn technical interviews calibrated by seniority &amp; mode, scored across six engineering competency dimensions.
        </p>
        <form onSubmit={handleStart} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label htmlFor="int-domain" className="block text-xs text-slate-300 mb-1">Domain</label>
            <select
              id="int-domain"
              value={domainId}
              onChange={(e) => setDomainId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100"
            >
              {domains.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="int-role" className="block text-xs text-slate-300 mb-1">Target Role</label>
            <input
              id="int-role"
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="int-seniority" className="block text-xs text-slate-300 mb-1">Seniority</label>
            <select
              id="int-seniority"
              value={seniority}
              onChange={(e) => setSeniority(e.target.value as SeniorityLevel)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100"
            >
              <option value="Junior">Junior (4 turns)</option>
              <option value="Mid-Level">Mid-Level (4 turns)</option>
              <option value="Senior">Senior (5 turns)</option>
              <option value="Lead">Lead (6 turns)</option>
            </select>
          </div>
          <div>
            <label htmlFor="int-mode" className="block text-xs text-slate-300 mb-1">Track Mode</label>
            <select
              id="int-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100"
            >
              <option value="full">Full Loop</option>
              <option value="theoretical">Theoretical Deep-Dive</option>
              <option value="practical">Practical System Design</option>
              <option value="role_specific">Role-Specific</option>
              <option value="troubleshooting">Troubleshooting Incident</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
          >
            <Play className="w-3.5 h-3.5" />
            Start Interview
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 space-y-4">
          {!active ? (
            <div className="sys-panel rounded-md p-8 text-center text-xs text-slate-400">
              Start a new interview session above or resume a past interview report from the history list.
            </div>
          ) : (
            <div className="sys-panel-active rounded-md p-5 space-y-4">
              <div className="flex items-center justify-between text-xs border-b sys-divider pb-3">
                <span className="font-semibold text-slate-100">
                  {active.seniority} {active.role} · {active.domain_id} ({active.mode})
                </span>
                <span className="font-mono text-sky-300">
                  {active.status === 'completed'
                    ? `Final Score: ${active.overall_score}%`
                    : `Turn ${active.current_turn} of ${active.total_turns || 5}`}
                </span>
              </div>

              <div className="space-y-4">
                {active.turns.map((t) => (
                  <div key={t.id} className="space-y-2 border-b sys-divider pb-3 last:border-b-0">
                    <div className="text-[11px] font-mono text-sky-400">
                      Turn {t.turn_index} · {t.question_type}
                      {t.follow_up_reason ? ` — ${t.follow_up_reason}` : ''}
                    </div>
                    <p className="text-sm text-slate-100 leading-relaxed">{t.prompt}</p>
                    {t.user_answer && (
                      <div className="bg-slate-950/80 border border-slate-800 rounded p-3 text-xs space-y-1.5">
                        <div className="text-slate-300">{t.user_answer}</div>
                        <div className="text-emerald-300 font-mono">
                          Rubric Score: {t.score}% — {t.feedback}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {active.status === 'in_progress' ? (
                <form onSubmit={handleSubmitTurn} className="space-y-2 pt-2">
                  <label htmlFor="interview-answer" className="block text-xs text-slate-300">
                    Your Technical Response
                  </label>
                  <textarea
                    id="interview-answer"
                    rows={4}
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder="Explain the mechanism, diagnostic commands, trade-offs, and security mitigation..."
                    className="w-full bg-slate-950 border border-slate-800 rounded p-3 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    disabled={busy || answer.trim().length < 3}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Submit Answer
                  </button>
                </form>
              ) : (
                <div className="p-4 rounded bg-slate-950 border border-sky-500/30 space-y-3 text-xs">
                  <div className="font-semibold text-sky-300">Final Interview Report &amp; 6-Dimension Breakdown</div>
                  <p className="text-slate-200">{active.report_summary}</p>
                  {active.dimensions && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[11px]">
                      <div className="p-2 rounded bg-slate-900 border border-slate-800">Correctness: {active.dimensions.technicalCorrectness}%</div>
                      <div className="p-2 rounded bg-slate-900 border border-slate-800">Depth: {active.dimensions.depth}%</div>
                      <div className="p-2 rounded bg-slate-900 border border-slate-800">Reasoning: {active.dimensions.reasoning}%</div>
                      <div className="p-2 rounded bg-slate-900 border border-slate-800">Communication: {active.dimensions.communication}%</div>
                      <div className="p-2 rounded bg-slate-900 border border-slate-800">Security: {active.dimensions.securityAwareness}%</div>
                      <div className="p-2 rounded bg-slate-900 border border-slate-800">Problem-Solving: {active.dimensions.problemSolving}%</div>
                    </div>
                  )}
                  <p className="text-amber-300">Identified Weaknesses: {active.weaknesses.join('; ')}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 sys-panel rounded-md p-4 space-y-3">
          <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
            Recent Interview Sessions
          </h3>
          {sessions.length === 0 ? (
            <p className="text-xs text-slate-400">No interview sessions recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() =>
                    apiFetch<{ session: InterviewSession }>(`/api/interviews/${encodeURIComponent(s.id)}`).then(
                      (r) => setActive(r.session)
                    )
                  }
                  className="w-full text-left p-2.5 rounded bg-slate-950/70 border border-slate-800 hover:border-sky-500/40 text-xs"
                >
                  <div className="font-medium text-slate-200">
                    {s.seniority} {s.role}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                    {s.domain_id} · {s.status} {s.overall_score !== null ? `· ${s.overall_score}%` : ''}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
