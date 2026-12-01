import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Download,
  FileSearch,
  FileText,
  Lightbulb,
  NotebookPen,
  Plus,
  Send,
  Terminal,
} from 'lucide-react';
import type { ChallengeDefinition } from '../../shared/types';
import { apiFetch, getAuthToken } from '../lib/api';

interface Investigation {
  id: string;
  title: string;
  format: 'standalone' | 'case_series' | 'campaign';
  series_name: string | null;
  series_order: number | null;
  org_name: string;
  industry: string;
  domain_id: string;
  assigned_role: string;
  severity: string;
  difficulty?: string;
  rh_course?: string | null;
  rh_unit_number?: number | null;
  rh_unit_title?: string | null;
  case_dir?: string | null;
  briefing: string;
  incident_description: string;
  artifacts: Array<{ name: string; type: string; content: string; description?: string }>;
  timeline: Array<{ time: string; event: string; source?: string }>;
  tasks: string[];
  status: string;
  linked_challenge_id: string | null;
}

interface Organization {
  id: string;
  name: string;
  industry: string;
  overview: string;
  keySystems: string[];
  characters: Array<{ name: string; role: string }>;
}

interface Hypothesis {
  id: string;
  investigation_id: string;
  statement: string;
  status: string;
  evidence_ref: string | null;
  created_at: string;
}

interface InvNote {
  id: number;
  investigation_id: string;
  note_type: string;
  content: string;
  created_at: string;
}

