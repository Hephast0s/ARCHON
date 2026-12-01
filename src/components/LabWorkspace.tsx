import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Database,
  Eye,
  FileCode2,
  FolderOpen,
  Globe,
  Lock,
  Play,
  RotateCcw,
  Save,
  ScrollText,
  ShieldCheck,
  Terminal as TerminalIcon,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { ChallengeDefinition, LabSessionInfo, VerificationRunResult } from '../../shared/types';
import { apiFetch } from '../lib/api';
import { AIMentorDrawer } from './AIMentorDrawer';
import { CodeEditorPane } from './CodeEditorPane';
import { XTermTerminal } from './XTermTerminal';

interface LabWorkspaceProps {
  challenge: ChallengeDefinition;
  initialSession?: LabSessionInfo | null;
  onBack: () => void;
  onVerificationComplete?: () => void;
}

type ToolTab = 'terminal' | 'editor' | 'database' | 'logs' | 'preview' | 'monitoring' | 'ai';

function renderInlineCode(text: string): React.ReactNode {
  return text.split('\n').map((line, lineIdx) => {
    const parts = line.split(/(`[^`]+`)/g);
    return (
      <div key={lineIdx} className={lineIdx > 0 ? 'mt-1.5' : ''}>
        {parts.map((part, idx) =>
          part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
            <code
              key={idx}
              className="px-1 py-0.5 rounded bg-slate-900 border border-slate-800 font-mono text-[11px] text-sky-300"
            >
              {part.slice(1, -1)}
            </code>
          ) : (
            <React.Fragment key={idx}>{part}</React.Fragment>
          )
        )}
      </div>
    );
  });
}

export const LabWorkspace: React.FC<LabWorkspaceProps> = ({
  challenge,
  initialSession = null,
  onBack,
  onVerificationComplete,
}) => {
  const [session, setSession] = useState<LabSessionInfo | null>(initialSession);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiAllowed, setAiAllowed] = useState(challenge.aiAllowed);
  const [activeTool, setActiveTool] = useState<ToolTab>(
    challenge.tools.includes('database')
      ? 'database'
      : challenge.tools.includes('monitoring')
        ? 'monitoring'
        : 'terminal'
  );

  // File explorer & editor state
  const [files, setFiles] = useState<Array<{ path: string; size: number; mode: string }>>([]);
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [fileContent, setFileContent] = useState<string>('');
  const [fileSavedMsg, setFileSavedMsg] = useState<string | null>(null);

  // Database console state
  const [sqlInput, setSqlInput] = useState(
    "EXPLAIN QUERY PLAN SELECT * FROM orders WHERE customer_id = 42 AND status = 'paid';"
  );
  const [sqlResult, setSqlResult] = useState<{
    columns: string[];
    rows: Array<Record<string, unknown>>;
    message: string;
  } | null>(null);

  // Logs viewer state
  const [logText, setLogText] = useState<string>('');

  // Diagnostic notes, leak-free progressive hints, & gated reference solution
  const [diagnosticNotes, setDiagnosticNotes] = useState('');
  const [fetchedHints, setFetchedHints] = useState<string[]>([]);
  const [hintBusy, setHintBusy] = useState(false);
  const [revealedSolution, setRevealedSolution] = useState<{
    modelSolution: string;
    expectedOutcome: string;
  } | null>(null);
  const [verification, setVerification] = useState<VerificationRunResult | null>(
    initialSession?.lastVerification ?? null
  );

  const loadFiles = useCallback(async (sessId: string) => {
    try {
      const res = await apiFetch<{ files: Array<{ path: string; size: number; mode: string }> }>(
        `/api/labs/sessions/${encodeURIComponent(sessId)}/files`
      );
      setFiles(res.files);
      const firstText = res.files.find(
        (f) => !f.path.endsWith('.db') && !f.path.endsWith('.tar.gz')
      );
      if (firstText && !selectedFile) {
        setSelectedFile(firstText.path);
      }
      const logFile = res.files.find((f) => f.path.includes('log') || f.path.endsWith('.txt'));
      if (logFile) {
        const logRes = await apiFetch<{ content: string }>(
          `/api/labs/sessions/${encodeURIComponent(sessId)}/file?path=${encodeURIComponent(logFile.path)}`
        );
        setLogText(logRes.content);
      }
    } catch {
      // ignore if session terminated
    }
  }, [selectedFile]);

  useEffect(() => {
    if (session && session.state !== 'Expired' && session.state !== 'CleaningUp') {
      loadFiles(session.id);
    }
  }, [session, loadFiles]);

  useEffect(() => {
    if (!session || !selectedFile) return;
    apiFetch<{ content: string }>(
      `/api/labs/sessions/${encodeURIComponent(session.id)}/file?path=${encodeURIComponent(selectedFile)}`
    )
      .then((res) => setFileContent(res.content))
      .catch(() => setFileContent(''));
  }, [session, selectedFile]);

  const handleStartLab = async () => {
    setBusy(true);
    setError(null);
    setVerification(null);
    try {
      const res = await apiFetch<{ session: LabSessionInfo }>('/api/labs/sessions', {
        method: 'POST',
        body: JSON.stringify({ challengeId: challenge.id }),
      });
      setSession(res.session);
      setSelectedFile('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to provision lab');
    } finally {
      setBusy(false);
    }
  };

  const handleResetLab = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ session: LabSessionInfo }>(
        `/api/labs/sessions/${encodeURIComponent(session.id)}/reset`,
        { method: 'POST' }
      );
      setSession(res.session);
      setVerification(null);
      await loadFiles(res.session.id);
      if (selectedFile) {
        const f = await apiFetch<{ content: string }>(
          `/api/labs/sessions/${encodeURIComponent(res.session.id)}/file?path=${encodeURIComponent(selectedFile)}`
        );
        setFileContent(f.content);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reset lab');
    } finally {
      setBusy(false);
    }
  };

  const handleTerminateLab = async () => {
    if (!session) return;
    setBusy(true);
    try {
      await apiFetch(`/api/labs/sessions/${encodeURIComponent(session.id)}`, {
        method: 'DELETE',
      });
      setSession(null);
      setFiles([]);
      setSelectedFile('');
      setVerification(null);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveFile = async () => {
    if (!session || !selectedFile) return;
    setFileSavedMsg(null);
    try {
      await apiFetch(`/api/labs/sessions/${encodeURIComponent(session.id)}/file`, {
        method: 'PUT',
        body: JSON.stringify({ path: selectedFile, content: fileContent }),
      });
      setFileSavedMsg('Saved');
      await loadFiles(session.id);
      setTimeout(() => setFileSavedMsg(null), 2000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Save error');
    }
  };

  const handleRunSql = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setError(null);
    try {
      const res = await apiFetch<{
        columns: string[];
        rows: Array<Record<string, unknown>>;
        message: string;
      }>(`/api/labs/sessions/${encodeURIComponent(session.id)}/sql`, {
        method: 'POST',
        body: JSON.stringify({ sql: sqlInput }),
      });
      setSqlResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'SQL execution failed');
    }
  };

  const handleVerify = async () => {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ verification: VerificationRunResult; session: LabSessionInfo }>(
        `/api/labs/sessions/${encodeURIComponent(session.id)}/verify`,
        {
          method: 'POST',
          body: JSON.stringify({ diagnosticNotes }),
        }
      );
      setVerification(res.verification);
      setSession(res.session);
      onVerificationComplete?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRevealNextHint = async () => {
    if (fetchedHints.length >= challenge.hintsCount || hintBusy) return;
    setHintBusy(true);
    try {
      const nextLevel = fetchedHints.length + 1;
      const res = await apiFetch<{ hint: string }>(`/api/challenges/${encodeURIComponent(challenge.id)}/hint`, {
        method: 'POST',
        body: JSON.stringify({ level: nextLevel }),
      });
      setFetchedHints((prev) => [...prev, res.hint]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to fetch hint');
    } finally {
      setHintBusy(false);
    }
  };

  const handleRevealSolution = async () => {
    setError(null);
    try {
      const res = await apiFetch<{ modelSolution: string; expectedOutcome: string }>(
        `/api/challenges/${encodeURIComponent(challenge.id)}/solution`
      );
      setRevealedSolution(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Solution stays sealed until verification passes.');
    }
  };

  const handleToggleAi = async () => {
    const next = !aiAllowed;
    setAiAllowed(next);
    await apiFetch(`/api/challenges/${encodeURIComponent(challenge.id)}/toggle-ai`, {
      method: 'POST',
      body: JSON.stringify({ aiAllowed: next }),
    });
  };

  const solutionUnlocked = Boolean(verification?.passed || challenge.completedByUser);

  return (
    <div className="space-y-4">
      {/* Workspace Action Bar */}
      <div className="sys-panel rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-900 border border-slate-800 hover:border-sky-500/40 text-xs font-medium text-slate-200 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-100 truncate">{challenge.title}</h2>
            <p className="text-xs text-slate-400">
              {challenge.domainId} · {challenge.labType.replace(/_/g, ' ')} · {challenge.runtimeProfile} ·{' '}
              {session ? `Session ${session.state}` : 'Not provisioned'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleAi}
            className="px-3 py-1.5 rounded border border-slate-700 bg-slate-900 text-xs text-slate-300 hover:border-sky-500/50 whitespace-nowrap"
          >
            {aiAllowed ? 'AI Mentor: Enabled' : 'AI Mentor: Disabled'}
          </button>

          {!session ? (
            <button
              type="button"
              onClick={handleStartLab}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              {busy ? 'Provisioning...' : 'Start Lab'}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleResetLab}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Lab
              </button>
              <button
                type="button"
                onClick={handleVerify}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs whitespace-nowrap disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                {busy ? 'Verifying...' : 'Verify & Submit'}
              </button>
              <button
                type="button"
                onClick={handleTerminateLab}
                disabled={busy}
                aria-label="Terminate Lab"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-red-950/60 border border-red-800/60 hover:bg-red-900/60 text-red-200 text-xs whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Terminate
              </button>
            </>
          )}
        </div>
      </div>

      {!challenge.runtimeAvailable && (
        <div role="status" className="px-4 py-3 rounded bg-amber-950/40 border border-amber-700/50 text-xs text-amber-200">
          <strong>Runtime Provider Unavailable ({challenge.runtimeProfile}):</strong>{' '}
          {challenge.runtimeUnavailableReason || 'Dedicated Docker/K3s/libvirt daemon required on Linux host.'}{' '}
          ARCHON refuses unsafe host shell fallback.
        </div>
      )}

      {error && (
        <div role="alert" className="px-4 py-2.5 rounded bg-red-950/50 border border-red-800/70 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Split Integrated Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-5 space-y-4">
          {verification && (
            <div className="sys-panel-active rounded-md p-5 space-y-3" data-testid="verification-results">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {verification.passed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-400" />
                  )}
                  <h3 className="text-sm font-semibold text-slate-100">
                    {verification.passed ? 'Verification Passed' : 'Verification Incomplete'} ·{' '}
                    <span className="font-mono tabular-nums">{verification.scores.weightedTotal}%</span>
                  </h3>
                </div>
                <span className="text-xs font-mono text-sky-300">
                  {verification.scores.outcomeClassification.replace(/_/g, ' ')}
                </span>
              </div>

              <p className="text-xs text-slate-300">{verification.scores.summary}</p>

              <div className="grid grid-cols-5 gap-2 text-center font-mono text-[11px]">
                <div className="bg-slate-950 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Correct</div>
                  <div className="text-slate-100">{verification.scores.correctness}%</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Quality</div>
                  <div className="text-slate-100">{verification.scores.technicalQuality}%</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Security</div>
                  <div className="text-slate-100">{verification.scores.security}%</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Effic.</div>
                  <div className="text-slate-100">{verification.scores.efficiency}%</div>
                </div>
                <div className="bg-slate-950 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Triage</div>
                  <div className="text-slate-100">{verification.scores.troubleshooting}%</div>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                {verification.checks.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-3 text-xs bg-slate-950/70 border border-slate-800/80 rounded px-3 py-2"
                  >
                    <div>
                      <div className="font-medium text-slate-200">{c.label}</div>
                      <div className="text-[11px] text-slate-400 font-mono mt-0.5">{c.details}</div>
                    </div>
                    <span className={`font-mono text-[11px] shrink-0 ${c.passed ? 'text-emerald-400' : 'text-red-400'}`}>
                      {c.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="sys-panel rounded-md p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-sky-300 mb-2">Mission Instructions</h3>
              <div className="text-xs text-slate-200 leading-relaxed">
                {renderInlineCode(challenge.instructions)}
              </div>
            </div>

            <div className="border-t sys-divider pt-3">
              <h4 className="text-xs font-semibold text-slate-300 mb-2">Verifiable Objectives</h4>
              <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                {challenge.objectives.map((obj, idx) => (
                  <li key={idx}>{obj}</li>
                ))}
              </ul>
            </div>

            <div className="border-t sys-divider pt-3">
              <h4 className="text-xs font-semibold text-slate-300 mb-2">
                Rubric Weights ({challenge.category.replace(/_/g, ' ')})
              </h4>
              <div className="grid grid-cols-5 gap-2 text-center font-mono text-[11px]">
                <div className="bg-slate-950/80 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Correct</div>
                  <div className="text-sky-300 font-semibold">{Math.round(challenge.weights.correctness * 100)}%</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Quality</div>
                  <div className="text-sky-300 font-semibold">{Math.round(challenge.weights.technicalQuality * 100)}%</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Security</div>
                  <div className="text-sky-300 font-semibold">{Math.round(challenge.weights.security * 100)}%</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Effic.</div>
                  <div className="text-sky-300 font-semibold">{Math.round(challenge.weights.efficiency * 100)}%</div>
                </div>
                <div className="bg-slate-950/80 border border-slate-800 rounded p-1.5">
                  <div className="text-slate-400">Triage</div>
                  <div className="text-sky-300 font-semibold">{Math.round(challenge.weights.troubleshooting * 100)}%</div>
                </div>
              </div>
            </div>

            <div className="border-t sys-divider pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-300">Diagnostic Notes &amp; Sealed Guidance</h4>
                <button
                  type="button"
                  onClick={handleRevealNextHint}
                  disabled={hintBusy || fetchedHints.length >= challenge.hintsCount}
                  className="text-xs text-sky-400 hover:underline disabled:opacity-40"
                >
                  Reveal Hint ({fetchedHints.length}/{challenge.hintsCount})
                </button>
              </div>
              <textarea
                rows={2}
                value={diagnosticNotes}
                onChange={(e) => setDiagnosticNotes(e.target.value)}
                placeholder="Document root cause findings and remediation rationale..."
                className="w-full rounded bg-slate-950 border border-slate-800 p-2.5 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
              />
              {fetchedHints.length > 0 && (
                <div className="space-y-1.5">
                  {fetchedHints.map((h, i) => (
                    <div key={i} className="text-xs text-amber-200 bg-amber-950/30 border border-amber-800/40 rounded px-2.5 py-1.5">
                      Hint {i + 1}: {h}
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1 flex items-center justify-between gap-2">
                {solutionUnlocked ? (
                  <button
                    type="button"
                    onClick={handleRevealSolution}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs text-emerald-300 font-medium"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Reveal Verified Reference Solution
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                    <Lock className="w-3 h-3" />
                    Reference solution stays sealed until verification passes.
                  </span>
                )}
              </div>

              {revealedSolution && (
                <div className="p-3 rounded bg-slate-950 border border-emerald-500/40 space-y-1.5 text-xs">
                  <div className="font-semibold text-emerald-300">Reference Solution</div>
                  <p className="text-slate-300">{revealedSolution.expectedOutcome}</p>
                  <pre className="text-[11px] font-mono text-slate-200 whitespace-pre-wrap overflow-x-auto bg-slate-900/70 p-2 rounded">
                    {revealedSolution.modelSolution}
                  </pre>
                </div>
              )}
            </div>

            <div className="border-t sys-divider pt-3 text-[11px] text-slate-400">
              Source: {challenge.sourceRef.title} ({challenge.sourceRef.technologyVersion}) · {challenge.reviewStatus} v{challenge.contentVersion}
            </div>
          </div>
        </div>

        {/* Right Dynamic Integrated Tools Column */}
        <div className="xl:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900/90 border border-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setActiveTool('terminal')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                activeTool === 'terminal' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <TerminalIcon className="w-3.5 h-3.5" />
              Terminal
            </button>
            <button
              type="button"
              onClick={() => setActiveTool('editor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                activeTool === 'editor' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <FileCode2 className="w-3.5 h-3.5" />
              Files &amp; Editor
            </button>
            {challenge.tools.includes('database') && (
              <button
                type="button"
                onClick={() => setActiveTool('database')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                  activeTool === 'database' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Database className="w-3.5 h-3.5" />
                Database Console
              </button>
            )}
            {challenge.tools.includes('logs') && (
              <button
                type="button"
                onClick={() => setActiveTool('logs')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                  activeTool === 'logs' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <ScrollText className="w-3.5 h-3.5" />
                Logs
              </button>
            )}
            {challenge.tools.includes('preview') && (
              <button
                type="button"
                onClick={() => setActiveTool('preview')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                  activeTool === 'preview' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                App Preview
              </button>
            )}
            {challenge.tools.includes('monitoring') && (
              <button
                type="button"
                onClick={() => setActiveTool('monitoring')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                  activeTool === 'monitoring' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                Monitoring
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTool('ai')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap ${
                activeTool === 'ai' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              AI Mentor
            </button>
          </div>

          {!session ? (
            <div className="sys-panel rounded-md p-10 text-center space-y-3">
              <p className="text-sm text-slate-200 font-medium">
                Isolated Laboratory Environment Ready to Provision
              </p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Click <strong>Start Lab</strong> to allocate an isolated sandbox namespace directory, seed challenge artifacts, and attach an interactive PTY shell.
              </p>
              <button
                type="button"
                onClick={handleStartLab}
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
              >
                <Play className="w-4 h-4" />
                {busy ? 'Provisioning...' : 'Start Lab'}
              </button>
            </div>
          ) : (
            <div className="min-h-[440px]">
              {activeTool === 'terminal' && (
                <XTermTerminal
                  sessionId={session.id}
                  onConnected={() =>
                    setSession((s) => (s && s.state === 'Ready' ? { ...s, state: 'Active' } : s))
                  }
                />
              )}

              {activeTool === 'editor' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 sys-panel rounded-md p-3">
                  <div className="md:col-span-4 border-r sys-divider pr-2 space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium text-slate-300 pb-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
                        Workspace Files
                      </span>
                      <button
                        type="button"
                        onClick={() => loadFiles(session.id)}
                        className="text-[11px] text-sky-400 hover:underline"
                      >
                        Refresh
                      </button>
                    </div>
                    {files.map((f) => (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => setSelectedFile(f.path)}
                        className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-mono flex items-center justify-between ${
                          selectedFile === f.path
                            ? 'bg-sky-500/20 text-sky-200 border border-sky-500/40'
                            : 'text-slate-300 hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="truncate">{f.path}</span>
                        <span className="text-[10px] text-slate-500 ml-2">{f.mode}</span>
                      </button>
                    ))}
                  </div>
                  <div className="md:col-span-8 flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono text-slate-300 truncate">
                        {selectedFile || 'Select a file'}
                      </span>
                      <div className="flex items-center gap-2">
                        {fileSavedMsg && (
                          <span className="text-xs text-emerald-400">{fileSavedMsg}</span>
                        )}
                        <button
                          type="button"
                          onClick={handleSaveFile}
                          disabled={!selectedFile}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs disabled:opacity-40"
                        >
                          <Save className="w-3.5 h-3.5" />
                          Save File
                        </button>
                      </div>
                    </div>
                    {selectedFile ? (
                      <CodeEditorPane
                        filePath={selectedFile}
                        value={fileContent}
                        onChange={setFileContent}
                      />
                    ) : (
                      <div className="p-8 text-center text-xs text-slate-400">
                        Select a file on the left to inspect or modify it.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTool === 'database' && (
                <div className="sys-panel rounded-md p-4 space-y-3">
                  <form onSubmit={handleRunSql} className="space-y-2">
                    <label htmlFor="db-sql-input" className="block text-xs font-medium text-slate-300">
                      Isolated Session SQL Console (<code className="font-mono text-sky-300">lab.db</code>)
                    </label>
                    <textarea
                      id="db-sql-input"
                      rows={4}
                      value={sqlInput}
                      onChange={(e) => setSqlInput(e.target.value)}
                      className="w-full font-mono text-xs bg-slate-950 border border-slate-800 rounded p-3 text-slate-100 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
                    >
                      Execute SQL
                    </button>
                  </form>
                  {sqlResult && (
                    <div className="space-y-2">
                      <p className="text-xs font-mono text-sky-300">{sqlResult.message}</p>
                      {sqlResult.rows.length > 0 && (
                        <div className="overflow-x-auto border border-slate-800 rounded">
                          <table className="w-full text-xs font-mono">
                            <thead className="bg-slate-900 text-slate-300">
                              <tr>
                                {sqlResult.columns.map((col) => (
                                  <th key={col} className="text-left px-3 py-2 border-b border-slate-800">
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {sqlResult.rows.map((row, idx) => (
                                <tr key={idx} className="border-b border-slate-800/60 text-slate-200">
                                  {sqlResult.columns.map((col) => (
                                    <td key={col} className="px-3 py-1.5">
                                      {String(row[col] ?? '')}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {activeTool === 'logs' && (
                <div className="sys-panel rounded-md p-4">
                  <h4 className="text-xs font-semibold text-slate-300 mb-2">Session Log Snapshot</h4>
                  <pre className="bg-slate-950 border border-slate-800 rounded p-3 text-xs font-mono text-slate-200 whitespace-pre-wrap max-h-[380px] overflow-y-auto">
                    {logText || 'No log artifacts found in initial workspace.'}
                  </pre>
                </div>
              )}

              {activeTool === 'preview' && (
                <div className="sys-panel rounded-md p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b sys-divider pb-2">
                    <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-sky-400" />
                      Sandbox Route &amp; Reverse-Proxy Inspector
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">Session {session.id}</span>
                  </div>
                  <p className="text-slate-300">
                    Active workspace artifacts inspected from isolated directory ({files.length} files tracked):
                  </p>
                  <pre className="bg-slate-950 border border-slate-800 rounded p-3 font-mono text-slate-200 whitespace-pre-wrap max-h-[340px] overflow-y-auto">
                    {fileContent || 'Select a proxy/service file in Files & Editor to preview live configuration headers.'}
                  </pre>
                </div>
              )}

              {activeTool === 'monitoring' && (
                <div className="sys-panel rounded-md p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b sys-divider pb-2">
                    <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-sky-400" />
                      Telemetry &amp; SLO Limits Dashboard
                    </span>
                    <span className="font-mono text-[11px] text-sky-300">
                      Quota: {session.resources.cpuLimit} · {session.resources.memoryLimitMb}Mi RAM
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono">
                    <div className="bg-slate-950 border border-slate-800 rounded p-2.5">
                      <div className="text-[11px] text-slate-400">Isolation Boundary</div>
                      <div className="text-slate-100 mt-0.5">{session.isolationMode || 'unshare_chroot'}</div>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded p-2.5">
                      <div className="text-[11px] text-slate-400">Session Timeout</div>
                      <div className="text-slate-100 mt-0.5">{session.resources.timeoutMinutes} min</div>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded p-2.5">
                      <div className="text-[11px] text-slate-400">Checks Last Run</div>
                      <div className="text-slate-100 mt-0.5">
                        {verification ? `${verification.checks.filter((c) => c.passed).length}/${verification.checks.length} PASS` : 'Pending'}
                      </div>
                    </div>
                  </div>
                  <pre className="bg-slate-950 border border-slate-800 rounded p-3 font-mono text-slate-200 whitespace-pre-wrap max-h-[260px] overflow-y-auto">
                    {fileContent || logText || 'Telemetry rules loaded in workspace.'}
                  </pre>
                </div>
              )}

              {activeTool === 'ai' && (
                <AIMentorDrawer
                  contextType="lab"
                  contextId={challenge.id}
                  roleMode="Lab Assistant"
                  aiAllowed={aiAllowed}
                  contextSnippet={`Challenge: ${challenge.title}\nInstructions: ${challenge.instructions}\nDiagnostic Notes: ${diagnosticNotes}`}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
