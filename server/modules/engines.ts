import crypto from 'node:crypto';
import type { DomainId, ObjectiveMasteryTier, SeniorityLevel } from '../../shared/types';
import { getDb } from '../db/database';
import { computeNextRevisionSchedule, deriveCareerRank } from '../labs/scoring';
import { logAuditEvent } from './audit';
import {
  toPublicCertQuestionDto,
  toPublicInterviewSessionDto,
  toPublicInvestigationDto,
  toPublicQuestionDto,
} from './dtos';

// ---------------- DASHBOARD & DOMAINS COVERAGE MATRIX ----------------
export function getDomainsMatrix() {
  const db = getDb();
  const domains = db
    .prepare('SELECT * FROM domains ORDER BY domain_order ASC')
    .all() as Array<{ id: DomainId; name: string; slug: string; description: string }>;

  return domains.map((d) => {
    const skills = db
      .prepare(
        `SELECT s.id, s.name, s.category, s.mastery_score, s.attempts_count, s.last_practiced_at, ds.weight
         FROM skills s
         JOIN domain_skills ds ON ds.skill_id = s.id
         WHERE ds.domain_id = ?`
      )
      .all(d.id) as Array<{
      id: string;
      name: string;
      category: string;
      mastery_score: number;
      attempts_count: number;
      last_practiced_at: string | null;
      weight: number;
    }>;

    const technologies = db
      .prepare('SELECT id, name, subskills_json, official_url, coverage_status FROM domain_technologies WHERE domain_id = ?')
      .all(d.id) as Array<{
      id: string;
      name: string;
      subskills_json: string;
      official_url: string;
      coverage_status: string;
    }>;

    const counts = {
      questions: (db.prepare('SELECT COUNT(*) as c FROM questions WHERE domain_id = ?').get(d.id) as { c: number }).c,
      challenges: (db.prepare('SELECT COUNT(*) as c FROM challenges WHERE domain_id = ?').get(d.id) as { c: number }).c,
      investigations: (db.prepare('SELECT COUNT(*) as c FROM investigations WHERE domain_id = ?').get(d.id) as { c: number }).c,
      certifications: (db.prepare('SELECT COUNT(*) as c FROM certifications WHERE domain_id = ?').get(d.id) as { c: number }).c,
    };

    const totalWeight = skills.reduce((acc, s) => acc + s.weight, 0) || 1;
    const weightedScore = Math.round(
      skills.reduce((acc, s) => acc + s.mastery_score * s.weight, 0) / totalWeight
    );

    return {
      ...d,
      specializationScore: weightedScore,
      skillCount: skills.length,
      skills,
      technologies: technologies.map((t) => ({
        id: t.id,
        name: t.name,
        subskills: JSON.parse(t.subskills_json) as string[],
        officialUrl: t.official_url,
        coverageStatus: t.coverage_status,
      })),
      coverageCounts: counts,
    };
  });
}

export function getDashboardOverview() {
  const db = getDb();
  const settings = db
    .prepare('SELECT owner_name, primary_role, locale, direction, ai_enabled, ai_daily_limit FROM user_settings WHERE id = 1')
    .get() as Record<string, unknown>;

  const domainRows = getDomainsMatrix();
  const rank = deriveCareerRank(domainRows.map((d) => d.specializationScore));

  const weakSkills = db
    .prepare('SELECT id, name, category, mastery_score, attempts_count, last_practiced_at FROM skills ORDER BY mastery_score ASC LIMIT 5')
    .all();

  const pendingRevisions = db
    .prepare("SELECT r.*, s.name as skill_name FROM revision_items r JOIN skills s ON s.id = r.skill_id WHERE r.status = 'pending' ORDER BY CASE r.priority WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END, r.due_at ASC LIMIT 5")
    .all();

  const activeLabs = db
    .prepare("SELECT ls.id, ls.challenge_id, ls.state, ls.provider, ls.lab_type, ls.runtime_profile, ls.expires_at, ls.updated_at, c.title as challenge_title, c.domain_id FROM lab_sessions ls JOIN challenges c ON c.id = ls.challenge_id WHERE ls.state IN ('Ready', 'Active', 'Evaluating') ORDER BY ls.updated_at DESC")
    .all();

  const openInvestigations = db
    .prepare("SELECT i.id, i.title, i.format, i.series_name, i.severity, i.domain_id, i.status, o.name as org_name FROM investigations i JOIN organizations o ON o.id = i.organization_id WHERE i.status = 'open' ORDER BY COALESCE(i.series_order, 999) ASC LIMIT 4")
    .all();

  const dailyWork = db
    .prepare('SELECT dw.*, o.name as org_name FROM daily_work_scenarios dw JOIN organizations o ON o.id = dw.organization_id LIMIT 1')
    .get() as Record<string, unknown> | undefined;

  const openTicketsCount = dailyWork
    ? (db.prepare("SELECT COUNT(*) as c FROM work_tickets WHERE scenario_id = ? AND status != 'completed' AND day_introduced <= ?").get(
        dailyWork.id as string,
        dailyWork.current_day as number
      ) as { c: number }).c
    : 0;

  const achievements = db.prepare('SELECT * FROM achievements ORDER BY unlocked DESC, id ASC').all();

  const recentVerifications = db
    .prepare('SELECT vr.*, c.title as challenge_title FROM verification_runs vr JOIN challenges c ON c.id = vr.challenge_id ORDER BY vr.created_at DESC LIMIT 6')
    .all();

  const certVersions = db
    .prepare(
      `SELECT cv.id, cv.version_label, cv.status, c.code, c.title,
              ROUND(AVG(eo.mastery_score)) as readiness
       FROM certification_versions cv
       JOIN certifications c ON c.id = cv.certification_id
       JOIN exam_objectives eo ON eo.version_id = cv.id
       WHERE cv.status = 'active'
       GROUP BY cv.id`
    )
    .all();

  return {
    settings,
    rank,
    domains: domainRows,
    weakSkills,
    pendingRevisions,
    activeLabs,
    openInvestigations,
    dailyWork: dailyWork ? { ...dailyWork, openTicketsCount } : null,
    achievements,
    recentVerifications,
    certReadiness: certVersions,
  };
}

