import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  ChallengeCategory,
  LabSessionInfo,
  LabSessionState,
  ProviderCapability,
  RuntimeProfile,
  VerificationCheckResult,
  VerificationRunResult,
} from '../../shared/types';
import { getDb } from '../db/database';
import { logAuditEvent } from '../modules/audit';
import { defaultLabWorker } from './LabWorker';
import { ProviderUnavailableError, type LabProvisionContext } from './providers/types';
import { safeResolveInSandbox, scrubbedLabEnv } from './sandboxIsolation';
import { canTransitionSessionState, computeNextRevisionSchedule, evaluateFiveCriteria } from './scoring';

export { ProviderUnavailableError, safeResolveInSandbox, scrubbedLabEnv };

export function getLabSandboxRoot(): string {
  return path.resolve(process.env.LAB_SANDBOX_ROOT || '/tmp/archon-labs');
}

export function getProviderCapabilities(): ProviderCapability[] {
  return defaultLabWorker.listCapabilities();
}

function transitionSession(db: DatabaseSync, sessionId: string, nextState: LabSessionState): void {
  const row = db
    .prepare('SELECT state FROM lab_sessions WHERE id = ?')
    .get(sessionId) as { state: LabSessionState } | undefined;
  if (!row) throw new Error('Lab session not found');
  if (row.state !== nextState && !canTransitionSessionState(row.state, nextState)) {
    throw new Error(`Invalid session transition: ${row.state} -> ${nextState}`);
  }
  db.prepare("UPDATE lab_sessions SET state = ?, updated_at = datetime('now') WHERE id = ?").run(
    nextState,
    sessionId
  );
}

function buildProvisionContext(
  session: {
    id: string;
    challengeId: string;
    workspacePath: string;
    runtimeProfile: RuntimeProfile;
    resources: LabProvisionContext['resources'];
  },
  initialFilesJson: string
): LabProvisionContext {
  return {
    sessionId: session.id,
    challengeId: session.challengeId,
    workspacePath: session.workspacePath,
    runtimeProfile: session.runtimeProfile,
    initialSpec: JSON.parse(initialFilesJson),
    resources: session.resources,
  };
}

export async function provisionLabSession(challengeId: string): Promise<LabSessionInfo> {
  const db = getDb();
  const ch = db
    .prepare('SELECT * FROM challenges WHERE id = ?')
    .get(challengeId) as
    | {
        id: string;
        lab_type: string;
        runtime_profile: RuntimeProfile;
        time_limit_minutes: number;
        initial_files_json: string;
      }
    | undefined;

  if (!ch) throw new Error('Challenge not found');

  const provider = defaultLabWorker.getProvider(ch.runtime_profile);
  const cap = provider.capability();
  if (!cap.available) {
    throw new ProviderUnavailableError(
      ch.runtime_profile,
      provider.name,
      `${provider.name} unavailable: ${cap.detail}`
    );
  }

  const sessionId = `lab-${crypto.randomBytes(6).toString('hex')}`;
  const workspacePath = path.join(getLabSandboxRoot(), sessionId);
  const resources = {
    cpuLimit: '1.0 vCPU',
    memoryLimitMb: 512,
    timeoutMinutes: ch.time_limit_minutes || 45,
  };
  const expiresAt = new Date(Date.now() + resources.timeoutMinutes * 60_000).toISOString();

  db.prepare(
    `INSERT INTO lab_sessions (id, challenge_id, state, provider, lab_type, runtime_profile, workspace_path, resources_json, expires_at)
     VALUES (?, ?, 'Requested', ?, ?, ?, ?, ?, ?)`
  ).run(
    sessionId,
    challengeId,
    provider.name,
    ch.lab_type,
    ch.runtime_profile,
    workspacePath,
    JSON.stringify(resources),
    expiresAt
  );

  const ctx = buildProvisionContext(
    {
      id: sessionId,
      challengeId,
      workspacePath,
      runtimeProfile: ch.runtime_profile,
      resources,
    },
    ch.initial_files_json
  );

  try {
    transitionSession(db, sessionId, 'Provisioning');
    transitionSession(db, sessionId, 'Preparing');
    await defaultLabWorker.dispatch({ action: 'provision', sessionId }, ctx);
    transitionSession(db, sessionId, 'Ready');
    logAuditEvent(db, 'lab.provisioned', 'owner', sessionId, {
      challengeId,
      provider: provider.name,
      isolationMode: provider.isolationMode,
    });
  } catch (err) {
    transitionSession(db, sessionId, 'Failed');
    await defaultLabWorker.dispatch({ action: 'cleanup', sessionId }, ctx).catch(() => {});
    throw err;
  }

  return getLabSession(sessionId)!;
}

