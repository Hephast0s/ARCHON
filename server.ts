import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { getDatabasePath, getDb } from './server/db/database';
import { seedDatabaseIfEmpty } from './server/db/seed';
import {
  ProviderUnavailableError,
  executeSessionSql,
  getLabSession,
  getProviderCapabilities,
  listSandboxFiles,
  provisionLabSession,
  readSandboxFile,
  reapExpiredSessions,
  resetLabSession,
  runLabVerification,
  terminateLabSession,
  writeSandboxFile,
} from './server/labs/LabManager';
import { computeNextRevisionSchedule } from './server/labs/scoring';
import { askAIMentor, getAIStatus } from './server/modules/aiMentor';
import { logAuditEvent } from './server/modules/audit';
import {
  assertAuthSecurityConfig,
  checkAuthRateLimit,
  claimInitialOwnerPassword,
  clearAuthCookie,
  extractRequestToken,
  getAuthSetupState,
  issueTerminalTicket,
  requireOwnerAuth,
  revokeSessionToken,
  rotateSessionToken,
  setAuthCookie,
  signSessionToken,
  verifyOwnerCredentials,
  verifySessionToken,
} from './server/modules/auth';
import { toPublicChallengeDto } from './server/modules/dtos';
import {
  addInvestigationHypothesis,
  addInvestigationNote,
  advanceDailyWorkday,
  getCertificationMockQuestions,
  getDailyWorkState,
  getDashboardOverview,
  getDomainsMatrix,
  getInterviewSession,
  getQuestionsByDomain,
  gradeTheoryAssessment,
  listCertificationsWithVersions,
  listInvestigationsPublic,
  startInterviewSession,
  submitCertificationMockExam,
  submitInterviewTurn,
  submitInvestigationRca,
  updateDailyWorkActivity,
  updateWorkTicket,
} from './server/modules/engines';
import { attachTerminalWebSocket } from './server/modules/terminalGateway';