export const InvestigationsView: React.FC<{
  challenges: ChallengeDefinition[];
  onOpenChallenge: (c: ChallengeDefinition) => void;
}> = ({ challenges, onOpenChallenge }) => {
  const [investigations, setInvestigations] = useState<Investigation[]>([]);
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [hypotheses, setHypotheses] = useState<Hypothesis[]>([]);
  const [notes, setNotes] = useState<InvNote[]>([]);
  const [selected, setSelected] = useState<Investigation | null>(null);

  // Filters
  const [courseFilter, setCourseFilter] = useState<'all' | 'RH124' | 'RH134' | 'campaigns'>('all');
  const [search, setSearch] = useState('');

  // Investigator notes & hypotheses
  const [hypText, setHypText] = useState('');
  const [hypRef, setHypRef] = useState('');
  const [noteType, setNoteType] = useState<'hypothesis' | 'evidence' | 'finding' | 'contradiction' | 'decision' | 'question'>('finding');
  const [noteText, setNoteText] = useState('');

  // Structured Final Report submission
  const [executiveSummary, setExecutiveSummary] = useState('');
  const [evidenceAnalysis, setEvidenceAnalysis] = useState('');
  const [rootCause, setRootCause] = useState('');
  const [remediation, setRemediation] = useState('');
  const [preventiveActions, setPreventiveActions] = useState('');
  const [verdict, setVerdict] = useState<{
    score: number;
    passed: boolean;
    feedback: string;
  } | null>(null);

  const load = () => {
    apiFetch<{
      organizations: Organization[];
      investigations: Investigation[];
      hypotheses: Hypothesis[];
      notes: InvNote[];
    }>('/api/investigations').then((res) => {
      setOrgs(res.organizations);
      setInvestigations(res.investigations);
      setHypotheses(res.hypotheses || []);
      setNotes(res.notes || []);
      if (!selected && res.investigations.length > 0) {
        setSelected(res.investigations[0]);
      } else if (selected) {
        const refreshed = res.investigations.find((i) => i.id === selected.id);
        if (refreshed) setSelected(refreshed);
      }
    });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    return investigations.filter((inv) => {
      if (courseFilter === 'RH124' && inv.rh_course !== 'RH124') return false;
      if (courseFilter === 'RH134' && inv.rh_course !== 'RH134') return false;
      if (courseFilter === 'campaigns' && inv.rh_course) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${inv.title} ${inv.org_name} ${inv.rh_unit_title || ''} ${inv.briefing}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [investigations, courseFilter, search]);

  const caseHypotheses = hypotheses.filter((h) => h.investigation_id === selected?.id);
  const caseNotes = notes.filter((n) => n.investigation_id === selected?.id);

  const handleDownloadDossier = async (invId: string, artifact: 'html' | 'pdf' | 'report-pdf') => {
    const token = getAuthToken();
    const res = await fetch(`/api/investigations/${encodeURIComponent(invId)}/dossier/${artifact}`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invId}-${artifact}.${artifact === 'html' ? 'html' : 'pdf'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddHypothesis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || hypText.trim().length < 5) return;
    await apiFetch(`/api/investigations/${encodeURIComponent(selected.id)}/hypotheses`, {
      method: 'POST',
      body: JSON.stringify({ statement: hypText, evidenceRef: hypRef || undefined }),
    });
    setHypText('');
    setHypRef('');
    load();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || noteText.trim().length < 3) return;
    await apiFetch(`/api/investigations/${encodeURIComponent(selected.id)}/notes`, {
      method: 'POST',
      body: JSON.stringify({ noteType, content: noteText }),
    });
    setNoteText('');
    load();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const res = await apiFetch<typeof verdict>(
      `/api/investigations/${encodeURIComponent(selected.id)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify({
          executiveSummary,
          evidenceAnalysis,
          rootCause,
          remediation,
          preventiveActions,
        }),
      }
    );
    setVerdict(res);
    load();
  };

  const linkedChallenge = selected?.linked_challenge_id
    ? challenges.find((c) => c.id === selected.linked_challenge_id)
    : undefined;

  const tsiCount = investigations.filter((i) => i.series_name === 'THE SILENT INFRASTRUCTURE').length;

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <div className="sys-panel rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <FileSearch className="w-5 h-5 text-sky-400" />
            Investigation Center · THE SILENT INFRASTRUCTURE ({tsiCount} Cases) &amp; Campaigns
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Forensic incident dossiers (HTML + print-ready PDF), live laboratory evidence, hypothesis tracking, and sealed answer keys.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded text-xs">
            {(
              [
                ['all', `All (${investigations.length})`],
                ['RH124', 'RH124 (20)'],
                ['RH134', 'RH134 (19)'],
                ['campaigns', 'Campaigns'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCourseFilter(id)}
                className={`px-2.5 py-1 rounded font-medium ${
                  courseFilter === id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search case, unit, org..."
            aria-label="Search investigations"
            className="bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Case Directory & Organizations */}
        <div className="lg:col-span-4 space-y-4">
          <div className="sys-panel rounded-md p-4 space-y-2 max-h-[540px] overflow-y-auto">
            <h3 className="text-xs font-semibold text-slate-200 uppercase tracking-wider mb-1">
              Case Files ({filtered.length})
            </h3>
            {filtered.map((inv) => (
              <button
                key={inv.id}
                type="button"
                onClick={() => {
                  setSelected(inv);
                  setVerdict(null);
                }}
                className={`w-full text-left p-3 rounded border text-xs transition-colors ${
                  selected?.id === inv.id
                    ? 'bg-sky-950/40 border-sky-400/50 text-slate-100'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="font-semibold line-clamp-2">{inv.title}</div>
                <div className="text-[11px] text-slate-400 mt-1 font-mono">
                  {inv.rh_course ? `${inv.rh_course} U${inv.rh_unit_number}` : inv.format.replace(/_/g, ' ')} · {inv.severity} · {inv.status}
                </div>
              </button>
            ))}
          </div>

          <div className="sys-panel rounded-md p-4 space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-sky-400" />
              Shared Universe Organizations ({orgs.length})
            </h3>
            {orgs.map((o) => (
              <div key={o.id} className="p-2.5 rounded bg-slate-950/60 border border-slate-800/80 text-xs space-y-1">
                <div className="font-medium text-slate-100">{o.name}</div>
                <div className="text-[11px] text-sky-400">{o.industry}</div>
                <div className="text-[11px] text-slate-400">
                  {o.characters.map((c) => `${c.name} (${c.role})`).join(', ')}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Investigation Evidence, Hypotheses, Notes & Final Report Workspace */}
        <div className="lg:col-span-8">
          {selected && (
            <div className="sys-panel-active rounded-md p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b sys-divider pb-3">
                <div>
                  <div className="text-xs text-sky-400 font-mono">
                    {selected.org_name} · {selected.assigned_role} · {selected.severity}
                    {selected.rh_course ? ` · ${selected.rh_course} Unit ${selected.rh_unit_number}: ${selected.rh_unit_title}` : ''}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-100 mt-0.5">{selected.title}</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {selected.case_dir && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDownloadDossier(selected.id, 'html')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-100"
                      >
                        <FileText className="w-3.5 h-3.5 text-sky-400" />
                        DOSSIER.html
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadDossier(selected.id, 'pdf')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-100"
                      >
                        <Download className="w-3.5 h-3.5 text-sky-400" />
                        DOSSIER.pdf
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadDossier(selected.id, 'report-pdf')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-100"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-400" />
                        Report Template PDF
                      </button>
                    </>
                  )}
                  {linkedChallenge && (
                    <button
                      type="button"
                      onClick={() => onOpenChallenge(linkedChallenge)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      Launch Linked Lab
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
                <p><strong className="text-slate-100">Briefing:</strong> {selected.briefing}</p>
                <p>{selected.incident_description}</p>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-200 mb-2">Incident Timeline</h3>
                <div className="space-y-1.5 text-xs">
                  {selected.timeline.map((ev, i) => (
                    <div key={i} className="flex gap-3 bg-slate-950/70 border border-slate-800 rounded px-3 py-1.5">
                      <span className="font-mono text-sky-300 shrink-0">{ev.time}</span>
                      <span className="text-slate-300">{ev.event}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-200">Technical Artifacts &amp; Digital Forensics</h3>
                {selected.artifacts.map((art, i) => (
                  <div key={i} className="bg-slate-950 border border-slate-800 rounded p-3 space-y-1">
                    <div className="text-[11px] font-mono text-sky-400">
                      {art.name} ({art.type}) {art.description ? `— ${art.description}` : ''}
                    </div>
                    <pre className="text-xs font-mono text-slate-200 whitespace-pre-wrap overflow-x-auto">
                      {art.content}
                    </pre>
                  </div>
                ))}
              </div>

              {/* Hypotheses & Investigator Notes Workbench */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t sys-divider pt-4">
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
                    Hypothesis Tracker ({caseHypotheses.length})
                  </h3>
                  <form onSubmit={handleAddHypothesis} className="space-y-2">
                    <input
                      type="text"
                      value={hypText}
                      onChange={(e) => setHypText(e.target.value)}
                      placeholder="Propose hypothesis (min 5 chars)..."
                      className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={hypRef}
                        onChange={(e) => setHypRef(e.target.value)}
                        placeholder="Evidence ref (e.g. EV-01)"
                        className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Log Hypothesis
                      </button>
                    </div>
                  </form>
                  {caseHypotheses.map((h) => (
                    <div key={h.id} className="p-2.5 rounded bg-slate-950/70 border border-slate-800 text-xs">
                      <div className="text-slate-200">{h.statement}</div>
                      <div className="text-[11px] font-mono text-sky-400 mt-0.5">
                        {h.status} {h.evidence_ref ? `· Ref: ${h.evidence_ref}` : ''}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <NotebookPen className="w-3.5 h-3.5 text-sky-400" />
                    Investigator Field Notes ({caseNotes.length})
                  </h3>
                  <form onSubmit={handleAddNote} className="space-y-2">
                    <div className="flex gap-2">
                      <select
                        aria-label="Note category"
                        value={noteType}
                        onChange={(e) => setNoteType(e.target.value as typeof noteType)}
                        className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-100"
                      >
                        <option value="finding">Finding</option>
                        <option value="evidence">Evidence</option>
                        <option value="contradiction">Contradiction</option>
                        <option value="decision">Decision</option>
                        <option value="question">Question</option>
                      </select>
                      <input
                        type="text"
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder="Record forensic observation..."
                        className="flex-1 bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  </form>
                  {caseNotes.map((n) => (
                    <div key={n.id} className="p-2.5 rounded bg-slate-950/70 border border-slate-800 text-xs">
                      <span className="font-mono text-[11px] text-amber-300 uppercase mr-2">[{n.note_type}]</span>
                      <span className="text-slate-200">{n.content}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Structured Final Investigation Report */}
              <form onSubmit={handleSubmit} className="space-y-3 border-t sys-divider pt-4">
                <h3 className="text-xs font-semibold text-slate-200">
                  Final Investigation Report Submission (Evidence-Based Evaluation)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="inv-exec" className="block text-xs text-slate-400 mb-1">
                      Executive Summary
                    </label>
                    <textarea
                      id="inv-exec"
                      rows={2}
                      value={executiveSummary}
                      onChange={(e) => setExecutiveSummary(e.target.value)}
                      placeholder="Blast radius, affected services, operational severity..."
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-ev" className="block text-xs text-slate-400 mb-1">
                      Evidence Analysis
                    </label>
                    <textarea
                      id="inv-ev"
                      rows={2}
                      value={evidenceAnalysis}
                      onChange={(e) => setEvidenceAnalysis(e.target.value)}
                      placeholder="Correlated logs, unit errors, permission/timeline contradictions..."
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-xs text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="inv-rca" className="block text-xs text-slate-400 mb-1">
                    Identified Root Cause *
                  </label>
                  <textarea
                    id="inv-rca"
                    rows={3}
                    value={rootCause}
                    onChange={(e) => setRootCause(e.target.value)}
                    required
                    placeholder="State the exact causal chain, misconfiguration, or unit/kernel failure..."
                    className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-xs text-slate-100"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="inv-rem" className="block text-xs text-slate-400 mb-1">
                      Technical Resolution &amp; Validation *
                    </label>
                    <textarea
                      id="inv-rem"
                      rows={2}
                      value={remediation}
                      onChange={(e) => setRemediation(e.target.value)}
                      required
                      placeholder="Exact commands executed in lab & verification checks..."
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-xs text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="inv-prev" className="block text-xs text-slate-400 mb-1">
                      Security &amp; Preventive Controls
                    </label>
                    <textarea
                      id="inv-prev"
                      rows={2}
                      value={preventiveActions}
                      onChange={(e) => setPreventiveActions(e.target.value)}
                      placeholder="Permanent CI, SELinux, unit, or monitoring safeguards..."
                      className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-xs text-slate-100"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  Submit Final Investigation Report
                </button>
              </form>

              {verdict && (
                <div className="p-4 rounded bg-slate-950 border border-sky-500/40 text-xs space-y-1.5">
                  <div className="font-semibold text-sky-300">
                    Evaluation: {verdict.passed ? 'Resolved' : 'Needs Deeper Analysis'} · {verdict.score}%
                  </div>
                  <p className="text-slate-200">{verdict.feedback}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