// ---------------- ASSESSMENTS (STRICT LEAK-FREE PUBLIC DTOs + PENALTY GRADING) ----------------
export function getQuestionsByDomain(domainId?: string) {
  const db = getDb();
  const rows = domainId && domainId !== 'all'
    ? db
        .prepare(
          `SELECT q.id, q.domain_id, q.skill_id, q.category, q.format, q.difficulty, q.seniority, q.prompt,
                  q.options_json, q.content_version, q.review_status,
                  sr.title as source_title, sr.url as source_url, sr.provider as source_provider
           FROM questions q JOIN source_references sr ON sr.id = q.source_ref_id
           WHERE q.domain_id = ? ORDER BY q.id`
        )
        .all(domainId)
    : db
        .prepare(
          `SELECT q.id, q.domain_id, q.skill_id, q.category, q.format, q.difficulty, q.seniority, q.prompt,
                  q.options_json, q.content_version, q.review_status,
                  sr.title as source_title, sr.url as source_url, sr.provider as source_provider
           FROM questions q JOIN source_references sr ON sr.id = q.source_ref_id
           ORDER BY q.domain_id, q.id`
        )
        .all();

  return (rows as Array<Record<string, unknown>>).map(toPublicQuestionDto);
}

export function gradeTheoryAssessment(params: {
  domainId: string;
  answers: Array<{ questionId: string; response: string | string[] }>;
  aiAssisted?: boolean;
}) {
  const db = getDb();
  let correctCount = 0;
  const breakdown: Array<{
    questionId: string;
    prompt: string;
    correct: boolean;
    scorePercent: number;
    explanation: string;
    skillId: string;
  }> = [];

  for (const ans of params.answers) {
    const q = db
      .prepare('SELECT * FROM questions WHERE id = ?')
      .get(ans.questionId) as
      | {
          id: string;
          domain_id: string;
          skill_id: string;
          format: string;
          prompt: string;
          correct_answer_json: string;
          explanation: string;
          rubric_keywords_json: string;
        }
      | undefined;
    if (!q) continue;

    const expected = JSON.parse(q.correct_answer_json);
    const keywords = JSON.parse(q.rubric_keywords_json) as string[];
    let isCorrect = false;
    let qScore = 0;

    if (q.format === 'multiple_select' && Array.isArray(expected)) {
      const responseList = Array.isArray(ans.response)
        ? ans.response
        : typeof ans.response === 'string' && ans.response.trim()
          ? [ans.response.trim()]
          : [];
      const expSet = new Set(expected.map((x: unknown) => String(x)));
      const gotSet = new Set(responseList.map((x) => String(x)));
      const truePositives = [...gotSet].filter((x) => expSet.has(x)).length;
      const falsePositives = [...gotSet].filter((x) => !expSet.has(x)).length;

      // Exact set required for `correct`; extra wrong options actively penalize score!
      isCorrect = expSet.size === gotSet.size && truePositives === expSet.size && falsePositives === 0;
      const penalizedRaw = (truePositives - falsePositives * 0.5) / Math.max(1, expSet.size);
      qScore = Math.max(0, Math.min(100, Math.round(penalizedRaw * 100)));
    } else if (
      q.format === 'open_ended' ||
      q.format === 'short_answer' ||
      q.format === 'scenario' ||
      q.format === 'code_config'
    ) {
      const text = String(ans.response || '').toLowerCase();
      const matched = keywords.filter((kw) => text.includes(kw.toLowerCase())).length;
      const depthBonus = q.format === 'short_answer' ? 0 : text.trim().length > 60 ? 10 : 0;
      const base = Math.round((matched / Math.max(1, keywords.length)) * (100 - depthBonus));
      qScore = matched > 0 ? Math.min(100, base + depthBonus) : 0;
      isCorrect = qScore >= 65;
    } else {
      isCorrect = String(ans.response).trim() === String(expected).trim();
      qScore = isCorrect ? 100 : 0;
    }

    if (isCorrect) correctCount += 1;
    breakdown.push({
      questionId: q.id,
      prompt: q.prompt,
      correct: isCorrect,
      scorePercent: qScore,
      explanation: q.explanation,
      skillId: q.skill_id,
    });

    const skill = db
      .prepare('SELECT mastery_score FROM skills WHERE id = ?')
      .get(q.skill_id) as { mastery_score: number } | undefined;
    if (skill) {
      const next = Math.min(100, Math.max(5, Math.round(skill.mastery_score * 0.75 + qScore * 0.25)));
      db.prepare(
        "UPDATE skills SET mastery_score = ?, attempts_count = attempts_count + 1, last_practiced_at = datetime('now') WHERE id = ?"
      ).run(next, q.skill_id);
      db.prepare(
        'INSERT INTO score_history (domain_id, skill_id, score, source_type, ai_assisted) VALUES (?, ?, ?, ?, ?)'
      ).run(q.domain_id, q.skill_id, qScore, 'theory_assessment', params.aiAssisted ? 1 : 0);
    }

    if (!isCorrect) {
      const revId = `rev-q-${q.skill_id}`;
      const sched = computeNextRevisionSchedule(1, 2.5, qScore);
      db.prepare(
        `INSERT INTO revision_items (id, skill_id, domain_id, topic, reason, priority, status, interval_days, ease_factor, due_at)
         VALUES (?, ?, ?, ?, ?, 'High', 'pending', ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET reason = excluded.reason, status = 'pending', due_at = excluded.due_at`
      ).run(
        revId,
        q.skill_id,
        q.domain_id,
        `Concept Review: ${q.prompt.slice(0, 56)}...`,
        `Missed theoretical assessment question (${qScore}% rubric match).`,
        sched.nextIntervalDays,
        sched.nextEaseFactor,
        sched.dueAtIso
      );
    }
  }

  const totalScore = breakdown.length > 0
    ? Math.round(breakdown.reduce((acc, b) => acc + b.scorePercent, 0) / breakdown.length)
    : 0;

  const attemptId = `asm-${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(
    'INSERT INTO assessment_attempts (id, domain_id, mode, score, total_questions, correct_count, answers_json, ai_assisted) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    attemptId,
    params.domainId,
    'theory',
    totalScore,
    breakdown.length,
    correctCount,
    JSON.stringify(breakdown),
    params.aiAssisted ? 1 : 0
  );

  logAuditEvent(db, 'assessment.completed', 'owner', attemptId, { domainId: params.domainId, totalScore });
  return { attemptId, score: totalScore, correctCount, totalQuestions: breakdown.length, breakdown };
}

// ---------------- INTERVIEW SIMULATOR (5-7 TURN ADAPTIVE PLANS) ----------------
interface InterviewPillar {
  type: string;
  prompt: string;
  keywords: string[];
  followUpWeak: string;
  followUpStrong: string;
}

const INTERVIEW_RUBRICS: Record<string, InterviewPillar[]> = {
  linux: [
    {
      type: 'Troubleshooting',
      prompt: 'A production web server responds slowly and `ss -tan` shows 4,000 sockets in CLOSE_WAIT. What does that tell you and how do you isolate the owning process?',
      keywords: ['FIN', 'close()', 'application', 'leak', 'ss -tanp', 'lsof'],
      followUpWeak: 'Clarify which side failed to call close(): remote peer or local app, and which socket flag reveals PIDs.',
      followUpStrong: 'Follow-up: Given a leaked socket FD in a running worker, how do you inspect `/proc/<pid>/fd` and gracefully drain traffic without dropping active TLS sessions?',
    },
    {
      type: 'Architecture & Resource Limits',
      prompt: 'Explain how systemd slices, cgroups v2 (`MemoryHigh`/`MemoryMax`), and `OOMScoreAdjust` protect sshd and kubelet under memory pressure.',
      keywords: ['cgroup', 'MemoryHigh', 'MemoryMax', 'OOMScoreAdjust', 'slice'],
      followUpWeak: 'Which directive applies kernel memory throttling prior to hard OOMKill?',
      followUpStrong: 'Follow-up: How does PSI (`memory.pressure`) help distinguish reclaim thrashing before an OOM event?',
    },
    {
      type: 'Boot & Security Hardening',
      prompt: 'After tightening SSH and editing `/etc/fstab` on RHEL 10, a reboot drops to emergency target or denies an NFS/custom unit under SELinux enforcing mode. Walk through your recovery workflow.',
      keywords: ['journalctl', 'mount', 'restorecon', 'ausearch', 'sshd -t'],
      followUpWeak: 'Which command checks SELinux AVCs and restores default file context labels safely?',
      followUpStrong: 'Follow-up: Explain how `nofail` vs `_netdev` mount options and `rd.break` change boot recovery strategy.',
    },
  ],
  devops: [
    {
      type: 'Container Packaging',
      prompt: 'Walk through designing a reproducible, least-privilege multi-stage container build pipeline.',
      keywords: ['multi-stage', 'digest', 'non-root', 'USER', 'layer', '.dockerignore'],
      followUpWeak: 'How do you prevent build tokens from persisting in container layer history?',
      followUpStrong: 'Follow-up: Compare `--mount=type=secret` in BuildKit against `ARG` and environment variables.',
    },
    {
      type: 'CI/CD Provenance',
      prompt: 'How do you eliminate long-lived cloud IAM credentials from CI/CD pipelines and enforce promotion immutability?',
      keywords: ['OIDC', 'short-lived', 'digest', 'SHA256', 'artifact'],
      followUpWeak: 'How does CI OIDC token exchange establish identity without static secret keys?',
      followUpStrong: 'Follow-up: Which JWT subject/branch claims must be restricted in trust policies to block fork abuse?',
    },
    {
      type: 'Rollback & Deployment Strategy',
      prompt: 'Compare blue/green vs canary rollouts when a backward-incompatible database schema migration is involved.',
      keywords: ['expand', 'contract', 'migration', 'canary', 'rollback'],
      followUpWeak: 'Why must schema drops be deferred until old application binaries finish draining?',
      followUpStrong: 'Follow-up: Design a 3-phase expand-and-contract deployment plan guaranteeing zero downtime during rollback.',
    },
  ],
  devsecops: [
    {
      type: 'Supply Chain & Secrets',
      prompt: 'An engineer accidentally pushed an AWS key and private signing certificate to a private Git repo. Walk through incident containment beyond deleting the file.',
      keywords: ['revoke', 'rotate', 'audit', 'history', 'secret scan'],
      followUpWeak: 'Why does a follow-up commit removing the key fail to neutralize the exposure?',
      followUpStrong: 'Follow-up: How do you combine pre-commit hooks, push protection, and short-lived OIDC federation to close this class of failure?',
    },
    {
      type: 'Runtime Hardening',
      prompt: 'How do you harden Linux workloads and Kubernetes pods to restrict privilege escalation and lateral movement?',
      keywords: ['runAsNonRoot', 'allowPrivilegeEscalation', 'NetworkPolicy', 'drop', 'readOnlyRootFilesystem'],
      followUpWeak: 'Which SecurityContext field blocks setuid binaries and kernel capability acquisition?',
      followUpStrong: 'Follow-up: How do seccomp profiles and eBPF/Falco runtime alerts complement read-only root filesystems?',
    },
  ],
};

function getInterviewBank(domainId: string, role: string): InterviewPillar[] {
  if (INTERVIEW_RUBRICS[domainId]) return INTERVIEW_RUBRICS[domainId];
  return [
    {
      type: 'Architecture & Scalability',
      prompt: `In a ${role} architecture review for ${domainId}, a critical downstream dependency degrades under 3x load. Walk through circuit breaking, backpressure, and graceful degradation.`,
      keywords: ['timeout', 'circuit', 'backoff', 'queue', 'blast radius'],
      followUpWeak: 'Clarify why retries without jitter amplify load during an outage.',
      followUpStrong: 'Follow-up: How do you tune timeout budgets across a multi-hop call chain so upstream retries do not exhaust downstream pools?',
    },
    {
      type: 'Troubleshooting & Telemetry',
      prompt: `Walk through your structured root-cause investigation when ${domainId} production p99 latency spikes 10x without error logs increasing.`,
      keywords: ['saturation', 'lock', 'latency', 'trace', 'root cause'],
      followUpWeak: 'Distinguish queue wait/lock contention from CPU saturation when errors remain flat.',
      followUpStrong: 'Follow-up: What post-incident verification check proves you fixed the root cause rather than restarting the symptom?',
    },
    {
      type: 'Security & Governance',
      prompt: `How do you enforce least privilege, credential rotation, and deterministic validation across ${domainId} automation?`,
      keywords: ['least privilege', 'rotation', 'secret', 'audit', 'validation'],
      followUpWeak: 'Identify two controls that prevent secrets from leaking into structured logs or state files.',
      followUpStrong: 'Follow-up: How would you design zero-trust access between control plane workers and production targets?',
    },
  ];
}

export function startInterviewSession(params: {
  domainId: string;
  role: string;
  seniority: SeniorityLevel;
  mode?: 'theoretical' | 'practical' | 'role_specific' | 'troubleshooting' | 'full';
}) {
  const db = getDb();
  const id = `int-${crypto.randomBytes(6).toString('hex')}`;
  const mode = params.mode || 'full';
  const totalTurns =
    params.seniority === 'Lead' ? 6 : params.seniority === 'Senior' ? 5 : 4;
  const bank = getInterviewBank(params.domainId, params.role);
  const firstQ = bank[0];
  const seniorPrefix =
    params.seniority === 'Lead'
      ? '[Lead Depth Expected: System trade-offs, security governance, org failure modes] '
      : params.seniority === 'Senior'
        ? '[Senior Depth Expected: Internals, failure edge cases, quantitative reasoning] '
        : `[${params.seniority} Level · Mode: ${mode}] `;

  db.prepare(
    'INSERT INTO interview_sessions (id, domain_id, role, seniority, mode, total_turns, status, current_turn) VALUES (?, ?, ?, ?, ?, ?, ?, 1)'
  ).run(id, params.domainId, params.role, params.seniority, mode, totalTurns, 'in_progress');

  db.prepare(
    'INSERT INTO interview_turns (session_id, turn_index, question_type, prompt, rubric_json) VALUES (?, 1, ?, ?, ?)'
  ).run(id, firstQ.type, `${seniorPrefix}${firstQ.prompt}`, JSON.stringify(firstQ));

  return getInterviewSession(id);
}

export function getInterviewSession(id: string) {
  const db = getDb();
  const session = db.prepare('SELECT * FROM interview_sessions WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!session) return null;
  const turns = db
    .prepare('SELECT id, turn_index, question_type, prompt, user_answer, score, feedback, follow_up_reason, created_at FROM interview_turns WHERE session_id = ? ORDER BY turn_index ASC')
    .all(id) as Array<Record<string, unknown>>;
  return toPublicInterviewSessionDto(session, turns);
}

export function submitInterviewTurn(sessionId: string, answer: string) {
  const db = getDb();
  const session = db.prepare('SELECT * FROM interview_sessions WHERE id = ?').get(sessionId) as {
    id: string;
    domain_id: string;
    role: string;
    seniority: SeniorityLevel;
    current_turn: number;
    total_turns: number;
    status: string;
  } | undefined;
  if (!session) throw new Error('Interview session not found');
  if (session.status === 'completed') throw new Error('Interview already completed');

  const currentTurn = db
    .prepare('SELECT * FROM interview_turns WHERE session_id = ? AND turn_index = ?')
    .get(sessionId, session.current_turn) as {
    id: number;
    rubric_json: string;
  };
  const rubric = JSON.parse(currentTurn.rubric_json) as InterviewPillar;

  const lower = answer.toLowerCase();
  const matched = rubric.keywords.filter((kw) => lower.includes(kw.toLowerCase()));
  const missing = rubric.keywords.filter((kw) => !lower.includes(kw.toLowerCase()));
  const hasDepth = answer.trim().length >= 90;
  const hasSecuritySignal = /(secret|least privilege|permission|auth|encrypt|selinux|firewall|non-root|tls)/i.test(answer);
  const hasReasoningSignal = /(because|therefore|verify|root cause|trade-off|measure|latency|prevent)/i.test(answer);

  const keywordRatio = matched.length / Math.max(1, rubric.keywords.length);
  const rawScore = Math.min(
    100,
    Math.round(keywordRatio * 75 + (hasDepth ? 10 : 0) + (hasReasoningSignal ? 10 : 0) + (hasSecuritySignal ? 5 : 0))
  );

  const feedback =
    rawScore >= 75
      ? `Strong technical depth (${rawScore}%). Addressed: ${matched.join(', ')}.`
      : `Partial coverage (${rawScore}%). Expand on: ${missing.slice(0, 3).join(', ')}.`;

  db.prepare('UPDATE interview_turns SET user_answer = ?, score = ?, feedback = ? WHERE id = ?').run(
    answer,
    rawScore,
    feedback,
    currentTurn.id
  );

  const bank = getInterviewBank(session.domain_id, session.role);
  const maxTurns = session.total_turns || 5;

  if (session.current_turn < maxTurns) {
    const nextTurnIdx = session.current_turn + 1;
    let nextPrompt: string;
    let nextRubric: InterviewPillar;
    let questionType: string;
    let followReason: string;

    if (nextTurnIdx % 2 === 0) {
      // Adaptive deep-dive or remediation probe on the pillar just answered
      nextPrompt = rawScore >= 70 ? rubric.followUpStrong : rubric.followUpWeak;
      nextRubric = rubric;
      questionType = 'Adaptive Follow-Up';
      followReason =
        rawScore >= 70
          ? 'Probing production edge cases & deeper internals after strong response'
          : 'Targeted clarification probe on missed foundational mechanisms';
    } else {
      const bankIdx = Math.floor((nextTurnIdx - 1) / 2) % bank.length;
      nextRubric = bank[bankIdx];
      nextPrompt = nextRubric.prompt;
      questionType = nextRubric.type;
      followReason = `Competency pillar ${bankIdx + 1} progression`;
    }

    db.prepare(
      'INSERT INTO interview_turns (session_id, turn_index, question_type, prompt, rubric_json, follow_up_reason) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(sessionId, nextTurnIdx, questionType, nextPrompt, JSON.stringify(nextRubric), followReason);
    db.prepare("UPDATE interview_sessions SET current_turn = ?, updated_at = datetime('now') WHERE id = ?").run(
      nextTurnIdx,
      sessionId
    );
  } else {
    const allTurns = db
      .prepare('SELECT score, user_answer, feedback FROM interview_turns WHERE session_id = ?')
      .all(sessionId) as Array<{ score: number; user_answer: string; feedback: string }>;
    const overall = Math.round(allTurns.reduce((a, t) => a + (t.score || 0), 0) / Math.max(1, allTurns.length));
    const combinedAnswers = allTurns.map((t) => t.user_answer || '').join(' ');

    const dimensions = {
      technicalCorrectness: overall,
      depth: Math.min(100, Math.round(overall * 0.8 + (combinedAnswers.length > 300 ? 20 : 8))),
      reasoning: Math.min(100, /(because|root cause|trade-off|verify)/i.test(combinedAnswers) ? overall + 8 : Math.max(25, overall - 10)),
      communication: Math.min(100, combinedAnswers.length > 220 ? Math.max(60, overall) : 45),
      securityAwareness: /(least privilege|secret|chmod|selinux|non-root|tls|auth|revoke)/i.test(combinedAnswers)
        ? Math.min(100, overall + 10)
        : Math.max(30, overall - 18),
      problemSolving: overall,
    };

    const weaknesses = missing.length > 0 ? [`Reinforce: ${missing.join(', ')}`] : ['Sustain multi-pillar depth across timed incidents'];
    const summary = `Completed ${maxTurns}-turn ${session.seniority} ${session.role} (${session.domain_id}) simulation at ${overall}% overall.`;

    db.prepare(
      "UPDATE interview_sessions SET status = 'completed', overall_score = ?, weaknesses_json = ?, dimensions_json = ?, report_summary = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(overall, JSON.stringify(weaknesses), JSON.stringify(dimensions), summary, sessionId);
  }

  return getInterviewSession(sessionId);
}

// ---------------- INVESTIGATIONS ENGINE (EVIDENCE, HYPOTHESES, NOTES, REPORT) ----------------
export function listInvestigationsPublic() {
  const db = getDb();
  const orgs = db.prepare('SELECT * FROM organizations').all() as Array<Record<string, unknown>>;
  const rows = db
    .prepare(
      `SELECT i.id, i.title, i.format, i.series_name, i.series_order, i.organization_id, i.domain_id,
              i.assigned_role, i.severity, i.difficulty, i.rh_course, i.rh_unit_number, i.rh_unit_title,
              i.case_dir, i.briefing, i.incident_description, i.artifacts_json, i.timeline_json,
              i.tasks_json, i.status, i.linked_challenge_id,
              o.name as org_name, o.industry
       FROM investigations i
       JOIN organizations o ON o.id = i.organization_id
       ORDER BY COALESCE(i.series_order, 999) ASC, i.format ASC, i.id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const runs = db
    .prepare('SELECT id, investigation_id, score, feedback, passed, created_at FROM investigation_runs ORDER BY created_at DESC LIMIT 40')
    .all();

  const hypotheses = db
    .prepare('SELECT id, investigation_id, statement, status, evidence_ref, created_at FROM investigation_hypotheses ORDER BY created_at DESC')
    .all();

  const notes = db
    .prepare('SELECT id, investigation_id, note_type, content, created_at FROM investigation_notes ORDER BY id DESC LIMIT 100')
    .all();

  return {
    organizations: orgs.map((o) => ({
      id: o.id,
      name: o.name,
      industry: o.industry,
      overview: o.overview,
      keySystems: JSON.parse(o.key_systems_json as string),
      characters: JSON.parse(o.characters_json as string),
    })),
    investigations: rows.map(toPublicInvestigationDto),
    runs,
    hypotheses,
    notes,
  };
}

