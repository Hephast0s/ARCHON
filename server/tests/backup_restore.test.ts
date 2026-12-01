import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { resetDbForTests } from '../db/database';
import { seedDatabaseIfEmpty } from '../db/seed';

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'archon-backup-test-'));
const SOURCE_DB = path.join(TMP_DIR, 'source.db');
const BACKUP_DIR = path.join(TMP_DIR, 'backups');
const RESTORED_DB = path.join(TMP_DIR, 'restored', 'archon.db');
const RESTORE_ROOT = path.join(TMP_DIR, 'restore-root');

process.env.DATABASE_PATH = SOURCE_DB;
const db = resetDbForTests(SOURCE_DB);
seedDatabaseIfEmpty(db);
db.prepare("UPDATE user_settings SET owner_name = 'Backup Verified Operator' WHERE id = 1").run();

test('backup.sh & restore.sh round-trip SQLite database, docs, and verify SHA256SUMS', () => {
  const backupOut = execFileSync('bash', ['scripts/backup.sh', BACKUP_DIR], {
    env: { ...process.env, DATABASE_PATH: SOURCE_DB },
    encoding: 'utf8',
  });
  assert.match(backupOut, /Backup verified & written:/);

  const archives = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.tar.gz'));
  assert.equal(archives.length, 1);

  const archivePath = path.join(BACKUP_DIR, archives[0]);
  const restoreOut = execFileSync('bash', ['scripts/restore.sh', archivePath], {
    env: {
      ...process.env,
      DATABASE_PATH: RESTORED_DB,
      RESTORE_TARGET_ROOT: RESTORE_ROOT,
    },
    encoding: 'utf8',
  });
  assert.match(restoreOut, /Restore completed and checksums verified cleanly/);
  assert.equal(fs.existsSync(RESTORED_DB), true);
  assert.ok(fs.existsSync(path.join(RESTORE_ROOT, 'docs')));
});
