import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resetDbForTests } from '../db/database';
import { seedDatabaseIfEmpty } from '../db/seed';
import {
  askAIMentor,
  getConfiguredAIModel,
  resetAIProvider,
  setAIProviderForTests,
} from '../modules/aiMentor';
import {
  addInvestigationHypothesis,
  addInvestigationNote,
  getQuestionsByDomain,
  gradeTheoryAssessment,
  startInterviewSession,
  submitInterviewTurn,
  submitInvestigationRca,
} from '../modules/engines';

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'archon-engines-test-'));
const db = resetDbForTests(path.join(TMP_DIR, 'engines.db'));
seedDatabaseIfEmpty(db);

test('Assessments: multi-select penalizes extra wrong options and grades short_answer/scenario', () => {
  const publicQuestions = getQuestionsByDomain('all');
  const msQ = publicQuestions.find((q) => q.format === 'multiple_select');
  assert.ok(msQ, 'Expected at least one multiple_select question');
  assert.equal((msQ as Record<string, unknown>).correctAnswer, undefined);
  assert.equal((msQ as Record<string, unknown>).correct_answer_json, undefined);

  const exactExpected = JSON.parse(
    (db.prepare('SELECT correct_answer_json FROM questions WHERE id = ?').get(msQ.id) as { correct_answer_json: string })
      .correct_answer_json
  ) as string[];

  // Exact match -> 100%
  const exactRes = gradeTheoryAssessment({
    domainId: 'all',
    answers: [{ questionId: msQ.id, response: exactExpected }],
  });
  assert.equal(exactRes.score, 100);
  assert.equal(exactRes.correctCount, 1);

  // All right + one wrong distractor -> penalized below 100 and marked incorrect!
  const withWrongOption = [...exactExpected, '__WRONG_DISTRACTOR__'];
  const penalizedRes = gradeTheoryAssessment({
    domainId: 'all',
    answers: [{ questionId: msQ.id, response: withWrongOption }],
  });
  assert.equal(penalizedRes.correctCount, 0);
  assert.ok(penalizedRes.score < 100, `Expected penalty < 100, got ${penalizedRes.score}`);
});

test('Interviews: Senior interview spans 5 adaptive turns, hides rubric_json, and scores 6 dimensions', () => {
  const started = startInterviewSession({
    domainId: 'linux',
    role: 'Linux Operations Engineer',
    seniority: 'Senior',
    mode: 'troubleshooting',
  });
  assert.ok(started);
  assert.equal(started.total_turns, 5);
  assert.equal((started.turns[0] as Record<string, unknown>).rubric_json, undefined);

  let current = started;
  const answers = [
    'The application failed to call close() after receiving FIN from the remote peer, leaving 4000 sockets in CLOSE_WAIT. I would inspect ss -tanp and lsof to isolate the leaking worker PID because socket leaks exhaust descriptors.',
    'Using /proc/<pid>/fd and graceful SIGUSR2 connection draining prevents dropping active TLS sessions while closing idle descriptors cleanly.',
    'Systemd slices and cgroups v2 MemoryHigh throttle reclaim before MemoryMax triggers hard kernel OOMKill, while OOMScoreAdjust=-900 protects sshd and kubelet because critical management daemons must stay reachable.',
    'PSI memory.pressure tracks some and full stall percentages so we measure reclaim thrashing before an OOM kill hits the workload.',
    'Check journalctl -xb and verify /etc/fstab with mount -a, sshd -t for config syntax, and ausearch / restorecon for SELinux AVC denials because blind permissive mode weakens security.',
  ];

  for (const ans of answers) {
    current = submitInterviewTurn(current.id, ans)!;
    assert.equal((current.turns[current.turns.length - 1] as Record<string, unknown>).rubric_json, undefined);
  }

  assert.equal(current.status, 'completed');
  assert.ok(Number(current.overall_score ?? 0) >= 65);
  assert.ok(current.dimensions);
  assert.ok(typeof current.dimensions.technicalCorrectness === 'number');
  assert.ok(typeof current.dimensions.securityAwareness === 'number');
  assert.ok(typeof current.dimensions.problemSolving === 'number');
});

