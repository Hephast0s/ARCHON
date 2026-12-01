import React from 'react';
import { Award, BookOpen, Briefcase, Compass, Cpu, Flame, Shield, Terminal } from 'lucide-react';
import type { NavKey } from '../lib/i18n';

export interface DashboardData {
  settings: { owner_name: string; primary_role: string };
  rank: { level: string; averageMastery: number; systemRank: string };
  domains: Array<{
    id: string;
    name: string;
    description: string;
    specializationScore: number;
    skillCount: number;
  }>;
  weakSkills: Array<{ id: string; name: string; mastery_score: number; category: string }>;
  pendingRevisions: Array<{ id: string; topic: string; reason: string; priority: string; skill_name: string }>;
  activeLabs: Array<{ id: string; challenge_id: string; challenge_title: string; state: string }>;
  openInvestigations: Array<{ id: string; title: string; severity: string; org_name: string; format: string }>;
  dailyWork: { id: string; title: string; current_day: number; org_name: string; openTicketsCount: number } | null;
  achievements: Array<{ id: string; title: string; description: string; unlocked: number; evidence?: string }>;
  certReadiness: Array<{ id: string; code: string; title: string; version_label: string; readiness: number }>;
}

interface DashboardViewProps {
  data: DashboardData | null;
  onNavigate: (tab: NavKey) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ data, onNavigate }) => {
  if (!data) {
    return (
      <div className="space-y-4">
        <div className="h-28 rounded-md bg-slate-900/60 border border-slate-800 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="h-36 rounded-md bg-slate-900/60 border border-slate-800 animate-pulse" />
          <div className="h-36 rounded-md bg-slate-900/60 border border-slate-800 animate-pulse" />
          <div className="h-36 rounded-md bg-slate-900/60 border border-slate-800 animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* System Status Window */}
      <section className="sys-panel-active rounded-md p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-1.5">
            <p className="text-xs font-mono text-sky-400">Operator Status Window</p>
            <h2 className="text-2xl font-bold tracking-tight text-slate-100 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <span>{data.settings.owner_name}</span>
              <span className="text-sky-400/70 font-normal" aria-hidden="true">·</span>
              <span className="text-lg font-medium text-slate-300">{data.settings.primary_role}</span>
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl">
              Competence scores reflect verified practical laboratories, technical assessments, and incident resolutions across all nine approved engineering domains.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 shrink-0">
            <div className="bg-slate-950/80 border border-sky-500/25 rounded-md px-4 py-3 text-center">
              <div className="text-[11px] text-slate-400">System Rank</div>
              <div className="text-2xl font-bold font-mono text-sky-300 tabular-nums mt-0.5">
                {data.rank.systemRank}
              </div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-md px-4 py-3 text-center">
              <div className="text-[11px] text-slate-400">Career Tier</div>
              <div className="text-lg font-semibold text-slate-100 mt-1 whitespace-nowrap">
                {data.rank.level}
              </div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-md px-4 py-3 text-center">
              <div className="text-[11px] text-slate-400">Overall Index</div>
              <div className="text-2xl font-bold font-mono text-slate-100 tabular-nums mt-0.5">
                {data.rank.averageMastery}%
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Action Strip */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('challenges')}
          className="sys-panel rounded-md p-4 text-left hover:border-sky-400/50 transition-colors"
        >
          <div className="flex items-center justify-between text-sky-400 mb-2">
            <Terminal className="w-4 h-4" />
            <span className="text-xs font-mono tabular-nums">{data.activeLabs.length} active</span>
          </div>
          <div className="text-sm font-semibold text-slate-100">Practical Labs</div>
          <p className="text-xs text-slate-400 mt-1">Launch isolated Linux, SQL, Docker, or Kubernetes labs.</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('daily-work')}
          className="sys-panel rounded-md p-4 text-left hover:border-sky-400/50 transition-colors"
        >
          <div className="flex items-center justify-between text-sky-400 mb-2">
            <Briefcase className="w-4 h-4" />
            <span className="text-xs font-mono tabular-nums">
              Day {data.dailyWork?.current_day ?? 1}
            </span>
          </div>
          <div className="text-sm font-semibold text-slate-100">Daily Work Rotation</div>
          <p className="text-xs text-slate-400 mt-1">
            {data.dailyWork?.openTicketsCount ?? 0} open ticket(s) at {data.dailyWork?.org_name ?? 'Vanguard'}.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('investigations')}
          className="sys-panel rounded-md p-4 text-left hover:border-sky-400/50 transition-colors"
        >
          <div className="flex items-center justify-between text-sky-400 mb-2">
            <Compass className="w-4 h-4" />
            <span className="text-xs font-mono tabular-nums">{data.openInvestigations.length} open</span>
          </div>
          <div className="text-sm font-semibold text-slate-100">Incident Investigations</div>
          <p className="text-xs text-slate-400 mt-1">Analyze logs, diffs, and submit verified root cause reports.</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('revisions')}
          className="sys-panel rounded-md p-4 text-left hover:border-sky-400/50 transition-colors"
        >
          <div className="flex items-center justify-between text-sky-400 mb-2">
            <Flame className="w-4 h-4" />
            <span className="text-xs font-mono tabular-nums">{data.pendingRevisions.length} due</span>
          </div>
          <div className="text-sm font-semibold text-slate-100">Smart Revision Queue</div>
          <p className="text-xs text-slate-400 mt-1">Spaced-repetition drills targeting exposed skill gaps.</p>
        </button>
      </section>

      {/* Nine Technical Domains Mastery Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-100">Nine Technical Domains</h3>
          <button
            type="button"
            onClick={() => onNavigate('assessments')}
            className="text-xs text-sky-400 hover:underline"
          >
            Run Domain Assessment
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.domains.map((dom) => (
            <div key={dom.id} className="sys-panel rounded-md p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-100">{dom.name}</h4>
                  <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{dom.description}</p>
                </div>
                <span className="text-base font-bold font-mono tabular-nums text-sky-300 shrink-0">
                  {dom.specializationScore}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-500 transition-all duration-300"
                  style={{ width: `${dom.specializationScore}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {dom.skillCount} mapped core skills
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Weak Skills, Suggested Revisions, Certifications & Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="sys-panel rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Cpu className="w-4 h-4 text-sky-400" />
              Exposed Weaknesses &amp; Revision Priorities
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('revisions')}
              className="text-xs text-sky-400 hover:underline"
            >
              Open Revision Center
            </button>
          </div>
          <div className="divide-y divide-slate-800/80">
            {data.weakSkills.map((sk) => (
              <div key={sk.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-medium text-slate-200">{sk.name}</div>
                  <div className="text-[11px] text-slate-400">{sk.category}</div>
                </div>
                <span className="font-mono tabular-nums text-amber-300 font-semibold">
                  {Math.round(sk.mastery_score)}%
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="sys-panel rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-400" />
              Active Certification Readiness
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('certifications')}
              className="text-xs text-sky-400 hover:underline"
            >
              Mock Exams
            </button>
          </div>
          <div className="divide-y divide-slate-800/80">
            {data.certReadiness.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-medium text-slate-200">
                    {c.code} · {c.title}
                  </div>
                  <div className="text-[11px] text-slate-400">{c.version_label}</div>
                </div>
                <span className="font-mono tabular-nums text-sky-300 font-semibold">
                  {Math.round(c.readiness)}%
                </span>
              </div>
            ))}
          </div>

          <div className="border-t sys-divider pt-3">
            <h4 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 mb-2">
              <Award className="w-3.5 h-3.5 text-sky-400" />
              Verified Achievements ({data.achievements.filter((a) => a.unlocked === 1).length}/{data.achievements.length})
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {data.achievements.slice(0, 4).map((a) => (
                <div
                  key={a.id}
                  className={`p-2 rounded border text-xs ${
                    a.unlocked
                      ? 'bg-sky-950/30 border-sky-500/40 text-slate-100'
                      : 'bg-slate-950/60 border-slate-800/80 text-slate-400'
                  }`}
                >
                  <div className="font-medium flex items-center gap-1.5">
                    <Shield className="w-3 h-3 shrink-0 text-sky-400" />
                    <span className="truncate">{a.title}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
