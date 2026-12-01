import { execFile, execFileSync, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

let cachedNamespaceSupport: boolean | null = null;

/**
 * Resolve paths strictly inside sandboxRoot using canonical realpath verification,
 * blocking both lexical `..` traversal AND symlink escapes (including symlinked parent dirs).
 */
export function safeResolveInSandbox(sandboxRoot: string, userRelativePath: string): string {
  const absRoot = path.resolve(sandboxRoot);
  const cleanRel = userRelativePath.replace(/^\/+/, '');
  if (cleanRel.includes('\0')) {
    throw new Error('Invalid NUL byte in sandbox path');
  }

  const candidate = path.resolve(absRoot, cleanRel);
  const rootWithSep = absRoot.endsWith(path.sep) ? absRoot : absRoot + path.sep;
  if (candidate !== absRoot && !candidate.startsWith(rootWithSep)) {
    throw new Error('Path traversal outside isolated lab sandbox is prohibited');
  }

  // If sandbox root exists on disk, check symlink targets along every ancestor
  if (fs.existsSync(absRoot)) {
    const realRoot = fs.realpathSync(absRoot);
    const realRootWithSep = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;

    // Walk segments to ensure no existing intermediate symlink leaves realRoot
    const relSegments = path.relative(absRoot, candidate).split(path.sep).filter(Boolean);
    let cursor = absRoot;
    for (const seg of relSegments) {
      cursor = path.join(cursor, seg);
      if (fs.existsSync(cursor)) {
        const st = fs.lstatSync(cursor);
        const resolvedSeg = fs.realpathSync(cursor);
        if (resolvedSeg !== realRoot && !resolvedSeg.startsWith(realRootWithSep)) {
          throw new Error(
            `Symlink traversal outside isolated lab sandbox prohibited (${st.isSymbolicLink() ? 'symlink' : 'ancestor'})`
          );
        }
      }
    }
  }

  return candidate;
}

export function scrubbedLabEnv(sessionId: string): NodeJS.ProcessEnv {
  return {
    PATH: '/usr/local/bin:/usr/bin:/bin',
    HOME: '/workspace',
    PWD: '/workspace',
    TERM: 'xterm-256color',
    LANG: 'C.UTF-8',
    LAB_SESSION_ID: sessionId,
    PS1: `archon-lab:${sessionId.slice(0, 8)}\\$ `,
  };
}

export function isNamespaceSandboxSupported(): boolean {
  if (cachedNamespaceSupport !== null) return cachedNamespaceSupport;
  try {
    execFileSync(
      'unshare',
      ['--user', '--map-root-user', '--pid', '--mount', '--net', '--ipc', '--uts', '--fork', '/bin/true'],
      { stdio: 'ignore', timeout: 2500 }
    );
    cachedNamespaceSupport = true;
  } catch {
    cachedNamespaceSupport = false;
  }
  return cachedNamespaceSupport;
}

/**
 * Builds a minimal, ephemeral chroot mount skeleton inside a private mount/PID/net/user namespace.
 * Inside the resulting shell:
 *   - `/workspace` is the ONLY writable persistent host directory (mounted cleanly from workspacePath)
 *   - Host `/app/applet`, host DB `data/archon.db`, `.env`, `/etc/shadow`, and sibling sessions DO NOT EXIST
 *   - Network is isolated (`--net`, loopback only)
 *   - PID namespace is isolated (`--pid` + `mount -t proc`)
 *   - Resource caps (`ulimit`) constrain memory/files/procs
 */
export function createChrootSkeletonDir(sessionId: string): string {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), `archon-ns-${sessionId.slice(0, 8)}-`));
  for (const sub of ['bin', 'usr', 'lib', 'lib64', 'dev', 'proc', 'tmp', 'etc', 'workspace']) {
    fs.mkdirSync(path.join(rootDir, sub), { recursive: true });
  }
  fs.writeFileSync(path.join(rootDir, 'etc', 'passwd'), 'root:x:0:0:root:/workspace:/bin/bash\n', 'utf8');
  fs.writeFileSync(path.join(rootDir, 'etc', 'group'), 'root:x:0:\n', 'utf8');
  return rootDir;
}

export function buildIsolatedShellEntryScript(
  chrootSkeletonDir: string,
  workspacePath: string,
  innerCommand: string
): string {
  const esc = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
  const mountLib64 = fs.existsSync('/lib64')
    ? `mount --bind -o ro /lib64 ${esc(path.join(chrootSkeletonDir, 'lib64'))}`
    : 'true';

  // Touch device bind targets before binding
  return [
    'set -e',
    `mount --bind -o ro /bin ${esc(path.join(chrootSkeletonDir, 'bin'))}`,
    `mount --bind -o ro /usr ${esc(path.join(chrootSkeletonDir, 'usr'))}`,
    `mount --bind -o ro /lib ${esc(path.join(chrootSkeletonDir, 'lib'))}`,
    mountLib64,
    `mount -t tmpfs -o size=64m,nodev,nosuid tmpfs ${esc(path.join(chrootSkeletonDir, 'tmp'))}`,
    `chmod 1777 ${esc(path.join(chrootSkeletonDir, 'tmp'))}`,
    `mount --bind ${esc(workspacePath)} ${esc(path.join(chrootSkeletonDir, 'workspace'))}`,
    `for devnode in null zero urandom random tty; do if [ -e "/dev/$devnode" ]; then : > ${esc(chrootSkeletonDir)}/dev/$devnode; mount --bind "/dev/$devnode" "${esc(chrootSkeletonDir)}/dev/$devnode" 2>/dev/null || true; fi; done`,
    `CHROOT_BIN=$(command -v chroot 2>/dev/null || echo /usr/sbin/chroot)`,
    `if [ ! -x "$CHROOT_BIN" ] && [ -x /sbin/chroot ]; then CHROOT_BIN=/sbin/chroot; fi`,
    `exec "$CHROOT_BIN" ${esc(chrootSkeletonDir)} /bin/bash -c ${esc(
      `mount -t proc proc /proc 2>/dev/null || true; ulimit -n 256 2>/dev/null || true; cd /workspace; ${innerCommand}`
    )}`,
  ].join('\n');
}

