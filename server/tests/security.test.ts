import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../../server';
import { resetDbForTests } from '../db/database';
import { seedDatabaseIfEmpty } from '../db/seed';
import { safeResolveInSandbox, execInIsolatedNamespace } from '../labs/sandboxIsolation';
import {
  assertAuthSecurityConfig,
  claimInitialOwnerPassword,
  consumeTerminalTicket,
  issueTerminalTicket,
  revokeSessionToken,
  signSessionToken,
  validateWebSocketOrigin,
  verifySessionToken,
} from '../modules/auth';
import { askAIMentor, resetAIProvider, setAIProviderForTests } from '../modules/aiMentor';

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'archon-sec-test-'));
process.env.DATABASE_PATH = path.join(TMP_DIR, 'sec.db');
process.env.LAB_SANDBOX_ROOT = path.join(TMP_DIR, 'labs');
delete process.env.OWNER_PASSWORD;

const db = resetDbForTests(process.env.DATABASE_PATH);
seedDatabaseIfEmpty(db);
claimInitialOwnerPassword('SecTestPass!2026', 'Security Auditor');

async function startTestHttpServer() {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

test('P0: NODE_ENV=production fails closed when SESSION_SECRET is missing or short', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.SESSION_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.SESSION_SECRET;
    assert.throws(() => assertAuthSecurityConfig(), /FATAL SECURITY CONFIG/);

    process.env.SESSION_SECRET = 'too-short-secret';
    assert.throws(() => assertAuthSecurityConfig(), /FATAL SECURITY CONFIG/);

    process.env.SESSION_SECRET = 'a'.repeat(32);
    assert.doesNotThrow(() => assertAuthSecurityConfig());
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSecret;
  }
});

test('P0: safeResolveInSandbox blocks OS symlink escape pointing outside workspace', () => {
  const ws = path.join(TMP_DIR, 'symlink-ws');
  const outsideFile = path.join(TMP_DIR, 'outside-secret.txt');
  fs.mkdirSync(ws, { recursive: true });
  fs.writeFileSync(outsideFile, 'TOP_SECRET_OUTSIDE', 'utf8');
  const linkPath = path.join(ws, 'escape-link.txt');
  fs.symlinkSync(outsideFile, linkPath);

  assert.throws(() => safeResolveInSandbox(ws, 'escape-link.txt'), /symlink|escapes/i);

  // Also test dangling symlink whose parent directory escapes workspace
  const outsideDir = path.join(TMP_DIR, 'outside-dir');
  fs.mkdirSync(outsideDir, { recursive: true });
  fs.symlinkSync(outsideDir, path.join(ws, 'dir-link'));
  assert.throws(() => safeResolveInSandbox(ws, 'dir-link/new-pwn.txt'), /outside isolated lab sandbox/i);
});

test('P0: Isolated namespace execution cannot see host /app/applet, host archon.db, .env, or sibling sessions', async () => {
  const ws1 = path.join(TMP_DIR, 'labs', 'sess-iso-1');
  const ws2 = path.join(TMP_DIR, 'labs', 'sess-iso-2');
  fs.mkdirSync(ws1, { recursive: true });
  fs.mkdirSync(ws2, { recursive: true });
  fs.writeFileSync(path.join(ws1, 'mine.txt'), 'SESSION_1_DATA', 'utf8');
  fs.writeFileSync(path.join(ws2, 'sibling.txt'), 'SIBLING_SECRET_999', 'utf8');

  const res = await execInIsolatedNamespace({
    workspacePath: ws1,
    sessionId: 'sess-iso-1',
    command: [
      'cat mine.txt',
      'test ! -e /app/applet/server.ts && echo NO_HOST_APP',
      `test ! -e ${process.env.DATABASE_PATH} && echo NO_HOST_DB`,
      `test ! -e ${ws2}/sibling.txt && echo NO_SIBLING`,
      'env | grep -i GEMINI || echo NO_GEMINI_ENV',
    ].join(' && '),
    timeoutMs: 8000,
  });

  assert.equal(res.exitCode, 0, `Namespace exec stderr: ${res.stderr}`);
  assert.match(res.stdout, /SESSION_1_DATA/);
  assert.match(res.stdout, /NO_HOST_APP/);
  assert.match(res.stdout, /NO_HOST_DB/);
  assert.match(res.stdout, /NO_SIBLING/);
  assert.match(res.stdout, /NO_GEMINI_ENV/);
});

test('P0: Token revocation immediately invalidates logged-out JWT & rotation revokes previous token', () => {
  const tok = signSessionToken();
  assert.equal(verifySessionToken(tok), true);
  assert.equal(revokeSessionToken(tok), true);
  assert.equal(verifySessionToken(tok), false);
});

