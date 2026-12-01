import { z } from 'zod';
import type { ProviderCapability, RuntimeProfile } from '../../shared/types';
import { getDb } from '../db/database';
import { logAuditEvent } from '../modules/audit';
import { DatabaseLabProvider } from './providers/DatabaseLabProvider';
import { DockerLabProvider } from './providers/DockerLabProvider';
import { KubernetesLabProvider } from './providers/KubernetesLabProvider';
import { LocalSandboxLabProvider } from './providers/LocalSandboxLabProvider';
import {
  ProviderUnavailableError,
  type LabHealthStatus,
  type LabProvisionContext,
  type LabRuntimeProvider,
} from './providers/types';
import { VirtualMachineLabProvider } from './providers/VirtualMachineLabProvider';

const WorkerActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('provision'), sessionId: z.string().min(1) }),
  z.object({ action: z.literal('reset'), sessionId: z.string().min(1) }),
  z.object({ action: z.literal('stop'), sessionId: z.string().min(1) }),
  z.object({ action: z.literal('cleanup'), sessionId: z.string().min(1) }),
  z.object({ action: z.literal('recover'), sessionId: z.string().min(1) }),
  z.object({ action: z.literal('health_check'), sessionId: z.string().min(1) }),
  z.object({ action: z.literal('collect_artifacts'), sessionId: z.string().min(1) }),
  z.object({
    action: z.literal('verify_check_exec'),
    sessionId: z.string().min(1),
    challengeCheckId: z.string().min(1),
  }),
]);

export type LabWorkerRequest = z.infer<typeof WorkerActionSchema>;

/**
 * Trusted Lab Worker Boundary:
 *   - Accepts strictly allowlisted, schema-validated operations.
 *   - Never accepts raw arbitrary host shell strings from clients.
 *   - Enforces runtime profile -> exact provider mapping (never downgrades docker/k8s/vm to local bash).
 *   - Records audit trail for infrastructure operations.
 */
export class LabWorker {
  private readonly providers: Map<RuntimeProfile, LabRuntimeProvider>;

  constructor(customProviders?: Partial<Record<RuntimeProfile, LabRuntimeProvider>>) {
    const local = customProviders?.sandbox_linux || new LocalSandboxLabProvider();
    const database = customProviders?.database || new DatabaseLabProvider();
    const docker = customProviders?.docker || new DockerLabProvider();
    const k8s = customProviders?.kubernetes_ns || new KubernetesLabProvider();
    const vm = customProviders?.vm_linux || new VirtualMachineLabProvider();

    this.providers = new Map<RuntimeProfile, LabRuntimeProvider>([
      ['sandbox_linux', local],
      ['database', database],
      ['docker', docker],
      ['kubernetes_ns', k8s],
      ['kubernetes_dedicated', k8s],
      ['vm_linux', vm],
    ]);
  }

  getProvider(profile: RuntimeProfile): LabRuntimeProvider {
    const p = this.providers.get(profile);
    if (!p) {
      throw new ProviderUnavailableError(
        profile,
        `unknown profile ${profile}`,
        `No LabRuntimeProvider registered for runtime profile "${profile}".`
      );
    }
    return p;
  }

  listCapabilities(): ProviderCapability[] {
    return [
      this.getProvider('sandbox_linux').capability(),
      this.getProvider('database').capability(),
      this.getProvider('docker').capability(),
      this.getProvider('kubernetes_ns').capability(),
      this.getProvider('vm_linux').capability(),
    ];
  }

  async dispatch(
    rawRequest: LabWorkerRequest,
    ctx: LabProvisionContext,
    trustedCommand?: string
  ): Promise<{ ok: true; artifacts?: Array<{ path: string; size: number; mode: string }>; health?: LabHealthStatus; execResult?: { stdout: string; stderr: string; exitCode: number } }> {
    const parsed = WorkerActionSchema.safeParse(rawRequest);
    if (!parsed.success) {
      throw new Error(`LabWorker rejected unauthorized/invalid operation: ${parsed.error.message}`);
    }

    const req = parsed.data;
    if (req.sessionId !== ctx.sessionId) {
      throw new Error('LabWorker session identity mismatch');
    }

    const provider = this.getProvider(ctx.runtimeProfile);
    const db = getDb();

    switch (req.action) {
      case 'provision': {
        await provider.provision(ctx);
        await provider.prepare(ctx);
        await provider.start(ctx);
        logAuditEvent(db, 'worker.provision', 'lab-worker', ctx.sessionId, {
          provider: provider.name,
          runtimeProfile: ctx.runtimeProfile,
        });
        return { ok: true };
      }
      case 'reset': {
        await provider.reset(ctx);
        logAuditEvent(db, 'worker.reset', 'lab-worker', ctx.sessionId, { provider: provider.name });
        return { ok: true };
      }
      case 'stop': {
        await provider.stop(ctx);
        return { ok: true };
      }
      case 'cleanup': {
        await provider.cleanup(ctx);
        logAuditEvent(db, 'worker.cleanup', 'lab-worker', ctx.sessionId, { provider: provider.name });
        return { ok: true };
      }
      case 'recover': {
        await provider.recover(ctx);
        logAuditEvent(db, 'worker.recover', 'lab-worker', ctx.sessionId, { provider: provider.name });
        return { ok: true };
      }
      case 'health_check': {
        const health = await provider.healthCheck(ctx);
        return { ok: true, health };
      }
      case 'collect_artifacts': {
        const artifacts = await provider.collectArtifacts(ctx);
        return { ok: true, artifacts };
      }
      case 'verify_check_exec': {
        if (!trustedCommand) {
          throw new Error('Verification check command must originate from server-side challenge specification');
        }
        const execResult = await provider.evaluate(ctx, trustedCommand);
        return { ok: true, execResult };
      }
    }
  }
}

export const defaultLabWorker = new LabWorker();
