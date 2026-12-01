import React, { useEffect, useState } from 'react';
import { Award, BarChart3, Check, Clock, Flame, Plus } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface AnalyticsPayload {
  rank: { level: string; averageMastery: number; systemRank: string };
  domains: Array<{ id: string; name: string; specializationScore: number }>;
  verifications: Array<{
    id: string;
    challenge_title: string;
    domain_id: string;
    weighted_total: number;
    outcome_classification: string;
    passed: number;
    ai_assisted: number;
    created_at: string;
  }>;
  assessmentAttempts: Array<{
    id: string;
    domain_id: string;
    score: number;
    correct_count: number;
    total_questions: number;
    created_at: string;
  }>;
  achievements: Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    unlocked: number;
    evidence: string | null;
  }>;
  auditEvents: Array<{ id: number; event_type: string; target: string | null; created_at: string }>;
}

export const AnalyticsView: React.FC = () => {
  const [data, setData] = useState<AnalyticsPayload | null>(null);

  useEffect(() => {
    apiFetch<AnalyticsPayload>('/api/analytics').then(setData);
  }, []);

  if (!data) {
    return <div className="sys-panel rounded-md p-6 text-xs text-slate-400">Loading analytics...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="sys-panel rounded-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-400" />
            Competence Analytics &amp; Verification History
          </h2>
          <span className="font-mono text-xs text-sky-300">
            Rank {data.rank.systemRank} · {data.rank.level} ({data.rank.averageMastery}%)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {data.domains.map((d) => (
            <div key={d.id} className="p-3 rounded bg-slate-950/70 border border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-200">{d.name}</span>
              <span className="font-mono tabular-nums text-sky-300 font-semibold">{d.specializationScore}%</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="sys-panel rounded-md p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Practical Lab Verifications</h3>
          {data.verifications.length === 0 ? (
            <p className="text-xs text-slate-400">No practical lab verifications recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-800/80 text-xs">
              {data.verifications.map((v) => (
                <div key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-200">{v.challenge_title}</div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {v.outcome_classification.replace(/_/g, ' ')} · {v.ai_assisted ? 'AI Assisted' : 'Independent'}
                    </div>
                  </div>
                  <span className={`font-mono font-semibold tabular-nums ${v.passed ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {Math.round(v.weighted_total)}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="sys-panel rounded-md p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-sky-400" />
            Technical Achievements
          </h3>
          <div className="space-y-2">
            {data.achievements.map((a) => (
              <div
                key={a.id}
                className={`p-3 rounded border text-xs ${
                  a.unlocked ? 'bg-sky-950/30 border-sky-500/40' : 'bg-slate-950/60 border-slate-800 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between font-medium text-slate-100">
                  <span>{a.title}</span>
                  <span className="font-mono text-[11px] text-sky-300">
                    {a.unlocked ? 'Unlocked' : 'Locked'}
                  </span>
                </div>
                <p className="text-slate-400 mt-0.5">{a.description}</p>
                {a.evidence && <p className="text-emerald-300 font-mono text-[11px] mt-1">{a.evidence}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface RevisionItem {
  id: string;
  skill_id: string;
  domain_id: string;
  skill_name: string;
  domain_name: string;
  mastery_score: number;
  topic: string;
  reason: string;
  priority: string;
  status: string;
  interval_days: number;
  due_at: string;
}

export const RevisionCenterView: React.FC<{
  domains: Array<{ id: string; name: string }>;
  onUpdated: () => void;
}> = ({ domains, onUpdated }) => {
  const [items, setItems] = useState<RevisionItem[]>([]);
  const [topic, setTopic] = useState('');
  const [domainId, setDomainId] = useState('linux');

  const load = () => {
    apiFetch<{ items: RevisionItem[] }>('/api/revisions').then((r) => setItems(r.items));
  };

  useEffect(() => {
    load();
  }, []);

  const handleAction = async (id: string, action: 'accept' | 'postpone' | 'complete') => {
    await apiFetch(`/api/revisions/${encodeURIComponent(id)}/action`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    load();
    onUpdated();
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (topic.trim().length < 3) return;
    await apiFetch('/api/revisions/custom', {
      method: 'POST',
      body: JSON.stringify({ domainId, skillId: 'linux-systemd', topic }),
    });
    setTopic('');
    load();
    onUpdated();
  };

  return (
    <div className="space-y-5">
      <div className="sys-panel rounded-md p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Flame className="w-5 h-5 text-sky-400" />
            Smart Revision &amp; Spaced Repetition Center
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Automatically surfaces weak concepts, missed questions, and decaying practical skills with explicit recommendation rationale.
          </p>
        </div>

        <form onSubmit={handleCreateCustom} className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Custom revision domain"
            value={domainId}
            onChange={(e) => setDomainId(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
          >
            {domains.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Schedule custom topic..."
            className="bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Topic
          </button>
        </form>
      </div>

      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.id} className="sys-panel rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="text-xs font-mono text-sky-400">
                {item.domain_name} · {item.skill_name} ({Math.round(item.mastery_score)}%) · Priority {item.priority} · {item.status}
              </div>
              <h3 className="text-sm font-semibold text-slate-100">{item.topic}</h3>
              <p className="text-xs text-slate-300">Why recommended: {item.reason}</p>
              <div className="text-[11px] text-slate-500 font-mono">
                Interval: {item.interval_days} day(s)
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {item.status !== 'accepted' && item.status !== 'completed' && (
                <button
                  type="button"
                  onClick={() => handleAction(item.id, 'accept')}
                  className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
                >
                  Accept
                </button>
              )}
              {item.status !== 'completed' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleAction(item.id, 'postpone')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-xs text-slate-300"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    Postpone
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAction(item.id, 'complete')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-xs text-white font-medium"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Mark Reviewed
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
