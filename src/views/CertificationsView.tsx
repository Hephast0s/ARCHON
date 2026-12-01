import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, ExternalLink, Play, Terminal, XCircle } from 'lucide-react';
import type { ChallengeDefinition, ObjectiveMasteryTier } from '../../shared/types';
import { apiFetch } from '../lib/api';

interface CertVersion {
  id: string;
  version_label: string;
  status: 'active' | 'archived';
  released_date: string;
  notes: string;
  readiness: number;
  questionsCount?: number;
  objectives: Array<{
    id: string;
    code: string;
    title: string;
    weight_percent: number;
    mastery_score: number;
    mastery_tier?: ObjectiveMasteryTier;
    practical_challenge_id?: string | null;
  }>;
  attempts: Array<{ id: string; score: number; readiness_verdict: string; created_at: string }>;
}

interface Certification {
  id: string;
  code: string;
  title: string;
  vendor: string;
  domain_id: string;
  description: string;
  official_guide_url: string;
  versions: CertVersion[];
}

interface MockQuestion {
  id: string;
  version_id: string;
  objective_id: string;
  objective_code: string;
  prompt: string;
  options: string[];
  difficulty: string;
}

const TIER_STYLES: Record<ObjectiveMasteryTier, string> = {
  unassessed: 'text-slate-400 border-slate-700 bg-slate-900',
  weak: 'text-red-300 border-red-800/60 bg-red-950/40',
  developing: 'text-amber-300 border-amber-700/60 bg-amber-950/30',
  demonstrated: 'text-sky-300 border-sky-700/60 bg-sky-950/40',
  verified_practical: 'text-emerald-300 border-emerald-700/60 bg-emerald-950/40',
};

