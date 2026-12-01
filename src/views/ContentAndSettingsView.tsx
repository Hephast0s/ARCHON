import React, { useEffect, useState } from 'react';
import { BookMarked, Download, ExternalLink, Plus, Save, Settings as SettingsIcon } from 'lucide-react';
import type { ProviderCapability } from '../../shared/types';
import { apiFetch } from '../lib/api';

export const ContentLibraryView: React.FC<{ domains: Array<{ id: string; name: string }> }> = ({
  domains,
}) => {
  const [data, setData] = useState<{
    sources: Array<{
      id: string;
      title: string;
      url: string;
      provider: string;
      technology_version: string;
      verified_date: string;
    }>;
    questions: Array<{
      id: string;
      domain_id: string;
      category: string;
      prompt: string;
      content_version: string;
      review_status: string;
    }>;
    challenges: Array<{
      id: string;
      domain_id: string;
      title: string;
      lab_type: string;
      content_version: string;
      review_status: string;
    }>;
  } | null>(null);

  const [prompt, setPrompt] = useState('');
  const [explanation, setExplanation] = useState('');
  const [keywords, setKeywords] = useState('');
  const [domainId, setDomainId] = useState('linux');
  const [reviewStatus, setReviewStatus] = useState<'draft' | 'verified'>('draft');

  const load = () => {
    apiFetch<NonNullable<typeof data>>('/api/content').then(setData);
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/content/questions', {
      method: 'POST',
      body: JSON.stringify({
        domainId,
        skillId: 'linux-systemd',
        category: 'Technical Fundamentals',
        prompt,
        explanation,
        keywords: keywords.split(',').map((k) => k.trim()).filter(Boolean),
        sourceRefId: 'src-systemd',
        reviewStatus,
      }),
    });
    setPrompt('');
    setExplanation('');
    setKeywords('');
    load();
  };

  if (!data) {
    return <div className="sys-panel rounded-md p-6 text-xs text-slate-400">Loading content library...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="sys-panel rounded-md p-5 space-y-3">
        <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
          <BookMarked className="w-5 h-5 text-sky-400" />
          Authoritative Sources &amp; Content Governance
        </h2>
        <p className="text-xs text-slate-400">
          Every published assessment item links to official vendor documentation, version tags, and explicit verified vs draft status.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.sources.map((s) => (
            <a
              key={s.id}
              href={s.url}
              target="_blank"
              rel="noreferrer"
              className="p-3 rounded bg-slate-950/70 border border-slate-800 hover:border-sky-500/40 text-xs space-y-1 block"
            >
              <div className="font-semibold text-slate-100 flex items-center justify-between gap-2">
                <span className="truncate">{s.title}</span>
                <ExternalLink className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {s.provider} · {s.technology_version} · Verified {s.verified_date}
              </div>
            </a>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 sys-panel rounded-md p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">
            Published Content Inventory ({data.questions.length} Questions · {data.challenges.length} Labs)
          </h3>
          <div className="divide-y divide-slate-800/80 text-xs max-h-[380px] overflow-y-auto">
            {data.challenges.map((c) => (
              <div key={c.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-200">{c.title}</div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {c.domain_id} · Lab ({c.lab_type}) · v{c.content_version}
                  </div>
                </div>
                <span className="font-mono text-emerald-400">{c.review_status}</span>
              </div>
            ))}
            {data.questions.map((q) => (
              <div key={q.id} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-slate-200 truncate">{q.prompt}</div>
                  <div className="text-[11px] text-slate-400 font-mono">
                    {q.domain_id} · Question · v{q.content_version}
                  </div>
                </div>
                <span className={`font-mono shrink-0 ${q.review_status === 'verified' ? 'text-emerald-400' : 'text-amber-300'}`}>
                  {q.review_status}
                </span>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleAddQuestion} className="lg:col-span-5 sys-panel rounded-md p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-100">Author Original Assessment Question</h3>
          <select
            aria-label="Question domain"
            value={domainId}
            onChange={(e) => setDomainId(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100"
          >
            {domains.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <textarea
            rows={2}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Technical question prompt..."
            className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-xs text-slate-100"
          />
          <textarea
            rows={2}
            required
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Authoritative model explanation..."
            className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-xs text-slate-100"
          />
          <input
            type="text"
            required
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            placeholder="Rubric keywords (comma-separated)"
            className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100"
          />
          <select
            aria-label="Review status"
            value={reviewStatus}
            onChange={(e) => setReviewStatus(e.target.value as 'draft' | 'verified')}
            className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100"
          >
            <option value="draft">Draft (Requires Validation)</option>
            <option value="verified">Verified</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Question
          </button>
        </form>
      </div>
    </div>
  );
};

export const SettingsView: React.FC<{
  onSettingsUpdated: () => void;
}> = ({ onSettingsUpdated }) => {
  const [ownerName, setOwnerName] = useState('System Operator');
  const [primaryRole, setPrimaryRole] = useState('DevOps Engineer');
  const [direction, setDirection] = useState<'ltr' | 'rtl'>('ltr');
  const [aiEnabled, setAiEnabled] = useState(true);
  const [aiDailyLimit, setAiDailyLimit] = useState(60);
  const [providers, setProviders] = useState<ProviderCapability[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{
      settings: {
        owner_name: string;
        primary_role: string;
        direction: 'ltr' | 'rtl';
        ai_enabled: number;
        ai_daily_limit: number;
      };
      providers: ProviderCapability[];
    }>('/api/settings').then((r) => {
      setOwnerName(r.settings.owner_name);
      setPrimaryRole(r.settings.primary_role);
      setDirection(r.settings.direction);
      setAiEnabled(Boolean(r.settings.ai_enabled));
      setAiDailyLimit(r.settings.ai_daily_limit);
      setProviders(r.providers);
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await apiFetch('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        ownerName,
        primaryRole,
        locale: direction === 'rtl' ? 'ar' : 'en',
        direction,
        aiEnabled,
        aiDailyLimit,
      }),
    });
    setSavedMsg('Settings saved.');
    onSettingsUpdated();
  };

  const handleExportBackup = async () => {
    const data = await apiFetch<Record<string, unknown>>('/api/settings/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `archon-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSave} className="sys-panel rounded-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <SettingsIcon className="w-5 h-5 text-sky-400" />
            Operator Preferences &amp; Platform Controls
          </h2>
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON Backup
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label htmlFor="set-owner" className="block text-slate-300 mb-1">Operator Name</label>
            <input
              id="set-owner"
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="set-role" className="block text-slate-300 mb-1">Primary Professional Role</label>
            <select
              id="set-role"
              value={primaryRole}
              onChange={(e) => setPrimaryRole(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-100"
            >
              <option>DevOps Engineer</option>
              <option>DevSecOps Engineer</option>
              <option>Platform Engineer</option>
              <option>Site Reliability Engineer</option>
              <option>Linux Administrator</option>
              <option>System Administrator</option>
              <option>Cloud Engineer</option>
              <option>Database Administrator</option>
              <option>QA / Test Engineer</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-dir" className="block text-slate-300 mb-1">Interface Language &amp; Layout Direction</label>
            <select
              id="set-dir"
              value={direction}
              onChange={(e) => setDirection(e.target.value as 'ltr' | 'rtl')}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-100"
            >
              <option value="ltr">English (LTR)</option>
              <option value="rtl">العربية (RTL)</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-ai-limit" className="block text-slate-300 mb-1">AI Mentor Daily Request Cap</label>
            <input
              id="set-ai-limit"
              type="number"
              min={1}
              max={500}
              value={aiDailyLimit}
              onChange={(e) => setAiDailyLimit(Number(e.target.value))}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-100"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={aiEnabled}
            onChange={(e) => setAiEnabled(e.target.checked)}
            className="accent-sky-500"
          />
          Enable AI Technical Mentor (uncheck to operate 100% offline/independently)
        </label>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
          >
            <Save className="w-3.5 h-3.5" />
            Save Settings
          </button>
          {savedMsg && <span className="text-xs text-emerald-400">{savedMsg}</span>}
        </div>
      </form>

      <div className="sys-panel rounded-md p-5 space-y-2 text-xs">
        <h3 className="text-sm font-semibold text-slate-100">Linux Deployment &amp; Remote Access Readiness</h3>
        <p className="text-slate-300">
          PostgreSQL, Redis, and lab networks bind exclusively to internal Docker bridges (<code className="font-mono text-sky-300">compose.yaml</code>). Expose the Caddy HTTPS endpoint only on LAN or over a private WireGuard/Tailscale tunnel.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2">
          {providers.map((p) => (
            <div key={p.provider} className="p-2.5 rounded bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-200 font-medium">{p.provider}</span>
              <span className={`font-mono text-[11px] break-all ${p.available ? 'text-emerald-400' : 'text-amber-300'}`}>
                {p.mode}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
