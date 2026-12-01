import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { ProviderCapability } from '../../../shared/types';
import {
  execInIsolatedNamespace,
  isNamespaceSandboxSupported,
  safeResolveInSandbox,
  spawnIsolatedTerminalPty,
} from '../sandboxIsolation';
import {
  ProviderUnavailableError,
  type LabHealthStatus,
  type LabProvisionContext,
  type LabRuntimeProvider,
} from './types';

export function writeWorkspaceFiles(
  workspacePath: string,
  initialSpec: LabProvisionContext['initialSpec']
): void {
  fs.rmSync(workspacePath, { recursive: true, force: true });
  fs.mkdirSync(workspacePath, { recursive: true });

  for (const [relPath, content] of Object.entries(initialSpec.files || {})) {
    const target = safeResolveInSandbox(workspacePath, relPath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, 'utf8');
  }

  if (initialSpec.chmod) {
    for (const [relPath, mode] of Object.entries(initialSpec.chmod)) {
      const target = safeResolveInSandbox(workspacePath, relPath);
      if (fs.existsSync(target)) {
        fs.chmodSync(target, mode);
      }
    }
  }
}

export function listWorkspaceArtifacts(
  workspacePath: string
): Array<{ path: string; size: number; mode: string }> {
  if (!fs.existsSync(workspacePath)) return [];
  const results: Array<{ path: string; size: number; mode: string }> = [];
  const walk = (dir: string, prefix = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.git')) continue;
      const full = path.join(dir, entry.name);
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) {
        // Never follow symlinks escaping sandbox root
        try {
          safeResolveInSandbox(workspacePath, rel);
        } catch {
          continue;
        }
      }
      if (entry.isDirectory()) {
        walk(full, rel);
      } else if (entry.isFile()) {
        const st = fs.statSync(full);
        results.push({
          path: rel,
          size: st.size,
          mode: (st.mode & 0o777).toString(8).padStart(3, '0'),
        });
      }
    }
  };
  walk(workspacePath);
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

export class LocalSandboxLabProvider implements LabRuntimeProvider {
  public readonly name = 'LocalSandboxLabProvider';
  public readonly runtimeProfile = 'sandbox_linux' as const;
  public readonly isolationMode = 'unshare_chroot' as const;

  capability(): ProviderCapability {
    const ok = isNamespaceSandboxSupported();
    return {
      provider: this.name,
      runtimeProfile: this.runtimeProfile,
      available: ok,
      mode: ok ? 'live_namespace_sandbox' : 'host_daemon_unavailable',
      detail: ok
        ? 'Linux user/PID/mount/network namespace + isolated chroot (/workspace only; host DB & secrets invisible).'
        : 'Linux unshare/chroot namespaces unavailable on this host; refusing unrestricted host shell.',
    };
  }

  async provision(ctx: LabProvisionContext): Promise<void> {
    if (!isNamespaceSandboxSupported()) {
      throw new ProviderUnavailableError(
        this.runtimeProfile,
        'linux unshare user/pid/mount namespaces',
        'Namespace sandbox runtime is unavailable; refusing unsafe host shell fallback.'
      );
    }
    fs.mkdirSync(ctx.workspacePath, { recursive: true });
  }

  async prepare(ctx: LabProvisionContext): Promise<void> {
    writeWorkspaceFiles(ctx.workspacePath, ctx.initialSpec);
  }

  async start(_ctx: LabProvisionContext): Promise<void> {
    // Namespace shell processes spawn per attached session/verification on demand
  }

  async healthCheck(ctx: LabProvisionContext): Promise<LabHealthStatus> {
    const exists = fs.existsSync(ctx.workspacePath);
    return {
      healthy: exists && isNamespaceSandboxSupported(),
      provider: this.name,
      detail: exists ? 'Namespace sandbox workspace ready.' : 'Workspace directory missing.',
    };
  }

  connect(ctx: LabProvisionContext, cols = 100, rows = 28): ChildProcessWithoutNullStreams {
    return spawnIsolatedTerminalPty({
      workspacePath: ctx.workspacePath,
      sessionId: ctx.sessionId,
      cols,
      rows,
    }).proc;
  }

  async stop(_ctx: LabProvisionContext): Promise<void> {
    // Ephemeral unshare child processes terminate with PTY closure
  }

  async reset(ctx: LabProvisionContext): Promise<void> {
    writeWorkspaceFiles(ctx.workspacePath, ctx.initialSpec);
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
    fs.rmSync(ctx.workspacePath, { recursive: true, force: true });
    await this.provision(ctx);
    await this.prepare(ctx);
  }
}
