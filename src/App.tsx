import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  BookMarked,
  Bot,
  Briefcase,
  ClipboardCheck,
  Compass,
  Flame,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Server,
  Settings,
  Terminal,
  Trophy,
  X,
} from 'lucide-react';
import type { ChallengeDefinition, LabSessionInfo } from '../shared/types';
import { AuthGate } from './components/AuthGate';
import { LabWorkspace } from './components/LabWorkspace';
import { apiFetch, setAuthToken } from './lib/api';
import { NAV_LABELS, UI_COPY, type NavKey } from './lib/i18n';
import { AIMentorView } from './views/AIMentorView';
import { AnalyticsView, RevisionCenterView } from './views/AnalyticsAndRevisionView';
import { AssessmentsView } from './views/AssessmentsView';
import { CertificationsView } from './views/CertificationsView';
import { ChallengeLibraryView, LabsView } from './views/ChallengesAndLabsView';
import { ContentLibraryView, SettingsView } from './views/ContentAndSettingsView';
import { DailyWorkView } from './views/DailyWorkView';
import { DashboardView, type DashboardData } from './views/DashboardView';
import { AchievementsView, DomainsView } from './views/DomainsAndAchievementsView';
import { InterviewView } from './views/InterviewView';
import { InvestigationsView } from './views/InvestigationsView';

const NAV_ITEMS: Array<{ key: NavKey; icon: React.ComponentType<{ className?: string }> }> = [
  { key: 'dashboard', icon: LayoutDashboard },
  { key: 'domains', icon: Layers },
  { key: 'assessments', icon: ClipboardCheck },
  { key: 'interviews', icon: MessageSquare },
  { key: 'investigations', icon: Compass },
  { key: 'daily-work', icon: Briefcase },
  { key: 'certifications', icon: Award },
  { key: 'challenges', icon: Terminal },
  { key: 'labs', icon: Server },
  { key: 'ai-mentor', icon: Bot },
  { key: 'analytics', icon: BarChart3 },
  { key: 'revisions', icon: Flame },
  { key: 'achievements', icon: Trophy },
  { key: 'content', icon: BookMarked },
  { key: 'settings', icon: Settings },
];

