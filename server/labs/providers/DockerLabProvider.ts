import { execFile, execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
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

export type DockerRunner = (args: string[], timeoutMs?: number) => Promise<{ stdout: string; stderr: string }>;

const defaultDockerRunner: DockerRunner = async (args, timeoutMs = 15000) => {
  return execFileAsync('docker', args, { timeout: timeoutMs, maxBuffer: 512 * 1024 });
};

export class DockerLabProvider implements LabRuntimeProvider {
  public readonly name = 'DockerLabProvider';
  public readonly runtimeProfile = 'docker' as const;
  public readonly isolationMode = 'docker_container' as const;

  constructor(
    private readonly runner: DockerRunner = defaultDockerRunner,
    private readonly daemonProbe?: () => boolean
  ) {}

  private isDockerAvailable(): boolean {
    if (this.daemonProbe) return this.daemonProbe();
    try {
      execFileSync('docker', ['info'], { stdio: 'ignore', timeout: 2000 });
      return true;
    } catch {
      return false;
    }
  }

  private assertAvailable(): void {
    if (!this.isDockerAvailable()) {
      throw new ProviderUnavailableError(
        this.runtimeProfile,
        'docker daemon (/var/run/docker.sock or rootless dockerd)',
        'Docker Engine daemon is unavailable on this host. Container laboratories refuse to downgrade to host shell; deploy on a Linux host with Docker Engine enabled.'
      );
    }
  }

  private containerName(sessionId: string): string {
    return `archon-lab-${sessionId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  }

  capability(): ProviderCapability {
    const avail = this.isDockerAvailable();
    return {
      provider: this.name,
      runtimeProfile: this.runtimeProfile,
      available: avail,
      mode: avail ? 'host_daemon_active' : 'host_daemon_unavailable',
      detail: avail
        ? 'Docker Engine active; spawns hardened --cap-drop=ALL non-root containers on isolated archon_lab_isolated bridge.'
        : 'Docker Engine unavailable in preview container; fail-closed (no host shell fallback). Ready for Linux host Docker daemon.',
    };
  }

  buildHardenedRunArgs(ctx: LabProvisionContext): string[] {
    const mem = `${Math.max(128, Math.min(1024, ctx.resources.memoryLimitMb))}m`;
    const image = process.env.ARCHON_LAB_DOCKER_IMAGE || 'node:22-bookworm-slim';
    return [
      'run',
      '-d',
      '--name',
      this.containerName(ctx.sessionId),
      '--cap-drop=ALL',
      '--security-opt=no-new-privileges:true',
      '--network=archon_lab_isolated',
      `--memory=${mem}`,
      '--cpus=1.0',
      '--pids-limit=128',
      '--user=10001:10001',
      '-w',
      '/workspace',
      '-v',
      `${ctx.workspacePath}:/workspace:rw`,
      image,
      'sleep',
      String(ctx.resources.timeoutMinutes * 60),
    ];
  }

  async provision(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    fs.mkdirSync(ctx.workspacePath, { recursive: true });
    writeWorkspaceFiles(ctx.workspacePath, ctx.initialSpec);
    await this.runner(this.buildHardenedRunArgs(ctx), 20000);
  }

  async prepare(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    writeWorkspaceFiles(ctx.workspacePath, ctx.initialSpec);
  }

  async start(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    await this.runner(['start', this.containerName(ctx.sessionId)]);
  }

  async healthCheck(ctx: LabProvisionContext): Promise<LabHealthStatus> {
    if (!this.isDockerAvailable()) {
      return { healthy: false, provider: this.name, detail: 'Docker daemon unavailable.' };
    }
    try {
      const { stdout } = await this.runner(['inspect', '-f', '{{.State.Running}}', this.containerName(ctx.sessionId)]);
      const running = stdout.trim() === 'true';
      return {
        healthy: running,
        provider: this.name,
        detail: running ? 'Isolated container running.' : 'Container stopped.',
      };
    } catch {
      return { healthy: false, provider: this.name, detail: 'Container not found.' };
    }
  }

  connect(ctx: LabProvisionContext): ChildProcessWithoutNullStreams {
    this.assertAvailable();
    return spawn('docker', ['exec', '-i', this.containerName(ctx.sessionId), '/bin/bash', '-i']);
  }

  async stop(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    await this.runner(['stop', '-t', '5', this.containerName(ctx.sessionId)]).catch(() => {});
  }

  async reset(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    await this.cleanup(ctx);
    await this.provision(ctx);
  }

  async evaluate(
    ctx: LabProvisionContext,
    command: string
  ): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    this.assertAvailable();
    try {
      const { stdout, stderr } = await this.runner([
        'exec',
        this.containerName(ctx.sessionId),
        '/bin/bash',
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
    if (this.isDockerAvailable()) {
      await this.runner(['rm', '-f', this.containerName(ctx.sessionId)]).catch(() => {});
    }
    fs.rmSync(ctx.workspacePath, { recursive: true, force: true });
  }

  async recover(ctx: LabProvisionContext): Promise<void> {
    await this.cleanup(ctx);
    await this.provision(ctx);
  }
}
