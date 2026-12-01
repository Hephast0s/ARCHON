import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { ProviderCapability } from '../../../shared/types';
import {
  execInIsolatedNamespace,
  isNamespaceSandboxSupported,
  safeResolveInSandbox,
  spawnIsolatedTerminalPty,
} from '../sandboxIsolation';
import { listWorkspaceArtifacts, writeWorkspaceFiles } from './LocalSandboxLabProvider';
import {
  ProviderUnavailableError,
  type LabHealthStatus,
  type LabProvisionContext,
  type LabRuntimeProvider,
} from './types';

function seedOrdersSqliteDb(dbFilePath: string): void {
  const labDb = new DatabaseSync(dbFilePath);
  labDb.exec(`
    DROP TABLE IF EXISTS orders;
    CREATE TABLE orders (
      id INTEGER PRIMARY KEY,
      customer_id INTEGER NOT NULL,
      status TEXT NOT NULL,
      amount_cents INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  const insert = labDb.prepare(
    'INSERT INTO orders (id, customer_id, status, amount_cents, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  labDb.exec('BEGIN');
  const statuses = ['paid', 'pending', 'refunded', 'paid', 'paid'];
  for (let i = 1; i <= 2500; i++) {
    const custId = (i % 120) + 1;
    const status = statuses[i % statuses.length];
    const amount = 1500 + (i % 45) * 250;
    insert.run(i, custId, status, amount, `2026-11-${String((i % 28) + 1).padStart(2, '0')}T10:00:00Z`);
  }
  labDb.exec('COMMIT');
  labDb.close();
}

export class DatabaseLabProvider implements LabRuntimeProvider {
  public readonly name = 'DatabaseLabProvider';
  public readonly runtimeProfile = 'database' as const;
  public readonly isolationMode = 'sqlite_sandbox' as const;

  capability(): ProviderCapability {
    return {
      provider: this.name,
      runtimeProfile: this.runtimeProfile,
      available: true,
      mode: 'live_sandbox',
      detail: 'Per-session isolated SQLite engine with real SQL execution, EXPLAIN QUERY PLAN, and namespace-isolated shell.',
    };
  }

  async provision(ctx: LabProvisionContext): Promise<void> {
    fs.mkdirSync(ctx.workspacePath, { recursive: true });
  }

  async prepare(ctx: LabProvisionContext): Promise<void> {
    writeWorkspaceFiles(ctx.workspacePath, ctx.initialSpec);
    const dbFile = ctx.initialSpec.seedSqliteDb || 'lab.db';
    const dbTarget = safeResolveInSandbox(ctx.workspacePath, dbFile);
    fs.mkdirSync(path.dirname(dbTarget), { recursive: true });
    seedOrdersSqliteDb(dbTarget);
  }

  async start(_ctx: LabProvisionContext): Promise<void> {}

  async healthCheck(ctx: LabProvisionContext): Promise<LabHealthStatus> {
    const dbTarget = safeResolveInSandbox(ctx.workspacePath, ctx.initialSpec.seedSqliteDb || 'lab.db');
    const ok = fs.existsSync(dbTarget);
    return {
      healthy: ok,
      provider: this.name,
      detail: ok ? 'Per-session SQLite ledger healthy.' : 'Session lab.db not found.',
    };
  }

  connect(ctx: LabProvisionContext, cols = 100, rows = 28): ChildProcessWithoutNullStreams {
    if (!isNamespaceSandboxSupported()) {
      throw new ProviderUnavailableError(
        this.runtimeProfile,
        'linux unshare namespaces',
        'Namespace terminal isolation unavailable.'
      );
    }
    return spawnIsolatedTerminalPty({
      workspacePath: ctx.workspacePath,
      sessionId: ctx.sessionId,
      cols,
      rows,
    }).proc;
  }

  async stop(_ctx: LabProvisionContext): Promise<void> {}

  async reset(ctx: LabProvisionContext): Promise<void> {
    await this.prepare(ctx);
  }

  async evaluate(
    ctx: LabProvisionContext,
    command: string
  ): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    return execInIsolatedNamespace({
      workspacePath: ctx.workspacePath,
      sessionId: ctx.sessionId,
      command,
      timeoutMs: 8000,
    });
  }

  async collectArtifacts(ctx: LabProvisionContext) {
    return listWorkspaceArtifacts(ctx.workspacePath);
  }

  async cleanup(ctx: LabProvisionContext): Promise<void> {
    fs.rmSync(ctx.workspacePath, { recursive: true, force: true });
  }

  async recover(ctx: LabProvisionContext): Promise<void> {
    await this.cleanup(ctx);
    await this.provision(ctx);
    await this.prepare(ctx);
  }
}