export function addInvestigationHypothesis(params: {
  investigationId: string;
  statement: string;
  evidenceRef?: string;
}) {
  const db = getDb();
  const exists = db.prepare('SELECT id FROM investigations WHERE id = ?').get(params.investigationId);
  if (!exists) throw new Error('Investigation not found');
  const id = `hyp-${crypto.randomBytes(4).toString('hex')}`;
  db.prepare(
    'INSERT INTO investigation_hypotheses (id, investigation_id, statement, status, evidence_ref) VALUES (?, ?, ?, ?, ?)'
  ).run(id, params.investigationId, params.statement, 'proposed', params.evidenceRef || null);
  return { id, status: 'proposed' };
}

export function addInvestigationNote(params: {
  investigationId: string;
  noteType: 'hypothesis' | 'evidence' | 'finding' | 'contradiction' | 'decision' | 'question';
  content: string;
}) {
  const db = getDb();
  const exists = db.prepare('SELECT id FROM investigations WHERE id = ?').get(params.investigationId);
  if (!exists) throw new Error('Investigation not found');
  const res = db
    .prepare('INSERT INTO investigation_notes (investigation_id, note_type, content) VALUES (?, ?, ?)')
    .run(params.investigationId, params.noteType, params.content);
  return { id: Number(res.lastInsertRowid) };
}

