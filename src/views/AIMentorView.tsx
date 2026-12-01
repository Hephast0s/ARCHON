import React, { useEffect, useState } from 'react';
import { Bot, Shield } from 'lucide-react';
import type { AIRole } from '../../shared/types';
import { AIMentorDrawer } from '../components/AIMentorDrawer';
import { apiFetch } from '../lib/api';

const AI_ROLES: AIRole[] = [
  'Technical Mentor',
  'Interview Partner',
  'Lab Assistant',
  'Investigation Partner',
  'Code Reviewer',
  'Performance Analyst',
];

export const AIMentorView: React.FC = () => {
  const [roleMode, setRoleMode] = useState<AIRole>('Technical Mentor');
  const [aiStatus, setAiStatus] = useState<{
    available: boolean;
    keyConfigured: boolean;
    enabledByOwner: boolean;
    usedToday: number;
    dailyLimit: number;
    model: string;
  } | null>(null);
  const [conversations, setConversations] = useState<
    Array<{ id: string; role_mode: string; title: string; created_at: string }>
  >([]);

  useEffect(() => {
    apiFetch<{ status: typeof aiStatus; conversations: typeof conversations }>('/api/ai/status').then(
      (res) => {
        setAiStatus(res.status);
        setConversations(res.conversations);
      }
    );
  }, []);

  return (
    <div className="space-y-5">
      <div className="sys-panel rounded-md p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Bot className="w-5 h-5 text-sky-400" />
            AI Technical Mentor Workspace
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Five progressive assistance levels with automatic server-side secret redaction and independent operation fallback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            aria-label="Select AI Mentor Role"
            value={roleMode}
            onChange={(e) => setRoleMode(e.target.value as AIRole)}
            className="bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-slate-100"
          >
            {AI_ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>

          {aiStatus && (
            <div className="font-mono bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-300">
              Quota {aiStatus.usedToday}/{aiStatus.dailyLimit} ·{' '}
              <span className={aiStatus.available ? 'text-emerald-400' : 'text-amber-300'}>
                {aiStatus.available ? aiStatus.model : 'Offline / Quota Guard'}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 min-h-[420px]">
          <AIMentorDrawer contextType="general" roleMode={roleMode} aiAllowed={true} />
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="sys-panel rounded-md p-4 space-y-2 text-xs">
            <h3 className="font-semibold text-slate-100 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-sky-400" />
              Privacy &amp; Evaluation Controls
            </h3>
            <p className="text-slate-300 leading-relaxed">
              Outbound context automatically masks SSH private keys, API keys, Bearer tokens, AWS credentials, and database passwords prior to model invocation.
            </p>
            <p className="text-slate-400 leading-relaxed">
              AI-assisted lab attempts are explicitly flagged in Progress &amp; Analytics so independent competence remains distinct.
            </p>
          </div>

          <div className="sys-panel rounded-md p-4 space-y-2 text-xs">
            <h3 className="font-semibold text-slate-100">Recent Mentor Sessions</h3>
            {conversations.length === 0 ? (
              <p className="text-slate-400">No AI mentor conversations logged yet.</p>
            ) : (
              <div className="space-y-1.5">
                {conversations.map((c) => (
                  <div key={c.id} className="p-2 rounded bg-slate-950/70 border border-slate-800">
                    <div className="font-medium text-slate-200 truncate">{c.title}</div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {c.role_mode} · {c.created_at}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
