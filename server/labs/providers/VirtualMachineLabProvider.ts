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

export type VirshRunner = (cmd: 'virsh' | 'qemu-img', args: string[]) => Promise<{ stdout: string; stderr: string }>;

const defaultVirshRunner: VirshRunner = async (cmd, args) => {
  return execFileAsync(cmd, args, { timeout: 20000, maxBuffer: 512 * 1024 });
};

export class VirtualMachineLabProvider implements LabRuntimeProvider {
  public readonly name = 'VirtualMachineLabProvider';
  public readonly runtimeProfile = 'vm_linux' as const;
  public readonly isolationMode = 'kvm_vm' as const;

  constructor(
    private readonly runner: VirshRunner = defaultVirshRunner,
    private readonly kvmProbe?: () => boolean
  ) {}

  private isKvmAvailable(): boolean {
    if (this.kvmProbe) return this.kvmProbe();
    try {
      execFileSync('virsh', ['--version'], { stdio: 'ignore', timeout: 2000 });
      return fs.existsSync('/dev/kvm');
    } catch {
      return false;
    }
  }

  private assertAvailable(): void {
    if (!this.isKvmAvailable()) {
      throw new ProviderUnavailableError(
        this.runtimeProfile,
        'KVM/QEMU + libvirtd (/dev/kvm + virsh)',
        'KVM/libvirt virtualization is unavailable on this host. Full-OS Linux/RHEL/systemd/firewall laboratories require a Linux KVM host and will not fall back silently to host bash.'
      );
    }
  }

  private domainName(sessionId: string): string {
    return `archon-lab-${sessionId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  }

  renderLibvirtXml(sessionId: string): string {
    const tplPath = path.resolve('infrastructure/vm-labs/libvirt-lab-template.xml');
    const tpl = fs.existsSync(tplPath)
      ? fs.readFileSync(tplPath, 'utf8')
      : `<domain type='kvm'><name>archon-lab-__SESSION_ID__</name></domain>`;
    return tpl.replace(/__SESSION_ID__/g, sessionId.replace(/[^a-zA-Z0-9_-]/g, ''));
  }

  capability(): ProviderCapability {
    const avail = this.isKvmAvailable();
    return {
      provider: this.name,
      runtimeProfile: this.runtimeProfile,
      available: avail,
      mode: avail ? 'host_daemon_active' : 'host_daemon_unavailable',
      detail: avail
        ? 'KVM/libvirt active; provisions disposable qcow2 CoW VM overlays with isolated serial console and snapshots.'
        : 'KVM/libvirt (/dev/kvm) unavailable in preview container; fail-closed (no host shell fallback). Ready for KVM Linux host.',
    };
  }

  async provision(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    fs.mkdirSync(ctx.workspacePath, { recursive: true });
    writeWorkspaceFiles(ctx.workspacePath, ctx.initialSpec);

    const baseImage = process.env.ARCHON_VM_BASE_IMAGE || '/var/lib/archon/base/almalinux-10.qcow2';
    const overlay = path.join(ctx.workspacePath, `${ctx.sessionId}.qcow2`);
    await this.runner('qemu-img', ['create', '-f', 'qcow2', '-F', 'qcow2', '-b', baseImage, overlay]);

    const xmlPath = path.join(ctx.workspacePath, 'domain.xml');
    fs.writeFileSync(xmlPath, this.renderLibvirtXml(ctx.sessionId), 'utf8');
    await this.runner('virsh', ['define', xmlPath]);
  }

  async prepare(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    await this.runner('virsh', ['snapshot-create-as', this.domainName(ctx.sessionId), 'clean-initial', '--disk-only']).catch(() => {});
  }

  async start(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    await this.runner('virsh', ['start', this.domainName(ctx.sessionId)]);
  }

  async healthCheck(ctx: LabProvisionContext): Promise<LabHealthStatus> {
    if (!this.isKvmAvailable()) {
      return { healthy: false, provider: this.name, detail: 'KVM/libvirt unavailable.' };
    }
    try {
      const { stdout } = await this.runner('virsh', ['domstate', this.domainName(ctx.sessionId)]);
      const running = stdout.trim() === 'running';
      return {
        healthy: running,
        provider: this.name,
        detail: `VM state: ${stdout.trim()}`,
      };
    } catch {
      return { healthy: false, provider: this.name, detail: 'VM domain not defined.' };
    }
  }

  connect(ctx: LabProvisionContext): ChildProcessWithoutNullStreams {
    this.assertAvailable();
    return spawn('virsh', ['console', this.domainName(ctx.sessionId)]);
  }

  async stop(ctx: LabProvisionContext): Promise<void> {
    if (this.isKvmAvailable()) {
      await this.runner('virsh', ['destroy', this.domainName(ctx.sessionId)]).catch(() => {});
    }
  }

  async reset(ctx: LabProvisionContext): Promise<void> {
    this.assertAvailable();
    await this.runner('virsh', ['snapshot-revert', this.domainName(ctx.sessionId), 'clean-initial']);
  }

  async evaluate(
    ctx: LabProvisionContext,
    command: string
  ): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    this.assertAvailable();
    const { stdout, stderr } = await this.runner('virsh', [
      'qemu-agent-command',
      this.domainName(ctx.sessionId),
      JSON.stringify({ execute: 'guest-exec', arguments: { path: '/bin/bash', arg: ['-c', command], 'capture-output': true } }),
    ]);
    return { stdout, stderr, exitCode: 0 };
  }

  async collectArtifacts(ctx: LabProvisionContext) {
    return listWorkspaceArtifacts(ctx.workspacePath);
  }

  async cleanup(ctx: LabProvisionContext): Promise<void> {
    if (this.isKvmAvailable()) {
      const dom = this.domainName(ctx.sessionId);
      await this.runner('virsh', ['destroy', dom]).catch(() => {});
      await this.runner('virsh', ['undefine', dom, '--snapshots-metadata']).catch(() => {});
    }
    fs.rmSync(ctx.workspacePath, { recursive: true, force: true });
  }

  async recover(ctx: LabProvisionContext): Promise<void> {
    await this.cleanup(ctx);
    await this.provision(ctx);
  }
}