export function submitInvestigationRca(params: {
  investigationId: string;
  rootCause: string;
  remediation: string;
  executiveSummary?: string;
  evidenceAnalysis?: string;
  preventiveActions?: string;
  decisions?: string[];
}) {
  const db = getDb();
  const inv = db
    .prepare('SELECT id, domain_id, rubric_keywords_json, linked_challenge_id FROM investigations WHERE id = ?')
    .get(params.investigationId) as {
    id: string;
    domain_id: string;
    rubric_keywords_json: string;
    linked_challenge_id: string | null;
  } | undefined;
  if (!inv) throw new Error('Investigation not found');

  const keywords = JSON.parse(inv.rubric_keywords_json) as string[];
  const fullReportText = [
    params.executiveSummary || '',
    params.evidenceAnalysis || '',
    params.rootCause,
    params.remediation,
    params.preventiveActions || '',
  ]
    .join(' ')
    .toLowerCase();

  const matched = keywords.filter((k) => fullReportText.includes(k.toLowerCase()));
  const missing = keywords.filter((k) => !fullReportText.includes(k.toLowerCase()));

  // Multi-factor investigative scoring: keyword evidence (55%) + structured reasoning/artifacts (25%) + investigative records/lab verification (20%)
  const keywordScore = (matched.length / Math.max(1, keywords.length)) * 55;
  const structuredSections = [
    params.rootCause.trim().length >= 30,
    params.remediation.trim().length >= 25,
    (params.evidenceAnalysis || '').trim().length >= 20,
    (params.preventiveActions || '').trim().length >= 15,
  ].filter(Boolean).length;
  const reasoningScore = (structuredSections / 4) * 25;

  const hypsCount = (
    db.prepare('SELECT COUNT(*) as c FROM investigation_hypotheses WHERE investigation_id = ?').get(inv.id) as { c: number }
  ).c;
  const notesCount = (
    db.prepare('SELECT COUNT(*) as c FROM investigation_notes WHERE investigation_id = ?').get(inv.id) as { c: number }
  ).c;
  const labPassed = inv.linked_challenge_id
    ? Boolean(
        db
          .prepare('SELECT id FROM verification_runs WHERE challenge_id = ? AND passed = 1 LIMIT 1')
          .get(inv.linked_challenge_id)
      )
    : false;
  const investigationProcessScore =
    (hypsCount > 0 ? 7 : 0) + (notesCount > 0 ? 7 : 0) + (labPassed ? 6 : 4);

  const score = Math.min(100, Math.round(keywordScore + reasoningScore + investigationProcessScore));
  const passed = score >= 65;

  const runId = `invrun-${crypto.randomBytes(5).toString('hex')}`;
  const feedback = passed
    ? `Investigation report verified (${score}%). Evidence aligned with causal mechanisms (${matched.slice(0, 4).join(', ')}). Case marked resolved; sealed answer key remains protected.`
    : `Investigation report incomplete (${score}%). Re-examine digital artifacts and document missing technical evidence around: ${missing.slice(0, 4).join(', ')}.`;

  db.prepare(
    'INSERT INTO investigation_runs (id, investigation_id, root_cause_submitted, remediation_submitted, decisions_json, report_json, score, feedback, passed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    runId,
    inv.id,
    params.rootCause,
    params.remediation,
    JSON.stringify(params.decisions || []),
    JSON.stringify({
      executiveSummary: params.executiveSummary || '',
      evidenceAnalysis: params.evidenceAnalysis || '',
      preventiveActions: params.preventiveActions || '',
    }),
    score,
    feedback,
    passed ? 1 : 0
  );

  if (passed) {
    db.prepare("UPDATE investigations SET status = 'resolved' WHERE id = ?").run(inv.id);
    db.prepare(
      "UPDATE achievements SET unlocked = 1, unlocked_at = datetime('now'), evidence = ? WHERE code = 'ROOT_CAUSE_RCA' AND unlocked = 0"
    ).run(`Resolved investigation ${inv.id} (${score}%)`);
  }

  logAuditEvent(db, 'investigation.submitted', 'owner', inv.id, { score, passed });

  // CRITICAL SECURITY RULE (Sec 3.7 & Sec 8.10): NEVER expose expectedRootCause or sealed answer key in response!
  return { runId, score, passed, feedback };
}

