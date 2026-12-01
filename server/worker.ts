import 'dotenv/config';
import { Worker, type Job } from 'bullmq';
import { getDb } from './db/database';
import { reapExpiredSessions, runLabVerification } from './labs/LabManager';
import {
  closeQueues,
  getRedisConnection,
  registerInProcessHandler,
  type ArchonJobPayload,
  type ArchonJobQueueName,
} from './lib/jobQueue';
import { logAuditEvent } from './modules/audit';

export async function processArchonJob(payload: ArchonJobPayload): Promise<unknown> {
  const db = getDb();
  if (payload.queue === 'lab-lifecycle') {
    if (payload.type === 'reap_expired') {
      const reaped = reapExpiredSessions();
      return { reaped };
    }
    return { ok: true, action: payload.type };
  }

  if (payload.queue === 'verification') {
    const sessionId = String(payload.data.sessionId || '');
    const notes = String(payload.data.diagnosticNotes || '');
    if (!sessionId) throw new Error('verification job missing sessionId');
    return runLabVerification(sessionId, notes);
  }

  if (payload.queue === 'reports') {
    logAuditEvent(db, 'worker.report_generated', 'worker', String(payload.data.targetId || ''), payload.data);
    return { generatedAt: new Date().toISOString(), targetId: payload.data.targetId };
  }

  if (payload.queue === 'revisions') {
    const dueCount = (
      db
        .prepare("SELECT COUNT(*) as c FROM revision_items WHERE status = 'pending' AND datetime(due_at) <= datetime('now')")
        .get() as { c: number }
    ).c;
    return { dueCount, checkedAt: new Date().toISOString() };
  }

  throw new Error(`Unknown queue: ${payload.queue}`);
}

// Register deterministic in-process handlers for standalone non-Redis execution
(['lab-lifecycle', 'verification', 'reports', 'revisions'] as ArchonJobQueueName[]).forEach((q) => {
  registerInProcessHandler(q, processArchonJob);
});

async function startWorkerDaemon() {
  const conn = getRedisConnection();
  if (!conn) {
    console.log('ARCHON Worker: REDIS_URL not set — operating in standalone in-process handler mode.');
    return;
  }

  const queues: ArchonJobQueueName[] = ['lab-lifecycle', 'verification', 'reports', 'revisions'];
  const workers = queues.map(
    (qName) =>
      new Worker(
        qName,
        async (job: Job) => {
          return processArchonJob({
            queue: qName,
            type: job.name,
            data: (job.data || {}) as Record<string, unknown>,
          });
        },
        { connection: conn as unknown as never, concurrency: 4 }
      )
  );

  // Periodic expired lab session reaper inside worker loop
  const timer = setInterval(() => {
    try {
      reapExpiredSessions();
    } catch (err) {
      console.error('Worker reaper error:', err);
    }
  }, 60_000);

  const shutdown = async () => {
    clearInterval(timer);
    await Promise.all(workers.map((w) => w.close()));
    await closeQueues();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  console.log(`ARCHON BullMQ Worker connected to Redis across queues: ${queues.join(', ')}`);
}

const isMainModule =
  import.meta.url === `file://${process.argv[1]}` ||
  process.argv[1]?.endsWith('worker.ts');

if (isMainModule) {
  startWorkerDaemon().catch((err) => {
    console.error('Fatal worker startup error:', err);
    process.exit(1);
  });
}