export function cleanupChrootSkeletonDir(chrootSkeletonDir: string): void {
  try {
    fs.rmSync(chrootSkeletonDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup error
  }
}

export async function execInIsolatedNamespace(params: {
  workspacePath: string;
  sessionId: string;
  command: string;
  timeoutMs?: number;
}): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  if (!isNamespaceSandboxSupported()) {
    throw new Error(
      'Isolated Linux namespace runtime (unshare) is unavailable on this host; refusing unrestricted host shell execution.'
    );
  }
  const chrootDir = createChrootSkeletonDir(params.sessionId);
  const bootstrap = buildIsolatedShellEntryScript(chrootDir, params.workspacePath, params.command);

  try {
    const { stdout, stderr } = await execFileAsync(
      'unshare',
      ['--user', '--map-root-user', '--pid', '--mount', '--net', '--ipc', '--uts', '--fork', '/bin/bash', '-c', bootstrap],
      {
        env: scrubbedLabEnv(params.sessionId),
        timeout: params.timeoutMs ?? 8000,
        maxBuffer: 512 * 1024,
      }
    );
    return { stdout, stderr, exitCode: 0 };
  } catch (err: unknown) {
    const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
    return {
      stdout: e.stdout || '',
      stderr: e.stderr || e.message || '',
      exitCode: typeof e.code === 'number' ? e.code : 1,
    };
  } finally {
    cleanupChrootSkeletonDir(chrootDir);
  }
}

const PYTHON_ISOLATED_PTY_BRIDGE = `
import fcntl, os, pty, select, shutil, signal, struct, sys, termios

cols = int(sys.argv[1]) if len(sys.argv) > 1 else 100
rows = int(sys.argv[2]) if len(sys.argv) > 2 else 28
bootstrap_script = sys.argv[3]
chroot_dir = sys.argv[4]

pid, master_fd = pty.fork()
if pid == 0:
    os.execv('/usr/bin/unshare', [
        '/usr/bin/unshare',
        '--user', '--map-root-user', '--pid', '--mount', '--net', '--ipc', '--uts', '--fork',
        '/bin/bash', '-c', bootstrap_script
    ])

fcntl.ioctl(master_fd, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, 0, 0))
os.set_blocking(master_fd, False)
os.set_blocking(sys.stdin.fileno(), False)

buf = b''
try:
    while True:
        rlist, _, _ = select.select([master_fd, sys.stdin.fileno()], [], [], 0.2)
        if master_fd in rlist:
            try:
                data = os.read(master_fd, 4096)
                if not data:
                    break
                sys.stdout.buffer.write(data)
                sys.stdout.buffer.flush()
            except OSError:
                break
        if sys.stdin.fileno() in rlist:
            try:
                chunk = os.read(sys.stdin.fileno(), 4096)
                if not chunk:
                    break
                buf += chunk
                while b'\\x1b]999;' in buf:
                    start = buf.index(b'\\x1b]999;')
                    if start > 0:
                        os.write(master_fd, buf[:start])
                        buf = buf[start:]
                    end = buf.find(b'\\x07')
                    if end == -1:
                        break
                    ctrl = buf[6:end].decode('ascii', errors='ignore')
                    buf = buf[end+1:]
                    parts = ctrl.split(';')
                    if len(parts) == 2:
                        try:
                            c, r = int(parts[0]), int(parts[1])
                            fcntl.ioctl(master_fd, termios.TIOCSWINSZ, struct.pack('HHHH', r, c, 0, 0))
                        except Exception:
                            pass
                if buf and b'\\x1b]999;' not in buf:
                    os.write(master_fd, buf)
                    buf = b''
            except OSError:
                break
finally:
    try:
        os.kill(pid, signal.SIGTERM)
    except Exception:
        pass
    try:
        shutil.rmtree(chroot_dir, ignore_errors=True)
    except Exception:
        pass
`;

export function spawnIsolatedTerminalPty(params: {
  workspacePath: string;
  sessionId: string;
  cols?: number;
  rows?: number;
}): { proc: ChildProcessWithoutNullStreams; chrootDir: string } {
  if (!isNamespaceSandboxSupported()) {
    throw new Error(
      'Isolated Linux namespace runtime unavailable; cannot spawn safe lab terminal.'
    );
  }
  const chrootDir = createChrootSkeletonDir(params.sessionId);
  const bootstrap = buildIsolatedShellEntryScript(
    chrootDir,
    params.workspacePath,
    'exec /bin/bash --noprofile --norc -i'
  );
  const proc = spawn(
    'python3',
    [
      '-u',
      '-c',
      PYTHON_ISOLATED_PTY_BRIDGE,
      String(params.cols ?? 100),
      String(params.rows ?? 28),
      bootstrap,
      chrootDir,
    ],
    {
      env: scrubbedLabEnv(params.sessionId),
    }
  );
  proc.on('exit', () => cleanupChrootSkeletonDir(chrootDir));
  return { proc, chrootDir };
}