// ---------------- DAILY WORK SIMULATION ----------------
export function getDailyWorkState(scenarioId = 'dw-vanguard-shift') {
  const db = getDb();
  const scenario = db
    .prepare('SELECT dw.*, o.name as org_name, o.industry FROM daily_work_scenarios dw JOIN organizations o ON o.id = dw.organization_id WHERE dw.id = ?')
    .get(scenarioId) as { id: string; current_day: number } | undefined;
  if (!scenario) return null;

  const tickets = db
    .prepare('SELECT * FROM work_tickets WHERE scenario_id = ? AND day_introduced <= ? ORDER BY day_introduced ASC, priority DESC')
    .all(scenarioId, scenario.current_day);
  const activities = db
    .prepare('SELECT * FROM daily_work_activities WHERE scenario_id = ? AND day_introduced <= ? ORDER BY day_introduced ASC, id ASC')
    .all(scenarioId, scenario.current_day);
  const handovers = db
    .prepare('SELECT * FROM work_handovers WHERE scenario_id = ? ORDER BY day_number DESC')
    .all(scenarioId);

  return { scenario, tickets, activities, handovers };
}

export function updateWorkTicket(ticketId: string, status: 'open' | 'in_progress' | 'completed', resolutionNotes?: string) {
  const db = getDb();
  db.prepare(
    "UPDATE work_tickets SET status = ?, resolution_notes = COALESCE(?, resolution_notes), updated_at = datetime('now') WHERE id = ?"
  ).run(status, resolutionNotes ?? null, ticketId);
}