export function createApp() {
  // P0 Security Gate: fail-closed in production when SESSION_SECRET is absent or weak
  assertAuthSecurityConfig();

  const db = getDb();
  seedDatabaseIfEmpty(db);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public health check
  app.get('/api/health', (_req, res) => {
    const dbCheck = getDb().prepare('SELECT COUNT(*) as c FROM domains').get() as { c: number };
    res.json({
      status: 'ok',
      service: 'archon-control-plane',
      domainsCount: dbCheck.c,
      providers: getProviderCapabilities(),
      ai: getAIStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // Authentication endpoints
  app.get('/api/auth/status', (req, res) => {
    const setup = getAuthSetupState();
    const token = extractRequestToken(req);
    const authenticated = verifySessionToken(token);
    res.json({
      authenticated,
      needsClaim: setup.needsClaim,
      envPasscodeConfigured: setup.envPasscodeConfigured,
    });
  });

  app.post('/api/auth/claim', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many authentication attempts. Try again shortly.' });
      return;
    }
    const parsed = z
      .object({
        password: z.string().min(8).max(128),
        ownerName: z.string().min(1).max(60).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    const result = claimInitialOwnerPassword(parsed.data.password, parsed.data.ownerName);
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    const token = signSessionToken();
    setAuthCookie(res, token);
    res.json({ ok: true, token });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || 'local';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Wait 60 seconds.' });
      return;
    }
    const parsed = z.object({ password: z.string().min(1).max(128) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }
    if (!verifyOwnerCredentials(parsed.data.password)) {
      logAuditEvent(getDb(), 'auth.login_failed', 'unknown', null, { ip });
      res.status(401).json({ error: 'Invalid owner credentials.' });
      return;
    }
    const token = signSessionToken();
    setAuthCookie(res, token);
    logAuditEvent(getDb(), 'auth.login_success', 'owner', null, { ip });
    res.json({ ok: true, token });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractRequestToken(req);
    revokeSessionToken(token);
    clearAuthCookie(res);
    logAuditEvent(getDb(), 'auth.logout', 'owner', null, {});
    res.json({ ok: true });
  });

  // All platform APIs require single-user authentication
  app.use('/api', (req, res, next) => {
    if (req.path === '/health' || req.path === '/auth/status' || req.path === '/auth/claim' || req.path === '/auth/login' || req.path === '/auth/logout') {
      next();
      return;
    }
    requireOwnerAuth(req, res, next);
  });

  app.post('/api/auth/rotate', (req, res) => {
    const token = extractRequestToken(req);
    const rotated = rotateSessionToken(token);
    if (!rotated) {
      res.status(401).json({ error: 'Invalid session' });
      return;
    }
    setAuthCookie(res, rotated);
    res.json({ ok: true, token: rotated });
  });

  // 1. Dashboard, Domains Matrix, Achievements & Analytics
  app.get('/api/dashboard', (_req, res) => {
    res.json(getDashboardOverview());
  });

  app.get('/api/domains', (_req, res) => {
    res.json({ domains: getDomainsMatrix() });
  });

  app.get('/api/achievements', (_req, res) => {
    const achievements = getDb().prepare('SELECT * FROM achievements ORDER BY unlocked DESC, id ASC').all();
    res.json({ achievements });
  });

  app.get('/api/analytics', (_req, res) => {
    const dbConn = getDb();
    const overview = getDashboardOverview();
    const history = dbConn
      .prepare('SELECT * FROM score_history ORDER BY recorded_at DESC LIMIT 40')
      .all();
    const verifications = dbConn
      .prepare(
        `SELECT vr.*, c.title as challenge_title, c.domain_id
         FROM verification_runs vr
         JOIN challenges c ON c.id = vr.challenge_id
         ORDER BY vr.created_at DESC LIMIT 25`
      )
      .all();
    const assessmentAttempts = dbConn
      .prepare('SELECT * FROM assessment_attempts ORDER BY created_at DESC LIMIT 20')
      .all();
    const auditEvents = dbConn
      .prepare('SELECT * FROM audit_events ORDER BY created_at DESC LIMIT 25')
      .all();
    res.json({
      ...overview,
      history,
      verifications,
      assessmentAttempts,
      auditEvents,
    });
  });

  // 2. Assessments (Strict Leak-Free Public DTOs)
  app.get('/api/assessments/questions', (req, res) => {
    const domainId = typeof req.query.domainId === 'string' ? req.query.domainId : 'all';
    res.json({ questions: getQuestionsByDomain(domainId) });
  });

  app.post('/api/assessments/submit', (req, res) => {
    const parsed = z
      .object({
        domainId: z.string().min(1),
        answers: z.array(
          z.object({
            questionId: z.string().min(1),
            response: z.union([z.string(), z.array(z.string())]),
          })
        ),
        aiAssisted: z.boolean().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid assessment payload' });
      return;
    }
    res.json(gradeTheoryAssessment(parsed.data));
  });

  // 3. Technical Interview Simulator (Variable 4-6 turns, Zero Rubric Leak)
  app.get('/api/interviews', (_req, res) => {
    const rows = getDb()
      .prepare(
        'SELECT id, domain_id, role, seniority, mode, status, current_turn, total_turns, overall_score, weaknesses_json, dimensions_json, report_summary, created_at, updated_at FROM interview_sessions ORDER BY created_at DESC LIMIT 20'
      )
      .all() as Array<Record<string, unknown>>;
    const sessions = rows.map((r) => ({
      ...r,
      weaknesses: r.weaknesses_json ? JSON.parse(r.weaknesses_json as string) : [],
      dimensions: r.dimensions_json ? JSON.parse(r.dimensions_json as string) : null,
    }));
    res.json({ sessions });
  });

  app.post('/api/interviews/start', (req, res) => {
    const parsed = z
      .object({
        domainId: z.string().min(1),
        role: z.string().min(2),
        seniority: z.enum(['Junior', 'Mid-Level', 'Senior', 'Lead']),
        mode: z.enum(['theoretical', 'practical', 'role_specific', 'troubleshooting', 'full']).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid interview configuration' });
      return;
    }
    res.json({ session: startInterviewSession(parsed.data) });
  });

  app.get('/api/interviews/:id', (req, res) => {
    const session = getInterviewSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Interview session not found' });
      return;
    }
    res.json({ session });
  });

  app.post('/api/interviews/:id/answer', (req, res) => {
    const parsed = z.object({ answer: z.string().min(3) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a substantive technical response' });
      return;
    }
    try {
      res.json({ session: submitInterviewTurn(req.params.id, parsed.data.answer) });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to submit answer' });
    }
  });

  // 4. Challenges & Real Lab Plane (Zero model_solution / hint leaks; gated reveal after pass)
  app.get('/api/challenges', (_req, res) => {
    const dbConn = getDb();
    const caps = getProviderCapabilities();
    const rows = dbConn
      .prepare(
        `SELECT c.id, c.title, c.description, c.domain_id, c.skill_id, c.category, c.technologies_json,
                c.role, c.seniority, c.difficulty, c.lab_type, c.runtime_profile, c.ai_allowed,
                c.time_limit_minutes, c.objectives_json, c.instructions, c.hints_json, c.tools_json,
                c.content_version, c.review_status, c.source_ref_id,
                sr.title as source_title, sr.url as source_url, sr.provider as source_provider,
                sr.technology_version, sr.exam_version, sr.verified_date, sr.last_reviewed_date
         FROM challenges c
         JOIN source_references sr ON sr.id = c.source_ref_id
         ORDER BY c.domain_id, c.id`
      )
      .all() as Array<Record<string, unknown>>;

    const passedRows = dbConn
      .prepare('SELECT DISTINCT challenge_id FROM verification_runs WHERE passed = 1')
      .all() as Array<{ challenge_id: string }>;
    const completedSet = new Set(passedRows.map((p) => p.challenge_id));

    const challenges = rows.map((r) => toPublicChallengeDto(r, caps, completedSet.has(r.id as string)));
    res.json({ challenges, providers: caps });
  });

  app.post('/api/challenges/:id/hint', (req, res) => {
    const parsed = z.object({ level: z.number().int().min(1).max(5).default(1) }).safeParse(req.body || {});
    const level = parsed.success ? parsed.data.level : 1;
    const ch = getDb()
      .prepare('SELECT id, hints_json FROM challenges WHERE id = ?')
      .get(req.params.id) as { id: string; hints_json: string } | undefined;
    if (!ch) {
      res.status(404).json({ error: 'Challenge not found' });
      return;
    }
    const hints = JSON.parse(ch.hints_json) as string[];
    if (hints.length === 0) {
      res.status(404).json({ error: 'No hints defined for this challenge' });
      return;
    }
    const idx = Math.min(hints.length - 1, level - 1);
    getDb()
      .prepare(
        "UPDATE lab_sessions SET hint_level_used = MAX(hint_level_used, ?) WHERE challenge_id = ? AND state IN ('Ready', 'Active')"
      )
      .run(level, req.params.id);
    logAuditEvent(getDb(), 'challenge.hint_requested', 'owner', req.params.id, { level });
    res.json({ level: idx + 1, totalHints: hints.length, hint: hints[idx] });
  });

  app.get('/api/challenges/:id/solution', (req, res) => {
    const dbConn = getDb();
    const passed = dbConn
      .prepare('SELECT id FROM verification_runs WHERE challenge_id = ? AND passed = 1 LIMIT 1')
      .get(req.params.id);
    if (!passed) {
      res.status(403).json({
        error: 'Reference solution stays sealed until you pass deterministic lab verification.',
        code: 'solution_sealed',
      });
      return;
    }
    const ch = dbConn
      .prepare('SELECT model_solution, expected_outcome FROM challenges WHERE id = ?')
      .get(req.params.id) as { model_solution: string; expected_outcome: string } | undefined;
    if (!ch) {
      res.status(404).json({ error: 'Challenge not found' });
      return;
    }
    res.json({ modelSolution: ch.model_solution, expectedOutcome: ch.expected_outcome });
  });

  app.post('/api/challenges/:id/toggle-ai', (req, res) => {
    const parsed = z.object({ aiAllowed: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid toggle payload' });
      return;
    }
    getDb()
      .prepare('UPDATE challenges SET ai_allowed = ? WHERE id = ?')
      .run(parsed.data.aiAllowed ? 1 : 0, req.params.id);
    res.json({ ok: true, aiAllowed: parsed.data.aiAllowed });
  });

  app.get('/api/labs/sessions', (_req, res) => {
    reapExpiredSessions();
    const sessions = getDb()
      .prepare(
        `SELECT ls.*, c.title as challenge_title, c.domain_id
         FROM lab_sessions ls
         JOIN challenges c ON c.id = ls.challenge_id
         ORDER BY ls.created_at DESC LIMIT 25`
      )
      .all();
    res.json({ sessions, providers: getProviderCapabilities() });
  });

  app.post('/api/labs/sessions', async (req, res) => {
    const parsed = z.object({ challengeId: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'challengeId is required' });
      return;
    }
    try {
      const session = await provisionLabSession(parsed.data.challengeId);
      res.json({ session });
    } catch (err: unknown) {
      if (err instanceof ProviderUnavailableError) {
        res.status(503).json({
          error: err.message,
          code: 'provider_unavailable',
          runtimeProfile: err.runtimeProfile,
          missingDependency: err.missingDependency,
        });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'Provisioning failed' });
    }
  });

  app.get('/api/labs/sessions/:id', (req, res) => {
    const session = getLabSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json({ session });
  });

  app.post('/api/labs/sessions/:id/terminal-ticket', (req, res) => {
    const session = getLabSession(req.params.id);
    if (!session) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json({ ticket: issueTerminalTicket(session.id) });
  });

  app.get('/api/labs/sessions/:id/files', async (req, res) => {
    try {
      res.json({ files: await listSandboxFiles(req.params.id) });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to list files' });
    }
  });

  app.get('/api/labs/sessions/:id/file', (req, res) => {
    const filePath = typeof req.query.path === 'string' ? req.query.path : '';
    if (!filePath) {
      res.status(400).json({ error: 'path query param required' });
      return;
    }
    try {
      const content = readSandboxFile(req.params.id, filePath);
      res.json({ path: filePath, content });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Read error' });
    }
  });

  app.put('/api/labs/sessions/:id/file', (req, res) => {
    const parsed = z
      .object({ path: z.string().min(1), content: z.string() })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'path and content are required' });
      return;
    }
    try {
      writeSandboxFile(req.params.id, parsed.data.path, parsed.data.content);
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Write error' });
    }
  });

  app.post('/api/labs/sessions/:id/sql', (req, res) => {
    const parsed = z.object({ sql: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'SQL query is required' });
      return;
    }
    try {
      res.json(executeSessionSql(req.params.id, parsed.data.sql));
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'SQL execution error' });
    }
  });

  app.post('/api/labs/sessions/:id/verify', async (req, res) => {
    const parsed = z
      .object({ diagnosticNotes: z.string().optional() })
      .safeParse(req.body || {});
    try {
      const verification = await runLabVerification(
        req.params.id,
        parsed.success ? parsed.data.diagnosticNotes || '' : ''
      );
      const session = getLabSession(req.params.id);
      res.json({ verification, session });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Verification error' });
    }
  });

  app.post('/api/labs/sessions/:id/reset', async (req, res) => {
    try {
      res.json({ session: await resetLabSession(req.params.id) });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Reset error' });
    }
  });

  app.delete('/api/labs/sessions/:id', async (req, res) => {
    await terminateLabSession(req.params.id);
    res.json({ ok: true });
  });

  // 5. Investigations, Organizations & Dossiers (Zero Expected Root Cause / Sealed Key Leak)
  app.get('/api/investigations', (_req, res) => {
    res.json(listInvestigationsPublic());
  });

  app.post('/api/investigations/:id/hypotheses', (req, res) => {
    const parsed = z
      .object({
        statement: z.string().min(5).max(500),
        evidenceRef: z.string().max(150).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a concrete hypothesis statement (min 5 chars)' });
      return;
    }
    try {
      res.json(addInvestigationHypothesis({ investigationId: req.params.id, ...parsed.data }));
    } catch (err: unknown) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Investigation not found' });
    }
  });

  app.post('/api/investigations/:id/notes', (req, res) => {
    const parsed = z
      .object({
        noteType: z.enum(['hypothesis', 'evidence', 'finding', 'contradiction', 'decision', 'question']),
        content: z.string().min(3).max(2000),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid investigator note payload' });
      return;
    }
    try {
      res.json(addInvestigationNote({ investigationId: req.params.id, ...parsed.data }));
    } catch (err: unknown) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Investigation not found' });
    }
  });

  app.post('/api/investigations/:id/submit', (req, res) => {
    const parsed = z
      .object({
        rootCause: z.string().min(10),
        remediation: z.string().min(10),
        executiveSummary: z.string().optional(),
        evidenceAnalysis: z.string().optional(),
        preventiveActions: z.string().optional(),
        decisions: z.array(z.string()).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide both root cause analysis and remediation plan' });
      return;
    }
    try {
      res.json(submitInvestigationRca({ investigationId: req.params.id, ...parsed.data }));
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Submission error' });
    }
  });

  app.get('/api/investigations/:id/dossier/:artifact', (req, res) => {
    const allowedFiles: Record<string, string> = {
      html: 'DOSSIER.html',
      pdf: 'DOSSIER.pdf',
      'report-pdf': 'report-template.pdf',
      'report-html': 'report-template.html',
    };
    const fileName = allowedFiles[req.params.artifact];
    if (!fileName) {
      res.status(403).json({ error: 'Requested dossier artifact is sealed or unsupported' });
      return;
    }
    const row = getDb()
      .prepare('SELECT case_dir FROM investigations WHERE id = ?')
      .get(req.params.id) as { case_dir: string | null } | undefined;
    if (!row?.case_dir) {
      res.status(404).json({ error: 'No dossier bundle attached to this investigation' });
      return;
    }
    const invRoot = path.resolve('investigations');
    const resolvedDir = path.resolve(invRoot, row.case_dir.replace(/^investigations[\\/]+/, ''));
    if (!resolvedDir.startsWith(invRoot + path.sep)) {
      res.status(403).json({ error: 'Forbidden path escape attempt' });
      return;
    }
    const targetFile = path.resolve(resolvedDir, fileName);
    if (!targetFile.startsWith(resolvedDir + path.sep) || !fs.existsSync(targetFile)) {
      res.status(404).json({ error: `Dossier artifact ${fileName} not found on disk` });
      return;
    }
    if (fileName.endsWith('.pdf')) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${req.params.id}-${fileName}"`);
    } else {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
    }
    res.sendFile(targetFile);
  });

  // 6. Daily Work Simulation
  app.get('/api/daily-work', (_req, res) => {
    res.json(getDailyWorkState());
  });

  app.patch('/api/daily-work/tickets/:id', (req, res) => {
    const parsed = z
      .object({
        status: z.enum(['open', 'in_progress', 'completed']),
        resolutionNotes: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ticket update' });
      return;
    }
    updateWorkTicket(req.params.id, parsed.data.status, parsed.data.resolutionNotes);
    res.json(getDailyWorkState());
  });

  app.patch('/api/daily-work/activities/:id', (req, res) => {
    const parsed = z
      .object({
        status: z.enum(['pending', 'acknowledged', 'completed']),
        responseNotes: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid activity update' });
      return;
    }
    updateDailyWorkActivity(req.params.id, parsed.data.status, parsed.data.responseNotes);
    res.json(getDailyWorkState());
  });

  app.post('/api/daily-work/advance-day', (req, res) => {
    const parsed = z
      .object({
        scenarioId: z.string().default('dw-vanguard-shift'),
        handoverNotes: z.string().min(5),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter shift handover notes before ending the workday' });
      return;
    }
    res.json(advanceDailyWorkday(parsed.data.scenarioId, parsed.data.handoverNotes));
  });

  // 7. Certifications (Strict Server-Graded Mock Exams)
  app.get('/api/certifications', (_req, res) => {
    res.json({ certifications: listCertificationsWithVersions() });
  });

  app.get('/api/certifications/:versionId/mock-questions', (req, res) => {
    res.json({ questions: getCertificationMockQuestions(req.params.versionId) });
  });

  app.post('/api/certifications/mock-exam', (req, res) => {
    const parsed = z
      .object({
        versionId: z.string().min(1),
        durationSeconds: z.number().int().min(1),
        responses: z.array(
          z.object({
            questionId: z.string().min(1),
            selectedOption: z.string().min(1),
          })
        ).min(1),
      })
      .strict()
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid mock exam submission: provide questionId and selectedOption responses' });
      return;
    }
    try {
      res.json(submitCertificationMockExam(parsed.data));
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Mock exam error' });
    }
  });

  // 8. Smart Revision Center
  app.get('/api/revisions', (_req, res) => {
    const items = getDb()
      .prepare(
        `SELECT r.*, s.name as skill_name, s.mastery_score, d.name as domain_name
         FROM revision_items r
         JOIN skills s ON s.id = r.skill_id
         JOIN domains d ON d.id = r.domain_id
         ORDER BY CASE r.status WHEN 'pending' THEN 1 WHEN 'accepted' THEN 2 WHEN 'postponed' THEN 3 ELSE 4 END, r.due_at ASC`
      )
      .all();
    res.json({ items });
  });

  app.post('/api/revisions/:id/action', (req, res) => {
    const parsed = z
      .object({
        action: z.enum(['accept', 'postpone', 'complete']),
        scorePercent: z.number().min(0).max(100).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid revision action' });
      return;
    }
    const dbConn = getDb();
    const item = dbConn
      .prepare('SELECT * FROM revision_items WHERE id = ?')
      .get(req.params.id) as { interval_days: number; ease_factor: number } | undefined;
    if (!item) {
      res.status(404).json({ error: 'Revision item not found' });
      return;
    }
    if (parsed.data.action === 'accept') {
      dbConn.prepare("UPDATE revision_items SET status = 'accepted' WHERE id = ?").run(req.params.id);
    } else if (parsed.data.action === 'postpone') {
      const nextDue = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
      dbConn.prepare("UPDATE revision_items SET status = 'postponed', due_at = ? WHERE id = ?").run(nextDue, req.params.id);
    } else {
      const sched = computeNextRevisionSchedule(item.interval_days, item.ease_factor, parsed.data.scorePercent ?? 85);
      dbConn
        .prepare(
          "UPDATE revision_items SET status = 'completed', interval_days = ?, ease_factor = ?, due_at = ?, last_reviewed_at = datetime('now') WHERE id = ?"
        )
        .run(sched.nextIntervalDays, sched.nextEaseFactor, sched.dueAtIso, req.params.id);
    }
    res.json({ ok: true });
  });

  app.post('/api/revisions/custom', (req, res) => {
    const parsed = z
      .object({
        domainId: z.string().min(1),
        skillId: z.string().min(1),
        topic: z.string().min(3),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Topic, domain, and skill required' });
      return;
    }
    const id = `rev-custom-${crypto.randomBytes(4).toString('hex')}`;
    getDb()
      .prepare(
        `INSERT INTO revision_items (id, skill_id, domain_id, topic, reason, priority, status, due_at)
         VALUES (?, ?, ?, ?, 'Operator-scheduled manual revision focus.', 'Medium', 'pending', datetime('now'))`
      )
      .run(id, parsed.data.skillId, parsed.data.domainId, parsed.data.topic);
    res.json({ ok: true, id });
  });

  // 9. Content Library & Source Tracking (Verified vs Draft)
  app.get('/api/content', (_req, res) => {
    const dbConn = getDb();
    const sources = dbConn.prepare('SELECT * FROM source_references ORDER BY id').all();
    const questions = dbConn
      .prepare('SELECT id, domain_id, category, format, difficulty, prompt, content_version, review_status, source_ref_id FROM questions')
      .all();
    const challenges = dbConn
      .prepare('SELECT id, domain_id, title, lab_type, runtime_profile, content_version, review_status, source_ref_id FROM challenges')
      .all();
    res.json({ sources, questions, challenges });
  });

  app.post('/api/content/questions', (req, res) => {
    const parsed = z
      .object({
        domainId: z.string().min(1),
        skillId: z.string().min(1),
        category: z.string().min(2),
        prompt: z.string().min(10),
        explanation: z.string().min(10),
        keywords: z.array(z.string().min(1)).min(1),
        sourceRefId: z.string().min(1),
        reviewStatus: z.enum(['draft', 'verified']).default('draft'),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question fields' });
      return;
    }
    const id = `q-custom-${crypto.randomBytes(4).toString('hex')}`;
    getDb()
      .prepare(
        `INSERT INTO questions (id, domain_id, skill_id, category, format, difficulty, seniority, prompt, options_json, correct_answer_json, explanation, rubric_keywords_json, source_ref_id, content_version, review_status)
         VALUES (?, ?, ?, ?, 'open_ended', 'Medium', 'Mid-Level', ?, NULL, ?, ?, ?, ?, '1.0.0', ?)`
      )
      .run(
        id,
        parsed.data.domainId,
        parsed.data.skillId,
        parsed.data.category,
        parsed.data.prompt,
        JSON.stringify(parsed.data.explanation),
        JSON.stringify(parsed.data.keywords),
        parsed.data.sourceRefId,
        parsed.data.reviewStatus
      );
    res.json({ ok: true, id });
  });

  // 10. AI Technical Mentor
  app.get('/api/ai/status', (_req, res) => {
    const dbConn = getDb();
    const conversations = dbConn
      .prepare('SELECT * FROM ai_conversations ORDER BY created_at DESC LIMIT 15')
      .all();
    res.json({ status: getAIStatus(), conversations });
  });

  app.get('/api/ai/conversations/:id', (req, res) => {
    const messages = getDb()
      .prepare('SELECT * FROM ai_messages WHERE conversation_id = ? ORDER BY id ASC')
      .all(req.params.id);
    res.json({ messages });
  });

  app.post('/api/ai/mentor', async (req, res) => {
    const parsed = z
      .object({
        conversationId: z.string().optional(),
        contextType: z.enum(['general', 'lab', 'assessment', 'interview', 'investigation', 'daily_work', 'certification']),
        contextId: z.string().optional(),
        roleMode: z.enum([
          'Technical Mentor',
          'Interview Partner',
          'Lab Assistant',
          'Investigation Partner',
          'Code Reviewer',
          'Performance Analyst',
        ]),
        helpLevel: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
        userMessage: z.string().min(2).max(4000),
        contextSnippet: z.string().max(6000).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI Mentor request' });
      return;
    }
    const result = await askAIMentor(parsed.data);
    res.json(result);
  });

  // 11. Settings & Backup Export
  app.get('/api/settings', (_req, res) => {
    const settings = getDb()
      .prepare('SELECT owner_name, primary_role, locale, direction, ai_enabled, ai_daily_limit, updated_at FROM user_settings WHERE id = 1')
      .get();
    res.json({
      settings,
      providers: getProviderCapabilities(),
      ai: getAIStatus(),
      databasePath: getDatabasePath(),
    });
  });

  app.patch('/api/settings', (req, res) => {
    const parsed = z
      .object({
        ownerName: z.string().min(1).max(60).optional(),
        primaryRole: z.string().min(2).max(80).optional(),
        locale: z.enum(['en', 'ar']).optional(),
        direction: z.enum(['ltr', 'rtl']).optional(),
        aiEnabled: z.boolean().optional(),
        aiDailyLimit: z.number().int().min(1).max(500).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings update' });
      return;
    }
    const d = parsed.data;
    getDb()
      .prepare(
        `UPDATE user_settings
         SET owner_name = COALESCE(?, owner_name),
             primary_role = COALESCE(?, primary_role),
             locale = COALESCE(?, locale),
             direction = COALESCE(?, direction),
             ai_enabled = COALESCE(?, ai_enabled),
             ai_daily_limit = COALESCE(?, ai_daily_limit),
             updated_at = datetime('now')
         WHERE id = 1`
      )
      .run(
        d.ownerName ?? null,
        d.primaryRole ?? null,
        d.locale ?? null,
        d.direction ?? null,
        typeof d.aiEnabled === 'boolean' ? (d.aiEnabled ? 1 : 0) : null,
        d.aiDailyLimit ?? null
      );
    const updated = getDb()
      .prepare('SELECT owner_name, primary_role, locale, direction, ai_enabled, ai_daily_limit FROM user_settings WHERE id = 1')
      .get();
    res.json({ settings: updated });
  });

  app.get('/api/settings/export', (_req, res) => {
    const dbConn = getDb();
    const payload = {
      exportedAt: new Date().toISOString(),
      userSettings: dbConn.prepare('SELECT owner_name, primary_role, locale, direction, ai_enabled, ai_daily_limit FROM user_settings WHERE id = 1').get(),
      skills: dbConn.prepare('SELECT * FROM skills').all(),
      assessmentAttempts: dbConn.prepare('SELECT * FROM assessment_attempts').all(),
      verificationRuns: dbConn.prepare('SELECT * FROM verification_runs').all(),
      investigationRuns: dbConn.prepare('SELECT * FROM investigation_runs').all(),
      workTickets: dbConn.prepare('SELECT * FROM work_tickets').all(),
      dailyWorkActivities: dbConn.prepare('SELECT * FROM daily_work_activities').all(),
      workHandovers: dbConn.prepare('SELECT * FROM work_handovers').all(),
      certificationAttempts: dbConn.prepare('SELECT * FROM certification_attempts').all(),
      revisionItems: dbConn.prepare('SELECT * FROM revision_items').all(),
      achievements: dbConn.prepare('SELECT * FROM achievements').all(),
    };
    res.setHeader('Content-Disposition', 'attachment; filename="archon-state-backup.json"');
    res.json(payload);
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  attachTerminalWebSocket(server);

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd && fs.existsSync(path.resolve('dist/index.html'))) {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`ARCHON Control Plane & Lab Gateway listening on http://0.0.0.0:${port}`);
  });
}

const isMainModule =
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith('server.ts');

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Fatal server startup error:', err);
    process.exit(1);
  });
}