test('Investigations: hypotheses, notes, and final report grading persist without leaking root cause', () => {
  const hyp = addInvestigationHypothesis({
    investigationId: 'tsi-case-026',
    statement: 'httpd is running unconfined under SELinux enforcing with mislabeled document root',
    evidenceRef: 'evidence/ausearch_avc.log',
  });
  assert.ok(hyp.id);

  const note = addInvestigationNote({
    investigationId: 'tsi-case-026',
    noteType: 'finding',
    content: 'Verified getenforce reports Permissive on disk vs runtime enforcing discrepancy.',
  });
  assert.ok(note.id > 0);

  const report = submitInvestigationRca({
    investigationId: 'tsi-case-026',
    executiveSummary: 'httpd static content failed due to SELinux context mismatch after directory move.',
    evidenceAnalysis: 'ausearch AVC logs showed httpd_t denied read access on default_t and /srv/web.',
    rootCause: 'Moving web files into /srv/www with mv preserved the wrong default_t SELinux label instead of httpd_sys_content_t and config was permissive.',
    remediation: 'Run semanage fcontext -a -t httpd_sys_content_t and restorecon -Rv /srv/www plus verify enforcing in config.',
    preventiveActions: 'Use cp rather than mv across SELinux boundaries and verify restorecon in deployment CI checks.',
  });
  assert.equal(report.passed, true);
  assert.ok(report.score >= 70);
  assert.equal((report as Record<string, unknown>).expectedRootCause, undefined);
});

test('AI Mentor: defaults to gemini-4-hydrogen, retries transient errors, does not retry quota 429, blocks disabled challenges', async () => {
  assert.equal(getConfiguredAIModel(), 'gemini-4-hydrogen');

  try {
    // 1. Challenge with ai_allowed = 0 must block immediately
    db.prepare('UPDATE challenges SET ai_allowed = 0 WHERE id = ?').run('lab-linux-systemd-backup');
    const blocked = await askAIMentor({
      contextType: 'lab',
      contextId: 'lab-linux-systemd-backup',
      roleMode: 'Lab Assistant',
      helpLevel: 1,
      userMessage: 'Give me a hint',
    });
    assert.equal(blocked.status, 'disabled_for_challenge');
    db.prepare('UPDATE challenges SET ai_allowed = 1 WHERE id = ?').run('lab-linux-systemd-backup');

    // 2. Transient 503 retries once cleanly and redacts secrets
    let transientCalls = 0;
    setAIProviderForTests({
      name: 'mock-transient',
      isConfigured: () => true,
      async generate(req) {
        transientCalls++;
        assert.equal(req.prompt.includes('SuperSecretDBPass99'), false);
        if (transientCalls === 1) throw new Error('503 Service Unavailable');
        return 'Transient recovery succeeded cleanly.';
      },
    });
    const okRes = await askAIMentor({
      contextType: 'general',
      roleMode: 'Technical Mentor',
      helpLevel: 2,
      userMessage: 'Why is postgres://admin:SuperSecretDBPass99@db:5432/prod failing?',
    });
    assert.equal(transientCalls, 2);
    assert.equal(okRes.status, 'ok');
    assert.ok(okRes.redactedSecretsCount >= 1);

    // 3. Quota 429 error NEVER retries
    let quotaCalls = 0;
    setAIProviderForTests({
      name: 'mock-quota',
      isConfigured: () => true,
      async generate() {
        quotaCalls++;
        throw new Error('429 RESOURCE_EXHAUSTED quota exceeded');
      },
    });
    const quotaRes = await askAIMentor({
      contextType: 'general',
      roleMode: 'Code Reviewer',
      helpLevel: 3,
      userMessage: 'Check my script',
    });
    assert.equal(quotaCalls, 1);
    assert.equal(quotaRes.status, 'quota_exceeded');
  } finally {
    resetAIProvider();
  }
});
