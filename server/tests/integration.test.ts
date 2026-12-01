import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resetDbForTests } from '../db/database';
import { seedDatabaseIfEmpty } from '../db/seed';
import {
  executeSessionSql,
  provisionLabSession,
  readSandboxFile,
  resetLabSession,
  runLabVerification,
  safeResolveInSandbox,
  terminateLabSession,
  writeSandboxFile,
} from '../labs/LabManager';
import {
  claimInitialOwnerPassword,
  getAuthSetupState,
  verifyOwnerCredentials,
} from '../modules/auth';
import {
  advanceDailyWorkday,
  getDomainsMatrix,
  submitCertificationMockExam,
  updateDailyWorkActivity,
  updateWorkTicket,
} from '../modules/engines';

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'archon-int-test-'));
process.env.DATABASE_PATH = path.join(TMP_DIR, 'test.db');
process.env.LAB_SANDBOX_ROOT = path.join(TMP_DIR, 'labs');
delete process.env.OWNER_PASSWORD;

const db = resetDbForTests(process.env.DATABASE_PATH);
seedDatabaseIfEmpty(db);

test('seeds exactly nine approved technical domains with domain technologies matrix', () => {
  const rows = db.prepare('SELECT id FROM domains').all() as Array<{ id: string }>;
  assert.equal(rows.length, 9);
  const matrix = getDomainsMatrix();
  assert.equal(matrix.length, 9);
  for (const d of matrix) {
    assert.ok(d.technologies.length >= 2, `Expected domain ${d.id} to have seeded technologies`);
  }
});

test('first-run owner claim locks after initial setup and validates scrypt credentials', () => {
  const initial = getAuthSetupState();
  assert.equal(initial.needsClaim, true);

  const claim1 = claimInitialOwnerPassword('StrongOwnerPass!2026', 'Lead Architect');
  assert.equal(claim1.ok, true);

  const afterClaim = getAuthSetupState();
  assert.equal(afterClaim.needsClaim, false);

  const claim2 = claimInitialOwnerPassword('AnotherPass123');
  assert.equal(claim2.ok, false);

  assert.equal(verifyOwnerCredentials('StrongOwnerPass!2026'), true);
  assert.equal(verifyOwnerCredentials('WrongPass'), false);
});

test('sandbox path resolution blocks path traversal escapes', () => {
  assert.throws(() => safeResolveInSandbox('/tmp/archon-labs/s1', '../../etc/passwd'));
  assert.throws(() => safeResolveInSandbox('/tmp/archon-labs/s1', '../other-session/secret'));
});

test('Linux lab provisions inside isolated namespace, fails initially, passes after real fix, and resets cleanly', async () => {
  const session = await provisionLabSession('lab-linux-systemd-backup');
  assert.equal(session.state, 'Ready');
  assert.equal(session.isolationMode, 'unshare_chroot');

  const initialRun = await runLabVerification(session.id);
  assert.equal(initialRun.passed, false);
  assert.ok(initialRun.scores.weightedTotal < 75);

  writeSandboxFile(
    session.id,
    'systemd/nginx-api.service',
    '[Unit]\nDescription=Core API Gateway\n[Service]\nExecStart=./bin/api-server.sh\nRestart=on-failure\n'
  );
  fs.chmodSync(path.join(session.workspacePath, 'secrets/db.env'), 0o600);
  fs.chmodSync(path.join(session.workspacePath, 'bin/api-server.sh'), 0o755);
  writeSandboxFile(
    session.id,
    'scripts/backup-svc.sh',
    '#!/usr/bin/env bash\nset -euo pipefail\nmkdir -p backups\nsource secrets/db.env\nLABEL="nightly-snapshot"\ntar -czf backups/latest.tar.gz systemd/ bin/\necho "Backup completed: $LABEL"\n'
  );

  const passingRun = await runLabVerification(session.id, 'Fixed 203/EXEC path, chmod 0600, and unclosed quote.');
  assert.equal(passingRun.passed, true);
  assert.equal(passingRun.scores.outcomeClassification, 'sound_solution');
  assert.equal(passingRun.scores.weightedTotal, 100);

  const reset = await resetLabSession(session.id);
  assert.equal(reset.state, 'Ready');
  const unitAfterReset = readSandboxFile(session.id, 'systemd/nginx-api.service');
  assert.ok(unitAfterReset.includes('/usr/local/bin/missing-api'));

  await terminateLabSession(session.id);
});

test('Database SQL lab executes real EXPLAIN QUERY PLAN and verifies composite index fix', async () => {
  const session = await provisionLabSession('lab-db-query-index');
  const before = await runLabVerification(session.id);
  assert.equal(before.passed, false);

  executeSessionSql(
    session.id,
    'CREATE INDEX IF NOT EXISTS idx_orders_customer_status ON orders(customer_id, status);'
  );
  writeSandboxFile(
    session.id,
    'migrations/002_add_idx.sql',
    'CREATE INDEX IF NOT EXISTS idx_orders_customer_status ON orders(customer_id, status);\n'
  );
  writeSandboxFile(
    session.id,
    'queries/report.sql',
    "SELECT customer_id, COUNT(*) AS order_count, SUM(amount_cents) AS total_cents FROM orders WHERE customer_id = 42 AND status = 'paid';\n"
  );

  const after = await runLabVerification(session.id);
  assert.equal(after.passed, true);
  assert.equal(after.scores.efficiency, 100);

  await terminateLabSession(session.id);
});

test('Daily Work preserves open/completed tickets & activities across Day 1 to Day 2 handover', () => {
  updateWorkTicket('TKT-101', 'completed', 'Restored systemd unit and cron permissions');
  updateDailyWorkActivity('act-d1-cab', 'completed', 'Reviewed and approved zero-downtime index rollout');
  const day2 = advanceDailyWorkday('dw-vanguard-shift', 'TKT-101 closed; TKT-102 and TKT-103 remain active.');
  assert.ok(day2);
  assert.equal((day2.scenario as { current_day: number }).current_day, 2);
  const tkt101 = (day2.tickets as Array<{ id: string; status: string }>).find((t) => t.id === 'TKT-101');
  const tkt104 = (day2.tickets as Array<{ id: string; status: string }>).find((t) => t.id === 'TKT-104');
  assert.equal(tkt101?.status, 'completed');
  assert.equal(tkt104?.status, 'open');
});

test('Certification mock exam grades server-side against question bank', () => {
  const res = submitCertificationMockExam({
    versionId: 'cv-cka-131',
    durationSeconds: 320,
    responses: [
      {
        questionId: 'cq-cka-1',
        selectedOption: 'etcdctl snapshot save /backup/etcd.db --endpoints=... --cacert=... --cert=... --key=...',
      },
      {
        questionId: 'cq-cka-2',
        selectedOption: 'Wrong answer',
      },
    ],
  });
  assert.equal(res.questionResults.length, 5);
  assert.equal(res.score, 20);
  assert.equal(res.readinessVerdict, 'Needs Remediation');
});
