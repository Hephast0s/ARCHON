import { execFile, execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { ProviderCapability } from '../../../shared/types';
import { listWorkspaceArtifacts, writeWorkspaceFiles } from './LocalSandboxLabProvider';
import {
  ProviderUnavailableError,
  type LabHealthStatus,
  type LabProvisionContext,
  type LabRuntimeProvider,
} from './types';

const execFileAsync = promisify(execFile);

export type KubectlRunner = (args: string[], input?: string) => Promise<{ stdout: string; stderr: string }>;

const defaultKubectlRunner: KubectlRunner = async (args) => {
  return execFileAsync('kubectl', args, { timeout: 15000, maxBuffer: 512 * 1024 });
};

export class KubernetesLabProvider implements LabRuntimeProvider {
  public readonly name = 'KubernetesLabProvider';
  public readonly runtimeProfile = 'kubernetes_ns' as const;
  public readonly isolationMode = 'k8s_namespace' as const;

  constructor(
    private readonly runner: KubectlRunner = defaultKubectlRunner,
    private readonly clusterProbe?: () => boolean
  ) {}

  private isClusterAvailable(): boolean {
    if (this.clusterProbe) return this.clusterProbe();
    try {
      execFileSync('kubectl', ['cluster-info'], { stdio: 'ignore', timeout: 2500 });
      return true;
    } catch {
      return false;
    }
  }

  private assertAvailable(): void {
    if (!this.isClusterAvailable()) {
      throw new ProviderUnavailableError(
        this.runtimeProfile,
        'kubectl + reachable K3s/Kubernetes cluster',
        'Kubernetes/K3s cluster runtime is unavailable on this host. Refusing silent local directory downgrade; configure K3s/Kubernetes cluster access for LabWorker.'
      );
    }
  }

  private namespaceName(sessionId: string): string {
    return `lab-session-${sessionId.toLowerCase().replace(/[^a-z0-9-]/g, '')}`;
  }

  capability(): ProviderCapability {
    const avail = this.isClusterAvailable();
    return {
      provider: this.name,
      runtimeProfile: this.runtimeProfile,
      available: avail,
      mode: avail ? 'host_daemon_active' : 'host_daemon_unavailable',
      detail: avail
        ? 'K3s/kubectl cluster active; provisions PodSecurity restricted + ResourceQuota + NetworkPolicy namespaces.'
        : 'K3s/kubectl cluster unavailable in preview container; fail-closed (no host shell fallback). Ready for Linux host K3s cluster.',
    };
  }

  renderNamespaceManifest(sessionId: string): string {
    const templatePath = path.resolve('infrastructure/k3s/lab-namespace-template.yaml');
    const tpl = fs.existsSync(templatePath)
      ? fs.readFileSync(templatePath, 'utf8')
      : `apiVersion: v1\nkind: Namespace\nmetadata:\n  name: lab-session-__SESSION_ID__\n  labels:\n    pod-security.kubernetes.io/enforce: restricted\n`;
    return tpl.replace(/__SESSION_ID__/g, sessionId.toLowerCase().replace(/[^a-z0-9-]/g, ''));
  }

  async provision(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    fs.mkdirSync(ctx.workspacePath, { recursive: true });
    writeWorkspaceFiles(ctx.workspacePath, ctx.initialSpec);
    const manifestPath = path.join(ctx.workspacePath, '.archon-namespace.yaml');
    fs.writeFileSync(manifestPath, this.renderNamespaceManifest(ctx.sessionId), 'utf8');
    await this.runner(['apply', '-f', manifestPath]);
  }

  async prepare(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    const ns = this.namespaceName(ctx.sessionId);
    await this.runner(['get', 'namespace', ns]);
  }

  async start(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    const ns = this.namespaceName(ctx.sessionId);
    await this.runner([
      '-n',
      ns,
      'run',
      'lab-toolbox',
      '--image=alpine:3.20',
      '--restart=Never',
      '--overrides',
      JSON.stringify({
        spec: {
          automountServiceAccountToken: false,
          securityContext: { runAsNonRoot: true, runAsUser: 10001, seccompProfile: { type: 'RuntimeDefault' } },
        },
      }),
      '--',
      'sleep',
      String(ctx.resources.timeoutMinutes * 60),
    ]);
  }

  async healthCheck(ctx: LabProvisionContext): Promise<LabHealthStatus> {
    if (!this.isClusterAvailable()) {
      return { healthy: false, provider: this.name, detail: 'Kubernetes cluster unreachable.' };
    }
    try {
      await this.runner(['get', 'namespace', this.namespaceName(ctx.sessionId)]);
      return { healthy: true, provider: this.name, detail: 'Isolated Kubernetes namespace active.' };
    } catch {
      return { healthy: false, provider: this.name, detail: 'Lab namespace not found.' };
    }
  }

  connect(ctx: LabProvisionContext): ChildProcessWithoutNullStreams {
    this.assertAvailable();
    return spawn('kubectl', ['-n', this.namespaceName(ctx.sessionId), 'exec', '-i', 'lab-toolbox', '--', '/bin/sh']);
  }

  async stop(ctx: LabProvisionContext): Promise<void> {
    if (this.isClusterAvailable()) {
      await this.runner(['-n', this.namespaceName(ctx.sessionId), 'delete', 'pod', 'lab-toolbox', '--ignore-not-found']).catch(() => {});
    }
  }

  async reset(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    await this.cleanup(ctx);
    await this.provision(ctx);
    await this.start(ctx);
  }

  async evaluate(
    ctx: LabProvisionContext,
    command: string
  ): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    this.assertAvailable();
    try {
      const { stdout, stderr } = await this.runner([
        '-n',
        this.namespaceName(ctx.sessionId),
        'exec',
        'lab-toolbox',
        '--',
        '/bin/sh',
        '-c',
        command,
      ]);
      return { stdout, stderr, exitCode: 0 };
    } catch (err: unknown) {
      const e = err as { code?: number; stdout?: string; stderr?: string };
      return { stdout: e.stdout || '', stderr: e.stderr || '', exitCode: e.code ?? 1 };
    }
  }

  async collectArtifacts(ctx: LabProvisionContext) {
    return listWorkspaceArtifacts(ctx.workspacePath);
  }

  async cleanup(ctx: LabProvisionContext): Promise<void> {
    if (this.isClusterAvailable()) {
      await this.runner(['delete', 'namespace', this.namespaceName(ctx.sessionId), '--ignore-not-found']).catch(() => {});
    }
    fs.rmSync(ctx.workspacePath, { recursive: true, force: true });
  }

  async recover(ctx: LabProvisionContext): Promise<void> {
    await this.cleanup(ctx);
    await this.provision(ctx);
  }
}
