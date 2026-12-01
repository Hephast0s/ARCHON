import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resetDbForTests } from '../db/database';
import { seedDatabaseIfEmpty } from '../db/seed';
import { dispatchBackgroundJob } from '../lib/jobQueue';
import '../worker';

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'archon-worker-test-'));
process.env.DATABASE_PATH = path.join(TMP_DIR, 'worker.db');
delete process.env.REDIS_URL;

const db = resetDbForTests(process.env.DATABASE_PATH);
seedDatabaseIfEmpty(db);

test('BullMQ fallback dispatches reports, revisions, and reap_expired jobs cleanly in standalone mode', async () => {
  const revJob = await dispatchBackgroundJob({
    queue: 'revisions',
    type: 'scan_due',
    data: {},
  });
  assert.equal(revJob.backend, 'in_process_fallback');
  assert.equal(revJob.status, 'completed');
  assert.ok((revJob.output as { dueCount: number }).dueCount >= 1);

  const repJob = await dispatchBackgroundJob({
    queue: 'reports',
    type: 'audit_export',
    data: { targetId: 'inv-standalone-meridian' },
  });
  assert.equal(repJob.status, 'completed');

  const reapJob = await dispatchBackgroundJob({
    queue: 'lab-lifecycle',
    type: 'reap_expired',
    data: {},
  });
  assert.equal(reapJob.status, 'completed');
});
