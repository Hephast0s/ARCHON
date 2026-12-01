import crypto from 'node:crypto';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';

export type ArchonJobQueueName = 'lab-lifecycle' | 'verification' | 'reports' | 'revisions';

export interface ArchonJobPayload {
  queue: ArchonJobQueueName;
  type: string;
  data: Record<string, unknown>;
}

export interface DispatchedJobResult {
  jobId: string;
  queue: ArchonJobQueueName;
  backend: 'bullmq_redis' | 'in_process_fallback';
  status: 'queued' | 'completed';
  output?: unknown;
}

export type InProcessJobHandler = (payload: ArchonJobPayload) => Promise<unknown>;

const localHandlers = new Map<ArchonJobQueueName, InProcessJobHandler>();
let sharedRedis: IORedis | null = null;
const bullQueues = new Map<ArchonJobQueueName, Queue>();

export function isRedisQueueConfigured(): boolean {
  return Boolean(process.env.REDIS_URL?.trim());
}

export function getRedisConnection(): IORedis | null {
  const url = process.env.REDIS_URL?.trim();
  if (!url) return null;
  if (!sharedRedis) {
    sharedRedis = new IORedis(url, { maxRetriesPerRequest: null, enableReadyCheck: false });
  }
  return sharedRedis;
}

export function registerInProcessHandler(queue: ArchonJobQueueName, handler: InProcessJobHandler): void {
  localHandlers.set(queue, handler);
}

export async function dispatchBackgroundJob(payload: ArchonJobPayload): Promise<DispatchedJobResult> {
  const jobId = `job-${crypto.randomBytes(6).toString('hex')}`;
  const conn = getRedisConnection();

  if (conn) {
    let q = bullQueues.get(payload.queue);
    if (!q) {
      q = new Queue(payload.queue, { connection: conn as unknown as never });
      bullQueues.set(payload.queue, q);
    }
    const job = await q.add(payload.type, payload.data, {
      jobId,
      removeOnComplete: 100,
      removeOnFail: 200,
    });
    return {
      jobId: job.id || jobId,
      queue: payload.queue,
      backend: 'bullmq_redis',
      status: 'queued',
    };
  }

  // Graceful in-process fallback when REDIS_URL is absent (standalone dev/preview mode)
  const handler = localHandlers.get(payload.queue);
  const output = handler ? await handler(payload) : { acknowledged: true, type: payload.type };
  return {
    jobId,
    queue: payload.queue,
    backend: 'in_process_fallback',
    status: 'completed',
    output,
  };
}

export async function closeQueues(): Promise<void> {
  for (const q of bullQueues.values()) {
    await q.close().catch(() => {});
  }
  bullQueues.clear();
  if (sharedRedis) {
    await sharedRedis.quit().catch(() => {});
    sharedRedis = null;
  }
}