export function updateDailyWorkActivity(activityId: string, status: 'pending' | 'acknowledged' | 'completed', responseNotes?: string) {
  const db = getDb();
  db.prepare(
    'UPDATE daily_work_activities SET status = ?, response_notes = COALESCE(?, response_notes) WHERE id = ?'
  ).run(status, responseNotes ?? null, activityId);
}

export function advanceDailyWorkday(scenarioId: string, handoverNotes: string) {
  const db = getDb();
  const scenario = db
    .prepare('SELECT * FROM daily_work_scenarios WHERE id = ?')
    .get(scenarioId) as { id: string; current_day: number } | undefined;
  if (!scenario) throw new Error('Daily work scenario not found');

  const openCount = (db
    .prepare("SELECT COUNT(*) as c FROM work_tickets WHERE scenario_id = ? AND day_introduced <= ? AND status != 'completed'")
    .get(scenarioId, scenario.current_day) as { c: number }).c;
  const doneCount = (db
    .prepare("SELECT COUNT(*) as c FROM work_tickets WHERE scenario_id = ? AND day_introduced <= ? AND status = 'completed'")
    .get(scenarioId, scenario.current_day) as { c: number }).c;

  db.prepare(
    'INSERT INTO work_handovers (scenario_id, day_number, handover_notes, open_ticket_count, completed_ticket_count) VALUES (?, ?, ?, ?, ?)'
  ).run(scenarioId, scenario.current_day, handoverNotes, openCount, doneCount);

  const nextDay = scenario.current_day + 1;
  db.prepare('UPDATE daily_work_scenarios SET current_day = ?, shift_summary = ? WHERE id = ?').run(
    nextDay,
    `Day ${nextDay} Active Shift — ${openCount} carried-over open ticket(s) preserved from Day ${scenario.current_day}.`,
    scenarioId
  );

  db.prepare(
    "UPDATE achievements SET unlocked = 1, unlocked_at = datetime('now'), evidence = ? WHERE code = 'SHIFT_CONTINUITY' AND unlocked = 0"
  ).run(`Completed Day ${scenario.current_day} handover and transitioned to Day ${nextDay}`);

  return getDailyWorkState(scenarioId);
}