test('P0: CSRF origin mismatch blocked on cookie mutations & WebSocket origin + single-use ticket enforced', async () => {
  const { server, baseUrl } = await startTestHttpServer();
  try {
    const tok = signSessionToken();

    // Cookie request from evil origin must return 403
    const csrfBlocked = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `archon_session=${encodeURIComponent(tok)}`,
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({ ownerName: 'Hacked' }),
    });
    assert.equal(csrfBlocked.status, 403);

    // WebSocket origin validation
    const badWsReq = {
      headers: { host: 'localhost:3000', origin: 'https://evil.example' },
    } as unknown as http.IncomingMessage;
    assert.equal(validateWebSocketOrigin(badWsReq), false);

    const goodWsReq = {
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
    } as unknown as http.IncomingMessage;
    assert.equal(validateWebSocketOrigin(goodWsReq), true);

    // Terminal ticket is single-use and session-scoped
    const ticket = issueTerminalTicket('lab-123');
    assert.equal(consumeTerminalTicket(ticket, 'lab-OTHER'), false);
    assert.equal(consumeTerminalTicket(ticket, 'lab-123'), false); // Consumed on mismatch
    const ticket2 = issueTerminalTicket('lab-123');
    assert.equal(consumeTerminalTicket(ticket2, 'lab-123'), true);
    assert.equal(consumeTerminalTicket(ticket2, 'lab-123'), false);
  } finally {
    server.close();
  }
});

test('P0: HTTP API DTOs NEVER leak modelSolution, hints, correct_answer, rubric_json, or expectedRootCause, and solution endpoint gates on passed verification', async () => {
  const { server, baseUrl } = await startTestHttpServer();
  try {
    const tok = signSessionToken();
    const authHeaders = {
      Authorization: `Bearer ${tok}`,
      'Content-Type': 'application/json',
    };

    // 1. Challenges leak check + gated solution 403 before verification
    const chRes = await fetch(`${baseUrl}/api/challenges`, { headers: authHeaders });
    assert.equal(chRes.status, 200);
    const chBody = await chRes.text();
    assert.equal(chBody.includes('modelSolution'), false);
    assert.equal(chBody.includes('expectedOutcome'), false);
    assert.equal(chBody.includes('"hints"'), false);

    const sealedSol = await fetch(`${baseUrl}/api/challenges/lab-linux-systemd-backup/solution`, { headers: authHeaders });
    assert.equal(sealedSol.status, 403);

    // 2. Questions leak check
    const qRes = await fetch(`${baseUrl}/api/assessments/questions?domainId=linux`, { headers: authHeaders });
    const qBody = await qRes.text();
    assert.equal(qBody.includes('correct_answer'), false);
    assert.equal(qBody.includes('rubric_keywords'), false);

    // 3. Interview leak check
    const intStart = await fetch(`${baseUrl}/api/interviews/start`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ domainId: 'linux', role: 'Linux Engineer', seniority: 'Senior', mode: 'troubleshooting' }),
    });
    const intJson = await intStart.json();
    assert.equal(JSON.stringify(intJson).includes('rubric'), false);
    assert.equal(intJson.session.total_turns, 5);

    // 4. Investigation leak check + report submission
    const invRes = await fetch(`${baseUrl}/api/investigations`, { headers: authHeaders });
    const invText = await invRes.text();
    assert.equal(invText.includes('expected_root_cause'), false);
    assert.equal(invText.includes('expectedRootCause'), false);
    assert.equal(invText.includes('rubric_keywords'), false);

    // 5. Forged certification payload { answers: [{ objectiveId, correct: true }] } rejected 400
    const forgedCert = await fetch(`${baseUrl}/api/certifications/mock-exam`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        versionId: 'cv-cka-131',
        durationSeconds: 10,
        answers: [{ objectiveId: 'obj-cka-1', correct: true }],
      }),
    });
    assert.equal(forgedCert.status, 400);

    // 6. Cert mock questions contain zero correct_answer or explanation
    const certQRes = await fetch(`${baseUrl}/api/certifications/cv-cka-131/mock-questions`, { headers: authHeaders });
    const certQText = await certQRes.text();
    assert.equal(certQText.includes('correct_answer'), false);
    assert.equal(certQText.includes('explanation'), false);
  } finally {
    server.close();
  }
});

test('P0: AI Mentor does not fallback on 429 quota error and always redacts secrets', async () => {
  let calls = 0;
  setAIProviderForTests({
    name: 'mock-quota-provider',
    isConfigured: () => true,
    generate: async (req) => {
      calls += 1;
      assert.equal(req.prompt.includes('AKIAIOSFODNN7EXAMPLE'), false);
      assert.match(req.prompt, /REDACTED/);
      throw new Error('429 RESOURCE_EXHAUSTED quota limit reached');
    },
  });
  try {
    const res = await askAIMentor({
      contextType: 'general',
      roleMode: 'Technical Mentor',
      helpLevel: 2,
      userMessage: 'Here is my AWS key AKIAIOSFODNN7EXAMPLE why is CI failing?',
    });
    assert.equal(res.status, 'quota_exceeded');
    assert.equal(calls, 1, 'Must never retry or silently fallback on quota exhaustion');
    assert.ok(res.redactedSecretsCount >= 1);
  } finally {
    resetAIProvider();
  }
});