export default function App() {
  const [authState, setAuthState] = useState<{
    checked: boolean;
    authenticated: boolean;
    needsClaim: boolean;
    envPasscodeConfigured: boolean;
  }>({ checked: false, authenticated: false, needsClaim: false, envPasscodeConfigured: false });

  const [activeNav, setActiveNav] = useState<NavKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [challenges, setChallenges] = useState<ChallengeDefinition[]>([]);
  const [workspaceTarget, setWorkspaceTarget] = useState<{
    challenge: ChallengeDefinition;
    session: LabSessionInfo | null;
  } | null>(null);
  const [direction, setDirection] = useState<'ltr' | 'rtl'>('ltr');
  const [locale, setLocale] = useState<'en' | 'ar'>('en');

  const checkAuth = useCallback(async () => {
    const res = await apiFetch<{
      authenticated: boolean;
      needsClaim: boolean;
      envPasscodeConfigured: boolean;
    }>('/api/auth/status');
    setAuthState({ checked: true, ...res });
  }, []);

  const loadCoreData = useCallback(async () => {
    const [dashRes, chRes, setRes] = await Promise.all([
      apiFetch<DashboardData>('/api/dashboard'),
      apiFetch<{ challenges: ChallengeDefinition[] }>('/api/challenges'),
      apiFetch<{ settings: { direction: 'ltr' | 'rtl'; locale: 'en' | 'ar' } }>('/api/settings'),
    ]);
    setDashboard(dashRes);
    setChallenges(chRes.challenges);
    setDirection(setRes.settings.direction || 'ltr');
    setLocale(setRes.settings.locale || 'en');
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (authState.authenticated) {
      loadCoreData();
    }
  }, [authState.authenticated, loadCoreData]);

  useEffect(() => {
    document.documentElement.dir = direction;
    document.documentElement.lang = locale;
  }, [direction, locale]);

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setAuthToken(null);
    setWorkspaceTarget(null);
    setAuthState((s) => ({ ...s, authenticated: false }));
  };

  if (!authState.checked) {
    return (
      <div className="min-h-screen bg-[#060913] flex items-center justify-center text-xs text-slate-400 font-mono">
        Initializing ARCHON Control Plane...
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <AuthGate
        needsClaim={authState.needsClaim}
        envPasscodeConfigured={authState.envPasscodeConfigured}
        onAuthenticated={() => {
          setAuthState((s) => ({ ...s, authenticated: true, needsClaim: false }));
        }}
      />
    );
  }

  const labels = NAV_LABELS[locale] || NAV_LABELS.en;
  const ui = UI_COPY[locale] || UI_COPY.en;
  const domainOptions = (dashboard?.domains || []).map((d) => ({ id: d.id, name: d.name }));

  const openChallengeWorkspace = (challenge: ChallengeDefinition, session: LabSessionInfo | null = null) => {
    setWorkspaceTarget({ challenge, session });
  };

  return (
    <div dir={direction} className="min-h-screen bg-[#060913] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-[#080d1a] border-r sys-divider">
        <div className="h-16 px-5 flex items-center border-b sys-divider">
          <span className="font-display text-lg font-bold tracking-tight text-sky-300">
            ARCHON
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Main Navigation">
          {NAV_ITEMS.map(({ key, icon: Icon }) => {
            const active = activeNav === key && !workspaceTarget;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setWorkspaceTarget(null);
                  setActiveNav(key);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-1 focus-visible:ring-sky-400 ${
                  active
                    ? 'bg-sky-500/15 text-sky-200 border border-sky-400/30'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 text-sky-400" />
                <span className="truncate">{labels[key]}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t sys-divider">
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-900"
          >
            <LogOut className="w-4 h-4" />
            {ui.signOut}
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#080d1a] border-r sys-divider flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b sys-divider">
              <span className="font-display font-bold text-sky-300">ARCHON</span>
              <button
                type="button"
                aria-label="Close navigation"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map(({ key, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setWorkspaceTarget(null);
                    setActiveNav(key);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-xs font-medium text-slate-200 hover:bg-slate-900"
                >
                  <Icon className="w-4 h-4 text-sky-400" />
                  <span>{labels[key]}</span>
                </button>
              ))}
            </nav>
          </div>
          <button
            type="button"
            aria-label="Dismiss menu backdrop"
            className="flex-1 bg-black/60"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 lg:px-8 border-b sys-divider bg-[#080d1a]/80 backdrop-blur flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded border border-slate-800 text-slate-300"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm font-semibold text-slate-100 truncate">
              {workspaceTarget ? `${ui.workspace} · ${workspaceTarget.challenge.title}` : labels[activeNav]}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {dashboard && (
              <span className="hidden sm:inline text-xs font-mono text-slate-300 tabular-nums">
                Rank {dashboard.rank.systemRank} · {dashboard.rank.level}
              </span>
            )}
            {!workspaceTarget && (
              <button
                type="button"
                onClick={() => {
                  const preferred =
                    challenges.find((c) => c.id === 'lab-linux-systemd-backup') || challenges[0];
                  if (preferred) {
                    openChallengeWorkspace(preferred);
                  } else {
                    setActiveNav('challenges');
                  }
                }}
                className="px-3.5 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0"
              >
                {ui.launchLab}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {workspaceTarget ? (
            <LabWorkspace
              challenge={workspaceTarget.challenge}
              initialSession={workspaceTarget.session}
              onBack={() => setWorkspaceTarget(null)}
              onVerificationComplete={loadCoreData}
            />
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <DashboardView
                  data={dashboard}
                  onNavigate={(tab) => setActiveNav(tab)}
                />
              )}
              {activeNav === 'domains' && (
                <DomainsView
                  locale={locale}
                  onNavigate={(tab) => setActiveNav(tab)}
                />
              )}
              {activeNav === 'assessments' && (
                <AssessmentsView
                  domains={domainOptions}
                  challenges={challenges}
                  onOpenChallenge={(c) => openChallengeWorkspace(c)}
                  onAssessmentComplete={loadCoreData}
                />
              )}
              {activeNav === 'interviews' && <InterviewView domains={domainOptions} />}
              {activeNav === 'investigations' && (
                <InvestigationsView
                  challenges={challenges}
                  onOpenChallenge={(c) => openChallengeWorkspace(c)}
                />
              )}
              {activeNav === 'daily-work' && (
                <DailyWorkView
                  challenges={challenges}
                  onOpenChallenge={(c) => openChallengeWorkspace(c)}
                  onStateChanged={loadCoreData}
                />
              )}
              {activeNav === 'certifications' && (
                <CertificationsView
                  challenges={challenges}
                  onOpenChallenge={(c) => openChallengeWorkspace(c)}
                  onExamSubmitted={loadCoreData}
                />
              )}
              {activeNav === 'challenges' && (
                <ChallengeLibraryView
                  challenges={challenges}
                  domains={domainOptions}
                  onOpenChallenge={(c) => openChallengeWorkspace(c)}
                />
              )}
              {activeNav === 'labs' && (
                <LabsView
                  challenges={challenges}
                  onResumeSession={(c, s) => openChallengeWorkspace(c, s)}
                />
              )}
              {activeNav === 'ai-mentor' && <AIMentorView />}
              {activeNav === 'analytics' && <AnalyticsView />}
              {activeNav === 'revisions' && (
                <RevisionCenterView domains={domainOptions} onUpdated={loadCoreData} />
              )}
              {activeNav === 'achievements' && (
                <AchievementsView locale={locale} rank={dashboard?.rank} />
              )}
              {activeNav === 'content' && <ContentLibraryView domains={domainOptions} />}
              {activeNav === 'settings' && <SettingsView onSettingsUpdated={loadCoreData} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