// ---------------- CERTIFICATIONS (QUESTION-BACKED EXAMS + 5 OBJECTIVE TIERS) ----------------
export function deriveObjectiveTier(score: number, attemptsCount: number, practicalVerified: boolean): ObjectiveMasteryTier {
  if (practicalVerified && score >= 80) return 'verified_practical';
  if (attemptsCount === 0) return 'unassessed';
  if (score >= 78) return 'demonstrated';
  if (score >= 55) return 'developing';
  return 'weak';
}

export function listCertificationsWithVersions() {
  const db = getDb();
  const certs = db.prepare('SELECT * FROM certifications ORDER BY id').all() as Array<Record<string, unknown>>;
  return certs.map((c) => {
    const versions = db
      .prepare('SELECT * FROM certification_versions WHERE certification_id = ? ORDER BY status ASC, released_date DESC')
      .all(c.id as string) as Array<Record<string, unknown>>;
    const enrichedVersions = versions.map((v) => {
      const objectives = db
        .prepare('SELECT * FROM exam_objectives WHERE version_id = ? ORDER BY code ASC')
        .all(v.id as string) as Array<{
        id: string;
        code: string;
        title: string;
        weight_percent: number;
        mastery_score: number;
        mastery_tier: ObjectiveMasteryTier;
        practical_challenge_id: string | null;
      }>;
      const totalW = objectives.reduce((a, o) => a + o.weight_percent, 0) || 1;
      const readiness = Math.round(
        objectives.reduce((a, o) => a + o.mastery_score * o.weight_percent, 0) / totalW
      );
      const attempts = db
        .prepare('SELECT * FROM certification_attempts WHERE version_id = ? ORDER BY created_at DESC LIMIT 8')
        .all(v.id as string);
      const questionsCount = (
        db.prepare('SELECT COUNT(*) as c FROM certification_questions WHERE version_id = ?').get(v.id as string) as { c: number }
      ).c;
      return { ...v, objectives, readiness, attempts, questionsCount };
    });
    return { ...c, versions: enrichedVersions };
  });
}