export const CertificationsView: React.FC<{
  challenges?: ChallengeDefinition[];
  onOpenChallenge?: (c: ChallengeDefinition) => void;
  onExamSubmitted: () => void;
}> = ({ challenges = [], onOpenChallenge, onExamSubmitted }) => {
  const [certs, setCerts] = useState<Certification[]>([]);
  const [selectedCertId, setSelectedCertId] = useState<string>('cert-cka');
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [mockActive, setMockActive] = useState(false);
  const [mockQuestions, setMockQuestions] = useState<MockQuestion[]>([]);
  const [mockError, setMockError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(600);
  const [mockResponses, setMockResponses] = useState<Record<string, string>>({});
  const [lastResult, setLastResult] = useState<{
    score: number;
    readinessVerdict: string;
    objectiveBreakdown: Array<{ code: string; title: string; score: number; tier?: ObjectiveMasteryTier }>;
    questionResults: Array<{
      questionId: string;
      prompt: string;
      correct: boolean;
      explanation: string;
    }>;
  } | null>(null);

  const load = () => {
    apiFetch<{ certifications: Certification[] }>('/api/certifications').then((r) => {
      setCerts(r.certifications);
      const current = r.certifications.find((c) => c.id === selectedCertId) || r.certifications[0];
      if (current && (!selectedVersionId || !current.versions.some((v) => v.id === selectedVersionId))) {
        setSelectedVersionId(current.versions[0]?.id || '');
      }
    });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mockActive) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [mockActive]);

  const activeCert = certs.find((c) => c.id === selectedCertId);
  const activeVersion = activeCert?.versions.find((v) => v.id === selectedVersionId) || activeCert?.versions[0];

  const handleStartMockExam = async () => {
    if (!activeVersion) return;
    setMockError(null);
    setLastResult(null);
    const res = await apiFetch<{ questions: MockQuestion[] }>(
      `/api/certifications/${encodeURIComponent(activeVersion.id)}/mock-questions`
    );
    if (!res.questions || res.questions.length === 0) {
      setMockError('Archived curriculum track — select the active exam version to run the timed question exam.');
      return;
    }
    setMockQuestions(res.questions);
    setMockResponses({});
    setSecondsLeft(600);
    setMockActive(true);
  };

  const handleSubmitMock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVersion || mockQuestions.length === 0) return;
    setMockError(null);
    const answered = mockQuestions
      .filter((q) => Boolean(mockResponses[q.id]))
      .map((q) => ({ questionId: q.id, selectedOption: mockResponses[q.id] }));

    if (answered.length === 0) {
      setMockError('Select answers to the mock exam questions before submitting.');
      return;
    }

    try {
      const res = await apiFetch<NonNullable<typeof lastResult>>('/api/certifications/mock-exam', {
        method: 'POST',
        body: JSON.stringify({
          versionId: activeVersion.id,
          durationSeconds: Math.max(1, 600 - secondsLeft),
          responses: answered,
        }),
      });
      setLastResult(res);
      setMockActive(false);
      load();
      onExamSubmitted();
    } catch (err: unknown) {
      setMockError(err instanceof Error ? err.message : 'Mock exam grading failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {certs.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setSelectedCertId(c.id);
              setSelectedVersionId(c.versions[0]?.id || '');
              setMockActive(false);
              setMockError(null);
              setLastResult(null);
            }}
            className={`p-4 rounded-md text-left border transition-colors ${
              selectedCertId === c.id ? 'sys-panel-active' : 'sys-panel hover:border-sky-500/40'
            }`}
          >
            <div className="text-xs font-mono text-sky-400">{c.code} · {c.vendor}</div>
            <div className="text-sm font-semibold text-slate-100 mt-1">{c.title}</div>
          </button>
        ))}
      </div>

      {activeCert && activeVersion && (
        <div className="sys-panel rounded-md p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b sys-divider pb-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-100">
                {activeCert.code} — {activeCert.title}
              </h2>
              <p className="text-xs text-slate-300">{activeCert.description}</p>
              <a
                href={activeCert.official_guide_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline pt-1"
              >
                Official Exam Guide
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Select certification version"
                value={activeVersion.id}
                onChange={(e) => {
                  setSelectedVersionId(e.target.value);
                  setMockActive(false);
                  setMockError(null);
                }}
                className="bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
              >
                {activeCert.versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.version_label} · {v.status === 'active' ? 'Active' : 'Archived'}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleStartMockExam}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
              >
                <Play className="w-3.5 h-3.5" />
                Start Timed Mock Exam ({activeVersion.questionsCount ?? 0}Q)
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs bg-slate-950/70 border border-slate-800 rounded px-4 py-2.5">
            <span className="text-slate-300">
              Version Notes ({activeVersion.released_date}): {activeVersion.notes}
            </span>
            <span className="font-mono text-sky-300 font-semibold shrink-0 ml-4">
              Readiness: {activeVersion.readiness}%
            </span>
          </div>

          {mockError && (
            <div role="alert" className="px-4 py-2.5 rounded bg-amber-950/40 border border-amber-700/60 text-xs text-amber-200">
              {mockError}
            </div>
          )}

          {!mockActive ? (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-200">
                Official Exam Objectives &amp; Readiness Tiers — {activeVersion.version_label}
              </h3>
              {activeVersion.objectives.map((obj) => {
                const tier = obj.mastery_tier || 'unassessed';
                const linkedChallenge = obj.practical_challenge_id
                  ? challenges.find((c) => c.id === obj.practical_challenge_id)
                  : undefined;

                return (
                  <div key={obj.id} className="p-3 rounded bg-slate-950/60 border border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-100">
                        {obj.code} · {obj.title}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className={`font-mono text-[11px] px-2 py-0.5 rounded border ${TIER_STYLES[tier]}`}>
                          {tier.replace(/_/g, ' ')}
                        </span>
                        <span className="font-mono text-slate-300 tabular-nums">
                          {obj.weight_percent}% wt · {Math.round(obj.mastery_score)}%
                        </span>
                        {linkedChallenge && onOpenChallenge && (
                          <button
                            type="button"
                            onClick={() => onOpenChallenge(linkedChallenge)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-sky-300"
                          >
                            <Terminal className="w-3 h-3" />
                            Practical Lab
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-900 rounded-full overflow-hidden">
                      <div className="h-full bg-sky-500" style={{ width: `${obj.mastery_score}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <form onSubmit={handleSubmitMock} className="sys-panel-active rounded-md p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">
                  Timed Server-Graded Mock Exam — {activeVersion.version_label}
                </h3>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-amber-300">
                  <Clock className="w-3.5 h-3.5" />
                  {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                </span>
              </div>

              <div className="space-y-4">
                {mockQuestions.map((q, idx) => (
                  <div key={q.id} className="p-3.5 rounded bg-slate-950 border border-slate-800 space-y-2.5 text-xs">
                    <div className="font-mono text-[11px] text-sky-400">
                      Question {idx + 1} of {mockQuestions.length} · Objective {q.objective_code} · {q.difficulty}
                    </div>
                    <p className="text-sm font-medium text-slate-100">{q.prompt}</p>
                    <div className="space-y-1.5">
                      {q.options.map((opt) => (
                        <label
                          key={opt}
                          className="flex items-start gap-2.5 p-2.5 rounded bg-slate-900/70 border border-slate-800 hover:border-sky-500/40 cursor-pointer text-slate-200"
                        >
                          <input
                            type="radio"
                            name={q.id}
                            checked={mockResponses[q.id] === opt}
                            onChange={() => setMockResponses((m) => ({ ...m, [q.id]: opt }))}
                            className="mt-0.5 accent-sky-500"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs"
              >
                <Award className="w-4 h-4" />
                Submit Mock Exam for Grading
              </button>
            </form>
          )}

          {lastResult && (
            <div className="p-4 rounded bg-slate-950 border border-sky-500/40 text-xs space-y-3" data-testid="cert-mock-result">
              <div className="font-semibold text-sky-300 text-sm">
                Mock Exam Verdict: {lastResult.score}% · {lastResult.readinessVerdict}
              </div>
              <div className="flex flex-wrap gap-2 font-mono text-[11px] text-slate-300">
                {lastResult.objectiveBreakdown.map((o) => (
                  <span key={o.code} className="px-2 py-1 rounded bg-slate-900 border border-slate-800">
                    Obj {o.code}: {o.score}% ({o.tier || 'assessed'})
                  </span>
                ))}
              </div>
              <div className="space-y-2 pt-1">
                {lastResult.questionResults.map((qr) => (
                  <div key={qr.questionId} className="p-2.5 rounded bg-slate-900/60 border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-200">{qr.prompt}</span>
                      {qr.correct ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                      )}
                    </div>
                    <p className="text-slate-400">{qr.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
