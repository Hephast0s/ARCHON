import React, { useEffect, useState } from 'react';
import { Server, Terminal, Trash2 } from 'lucide-react';
import type { ChallengeDefinition, LabSessionInfo, ProviderCapability } from '../../shared/types';
import { apiFetch } from '../lib/api';

export const ChallengeLibraryView: React.FC<{
  challenges: ChallengeDefinition[];
  domains: Array<{ id: string; name: string }>;
  onOpenChallenge: (c: ChallengeDefinition) => void;
}> = ({ challenges, domains, onOpenChallenge }) => {
  const [domainFilter, setDomainFilter] = useState('all');
  const [labTypeFilter, setLabTypeFilter] = useState('all');

  const filtered = challenges.filter((c) => {
    if (domainFilter !== 'all' && c.domainId !== domainFilter) return false;
    if (labTypeFilter !== 'all' && c.labType !== labTypeFilter) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="sys-panel rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Technical Challenge Library</h2>
          <p className="text-xs text-slate-400">
            Pre-configured troubleshooting, build-from-scratch architecture, and hybrid operational challenges.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter challenges by domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
          >
            <option value="all">All Domains</option>
            {domains.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>

          <select
            aria-label="Filter challenges by laboratory model"
            value={labTypeFilter}
            onChange={(e) => setLabTypeFilter(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
          >
            <option value="all">All Lab Types</option>
            <option value="preconfigured">Pre-configured</option>
            <option value="build_from_scratch">Build from Scratch</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((c) => (
          <div key={c.id} className="sys-panel rounded-md p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="text-xs text-slate-400 font-mono">
                {c.domainId} · {c.labType.replace(/_/g, ' ')} · {c.runtimeProfile} · {c.difficulty}
              </div>
              <h3 className="text-base font-semibold text-slate-100">{c.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{c.description}</p>
              <div className="text-[11px] text-slate-400">
                Technologies: {c.technologies.join(' · ')}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenChallenge(c)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
            >
              <Terminal className="w-3.5 h-3.5" />
              Launch Workspace
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export const LabsView: React.FC<{
  challenges: ChallengeDefinition[];
  onResumeSession: (challenge: ChallengeDefinition, session: LabSessionInfo) => void;
}> = ({ challenges, onResumeSession }) => {
  const [sessions, setSessions] = useState<Array<LabSessionInfo & { challenge_title?: string }>>([]);
  const [providers, setProviders] = useState<ProviderCapability[]>([]);

  const load = () => {
    apiFetch<{ sessions: Array<LabSessionInfo & { challenge_title?: string }>; providers: ProviderCapability[] }>(
      '/api/labs/sessions'
    ).then((r) => {
      setSessions(r.sessions);
      setProviders(r.providers);
    });
  };

  useEffect(() => {
    load();
  }, []);

  const handleTerminate = async (id: string) => {
    await apiFetch(`/api/labs/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-5">
      <div className="sys-panel rounded-md p-5 space-y-3">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <Server className="w-4 h-4 text-sky-400" />
          Lab Plane Runtime Providers &amp; Isolation Status
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {providers.map((p) => (
            <div key={p.provider} className="p-3 rounded bg-slate-950/70 border border-slate-800 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-100">{p.provider}</span>
                <span className={`font-mono text-[11px] ${p.available ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {p.available ? 'Active' : 'Host Daemon Required'}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">{p.runtimeProfile}</div>
              <p className="text-[11px] text-slate-300 leading-relaxed">{p.detail}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="sys-panel rounded-md p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-100">Laboratory Sessions</h3>
        {sessions.length === 0 ? (
          <p className="text-xs text-slate-400">
            No laboratory sessions provisioned yet. Open any challenge to spin up an isolated sandbox.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-slate-400 border-b sys-divider">
                <tr>
                  <th className="text-left py-2 pr-4">Session ID</th>
                  <th className="text-left py-2 pr-4">Challenge</th>
                  <th className="text-left py-2 pr-4">Provider</th>
                  <th className="text-left py-2 pr-4">State</th>
                  <th className="text-right py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {sessions.map((s) => {
                  const chId = (s as unknown as { challenge_id?: string }).challenge_id || s.challengeId;
                  const ch = challenges.find((c) => c.id === chId);
                  return (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-4 font-mono text-sky-300">{s.id}</td>
                      <td className="py-2.5 pr-4 text-slate-200">{s.challenge_title || chId}</td>
                      <td className="py-2.5 pr-4 text-slate-400">{s.provider}</td>
                      <td className="py-2.5 pr-4 font-mono text-slate-200">{s.state}</td>
                      <td className="py-2.5 text-right space-x-2">
                        {ch && s.state !== 'Expired' && (
                          <button
                            type="button"
                            onClick={() => onResumeSession(ch, { ...s, challengeId: chId })}
                            className="px-2.5 py-1 rounded bg-sky-500 text-slate-950 font-semibold text-[11px]"
                          >
                            Attach
                          </button>
                        )}
                        {s.state !== 'Expired' && (
                          <button
                            type="button"
                            onClick={() => handleTerminate(s.id)}
                            aria-label={`Terminate ${s.id}`}
                            className="p-1 text-red-400 hover:text-red-300"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
