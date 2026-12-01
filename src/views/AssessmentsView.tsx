import React, { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Terminal, XCircle } from 'lucide-react';
import type { ChallengeDefinition } from '../../shared/types';
import { apiFetch } from '../lib/api';

interface QuestionItem {
  id: string;
  domain_id: string;
  category: string;
  format: 'multiple_choice' | 'multiple_select' | 'true_false' | 'open_ended' | 'short_answer' | 'scenario' | 'code_config';
  difficulty: string;
  seniority: string;
  prompt: string;
  options: string[] | null;
  source_title: string;
  source_url: string;
  review_status: string;
}

interface AssessmentsViewProps {
  domains: Array<{ id: string; name: string }>;
  challenges: ChallengeDefinition[];
  onOpenChallenge: (challenge: ChallengeDefinition) => void;
  onAssessmentComplete: () => void;
}

export const AssessmentsView: React.FC<AssessmentsViewProps> = ({
  domains,
  challenges,
  onOpenChallenge,
  onAssessmentComplete,
}) => {
  const [selectedDomain, setSelectedDomain] = useState<string>('all');
  const [mode, setMode] = useState<'theory' | 'practical'>('theory');
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [result, setResult] = useState<{
    score: number;
    correctCount: number;
    totalQuestions: number;
    breakdown: Array<{
      questionId: string;
      prompt: string;
      correct: boolean;
      scorePercent: number;
      explanation: string;
    }>;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch<{ questions: QuestionItem[] }>(
      `/api/assessments/questions?domainId=${encodeURIComponent(selectedDomain)}`
    ).then((res) => {
      setQuestions(res.questions);
      setAnswers({});
      setResult(null);
    });
  }, [selectedDomain]);

  const toggleMulti = (qId: string, opt: string) => {
    const prev = Array.isArray(answers[qId]) ? (answers[qId] as string[]) : [];
    const next = prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt];
    setAnswers((a) => ({ ...a, [qId]: next }));
  };

  const handleSubmitTheory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        domainId: selectedDomain === 'all' ? 'devops' : selectedDomain,
        answers: questions.map((q) => ({
          questionId: q.id,
          response: answers[q.id] ?? '',
        })),
      };
      const res = await apiFetch<typeof result>('/api/assessments/submit', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setResult(res);
      onAssessmentComplete();
    } finally {
      setSubmitting(false);
    }
  };

  const filteredChallenges =
    selectedDomain === 'all'
      ? challenges
      : challenges.filter((c) => c.domainId === selectedDomain);

  return (
    <div className="space-y-5">
      <div className="sys-panel rounded-md p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">Technical Assessment Engine</h2>
          <p className="text-xs text-slate-400">
            Interview-grounded theoretical evaluations &amp; real operational practical assessments across the 9 domains.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded">
            <button
              type="button"
              onClick={() => setMode('theory')}
              className={`px-3 py-1 rounded text-xs font-medium ${
                mode === 'theory' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Theoretical Assessments
            </button>
            <button
              type="button"
              onClick={() => setMode('practical')}
              className={`px-3 py-1 rounded text-xs font-medium ${
                mode === 'practical' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              Practical Assessments
            </button>
          </div>

          <select
            aria-label="Filter assessment domain"
            value={selectedDomain}
            onChange={(e) => setSelectedDomain(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100"
          >
            <option value="all">All 9 Technical Domains</option>
            {domains.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {mode === 'theory' ? (
        <form onSubmit={handleSubmitTheory} className="space-y-4">
          {questions.map((q, idx) => (
            <div key={q.id} className="sys-panel rounded-md p-5 space-y-3">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                <span>
                  Question {idx + 1} · {q.domain_id} · {q.category} · {q.format.replace(/_/g, ' ')} · {q.seniority}
                </span>
                <span className="font-mono text-sky-400">{q.review_status}</span>
              </div>
              <p className="text-sm font-medium text-slate-100 leading-relaxed">{q.prompt}</p>

              {q.format === 'open_ended' || q.format === 'short_answer' || q.format === 'scenario' || q.format === 'code_config' ? (
                <textarea
                  rows={q.format === 'short_answer' ? 2 : 3}
                  value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                  onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                  placeholder={
                    q.format === 'code_config'
                      ? 'Enter the exact command, SQL, or configuration block...'
                      : q.format === 'short_answer'
                        ? 'Enter exact command or concise technical answer...'
                        : 'Write your technical explanation citing mechanisms, root cause, commands, or controls...'
                  }
                  className={`w-full bg-slate-950 border border-slate-800 rounded p-3 text-xs text-slate-100 focus:outline-none focus:border-sky-400 ${
                    q.format === 'code_config' || q.format === 'short_answer' ? 'font-mono' : ''
                  }`}
                />
              ) : q.format === 'multiple_select' && q.options ? (
                <div className="space-y-2">
                  {q.options.map((opt) => {
                    const checked = Array.isArray(answers[q.id]) && (answers[q.id] as string[]).includes(opt);
                    return (
                      <label
                        key={opt}
                        className="flex items-start gap-2.5 p-2.5 rounded bg-slate-950/70 border border-slate-800 hover:border-sky-500/40 cursor-pointer text-xs text-slate-200"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMulti(q.id, opt)}
                          className="mt-0.5 accent-sky-500"
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  {(q.options || []).map((opt) => (
                    <label
                      key={opt}
                      className="flex items-start gap-2.5 p-2.5 rounded bg-slate-950/70 border border-slate-800 hover:border-sky-500/40 cursor-pointer text-xs text-slate-200"
                    >
                      <input
                        type="radio"
                        name={q.id}
                        checked={answers[q.id] === opt}
                        onChange={() => setAnswers((a) => ({ ...a, [q.id]: opt }))}
                        className="mt-0.5 accent-sky-500"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="text-[11px] text-slate-500">Reference: {q.source_title}</div>
            </div>
          ))}

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={submitting || questions.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs disabled:opacity-50"
            >
              <ClipboardCheck className="w-4 h-4" />
              {submitting ? 'Evaluating...' : 'Submit Theoretical Assessment'}
            </button>
          </div>

          {result && (
            <div className="sys-panel-active rounded-md p-5 space-y-3" data-testid="assessment-result">
              <h3 className="text-base font-semibold text-slate-100">
                Assessment Score: <span className="font-mono text-sky-300">{result.score}%</span> ({result.correctCount}/{result.totalQuestions} passed)
              </h3>
              <div className="space-y-2">
                {result.breakdown.map((b) => (
                  <div key={b.questionId} className="p-3 rounded bg-slate-950/80 border border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-200">{b.prompt}</span>
                      <span className={`inline-flex items-center gap-1 font-mono ${b.correct ? 'text-emerald-400' : 'text-red-400'}`}>
                        {b.correct ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        {b.scorePercent}%
                      </span>
                    </div>
                    <p className="text-slate-400">{b.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredChallenges.map((c) => (
            <div key={c.id} className="sys-panel rounded-md p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="text-xs text-slate-400">
                  {c.domainId} · {c.labType.replace(/_/g, ' ')} · {c.difficulty} · {c.runtimeProfile}
                </div>
                <h3 className="text-base font-semibold text-slate-100">{c.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{c.description}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenChallenge(c)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs"
              >
                <Terminal className="w-3.5 h-3.5" />
                Open Practical Workspace
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
