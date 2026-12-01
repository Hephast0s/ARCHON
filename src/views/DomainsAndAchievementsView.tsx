import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, ExternalLink, Layers, Lock, Shield, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { UI_COPY, type NavKey } from '../lib/i18n';

interface DomainMatrixRow {
  id: string;
  name: string;
  description: string;
  specializationScore: number;
  skillCount: number;
  skills: Array<{
    id: string;
    name: string;
    category: string;
    mastery_score: number;
    attempts_count: number;
  }>;
  technologies: Array<{
    id: string;
    name: string;
    subskills: string[];
    officialUrl: string;
    coverageStatus: string;
  }>;
  coverageCounts: {
    questions: number;
    challenges: number;
    investigations: number;
    certifications: number;
  };
}

export const DomainsView: React.FC<{
  locale?: 'en' | 'ar';
  onNavigate: (tab: NavKey) => void;
}> = ({ locale = 'en', onNavigate }) => {
  const [domains, setDomains] = useState<DomainMatrixRow[]>([]);
  const [selectedId, setSelectedId] = useState<string>('devops');
  const copy = UI_COPY[locale] || UI_COPY.en;

  useEffect(() => {
    apiFetch<{ domains: DomainMatrixRow[] }>('/api/domains').then((res) => {
      setDomains(res.domains);
      if (res.domains.length > 0 && !res.domains.some((d) => d.id === selectedId)) {
        setSelectedId(res.domains[0].id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const active = domains.find((d) => d.id === selectedId) || domains[0];

  if (domains.length === 0) {
    return <div className="sys-panel rounded-md p-6 text-xs text-slate-400">Loading domain coverage matrix...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="sys-panel rounded-md p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Layers className="w-5 h-5 text-sky-400" />
            {copy.domainsTitle} ({domains.length}/9)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">{copy.domainsSubtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('assessments')}
            className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-100"
          >
            {copy.openAssessments}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('challenges')}
            className="px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
          >
            {copy.openChallenges}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {domains.map((dom) => (
          <button
            key={dom.id}
            type="button"
            onClick={() => setSelectedId(dom.id)}
            className={`p-4 rounded-md text-left border transition-colors ${
              active?.id === dom.id ? 'sys-panel-active' : 'sys-panel hover:border-sky-500/40'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-100">{dom.name}</span>
              <span className="font-mono text-sm font-bold text-sky-300 tabular-nums">
                {dom.specializationScore}%
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden mt-2">
              <div className="h-full bg-sky-500" style={{ width: `${dom.specializationScore}%` }} />
            </div>
            <div className="text-[11px] font-mono text-slate-400 mt-2 flex flex-wrap gap-x-3 gap-y-0.5">
              <span>{dom.coverageCounts.questions}Q</span>
              <span>{dom.coverageCounts.challenges} Labs</span>
              <span>{dom.coverageCounts.investigations} Cases</span>
              <span>{dom.coverageCounts.certifications} Certs</span>
            </div>
          </button>
        ))}
      </div>

      {active && (
        <div className="sys-panel-active rounded-md p-5 space-y-5">
          <div className="border-b sys-divider pb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-100">{active.name}</h3>
              <p className="text-xs text-slate-300 mt-0.5">{active.description}</p>
            </div>
            <span className="font-mono text-xs px-2.5 py-1 rounded bg-slate-950 border border-sky-500/30 text-sky-300">
              Domain Specialization: {active.specializationScore}%
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                Mapped Core Skills ({active.skills.length})
              </h4>
              {active.skills.map((s) => (
                <div key={s.id} className="p-3 rounded bg-slate-950/70 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-100">{s.name}</span>
                    <span className="font-mono text-sky-300">
                      {Math.round(s.mastery_score)}% · {s.attempts_count} attempts
                    </span>
                  </div>
                  <div className="h-1 bg-slate-900 rounded-full overflow-hidden">
                    <div className="h-full bg-sky-400" style={{ width: `${s.mastery_score}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-semibold text-slate-200 uppercase tracking-wider">
                Technologies &amp; Subskills Matrix ({active.technologies.length})
              </h4>
              {active.technologies.map((tech) => (
                <div key={tech.id} className="p-3 rounded bg-slate-950/70 border border-slate-800 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">{tech.name}</span>
                    <a
                      href={tech.officialUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
                    >
                      Docs
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {tech.subskills.map((sub) => (
                      <span
                        key={sub}
                        className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-[11px] text-slate-300"
                      >
                        {sub}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface AchievementItem {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string;
  unlocked: number;
  unlocked_at: string | null;
  evidence: string | null;
}

export const AchievementsView: React.FC<{
  locale?: 'en' | 'ar';
  rank?: { level: string; averageMastery: number; systemRank: string } | null;
}> = ({ locale = 'en', rank }) => {
  const [items, setItems] = useState<AchievementItem[]>([]);
  const copy = UI_COPY[locale] || UI_COPY.en;

  useEffect(() => {
    apiFetch<{ achievements: AchievementItem[] }>('/api/achievements').then((res) =>
      setItems(res.achievements)
    );
  }, []);

  const tiers = [
    { name: 'Junior', min: 0, note: 'Foundational Linux, VCS, and guided troubleshooting verification.' },
    { name: 'Mid-Level', min: 55, note: 'Autonomous debugging across services, containers, SQL plans, and security.' },
    { name: 'Senior', min: 72, note: 'High independent scores across build-from-scratch, SRE, and breach RCAs.' },
    { name: 'Lead', min: 85, note: 'Verified multi-domain architectural mastery and sustained exam readiness.' },
  ];

  const unlockedCount = items.filter((a) => a.unlocked === 1).length;

  return (
    <div className="space-y-5">
      <div className="sys-panel-active rounded-md p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Award className="w-5 h-5 text-sky-400" />
            {copy.achievementsTitle}
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">{copy.achievementsSubtitle}</p>
        </div>
        <div className="font-mono text-xs bg-slate-950 border border-sky-500/30 rounded px-4 py-2 text-sky-300">
          {unlockedCount} / {items.length} Unlocked · Current Tier: {rank?.level ?? 'Mid-Level'} ({rank?.averageMastery ?? 0}%)
        </div>
      </div>

      <div className="sys-panel rounded-md p-5 space-y-3">
        <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-sky-400" />
          {copy.careerProgression}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {tiers.map((tier) => {
            const reached = (rank?.averageMastery ?? 0) >= tier.min;
            const current = rank?.level === tier.name;
            return (
              <div
                key={tier.name}
                className={`p-3.5 rounded border text-xs space-y-1.5 ${
                  current
                    ? 'bg-sky-950/40 border-sky-400/60'
                    : reached
                      ? 'bg-slate-950/80 border-emerald-500/30'
                      : 'bg-slate-950/40 border-slate-800 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-100">{tier.name}</span>
                  <span className="font-mono text-[11px] text-sky-300">&ge; {tier.min}%</span>
                </div>
                <p className="text-slate-400 leading-relaxed">{tier.note}</p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((a) => (
          <div
            key={a.id}
            className={`rounded-md p-4 border text-xs space-y-2 ${
              a.unlocked
                ? 'sys-panel-active'
                : 'sys-panel opacity-85'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {a.unlocked ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                )}
                <div>
                  <div className="text-sm font-semibold text-slate-100">{a.title}</div>
                  <div className="text-[11px] font-mono text-sky-400">
                    {a.category} · {a.code}
                  </div>
                </div>
              </div>
              <span
                className={`font-mono text-[11px] px-2 py-0.5 rounded border ${
                  a.unlocked
                    ? 'border-emerald-500/40 text-emerald-300 bg-emerald-950/40'
                    : 'border-slate-700 text-slate-400 bg-slate-950'
                }`}
              >
                {a.unlocked ? 'VERIFIED' : 'LOCKED'}
              </span>
            </div>
            <p className="text-slate-300 leading-relaxed">{a.description}</p>
            {a.evidence ? (
              <div className="font-mono text-[11px] text-emerald-300 bg-slate-950/80 border border-slate-800 rounded px-2.5 py-1.5 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 shrink-0" />
                <span>{a.evidence}</span>
              </div>
            ) : (
              <div className="font-mono text-[11px] text-slate-500">
                Earned automatically upon deterministic server verification.
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