export function getLabSession(sessionId: string): LabSessionInfo | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM lab_sessions WHERE id = ?')
    .get(sessionId) as
    | {
        id: string;
        challenge_id: string;
        state: LabSessionState;
        provider: string;
        lab_type: LabSessionInfo['labType'];
        runtime_profile: RuntimeProfile;
        workspace_path: string;
        resources_json: string;
        expires_at: string;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  if (!row) return null;

  let isolationMode: LabSessionInfo['isolationMode'] = 'unshare_chroot';
  try {
    isolationMode = defaultLabWorker.getProvider(row.runtime_profile).isolationMode;
  } catch {
    isolationMode = 'unshare_chroot';
  }

  const lastVer = db
    .prepare('SELECT * FROM verification_runs WHERE session_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(sessionId) as
    | {
        id: string;
        session_id: string;
        challenge_id: string;
        correctness: number;
        technical_quality: number;
        security: number;
        efficiency: number;
        troubleshooting: number;
        weighted_total: number;
        outcome_classification: VerificationRunResult['scores']['outcomeClassification'];
        summary: string;
        passed: number;
        ai_assisted: number;
        checks_json: string;
        created_at: string;
      }
    | undefined;

  return {
    id: row.id,
    challengeId: row.challenge_id,
    state: row.state,
    provider: row.provider,
    labType: row.lab_type,
    runtimeProfile: row.runtime_profile,
    workspacePath: row.workspace_path,
    isolationMode,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    resources: JSON.parse(row.resources_json),
    lastVerification: lastVer
      ? {
          id: lastVer.id,
          sessionId: lastVer.session_id,
          challengeId: lastVer.challenge_id,
          passed: Boolean(lastVer.passed),
          aiAssisted: Boolean(lastVer.ai_assisted),
          scores: {
            correctness: lastVer.correctness,
            technicalQuality: lastVer.technical_quality,
            security: lastVer.security,
            efficiency: lastVer.efficiency,
            troubleshooting: lastVer.troubleshooting,
            weightedTotal: lastVer.weighted_total,
            outcomeClassification: lastVer.outcome_classification,
            summary: lastVer.summary,
          },
          checks: JSON.parse(lastVer.checks_json),
          createdAt: lastVer.created_at,
        }
      : null,
  };
}

export function connectTerminalSession(sessionId: string, cols = 100, rows = 28) {
  const db = getDb();
  const session = getLabSession(sessionId);
  if (!session) throw new Error('Lab session not found');
  const ch = db
    .prepare('SELECT initial_files_json FROM challenges WHERE id = ?')
    .get(session.challengeId) as { initial_files_json: string } | undefined;
  const provider = defaultLabWorker.getProvider(session.runtimeProfile);
  const cap = provider.capability();
  if (!cap.available) {
    throw new ProviderUnavailableError(
      session.runtimeProfile,
      provider.name,
      `Terminal refused: ${provider.name} unavailable (${cap.detail}).`
    );
  }
  const ctx = buildProvisionContext(session, ch?.initial_files_json || '{"files":{}}');
  return provider.connect(ctx, cols, rows);
}

export async function resetLabSession(sessionId: string): Promise<LabSessionInfo> {
  const db = getDb();
  const session = getLabSession(sessionId);
  if (!session) throw new Error('Lab session not found');

  const ch = db
    .prepare('SELECT initial_files_json FROM challenges WHERE id = ?')
    .get(session.challengeId) as { initial_files_json: string } | undefined;
  if (!ch) throw new Error('Challenge not found');

  if (canTransitionSessionState(session.state, 'CleaningUp')) {
    transitionSession(db, sessionId, 'CleaningUp');
  }

  const ctx = buildProvisionContext(session, ch.initial_files_json);
  await defaultLabWorker.dispatch({ action: 'reset', sessionId }, ctx);

  db.prepare("UPDATE lab_sessions SET state = 'Ready', updated_at = datetime('now') WHERE id = ?").run(sessionId);
  logAuditEvent(db, 'lab.reset', 'owner', sessionId, { challengeId: session.challengeId });
  return getLabSession(sessionId)!;
}

export async function terminateLabSession(sessionId: string): Promise<void> {
  const db = getDb();
  const session = getLabSession(sessionId);
  if (!session) return;
  if (canTransitionSessionState(session.state, 'CleaningUp')) {
    transitionSession(db, sessionId, 'CleaningUp');
  }

  const ch = db
    .prepare('SELECT initial_files_json FROM challenges WHERE id = ?')
    .get(session.challengeId) as { initial_files_json: string } | undefined;
  const ctx = buildProvisionContext(session, ch?.initial_files_json || '{"files":{}}');
  await defaultLabWorker.dispatch({ action: 'cleanup', sessionId }, ctx).catch(() => {
    fs.rmSync(session.workspacePath, { recursive: true, force: true });
  });

  db.prepare("UPDATE lab_sessions SET state = 'Expired', updated_at = datetime('now') WHERE id = ?").run(sessionId);
  logAuditEvent(db, 'lab.terminated', 'owner', sessionId, {});
}

export function markSessionActive(sessionId: string): void {
  const db = getDb();
  const row = db
    .prepare('SELECT state FROM lab_sessions WHERE id = ?')
    .get(sessionId) as { state: LabSessionState } | undefined;
  if (row && (row.state === 'Ready' || row.state === 'Completed')) {
    transitionSession(db, sessionId, 'Active');
  }
}

export async function listSandboxFiles(sessionId: string): Promise<Array<{ path: string; size: number; mode: string }>> {
  const session = getLabSession(sessionId);
  if (!session) throw new Error('Lab session not found');
  const db = getDb();
  const ch = db
    .prepare('SELECT initial_files_json FROM challenges WHERE id = ?')
    .get(session.challengeId) as { initial_files_json: string } | undefined;
  const ctx = buildProvisionContext(session, ch?.initial_files_json || '{"files":{}}');
  const res = await defaultLabWorker.dispatch({ action: 'collect_artifacts', sessionId }, ctx);
  return res.artifacts || [];
}

export function readSandboxFile(sessionId: string, relPath: string): string {
  const session = getLabSession(sessionId);
  if (!session) throw new Error('Lab session not found');
  const target = safeResolveInSandbox(session.workspacePath, relPath);
  if (!fs.existsSync(target)) throw new Error('File not found in lab workspace');
  if (relPath.endsWith('.db') || relPath.endsWith('.tar.gz') || relPath.endsWith('.qcow2')) {
    return '[Binary artifact — inspect via terminal or Database Console]';
  }
  return fs.readFileSync(target, 'utf8');
}

export function writeSandboxFile(sessionId: string, relPath: string, content: string): void {
  const session = getLabSession(sessionId);
  if (!session) throw new Error('Lab session not found');
  if (relPath.endsWith('.db')) throw new Error('Use Database Console to modify SQLite database');
  const target = safeResolveInSandbox(session.workspacePath, relPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
  markSessionActive(sessionId);
}

export function executeSessionSql(
  sessionId: string,
  sql: string
): { columns: string[]; rows: Array<Record<string, unknown>>; message: string } {
  const session = getLabSession(sessionId);
  if (!session) throw new Error('Lab session not found');
  const dbPath = safeResolveInSandbox(session.workspacePath, 'lab.db');
  if (!fs.existsSync(dbPath)) {
    throw new Error('This laboratory does not include a SQLite database file');
  }
  const labDb = new DatabaseSync(dbPath);
  try {
    markSessionActive(sessionId);
    const trimmed = sql.trim();
    if (!trimmed) throw new Error('SQL statement cannot be empty');

    const statements = trimmed
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    let lastRows: Array<Record<string, unknown>> = [];
    let lastCols: string[] = [];
    let affected = 0;

    for (const stmtSql of statements) {
      const upper = stmtSql.toUpperCase();
      if (upper.startsWith('SELECT') || upper.startsWith('EXPLAIN') || upper.startsWith('PRAGMA')) {
        const rows = labDb.prepare(stmtSql).all() as Array<Record<string, unknown>>;
        lastRows = rows.slice(0, 100);
        lastCols = lastRows.length > 0 ? Object.keys(lastRows[0]) : [];
      } else {
        const res = labDb.prepare(stmtSql).run();
        affected += Number(res.changes ?? 0);
      }
    }

    return {
      columns: lastCols,
      rows: lastRows,
      message:
        lastRows.length > 0
          ? `Returned ${lastRows.length} row(s).`
          : `Executed ${statements.length} statement(s); ${affected} row(s) changed.`,
    };
  } finally {
    labDb.close();
  }
}

interface SpecCheck {
  id: string;
  kind:
    | 'file_exists'
    | 'file_contains'
    | 'file_not_contains'
    | 'file_mode_exact'
    | 'file_mode_exec'
    | 'exec_command'
    | 'sqlite_explain_index'
    | 'sqlite_query_exec';
  path?: string;
  pattern?: string;
  mode?: string;
  command?: string;
  expectExit?: number;
  forbidStdoutRegex?: string;
  dbFile?: string;
  sqlFile?: string;
  expectedIndex?: string;
  criterion: VerificationCheckResult['criterion'];
  label: string;
}

export async function runLabVerification(
  sessionId: string,
  diagnosticNotes = ''
): Promise<VerificationRunResult> {
  const db = getDb();
  const session = getLabSession(sessionId);
  if (!session) throw new Error('Lab session not found');

  const ch = db
    .prepare('SELECT * FROM challenges WHERE id = ?')
    .get(session.challengeId) as
    | {
        id: string;
        domain_id: string;
        skill_id: string;
        category: ChallengeCategory;
        initial_files_json: string;
        verification_spec_json: string;
      }
    | undefined;
  if (!ch) throw new Error('Challenge not found');

  if (canTransitionSessionState(session.state, 'Evaluating')) {
    transitionSession(db, sessionId, 'Evaluating');
  }

  const ctx = buildProvisionContext(session, ch.initial_files_json);
  const spec = JSON.parse(ch.verification_spec_json) as { checks: SpecCheck[] };
  const results: VerificationCheckResult[] = [];

  for (const check of spec.checks) {
    try {
      if (check.kind === 'file_exists' && check.path) {
        const target = safeResolveInSandbox(session.workspacePath, check.path);
        const ok = fs.existsSync(target);
        results.push({
          id: check.id,
          label: check.label,
          criterion: check.criterion,
          passed: ok,
          details: ok ? `Found ${check.path}` : `Missing expected file ${check.path}`,
        });
      } else if (check.kind === 'file_contains' && check.path && check.pattern) {
        const target = safeResolveInSandbox(session.workspacePath, check.path);
        const content = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
        const regex = new RegExp(check.pattern, 'm');
        const ok = regex.test(content);
        results.push({
          id: check.id,
          label: check.label,
          criterion: check.criterion,
          passed: ok,
          details: ok ? `Verified directive in ${check.path}` : `Pattern not satisfied in ${check.path}`,
        });
      } else if (check.kind === 'file_not_contains' && check.path && check.pattern) {
        const target = safeResolveInSandbox(session.workspacePath, check.path);
        const content = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
        const regex = new RegExp(check.pattern, 'm');
        const ok = !regex.test(content);
        results.push({
          id: check.id,
          label: check.label,
          criterion: check.criterion,
          passed: ok,
          details: ok ? `Confirmed absence of unsafe pattern in ${check.path}` : `Unsafe/disallowed pattern still present in ${check.path}`,
        });
      } else if (check.kind === 'file_mode_exact' && check.path && check.mode) {
        const target = safeResolveInSandbox(session.workspacePath, check.path);
        const actual = fs.existsSync(target)
          ? (fs.statSync(target).mode & 0o777).toString(8).padStart(3, '0')
          : 'missing';
        const ok = actual === check.mode;
        results.push({
          id: check.id,
          label: check.label,
          criterion: check.criterion,
          passed: ok,
          details: ok ? `Permissions verified: 0${actual}` : `Expected 0${check.mode}, found 0${actual}`,
        });
      } else if (check.kind === 'file_mode_exec' && check.path) {
        const target = safeResolveInSandbox(session.workspacePath, check.path);
        const mode = fs.existsSync(target) ? fs.statSync(target).mode : 0;
        const ok = Boolean(mode & 0o111);
        results.push({
          id: check.id,
          label: check.label,
          criterion: check.criterion,
          passed: ok,
          details: ok ? `${check.path} is executable` : `${check.path} lacks execute (+x) permission`,
        });
      } else if (check.kind === 'exec_command' && check.command) {
        // Strictly execute inside isolated LabWorker namespace/runtime — NEVER raw host bash!
        const res = await defaultLabWorker.dispatch(
          { action: 'verify_check_exec', sessionId, challengeCheckId: check.id },
          ctx,
          check.command
        );
        const execOut = res.execResult!;
        const expectedExit = check.expectExit ?? 0;
        const forbiddenMatch =
          check.forbidStdoutRegex &&
          new RegExp(check.forbidStdoutRegex).test(execOut.stdout + execOut.stderr);
        const ok = execOut.exitCode === expectedExit && !forbiddenMatch;
        results.push({
          id: check.id,
          label: check.label,
          criterion: check.criterion,
          passed: ok,
          details: ok
            ? `Isolated exit ${execOut.exitCode}: ${(execOut.stdout || 'OK').trim().slice(0, 120)}`
            : forbiddenMatch
              ? 'Command succeeded inside sandbox but leaked forbidden sensitive output'
              : `Isolated check failed (exit ${execOut.exitCode}): ${(execOut.stderr || execOut.stdout).trim().slice(0, 140)}`,
        });
      } else if (check.kind === 'sqlite_explain_index' && check.dbFile && check.sqlFile && check.expectedIndex) {
        const dbPath = safeResolveInSandbox(session.workspacePath, check.dbFile);
        const sqlPath = safeResolveInSandbox(session.workspacePath, check.sqlFile);
        const sqlText = fs.existsSync(sqlPath) ? fs.readFileSync(sqlPath, 'utf8').trim() : '';
        const labDb = new DatabaseSync(dbPath);
        try {
          const planRows = labDb.prepare(`EXPLAIN QUERY PLAN ${sqlText}`).all() as Array<{ detail?: string }>;
          const planStr = planRows.map((r) => r.detail || '').join(' | ');
          const ok = planStr.includes(check.expectedIndex) && !/\bSCAN orders\b/i.test(planStr);
          results.push({
            id: check.id,
            label: check.label,
            criterion: check.criterion,
            passed: ok,
            details: `EXPLAIN: ${planStr || 'No plan'}`,
          });
        } finally {
          labDb.close();
        }
      } else if (check.kind === 'sqlite_query_exec' && check.dbFile && check.sqlFile) {
        const dbPath = safeResolveInSandbox(session.workspacePath, check.dbFile);
        const sqlPath = safeResolveInSandbox(session.workspacePath, check.sqlFile);
        const sqlText = fs.existsSync(sqlPath) ? fs.readFileSync(sqlPath, 'utf8').trim() : '';
        const labDb = new DatabaseSync(dbPath);
        try {
          const rows = labDb.prepare(sqlText).all() as Array<Record<string, unknown>>;
          const first = rows[0] || {};
          const hasAggregate = rows.length === 1 && ('order_count' in first || 'total_cents' in first || Object.keys(first).length <= 4);
          results.push({
            id: check.id,
            label: check.label,
            criterion: check.criterion,
            passed: hasAggregate && rows.length > 0,
            details: `Query returned ${rows.length} row(s): ${JSON.stringify(first)}`,
          });
        } finally {
          labDb.close();
        }
      }
    } catch (err: unknown) {
      results.push({
        id: check.id,
        label: check.label,
        criterion: check.criterion,
        passed: false,
        details: err instanceof Error ? err.message : 'Verification error',
      });
    }
  }

  const hasDiagnosticEvidence = diagnosticNotes.trim().length >= 25;
  const scores = evaluateFiveCriteria(results, ch.category, hasDiagnosticEvidence);
  const passed = scores.weightedTotal >= 75 && scores.outcomeClassification !== 'insecure_working_solution';

  const sessRow = db
    .prepare('SELECT ai_assisted FROM lab_sessions WHERE id = ?')
    .get(sessionId) as { ai_assisted: number };
  const aiAssisted = Boolean(sessRow?.ai_assisted);

  const verId = `ver-${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(
    `INSERT INTO verification_runs (
      id, session_id, challenge_id, correctness, technical_quality, security, efficiency, troubleshooting,
      weighted_total, outcome_classification, summary, passed, ai_assisted, checks_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    verId,
    sessionId,
    ch.id,
    scores.correctness,
    scores.technicalQuality,
    scores.security,
    scores.efficiency,
    scores.troubleshooting,
    scores.weightedTotal,
    scores.outcomeClassification,
    scores.summary,
    passed ? 1 : 0,
    aiAssisted ? 1 : 0,
    JSON.stringify(results)
  );

  transitionSession(db, sessionId, passed ? 'Completed' : 'Active');

  const existingSkill = db
    .prepare('SELECT mastery_score, attempts_count FROM skills WHERE id = ?')
    .get(ch.skill_id) as { mastery_score: number; attempts_count: number } | undefined;

  if (existingSkill) {
    const aiPenaltyFactor = aiAssisted ? 0.85 : 1.0;
    const effectiveScore = Math.round(scores.weightedTotal * aiPenaltyFactor);
    const nextMastery = Math.min(
      100,
      Math.max(5, Math.round(existingSkill.mastery_score * 0.55 + effectiveScore * 0.45))
    );
    db.prepare(
      "UPDATE skills SET mastery_score = ?, attempts_count = attempts_count + 1, last_practiced_at = datetime('now') WHERE id = ?"
    ).run(nextMastery, ch.skill_id);
    db.prepare(
      'INSERT INTO score_history (domain_id, skill_id, score, source_type, ai_assisted) VALUES (?, ?, ?, ?, ?)'
    ).run(ch.domain_id, ch.skill_id, effectiveScore, 'practical_lab', aiAssisted ? 1 : 0);
  }

  if (scores.weightedTotal < 80) {
    const revId = `rev-lab-${ch.skill_id}`;
    const existingRev = db
      .prepare('SELECT interval_days, ease_factor FROM revision_items WHERE id = ?')
      .get(revId) as { interval_days: number; ease_factor: number } | undefined;
    const sched = computeNextRevisionSchedule(
      existingRev?.interval_days ?? 1,
      existingRev?.ease_factor ?? 2.5,
      scores.weightedTotal
    );
    if (existingRev) {
      db.prepare(
        "UPDATE revision_items SET reason = ?, priority = ?, status = 'pending', interval_days = ?, ease_factor = ?, due_at = ? WHERE id = ?"
      ).run(
        `Lab "${ch.id}" scored ${scores.weightedTotal}% (${scores.outcomeClassification}).`,
        scores.weightedTotal < 55 ? 'High' : 'Medium',
        sched.nextIntervalDays,
        sched.nextEaseFactor,
        sched.dueAtIso,
        revId
      );
    } else {
      db.prepare(
        `INSERT INTO revision_items (id, skill_id, domain_id, topic, reason, priority, status, interval_days, ease_factor, due_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
      ).run(
        revId,
        ch.skill_id,
        ch.domain_id,
        `Practical Remediation: ${ch.id}`,
        `Lab verification scored ${scores.weightedTotal}% (${scores.outcomeClassification}).`,
        scores.weightedTotal < 55 ? 'High' : 'Medium',
        sched.nextIntervalDays,
        sched.nextEaseFactor,
        sched.dueAtIso
      );
    }
  }

  if (passed && !aiAssisted && scores.outcomeClassification === 'sound_solution') {
    db.prepare(
      "UPDATE achievements SET unlocked = 1, unlocked_at = datetime('now'), evidence = ? WHERE code = 'FIRST_VERIFIED_LAB' AND unlocked = 0"
    ).run(`Verified ${ch.id} (${scores.weightedTotal}%) without AI assistance`);
  }
  if (scores.security === 100 && (ch.domain_id === 'devsecops' || ch.domain_id === 'system-administrator' || ch.domain_id === 'linux')) {
    db.prepare(
      "UPDATE achievements SET unlocked = 1, unlocked_at = datetime('now'), evidence = ? WHERE code = 'ZERO_SECRET_HYGIENE' AND unlocked = 0"
    ).run(`100% security score on ${ch.id}`);
  }
  if (passed && ch.id === 'lab-db-query-index') {
    db.prepare(
      "UPDATE achievements SET unlocked = 1, unlocked_at = datetime('now'), evidence = ? WHERE code = 'QUERY_PLAN_MASTER' AND unlocked = 0"
    ).run('Eliminated full orders table scan via composite index');
  }

  logAuditEvent(db, 'lab.verified', 'owner', sessionId, {
    challengeId: ch.id,
    passed,
    weightedTotal: scores.weightedTotal,
    classification: scores.outcomeClassification,
  });

  return {
    id: verId,
    sessionId,
    challengeId: ch.id,
    passed,
    aiAssisted,
    scores,
    checks: results,
    createdAt: new Date().toISOString(),
  };
}

export function reapExpiredSessions(): number {
  const db = getDb();
  const expired = db
    .prepare(
      "SELECT id, workspace_path FROM lab_sessions WHERE state IN ('Ready', 'Active') AND datetime(expires_at) <= datetime('now')"
    )
    .all() as Array<{ id: string; workspace_path: string }>;
  for (const s of expired) {
    fs.rmSync(s.workspace_path, { recursive: true, force: true });
    db.prepare("UPDATE lab_sessions SET state = 'Expired', updated_at = datetime('now') WHERE id = ?").run(s.id);
  }
  return expired.length;
}
