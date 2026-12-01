import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DockerLabProvider } from '../labs/providers/DockerLabProvider';
import { KubernetesLabProvider } from '../labs/providers/KubernetesLabProvider';
import { VirtualMachineLabProvider } from '../labs/providers/VirtualMachineLabProvider';
import { ProviderUnavailableError, type LabProvisionContext } from '../labs/providers/types';
import { resetDbForTests } from '../db/database';
import { seedDatabaseIfEmpty } from '../db/seed';
import { provisionLabSession } from '../labs/LabManager';

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'archon-prov-test-'));
process.env.DATABASE_PATH = path.join(TMP_DIR, 'prov.db');
process.env.LAB_SANDBOX_ROOT = path.join(TMP_DIR, 'labs');

const db = resetDbForTests(process.env.DATABASE_PATH);
seedDatabaseIfEmpty(db);

function sampleCtx(profile: LabProvisionContext['runtimeProfile'], id: string): LabProvisionContext {
  return {
    sessionId: id,
    challengeId: 'test-challenge',
    workspacePath: path.join(TMP_DIR, id),
    runtimeProfile: profile,
    initialSpec: { files: { 'README.md': 'hello' } },
    resources: { cpuLimit: '1.0 vCPU', memoryLimitMb: 512, timeoutMinutes: 30 },
  };
}

test('Docker/Kubernetes/VM providers fail closed (NEVER downgrade to local host bash) when daemon absent', async () => {
  // lab-devops-multistage-docker uses runtime_profile='docker', unavailable in sandboxed CI container
  await assert.rejects(
    () => provisionLabSession('lab-devops-multistage-docker'),
    (err: unknown) => err instanceof ProviderUnavailableError && err.runtimeProfile === 'docker'
  );
  await assert.rejects(
    () => provisionLabSession('lab-k8s-crashloop-netpol'),
    (err: unknown) => err instanceof ProviderUnavailableError && err.runtimeProfile === 'kubernetes_ns'
  );
  await assert.rejects(
    () => provisionLabSession('lab-sysadmin-ssh-nftables'),
    (err: unknown) => err instanceof ProviderUnavailableError && err.runtimeProfile === 'vm_linux'
  );
});

test('DockerLabProvider builds hardened non-root capability-dropped container args and completes 11-step lifecycle', async () => {
  const calls: string[][] = [];
  const provider = new DockerLabProvider(
    async (args) => {
      calls.push(args);
      if (args[0] === 'inspect') return { stdout: 'true\n', stderr: '' };
      return { stdout: 'ok\n', stderr: '' };
    },
    () => true
  );

  const ctx = sampleCtx('docker', 'doc-test-1');
  const args = provider.buildHardenedRunArgs(ctx);
  assert.ok(args.includes('--cap-drop=ALL'));
  assert.ok(args.includes('--security-opt=no-new-privileges:true'));
  assert.ok(args.includes('--network=archon_lab_isolated'));
  assert.ok(args.includes('--user=10001:10001'));

  await provider.provision(ctx);
  await provider.prepare(ctx);
  const hc = await provider.healthCheck(ctx);
  assert.equal(hc.healthy, true);
  const evalOut = await provider.evaluate(ctx, 'id');
  assert.equal(evalOut.exitCode, 0);
  const artifacts = await provider.collectArtifacts(ctx);
  assert.equal(artifacts[0]?.path, 'README.md');
  await provider.stop(ctx);
  await provider.cleanup(ctx);
  assert.ok(calls.some((c) => c[0] === 'run'));
  assert.ok(calls.some((c) => c[0] === 'rm'));
});

test('KubernetesLabProvider enforces restricted PodSecurity namespaces and executes full lifecycle', async () => {
  const calls: string[][] = [];
  const provider = new KubernetesLabProvider(
    async (args) => {
      calls.push(args);
      return { stdout: 'ok', stderr: '' };
    },
    () => true
  );

  const ctx = sampleCtx('kubernetes_ns', 'k8s-test-1');
  await provider.provision(ctx);
  const manifest = fs.readFileSync(path.join(ctx.workspacePath, '.archon-namespace.yaml'), 'utf8');
  assert.match(manifest, /pod-security\.kubernetes\.io\/enforce:\s*restricted/);
  await provider.prepare(ctx);
  await provider.start(ctx);
  const hc = await provider.healthCheck(ctx);
  assert.equal(hc.healthy, true);
  await provider.evaluate(ctx, 'kubectl get pods');
  await provider.cleanup(ctx);
  assert.ok(calls.some((c) => c[0] === 'apply'));
  assert.ok(calls.some((c) => c[0] === 'delete'));
});

test('VirtualMachineLabProvider provisions CoW qcow2 overlay, libvirt domain, snapshot & cleanup', async () => {
  const calls: Array<{ cmd: string; args: string[] }> = [];
  const provider = new VirtualMachineLabProvider(
    async (cmd, args) => {
      calls.push({ cmd, args });
      if (cmd === 'virsh' && args[0] === 'domstate') return { stdout: 'running\n', stderr: '' };
      return { stdout: 'ok', stderr: '' };
    },
    () => true
  );

  const ctx = sampleCtx('vm_linux', 'vm-test-1');
  await provider.provision(ctx);
  await provider.prepare(ctx);
  await provider.start(ctx);
  const hc = await provider.healthCheck(ctx);
  assert.equal(hc.healthy, true);
  await provider.reset(ctx);
  await provider.cleanup(ctx);
  assert.ok(calls.some((c) => c.cmd === 'qemu-img' && c.args[0] === 'create'));
  assert.ok(calls.some((c) => c.cmd === 'virsh' && c.args[0] === 'snapshot-revert'));
  assert.ok(calls.some((c) => c.cmd === 'virsh' && c.args[0] === 'undefine'));
});
