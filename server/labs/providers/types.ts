import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import type { ProviderCapability, RuntimeProfile } from '../../../shared/types';

export class ProviderUnavailableError extends Error {
  public readonly code = 'provider_unavailable';
  public readonly missingDependency: string;
  public readonly runtimeProfile: RuntimeProfile;

  constructor(runtimeProfile: RuntimeProfile, missingDependency: string, message: string) {
    super(message);
    this.name = 'ProviderUnavailableError';
    this.runtimeProfile = runtimeProfile;
    this.missingDependency = missingDependency;
  }
}

export interface LabProvisionContext {
  sessionId: string;
  challengeId: string;
  workspacePath: string;
  runtimeProfile: RuntimeProfile;
  initialSpec: {
    files: Record<string, string>;
    chmod?: Record<string, number>;
    seedSqliteDb?: string | null;
  };
  resources: {
    cpuLimit: string;
    memoryLimitMb: number;
    timeoutMinutes: number;
  };
}

export interface LabHealthStatus {
  healthy: boolean;
  provider: string;
  detail: string;
}

export interface LabRuntimeProvider {
  readonly name: string;
  readonly runtimeProfile: RuntimeProfile;
  readonly isolationMode: 'unshare_chroot' | 'docker_container' | 'k8s_namespace' | 'kvm_vm' | 'sqlite_sandbox';

  capability(): ProviderCapability;
  provision(ctx: LabProvisionContext): Promise<void>;
  prepare(ctx: LabProvisionContext): Promise<void>;
  start(ctx: LabProvisionContext): Promise<void>;
  healthCheck(ctx: LabProvisionContext): Promise<LabHealthStatus>;
  connect(ctx: LabProvisionContext, cols?: number, rows?: number): ChildProcessWithoutNullStreams;
  stop(ctx: LabProvisionContext): Promise<void>;
  reset(ctx: LabProvisionContext): Promise<void>;
  evaluate(ctx: LabProvisionContext, command: string): Promise<{ stdout: string; stderr: string; exitCode: number }>;
  collectArtifacts(ctx: LabProvisionContext): Promise<Array<{ path: string; size: number; mode: string }>>;
  cleanup(ctx: LabProvisionContext): Promise<void>;
  recover(ctx: LabProvisionContext): Promise<void>;
}