export function getCertificationMockQuestions(versionId: string) {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT cq.id, cq.version_id, cq.objective_id, cq.prompt, cq.options_json, cq.difficulty,
              eo.code as objective_code
       FROM certification_questions cq
       JOIN exam_objectives eo ON eo.id = cq.objective_id
       WHERE cq.version_id = ?
       ORDER BY eo.code ASC, cq.id ASC`
    )
    .all(versionId) as Array<Record<string, unknown>>;

  return rows.map(toPublicCertQuestionDto);
}

export function submitCertificationMockExam(params: {
  versionId: string;
  durationSeconds: number;
  responses: Array<{ questionId: string; selectedOption: string }>;
}) {
  const db = getDb();
  const questions = db
    .prepare('SELECT * FROM certification_questions WHERE version_id = ?')
    .all(params.versionId) as Array<{
    id: string;
    objective_id: string;
    prompt: string;
    correct_answer_json: string;
    explanation: string;
  }>;

  if (questions.length === 0) {
    throw new Error('No certification exam questions found for this version');
  }

  const responseMap = new Map(params.responses.map((r) => [r.questionId, r.selectedOption]));
  const questionResults = questions.map((q) => {
    const selected = (responseMap.get(q.id) || '').trim();
    const expected = String(JSON.parse(q.correct_answer_json)).trim();
    const correct = selected.length > 0 && selected === expected;
    return {
      questionId: q.id,
      objectiveId: q.objective_id,
      prompt: q.prompt,
      correct,
      explanation: q.explanation,
    };
  });

  const objectives = db
    .prepare('SELECT * FROM exam_objectives WHERE version_id = ?')
    .all(params.versionId) as Array<{
    id: string;
    code: string;
    title: string;
    weight_percent: number;
    mastery_score: number;
    practical_challenge_id: string | null;
  }>;

  const objBreakdown = objectives.map((obj) => {
    const relevant = questionResults.filter((r) => r.objectiveId === obj.id);
    const pct =
      relevant.length > 0
        ? Math.round((relevant.filter((r) => r.correct).length / relevant.length) * 100)
        : 0;
    const updatedMastery = relevant.length > 0
      ? Math.round(obj.mastery_score * 0.4 + pct * 0.6)
      : obj.mastery_score;

    const practicalVerified = obj.practical_challenge_id
      ? Boolean(
          db
            .prepare('SELECT id FROM verification_runs WHERE challenge_id = ? AND passed = 1 LIMIT 1')
            .get(obj.practical_challenge_id)
        )
      : false;
    const nextTier = deriveObjectiveTier(updatedMastery, relevant.length > 0 ? 1 : 0, practicalVerified);

    db.prepare('UPDATE exam_objectives SET mastery_score = ?, mastery_tier = ? WHERE id = ?').run(
      updatedMastery,
      nextTier,
      obj.id
    );
    return {
      objectiveId: obj.id,
      code: obj.code,
      title: obj.title,
      score: pct,
      tier: nextTier,
      answeredQuestions: relevant.length,
    };
  });

  const score = Math.round(
    (questionResults.filter((r) => r.correct).length / Math.max(1, questionResults.length)) * 100
  );
  const readinessVerdict = score >= 80 ? 'Exam Ready' : score >= 65 ? 'Approaching Readiness' : 'Needs Remediation';
  const attemptId = `certatt-${crypto.randomBytes(5).toString('hex')}`;

  db.prepare(
    'INSERT INTO certification_attempts (id, version_id, mode, score, duration_seconds, objective_breakdown_json, readiness_verdict) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(attemptId, params.versionId, 'timed_mock', score, params.durationSeconds, JSON.stringify(objBreakdown), readinessVerdict);

  if (score >= 80) {
    db.prepare(
      "UPDATE achievements SET unlocked = 1, unlocked_at = datetime('now'), evidence = ? WHERE code = 'CERT_READINESS_80' AND unlocked = 0"
    ).run(`Scored ${score}% on certification mock exam ${params.versionId}`);
  }

  logAuditEvent(db, 'certification.mock_exam_submitted', 'owner', params.versionId, { score, readinessVerdict });

  return {
    attemptId,
    score,
    readinessVerdict,
    objectiveBreakdown: objBreakdown,
    questionResults,
  };
}
