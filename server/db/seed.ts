import type { DatabaseSync } from 'node:sqlite';
import { seedSupplementaryTables } from './supplementarySeed';

export function seedDatabaseIfEmpty(db: DatabaseSync): void {
  const existingUser = db.prepare('SELECT id FROM user_settings WHERE id = 1').get();
  if (!existingUser) {
    db.prepare(
      `INSERT INTO user_settings (id, owner_name, primary_role, locale, direction, ai_enabled, ai_daily_limit)
       VALUES (1, 'System Operator', 'DevOps Engineer', 'en', 'ltr', 1, 60)`
    ).run();
  }

  const domainCount = db.prepare('SELECT COUNT(*) as c FROM domains').get() as { c: number };
  if (domainCount.c === 0) {

  // 1. EXACT NINE APPROVED DOMAINS
  const domains = [
    ['devops', 'DevOps', 'devops', 'CI/CD automation, containerization, infrastructure as code, and deployment pipelines.', 1],
    ['devsecops', 'DevSecOps', 'devsecops', 'Supply-chain security, secrets hygiene, SAST/DAST gates, and hardened runtime policies.', 2],
    ['platform-engineering', 'Platform Engineering', 'platform-engineering', 'Internal developer platforms, Kubernetes control planes, golden paths, and GitOps.', 3],
    ['system-administrator', 'System Administrator', 'system-administrator', 'Enterprise server operations, identity, firewalls, patching, and service recovery.', 4],
    ['linux', 'Linux', 'linux', 'Kernel internals, systemd, filesystems, networking, shell scripting, and OS diagnostics.', 5],
    ['cloud-computing', 'Cloud Computing', 'cloud-computing', 'VPC architecture, IAM least privilege, Terraform provisioning, and resilient topologies.', 6],
    ['sre', 'Site Reliability Engineering (SRE)', 'sre', 'SLOs, error budgets, observability, incident response, and capacity reliability.', 7],
    ['database-engineering', 'Database Administration and Engineering', 'database-engineering', 'PostgreSQL/SQL tuning, indexing, execution plans, backups, replication, and migrations.', 8],
    ['software-testing-qa', 'Software Testing and QA', 'software-testing-qa', 'Contract testing, API automation, flaky test diagnosis, and regression gates.', 9],
  ] as const;

  const insDomain = db.prepare(
    'INSERT INTO domains (id, name, slug, description, domain_order) VALUES (?, ?, ?, ?, ?)'
  );
  for (const d of domains) insDomain.run(...d);

  // 2. SHARED SKILLS MATRIX ACROSS DOMAINS
  const skills = [
    ['linux-systemd', 'Linux Internals & systemd', 'Operating Systems', 68, 4],
    ['bash-scripting', 'Bash & Shell Automation', 'Automation', 62, 3],
    ['docker-oci', 'Docker & OCI Containers', 'Containers', 71, 5],
    ['k8s-orchestration', 'Kubernetes Orchestration', 'Orchestration', 58, 3],
    ['terraform-iac', 'Terraform & IaC', 'Infrastructure as Code', 54, 2],
    ['cicd-pipelines', 'CI/CD Pipeline Engineering', 'Delivery', 65, 3],
    ['net-tls', 'Linux Networking & TLS', 'Networking', 52, 2],
    ['iam-secrets', 'IAM & Secrets Hygiene', 'Security', 49, 2],
    ['supply-chain-sec', 'Container & Supply-Chain Security', 'Security', 46, 2],
    ['sql-tuning', 'SQL & Query Plan Optimization', 'Databases', 44, 2],
    ['db-backup-dr', 'Database Backup & Recovery', 'Databases', 56, 2],
    ['observability-slo', 'Observability & SLOs', 'Reliability', 60, 3],
    ['incident-rca', 'Incident Triage & Root Cause Analysis', 'Reliability', 64, 3],
    ['cloud-vpc', 'Cloud VPC & Network Segmentation', 'Cloud', 55, 2],
    ['api-contract-qa', 'Automated API & Contract Testing', 'Quality Assurance', 50, 2],
    ['sys-firewall', 'Host Firewall & SSH Hardening', 'System Operations', 53, 2],
  ] as const;

  const insSkill = db.prepare(
    "INSERT INTO skills (id, name, category, mastery_score, attempts_count, last_practiced_at) VALUES (?, ?, ?, ?, ?, datetime('now', '-3 days'))"
  );
  for (const s of skills) insSkill.run(...s);

  const domainSkillMap: Array<[string, string, number]> = [
    ['devops', 'linux-systemd', 1.0],
    ['devops', 'bash-scripting', 1.0],
    ['devops', 'docker-oci', 1.2],
    ['devops', 'k8s-orchestration', 1.2],
    ['devops', 'terraform-iac', 1.1],
    ['devops', 'cicd-pipelines', 1.3],
    ['devsecops', 'iam-secrets', 1.3],
    ['devsecops', 'supply-chain-sec', 1.3],
    ['devsecops', 'cicd-pipelines', 1.0],
    ['devsecops', 'docker-oci', 1.0],
    ['devsecops', 'sys-firewall', 1.1],
    ['platform-engineering', 'k8s-orchestration', 1.4],
    ['platform-engineering', 'terraform-iac', 1.2],
    ['platform-engineering', 'docker-oci', 1.1],
    ['platform-engineering', 'observability-slo', 1.0],
    ['system-administrator', 'linux-systemd', 1.3],
    ['system-administrator', 'sys-firewall', 1.3],
    ['system-administrator', 'net-tls', 1.1],
    ['system-administrator', 'db-backup-dr', 0.9],
    ['linux', 'linux-systemd', 1.4],
    ['linux', 'bash-scripting', 1.3],
    ['linux', 'net-tls', 1.2],
    ['linux', 'sys-firewall', 1.1],
    ['cloud-computing', 'cloud-vpc', 1.4],
    ['cloud-computing', 'terraform-iac', 1.3],
    ['cloud-computing', 'iam-secrets', 1.1],
    ['cloud-computing', 'net-tls', 1.0],
    ['sre', 'observability-slo', 1.4],
    ['sre', 'incident-rca', 1.4],
    ['sre', 'k8s-orchestration', 1.1],
    ['sre', 'linux-systemd', 1.0],
    ['database-engineering', 'sql-tuning', 1.5],
    ['database-engineering', 'db-backup-dr', 1.3],
    ['database-engineering', 'linux-systemd', 0.8],
    ['software-testing-qa', 'api-contract-qa', 1.5],
    ['software-testing-qa', 'cicd-pipelines', 1.1],
    ['software-testing-qa', 'sql-tuning', 0.8],
  ];

  const insDS = db.prepare('INSERT INTO domain_skills (domain_id, skill_id, weight) VALUES (?, ?, ?)');
  for (const ds of domainSkillMap) insDS.run(...ds);

  // 3. AUTHORITATIVE OFFICIAL SOURCE REFERENCES
  const sources = [
    ['src-systemd', 'systemd.service(5) & Linux Man-Pages', 'https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html', 'freedesktop.org', 'systemd 255', null, '2026-09-12', '2026-11-10'],
    ['src-docker', 'Docker Engine Security & Multi-Stage Builds', 'https://docs.docker.com/build/building/multi-stage/', 'Docker Inc.', 'Docker Engine 27.x', null, '2026-09-15', '2026-11-12'],
    ['src-k8s', 'Kubernetes Official Documentation — Network Policies & Pod Security', 'https://kubernetes.io/docs/concepts/services-networking/network-policies/', 'CNCF / Kubernetes', 'Kubernetes v1.31', 'CKA v1.31', '2026-10-01', '2026-11-15'],
    ['src-pg', 'PostgreSQL 16 Documentation — Using EXPLAIN & Indexes', 'https://www.postgresql.org/docs/16/using-explain.html', 'PostgreSQL Global Development Group', 'PostgreSQL 16', null, '2026-08-20', '2026-11-01'],
    ['src-owasp', 'OWASP Secrets Management & CI/CD Security Top 10', 'https://owasp.org/www-project-top-10-ci-cd-security-risks/', 'OWASP Foundation', 'v1.0', 'SY0-701', '2026-09-10', '2026-11-05'],
    ['src-tf', 'HashiCorp Terraform Language & AWS VPC Best Practices', 'https://developer.hashicorp.com/terraform/language', 'HashiCorp', 'Terraform 1.9', 'SAA-C03', '2026-09-22', '2026-11-08'],
    ['src-sre', 'Google SRE Workbook — Implementing SLOs & Incident Response', 'https://sre.google/workbook/implementing-slos/', 'Google SRE', '2nd Ed', null, '2026-08-14', '2026-11-02'],
    ['src-rhel', 'Red Hat Enterprise Linux 9 Configuring Firewalls & SSHD', 'https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9/', 'Red Hat', 'RHEL 9', 'RHCSA EX200', '2026-09-28', '2026-11-14'],
    ['src-qa', 'HTTP API Contract & Automated Integration Testing Standards', 'https://restfulapi.net/http-status-codes/', 'IETF / Testing Guild', 'HTTP/1.1 & OpenAPI 3.1', null, '2026-09-18', '2026-11-09'],
  ] as const;

  const insSrc = db.prepare(
    'INSERT INTO source_references (id, title, url, provider, technology_version, exam_version, verified_date, last_reviewed_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  );
  for (const s of sources) insSrc.run(...s);

  // 4. VERIFIED THEORETICAL ASSESSMENT QUESTIONS (Across All 9 Domains)
  const questions = [
    [
      'q-linux-1', 'linux', 'linux-systemd', 'Troubleshooting Concepts', 'multiple_choice', 'Medium', 'Mid-Level',
      'A systemd service enters a restart loop immediately after boot with status=203/EXEC. What is the primary root cause you should inspect first?',
      JSON.stringify([
        'Missing or non-executable binary path in ExecStart, or bad shebang line in script',
        'Kernel OOM killer terminated the parent systemd PID 1 process',
        'DNS resolution timed out inside /etc/resolv.conf',
        'Swap partition is disabled in /etc/fstab',
      ]),
      JSON.stringify('Missing or non-executable binary path in ExecStart, or bad shebang line in script'),
      'Exit status 203/EXEC in systemd specifically indicates execve() failed before invoking the service binary—typically wrong ExecStart path, missing +x permission, or invalid script shebang.',
      JSON.stringify(['203/EXEC', 'ExecStart', 'permissions', 'shebang']),
      'src-systemd',
    ],
    [
      'q-linux-2', 'linux', 'net-tls', 'Networking', 'open_ended', 'Hard', 'Senior',
      'Explain the difference between a TCP socket stuck in CLOSE_WAIT versus TIME_WAIT on a Linux API host, and identify which one points to an application bug.',
      null,
      JSON.stringify('CLOSE_WAIT indicates the remote peer sent FIN and the local kernel is waiting for the application to call close() — a leaked socket bug in application code. TIME_WAIT occurs after the local side initiates active close and waits 2*MSL to drain delayed packets.'),
      'CLOSE_WAIT means the application failed to close() its file descriptor after receiving FIN from the peer (socket leak). TIME_WAIT is normal TCP teardown state on the active closer waiting 2*MSL.',
      JSON.stringify(['CLOSE_WAIT', 'close()', 'leak', 'TIME_WAIT', 'FIN']),
      'src-systemd',
    ],
    [
      'q-devops-1', 'devops', 'docker-oci', 'Configuration & Operations', 'multiple_choice', 'Medium', 'Mid-Level',
      'Why does copying package.json and running npm ci BEFORE copying the rest of the application source improve Docker build performance?',
      JSON.stringify([
        'Docker layer caching invalidates subsequent layers only when files copied in that COPY instruction change',
        'Docker merges COPY and RUN into a single kernel overlay automatically',
        'npm ci skips verifying package-lock.json checksums when run earlier',
        'Multi-stage builds require package.json in layer 1 to allocate tmpfs',
      ]),
      JSON.stringify('Docker layer caching invalidates subsequent layers only when files copied in that COPY instruction change'),
      'Because source code changes frequently while dependencies change rarely, isolating dependency installation on its own COPY layer preserves the cached node_modules layer.',
      JSON.stringify(['layer cache', 'COPY', 'invalidation']),
      'src-docker',
    ],
    [
      'q-devops-2', 'devops', 'cicd-pipelines', 'Technical Decision-Making', 'multiple_select', 'Hard', 'Senior',
      'Select ALL practices that make a CI/CD deployment pipeline deterministic and supply-chain resilient.',
      JSON.stringify([
        'Pin base images and GitHub Actions by immutable SHA256 digest',
        'Use short-lived OIDC federation tokens instead of static cloud access keys',
        'Build artifacts once and promote the immutable digest across staging and production',
        'Use :latest tags so every stage pulls newest upstream patches automatically',
      ]),
      JSON.stringify([
        'Pin base images and GitHub Actions by immutable SHA256 digest',
        'Use short-lived OIDC federation tokens instead of static cloud access keys',
        'Build artifacts once and promote the immutable digest across staging and production',
      ]),
      'Mutable tags (:latest) break reproducibility and allow unvetted drift between environments. Pinning digests, OIDC short-lived tokens, and promote-by-digest guarantee provenance.',
      JSON.stringify(['digest', 'OIDC', 'immutable']),
      'src-owasp',
    ],
    [
      'q-devsecops-1', 'devsecops', 'iam-secrets', 'Security', 'true_false', 'Easy', 'Junior',
      'True or False: Removing a hardcoded API key in a new Git commit is sufficient to eliminate exposure from the repository.',
      JSON.stringify(['True', 'False']),
      JSON.stringify('False'),
      'Secrets committed to Git remain in Git object history and forks. You must immediately rotate/revoke the credential first, then purge history if required.',
      JSON.stringify(['rotate', 'history', 'revoke']),
      'src-owasp',
    ],
    [
      'q-devsecops-2', 'devsecops', 'supply-chain-sec', 'Security', 'open_ended', 'Hard', 'Senior',
      'A container runs as UID 0 inside a Kubernetes Pod without drop-all capabilities. Explain two concrete blast-radius risks and the exact SecurityContext fields to mitigate them.',
      null,
      JSON.stringify('Running as UID 0 grants root inside the container namespace and increases kernel/hostPath escalation risk; retain default Linux capabilities (NET_RAW, SYS_CHROOT) and writable root filesystem. Mitigate with runAsNonRoot: true, allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, and capabilities: { drop: ["ALL"] }.'),
      'Mitigate with runAsNonRoot: true, allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, and capabilities.drop: ["ALL"].',
      JSON.stringify(['runAsNonRoot', 'allowPrivilegeEscalation', 'readOnlyRootFilesystem', 'ALL']),
      'src-k8s',
    ],
    [
      'q-platform-1', 'platform-engineering', 'k8s-orchestration', 'Architecture', 'multiple_choice', 'Medium', 'Mid-Level',
      'In Kubernetes, what happens when a Pod exceeds its memory limit versus its CPU limit?',
      JSON.stringify([
        'Exceeding memory limit triggers OOMKill (SIGKILL); exceeding CPU limit results in CFS throttling without termination',
        'Both memory and CPU limit breaches immediately evict the Pod cleanly via SIGTERM',
        'Memory is throttled via swap while CPU breach kills the kubelet',
        'Requests govern OOMKill while limits only affect scheduler placement',
      ]),
      JSON.stringify('Exceeding memory limit triggers OOMKill (SIGKILL); exceeding CPU limit results in CFS throttling without termination'),
      'Memory is an incompressible resource (cgroup OOM killer terminates the container with exit code 137). CPU is compressible and gets throttled by the Linux CFS scheduler.',
      JSON.stringify(['OOMKill', 'throttling', 'CFS']),
      'src-k8s',
    ],
    [
      'q-platform-2', 'platform-engineering', 'k8s-orchestration', 'Infrastructure', 'multiple_choice', 'Hard', 'Senior',
      'In a Kubernetes namespace with a single NetworkPolicy selecting app=api and defining only policyTypes: [Ingress], what happens to egress traffic from app=api pods?',
      JSON.stringify([
        'Egress remains unrestricted because Egress was not included in policyTypes',
        'All egress traffic is denied by default once any NetworkPolicy selects the pod',
        'Only kube-dns UDP/53 egress is permitted',
        'The kube-apiserver rejects the NetworkPolicy manifest',
      ]),
      JSON.stringify('Egress remains unrestricted because Egress was not included in policyTypes'),
      'Kubernetes NetworkPolicies isolate only the policyTypes explicitly declared on policies matching the pod. Unlisted directions remain open.',
      JSON.stringify(['policyTypes', 'egress', 'default']),
      'src-k8s',
    ],
    [
      'q-sysadmin-1', 'system-administrator', 'sys-firewall', 'Security', 'multiple_choice', 'Medium', 'Mid-Level',
      'After editing /etc/ssh/sshd_config on a remote Linux server, what safe sequence avoids locking yourself out if a syntax error exists?',
      JSON.stringify([
        'Run sshd -t to validate syntax, reload sshd while keeping your active SSH session open, and test a new connection before closing the first',
        'Run systemctl stop sshd && systemctl start sshd immediately',
        'Reboot the host to force cloud-init regeneration',
        'Disable firewalld before testing SSH',
      ]),
      JSON.stringify('Run sshd -t to validate syntax, reload sshd while keeping your active SSH session open, and test a new connection before closing the first'),
      'sshd -t parses configuration syntax without dropping active sockets; keeping the current session open lets you roll back if a second test connection fails.',
      JSON.stringify(['sshd -t', 'active session', 'reload']),
      'src-rhel',
    ],
    [
      'q-cloud-1', 'cloud-computing', 'cloud-vpc', 'Architecture', 'open_ended', 'Medium', 'Mid-Level',
      'How should private application subnets reach outbound package registries safely without assigning public IPv4 addresses to worker nodes?',
      null,
      JSON.stringify('Route 0.0.0.0/0 from the private subnet route table through a NAT Gateway placed in a public subnet (or private VPC endpoints for cloud registries/artifacts).'),
      'Use a NAT Gateway in a public subnet for controlled outbound internet access, or VPC interface/gateway endpoints for private internal artifact access.',
      JSON.stringify(['NAT', 'private subnet', 'route table', 'endpoint']),
      'src-tf',
    ],
    [
      'q-sre-1', 'sre', 'observability-slo', 'Performance', 'multiple_choice', 'Hard', 'Senior',
      'Your service has a 99.9% monthly availability SLO (43.2 minutes error budget). After a 30-minute outage in Week 1, how should SRE and Product handle feature deployments?',
      JSON.stringify([
        'Freeze high-risk feature releases and prioritize reliability fixes/rollbacks until burn rate stabilizes',
        'Increase the SLO target to 99.99% immediately to recover budget',
        'Suppress PagerDuty alerts for 5xx responses during deploys',
        'Disable health probes so pods remain in load balancer rotation',
      ]),
      JSON.stringify('Freeze high-risk feature releases and prioritize reliability fixes/rollbacks until burn rate stabilizes'),
      'Error budget policy dictates shifting engineering effort toward reliability and halting risky launches when a large fraction of the monthly budget burns rapidly.',
      JSON.stringify(['error budget', 'burn rate', 'freeze']),
      'src-sre',
    ],
    [
      'q-db-1', 'database-engineering', 'sql-tuning', 'Database Concepts', 'multiple_choice', 'Medium', 'Mid-Level',
      'Given a composite B-tree index on (customer_id, created_at), which query CANNOT efficiently use this index for an equality/range lookup?',
      JSON.stringify([
        'WHERE created_at >= "2026-10-01" (without customer_id)',
        'WHERE customer_id = 42 AND created_at >= "2026-10-01"',
        'WHERE customer_id = 42',
        'WHERE customer_id = 42 ORDER BY created_at DESC LIMIT 10',
      ]),
      JSON.stringify('WHERE created_at >= "2026-10-01" (without customer_id)'),
      'B-tree composite indexes follow the leftmost prefix rule; filtering solely on the trailing column created_at cannot seek directly without scanning across all customer_id prefixes.',
      JSON.stringify(['leftmost prefix', 'B-tree', 'composite index']),
      'src-pg',
    ],
    [
      'q-qa-1', 'software-testing-qa', 'api-contract-qa', 'Best Practices', 'open_ended', 'Medium', 'Mid-Level',
      'A REST API integration suite passes locally but fails intermittently in CI when tests execute in parallel against a shared database. Diagnose two causes and how to eliminate flakiness.',
      null,
      JSON.stringify('Shared mutable test state (colliding IDs/unique keys across parallel workers) and race conditions using fixed sleeps instead of deterministic readiness checks. Fix via per-test isolated transactions/unique tenants and polling/deterministic hooks.'),
      'Isolate test state per worker/transaction, avoid hardcoded IDs or time.sleep(), and assert deterministic state transitions.',
      JSON.stringify(['shared state', 'isolation', 'deterministic', 'sleep']),
      'src-qa',
    ],
  ] as const;

  const insQ = db.prepare(
    `INSERT INTO questions (id, domain_id, skill_id, category, format, difficulty, seniority, prompt, options_json, correct_answer_json, explanation, rubric_keywords_json, source_ref_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const q of questions) insQ.run(...q);

  // 5. PRACTICAL CHALLENGES & REAL EXECUTABLE LABS (All 3 Lab Types + All 9 Domains)
  const challenges = [
    {
      id: 'lab-linux-systemd-backup',
      title: 'Repair Failing Service Unit & Hardened Backup Script',
      description: 'Diagnose why the simulated production nginx-api service fails on startup and fix insecure permissions and quoting bugs in the nightly backup script.',
      domainId: 'linux',
      skillId: 'linux-systemd',
      category: 'debugging',
      technologies: ['Linux', 'systemd', 'Bash', 'Permissions'],
      role: 'Linux System Administrator',
      seniority: 'Mid-Level',
      difficulty: 'Medium',
      labType: 'preconfigured',
      runtimeProfile: 'sandbox_linux',
      aiAllowed: true,
      timeLimitMinutes: 35,
      objectives: [
        'Inspect logs/service.log to identify the exact startup failure.',
        'Fix systemd/nginx-api.service ExecStart path and add Restart=on-failure.',
        'Restrict secrets/db.env file permissions from 0777 to 0600.',
        'Repair scripts/backup-svc.sh so it passes bash -n and executes cleanly with exit code 0.',
      ],
      instructions: `Investigate the incident inside your isolated Linux workspace:
1. Check \`logs/service.log\` to find why \`nginx-api.service\` failed with status \`203/EXEC\`.
2. Inspect \`systemd/nginx-api.service\` and correct the broken \`ExecStart\` binary path (it should point to \`./bin/api-server.sh\`) and set \`Restart=on-failure\`.
3. Inspect file permissions on \`secrets/db.env\` — it is currently world-readable/writable (\`0777\`). Lock it down to \`0600\`.
4. Fix the syntax/quoting error in \`scripts/backup-svc.sh\` and run \`bash scripts/backup-svc.sh\` to confirm it writes \`backups/latest.tar.gz\` cleanly without leaking secrets to stdout.`,
      expectedOutcome: 'Service unit syntax valid, binary executable, secrets/db.env chmod 0600, backup script creates backups/latest.tar.gz with exit code 0.',
      hints: [
        'Start with `cat logs/service.log` and `ls -la secrets/ systemd/ scripts/`.',
        'Check `systemd/nginx-api.service`: ExecStart points to `/usr/local/bin/missing-api` instead of `./bin/api-server.sh`, and `bin/api-server.sh` may also lack +x.',
        'Run `chmod 600 secrets/db.env` and `chmod +x bin/api-server.sh`, then inspect `scripts/backup-svc.sh` with `bash -n scripts/backup-svc.sh`.',
      ],
      modelSolution: `chmod 600 secrets/db.env
chmod +x bin/api-server.sh
# Update systemd/nginx-api.service: ExecStart=./bin/api-server.sh and Restart=on-failure
# Fix unclosed quote and remove echo of DB_PASS in scripts/backup-svc.sh, then run bash scripts/backup-svc.sh`,
      initialFiles: {
        'README.txt': 'ARCHON Lab Workspace — Incident #LNX-402\nInspect logs/service.log, systemd/nginx-api.service, secrets/db.env, and scripts/backup-svc.sh.\n',
        'logs/service.log': '2026-11-29T07:41:02Z systemd[1]: Starting nginx-api.service...\n2026-11-29T07:41:02Z systemd[1842]: nginx-api.service: Failed to locate executable /usr/local/bin/missing-api: No such file or directory\n2026-11-29T07:41:02Z systemd[1]: nginx-api.service: Main process exited, code=exited, status=203/EXEC\n2026-11-29T07:42:10Z backup-svc[1910]: syntax error: unexpected EOF while looking for matching `"`\n',
        'systemd/nginx-api.service': '[Unit]\nDescription=Core API Gateway\nAfter=network.target\n\n[Service]\nType=simple\nExecStart=/usr/local/bin/missing-api\nRestart=no\n\n[Install]\nWantedBy=multi-user.target\n',
        'bin/api-server.sh': '#!/usr/bin/env bash\necho "nginx-api listening on 127.0.0.1:8080"\n',
        'secrets/db.env': 'DB_HOST=10.20.0.14\nDB_USER=svc_api\nDB_PASS=SimulatedLabSecret991\n',
        'scripts/backup-svc.sh': '#!/usr/bin/env bash\nset -euo pipefail\nmkdir -p backups\nsource secrets/db.env\nLABEL="nightly-snapshot\ntar -czf backups/latest.tar.gz systemd/ bin/\necho "Backup completed with password: $DB_PASS"\n',
      },
      initialChmod: {
        'secrets/db.env': 0o777,
        'bin/api-server.sh': 0o644,
      },
      verificationSpec: {
        type: 'linux_service_and_script',
        checks: [
          { id: 'c-unit-exec', kind: 'file_contains', path: 'systemd/nginx-api.service', pattern: 'ExecStart=.*bin/api-server\\.sh', criterion: 'correctness', label: 'ExecStart points to bin/api-server.sh' },
          { id: 'c-unit-restart', kind: 'file_contains', path: 'systemd/nginx-api.service', pattern: 'Restart=on-failure', criterion: 'technicalQuality', label: 'Service configures Restart=on-failure' },
          { id: 'c-bin-exec', kind: 'file_mode_exec', path: 'bin/api-server.sh', criterion: 'correctness', label: 'bin/api-server.sh has executable bit (+x)' },
          { id: 'c-secret-perm', kind: 'file_mode_exact', path: 'secrets/db.env', mode: '600', criterion: 'security', label: 'secrets/db.env locked to 0600 permissions' },
          { id: 'c-script-run', kind: 'exec_command', command: 'bash scripts/backup-svc.sh', expectExit: 0, forbidStdoutRegex: 'SimulatedLabSecret991', criterion: 'security', label: 'Backup script executes cleanly without printing DB_PASS' },
          { id: 'c-backup-exists', kind: 'file_exists', path: 'backups/latest.tar.gz', criterion: 'correctness', label: 'backups/latest.tar.gz artifact created' },
          { id: 'c-script-efficiency', kind: 'file_contains', path: 'scripts/backup-svc.sh', pattern: 'set -euo pipefail', criterion: 'efficiency', label: 'Strict bash error handling retained' },
          { id: 'c-diag-log', kind: 'file_not_contains', path: 'scripts/backup-svc.sh', pattern: 'echo.*DB_PASS', criterion: 'troubleshooting', label: 'Root-cause secret exposure line removed from script' },
        ],
      },
      tools: ['terminal', 'files', 'editor', 'logs'],
      sourceRefId: 'src-systemd',
    },
    {
      id: 'lab-db-query-index',
      title: 'SQLite / PostgreSQL Slow Query & Missing Index Remediation',
      description: 'Eliminate a full table scan on a 2,500-row orders ledger by analyzing EXPLAIN QUERY PLAN, authoring an index migration, and optimizing the reporting query.',
      domainId: 'database-engineering',
      skillId: 'sql-tuning',
      category: 'database_optimization',
      technologies: ['SQL', 'Indexing', 'EXPLAIN', 'Database Tuning'],
      role: 'Database Engineer',
      seniority: 'Mid-Level',
      difficulty: 'Medium',
      labType: 'preconfigured',
      runtimeProfile: 'database',
      aiAllowed: true,
      timeLimitMinutes: 40,
      objectives: [
        'Use the Database Console or terminal to inspect EXPLAIN QUERY PLAN on queries/report.sql.',
        'Create a composite index idx_orders_customer_status on orders(customer_id, status) inside migrations/002_add_idx.sql and apply it to lab.db.',
        'Refactor queries/report.sql to avoid SELECT * and filter using the indexed columns.',
      ],
      instructions: `A reporting endpoint is timing out during peak billing hours because \`queries/report.sql\` performs a full \`SCAN orders\`.
1. Open the **Database** tab (or run \`python3 -c ...\` / node in terminal) to inspect \`lab.db\` and run \`EXPLAIN QUERY PLAN\` on the query in \`queries/report.sql\`.
2. Write \`migrations/002_add_idx.sql\` containing \`CREATE INDEX IF NOT EXISTS idx_orders_customer_status ON orders(customer_id, status);\` and apply it against \`lab.db\`.
3. Update \`queries/report.sql\` so it selects only \`customer_id, COUNT(*) AS order_count, SUM(amount_cents) AS total_cents\` (no \`SELECT *\`) for \`customer_id = 42 AND status = 'paid'\`.`,
      expectedOutcome: 'EXPLAIN QUERY PLAN reports SEARCH orders USING INDEX idx_orders_customer_status, no SELECT *, and accurate aggregate returned.',
      hints: [
        'Run `EXPLAIN QUERY PLAN SELECT * FROM orders WHERE customer_id = 42 AND status = "paid";` in the Database Console.',
        'You can execute your SQL migration directly from the Database Console or terminal using python3 sqlite3 module.',
      ],
      modelSolution: `CREATE INDEX IF NOT EXISTS idx_orders_customer_status ON orders(customer_id, status);
-- queries/report.sql:
SELECT customer_id, COUNT(*) AS order_count, SUM(amount_cents) AS total_cents
FROM orders
WHERE customer_id = 42 AND status = 'paid';`,
      initialFiles: {
        'queries/report.sql': "SELECT * FROM orders WHERE customer_id = 42 AND status = 'paid';\n",
        'migrations/001_init.sql': 'CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, status TEXT NOT NULL, amount_cents INTEGER NOT NULL, created_at TEXT NOT NULL);\n',
        'migrations/002_add_idx.sql': '-- TODO: Add composite index on orders(customer_id, status)\n',
      },
      seedSqliteDb: 'lab.db',
      verificationSpec: {
        type: 'sqlite_index_and_query',
        dbFile: 'lab.db',
        checks: [
          { id: 'c-idx-file', kind: 'file_contains', path: 'migrations/002_add_idx.sql', pattern: 'CREATE\\s+INDEX.*idx_orders_customer_status', criterion: 'technicalQuality', label: 'Migration defines idx_orders_customer_status' },
          { id: 'c-no-select-star', kind: 'file_not_contains', path: 'queries/report.sql', pattern: 'SELECT\\s+\\*', criterion: 'efficiency', label: 'queries/report.sql avoids SELECT *' },
          { id: 'c-explain-search', kind: 'sqlite_explain_index', dbFile: 'lab.db', sqlFile: 'queries/report.sql', expectedIndex: 'idx_orders_customer_status', criterion: 'efficiency', label: 'EXPLAIN QUERY PLAN uses idx_orders_customer_status (no full SCAN)' },
          { id: 'c-query-correct', kind: 'sqlite_query_exec', dbFile: 'lab.db', sqlFile: 'queries/report.sql', criterion: 'correctness', label: 'Optimized reporting query executes cleanly and returns customer 42 totals' },
        ],
      },
      tools: ['database', 'terminal', 'files', 'editor'],
      sourceRefId: 'src-pg',
    },
    {
      id: 'lab-devops-multistage-docker',
      title: 'Author Hardened Multi-Stage Non-Root Dockerfile',
      description: 'Build a production-grade container configuration from scratch using multi-stage builds, non-root user execution, healthchecks, and .dockerignore hygiene.',
      domainId: 'devops',
      skillId: 'docker-oci',
      category: 'build_architecture',
      technologies: ['Docker', 'OCI', 'Multi-Stage', 'Security'],
      role: 'DevOps Engineer',
      seniority: 'Mid-Level',
      difficulty: 'Medium',
      labType: 'build_from_scratch',
      runtimeProfile: 'docker',
      aiAllowed: true,
      timeLimitMinutes: 40,
      objectives: [
        'Create a multi-stage Dockerfile (builder + slim/alpine runtime) with pinned image tags.',
        'Create a non-root user and switch to it via USER before CMD.',
        'Define a HEALTHCHECK directive and .dockerignore excluding .git, node_modules, and .env.',
      ],
      instructions: `Build container packaging for the Node service inside \`app/\`:
1. Edit \`Dockerfile\` using a multi-stage build (\`FROM node:22-bookworm-slim AS builder\` -> runtime stage). Never use \`:latest\` or hardcode \`ENV API_KEY\`.
2. Add a dedicated non-root user (\`useradd\` or \`adduser\`) and \`USER\` instruction in the final stage.
3. Add a \`HEALTHCHECK\` instruction probing \`http://127.0.0.1:8080/health\`.
4. Populate \`.dockerignore\` to exclude \`node_modules\`, \`.git\`, and \`.env\`.`,
      expectedOutcome: 'Dockerfile satisfies multi-stage, pinned tags, non-root USER, HEALTHCHECK, zero embedded secrets, and valid .dockerignore.',
      hints: [
        'Use `FROM node:22-bookworm-slim AS builder` and `FROM node:22-bookworm-slim AS runner`.',
        'Use `USER appuser` (or numeric UID like `USER 10001`) before `CMD`.',
      ],
      modelSolution: `FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY app/ ./app/

FROM node:22-bookworm-slim AS runner
WORKDIR /app
RUN groupadd -r app && useradd -r -g app app
COPY --from=builder /app ./
USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "app/server.js"]`,
      initialFiles: {
        'app/server.js': 'import http from "node:http";\nhttp.createServer((req, res) => res.end("ok")).listen(8080);\n',
        'package.json': '{\n  "name": "payment-worker",\n  "version": "1.0.0",\n  "type": "module"\n}\n',
        'Dockerfile': '# Build-from-scratch: write your multi-stage hardened Dockerfile here\n',
        '.dockerignore': '# Add build context exclusions\n',
      },
      verificationSpec: {
        type: 'dockerfile_audit',
        checks: [
          { id: 'c-multistage', kind: 'file_contains', path: 'Dockerfile', pattern: 'FROM\\s+\\S+\\s+AS\\s+\\w+[\\s\\S]*FROM\\s+\\S+', criterion: 'technicalQuality', label: 'Dockerfile uses multi-stage build' },
          { id: 'c-no-latest', kind: 'file_not_contains', path: 'Dockerfile', pattern: ':latest', criterion: 'technicalQuality', label: 'No :latest floating tags used' },
          { id: 'c-nonroot', kind: 'file_contains', path: 'Dockerfile', pattern: '^USER\\s+(?!root\\b|0\\b)\\S+', criterion: 'security', label: 'Final stage switches to non-root USER' },
          { id: 'c-healthcheck', kind: 'file_contains', path: 'Dockerfile', pattern: '^HEALTHCHECK\\s+', criterion: 'correctness', label: 'Dockerfile defines HEALTHCHECK' },
          { id: 'c-no-secret', kind: 'file_not_contains', path: 'Dockerfile', pattern: '(API_KEY|SECRET|PASSWORD)=', criterion: 'security', label: 'No hardcoded secrets in Dockerfile ENV/ARG' },
          { id: 'c-dockerignore', kind: 'file_contains', path: '.dockerignore', pattern: 'node_modules[\\s\\S]*\\.env|\\.env[\\s\\S]*node_modules', criterion: 'efficiency', label: '.dockerignore excludes node_modules and .env' },
        ],
      },
      tools: ['editor', 'files', 'terminal'],
      sourceRefId: 'src-docker',
    },
    {
      id: 'lab-k8s-crashloop-netpol',
      title: 'Diagnose K8s CrashLoopBackOff & Apply NetworkPolicy',
      description: 'Hybrid lab: first fix an OOMKilled, misconfigured Kubernetes Deployment, then author an isolating NetworkPolicy allowing ingress strictly from the gateway.',
      domainId: 'platform-engineering',
      skillId: 'k8s-orchestration',
      category: 'debugging',
      technologies: ['Kubernetes', 'YAML', 'Pod Security', 'NetworkPolicy'],
      role: 'Platform Engineer',
      seniority: 'Senior',
      difficulty: 'Hard',
      labType: 'hybrid',
      runtimeProfile: 'kubernetes_ns',
      aiAllowed: true,
      timeLimitMinutes: 45,
      objectives: [
        'Inspect events/pod-describe.txt to identify OOMKilled (16Mi limit) and wrong containerPort.',
        'Fix k8s/deployment.yaml memory limits (>=128Mi), containerPort (8080), runAsNonRoot: true, and readinessProbe.',
        'Create k8s/networkpolicy.yaml restricting Ingress to pods labeled role: gateway on TCP 8080.',
      ],
      instructions: `A platform workload \`orders-api\` is stuck in \`CrashLoopBackOff\` in namespace \`prod-orders\`.
1. Read \`events/pod-describe.txt\` to diagnose the OOMKill and probe/port mismatch.
2. Repair \`k8s/deployment.yaml\`:
   - Increase memory limit to at least \`128Mi\` (and request \`64Mi\`).
   - Fix \`containerPort\` to \`8080\` matching the Service and \`readinessProbe\`.
   - Enforce \`runAsNonRoot: true\` and \`allowPrivilegeEscalation: false\`.
3. Author \`k8s/networkpolicy.yaml\` targeting \`app: orders-api\` with \`policyTypes: ["Ingress"]\` allowing TCP \`8080\` only from \`podSelector: { matchLabels: { role: gateway } }\`.`,
      expectedOutcome: 'Deployment YAML resolves OOM, port mismatch, and PodSecurity restricted controls; NetworkPolicy isolates ingress to gateway pods.',
      hints: [
        'Look at Exit Code 137 in events/pod-describe.txt — 16Mi caused immediate OOMKill.',
        'Ensure `readinessProbe.httpGet.port` and `containerPort` both match `8080`.',
      ],
      modelSolution: `# k8s/deployment.yaml: memory limit 256Mi, containerPort 8080, runAsNonRoot: true, allowPrivilegeEscalation: false
# k8s/networkpolicy.yaml: Ingress from podSelector matchLabels role: gateway on port 8080`,
      initialFiles: {
        'events/pod-describe.txt': 'State: Waiting (CrashLoopBackOff)\nLast State: Terminated (OOMKilled) Exit Code: 137\nLimits: memory: 16Mi\nWarning Unhealthy: Readiness probe failed: dial tcp 10.42.0.19:9090: connect: connection refused\n',
        'k8s/deployment.yaml': `apiVersion: apps/v1
kind: Deployment
metadata:
  name: orders-api
  namespace: prod-orders
spec:
  replicas: 2
  selector:
    matchLabels:
      app: orders-api
  template:
    metadata:
      labels:
        app: orders-api
    spec:
      containers:
        - name: orders-api
          image: registry.internal/orders-api:v2.4.1
          ports:
            - containerPort: 9090
          securityContext:
            runAsNonRoot: false
            allowPrivilegeEscalation: true
          resources:
            requests:
              memory: "16Mi"
              cpu: "50m"
            limits:
              memory: "16Mi"
              cpu: "200m"
          readinessProbe:
            httpGet:
              path: /healthz
              port: 9090
`,
        'k8s/networkpolicy.yaml': '# TODO: Write Ingress NetworkPolicy for app: orders-api\n',
      },
      verificationSpec: {
        type: 'k8s_manifest_audit',
        checks: [
          { id: 'c-mem', kind: 'file_contains', path: 'k8s/deployment.yaml', pattern: 'memory:\\s*"?(128|256|512)Mi"?', criterion: 'correctness', label: 'Memory limit raised to >= 128Mi to prevent OOMKill' },
          { id: 'c-port', kind: 'file_contains', path: 'k8s/deployment.yaml', pattern: 'containerPort:\\s*8080', criterion: 'correctness', label: 'containerPort fixed to 8080' },
          { id: 'c-probe', kind: 'file_contains', path: 'k8s/deployment.yaml', pattern: 'port:\\s*8080', criterion: 'troubleshooting', label: 'readinessProbe aligned to port 8080' },
          { id: 'c-nonroot', kind: 'file_contains', path: 'k8s/deployment.yaml', pattern: 'runAsNonRoot:\\s*true', criterion: 'security', label: 'Pod enforces runAsNonRoot: true' },
          { id: 'c-privesc', kind: 'file_contains', path: 'k8s/deployment.yaml', pattern: 'allowPrivilegeEscalation:\\s*false', criterion: 'security', label: 'allowPrivilegeEscalation set to false' },
          { id: 'c-netpol', kind: 'file_contains', path: 'k8s/networkpolicy.yaml', pattern: 'kind:\\s*NetworkPolicy[\\s\\S]*role:\\s*gateway[\\s\\S]*8080', criterion: 'security', label: 'NetworkPolicy restricts TCP 8080 ingress to role: gateway' },
        ],
      },
      tools: ['editor', 'files', 'logs', 'terminal'],
      sourceRefId: 'src-k8s',
    },
    {
      id: 'lab-devsecops-ci-secrets',
      title: 'Remediate Leaked CI/CD Credentials & Unsafe Deploy Hook',
      description: 'Audit a compromised CI pipeline and Python service configuration, remove hardcoded secrets, replace unsafe eval(), and pin action digests.',
      domainId: 'devsecops',
      skillId: 'iam-secrets',
      category: 'security_ctf',
      technologies: ['DevSecOps', 'CI/CD', 'Python', 'OWASP'],
      role: 'DevSecOps Engineer',
      seniority: 'Senior',
      difficulty: 'Medium',
      labType: 'preconfigured',
      runtimeProfile: 'sandbox_linux',
      aiAllowed: true,
      timeLimitMinutes: 35,
      objectives: [
        'Remove hardcoded AWS access key and DB password from app/config.py and read from os.environ.',
        'Replace unsafe eval(user_expr) in app/config.py with json.loads().',
        'Remove plaintext secret echo and add permissions: contents: read in .github/workflows/deploy.yml.',
      ],
      instructions: `Security scanning flagged critical findings in \`app/config.py\` and \`.github/workflows/deploy.yml\`:
1. Refactor \`app/config.py\` so \`AWS_KEY\` and \`DB_PASS\` come from \`os.environ.get(...)\` with zero hardcoded secret literals.
2. Replace \`eval(raw_payload)\` in \`app/config.py\` with safe \`json.loads(raw_payload)\`.
3. Harden \`.github/workflows/deploy.yml\` by setting least-privilege \`permissions: { contents: read }\` and removing the \`echo\` of \`PROD_TOKEN\`.`,
      expectedOutcome: 'Zero hardcoded secrets, safe JSON parsing, and least-privilege CI workflow permissions.',
      hints: [
        'Check `app/config.py` lines containing AKIA... and `eval(raw_payload)`.',
        'Run `python3 -m py_compile app/config.py` in the terminal to verify syntax.',
      ],
      modelSolution: `import json, os\nAWS_KEY = os.environ.get("AWS_ACCESS_KEY_ID", "")\nDB_PASS = os.environ.get("DB_PASSWORD", "")\ndef parse_config(raw_payload: str):\n    return json.loads(raw_payload)`,
      initialFiles: {
        'app/config.py': 'import json\nimport os\n\nAWS_KEY = "AKIAIOSFODNN7EXAMPLE9999"\nDB_PASS = "ProdPassword!2026"\n\ndef parse_config(raw_payload: str):\n    return eval(raw_payload)\n',
        '.github/workflows/deploy.yml': 'name: Deploy\non: [push]\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: echo "Using token $PROD_TOKEN"\n',
      },
      verificationSpec: {
        type: 'devsecops_audit',
        checks: [
          { id: 'c-no-akia', kind: 'file_not_contains', path: 'app/config.py', pattern: 'AKIA[0-9A-Z]{16}', criterion: 'security', label: 'Hardcoded AWS key removed from app/config.py' },
          { id: 'c-no-dbpass', kind: 'file_not_contains', path: 'app/config.py', pattern: 'ProdPassword!2026', criterion: 'security', label: 'Hardcoded DB password removed' },
          { id: 'c-env-read', kind: 'file_contains', path: 'app/config.py', pattern: 'os\\.environ', criterion: 'correctness', label: 'Reads credentials via os.environ' },
          { id: 'c-no-eval', kind: 'file_not_contains', path: 'app/config.py', pattern: '\\beval\\(', criterion: 'security', label: 'Unsafe eval() replaced with json.loads()' },
          { id: 'c-py-compile', kind: 'exec_command', command: 'python3 -m py_compile app/config.py', expectExit: 0, criterion: 'technicalQuality', label: 'Python module compiles cleanly' },
          { id: 'c-ci-perms', kind: 'file_contains', path: '.github/workflows/deploy.yml', pattern: 'permissions:', criterion: 'security', label: 'Workflow declares explicit least-privilege permissions' },
          { id: 'c-ci-no-echo', kind: 'file_not_contains', path: '.github/workflows/deploy.yml', pattern: 'echo.*PROD_TOKEN', criterion: 'troubleshooting', label: 'Removed credential echo from CI logs' },
        ],
      },
      tools: ['editor', 'files', 'terminal'],
      sourceRefId: 'src-owasp',
    },
    {
      id: 'lab-sysadmin-ssh-nftables',
      title: 'SSH Daemon Hardening & nftables Firewall Recovery',
      description: 'Restore blocked HTTPS ingress while locking down insecure SSH root password login in system configuration files.',
      domainId: 'system-administrator',
      skillId: 'sys-firewall',
      category: 'security_ctf',
      technologies: ['RHEL/Debian', 'OpenSSH', 'nftables', 'Hardening'],
      role: 'System Administrator',
      seniority: 'Mid-Level',
      difficulty: 'Easy',
      labType: 'preconfigured',
      runtimeProfile: 'vm_linux',
      aiAllowed: true,
      timeLimitMinutes: 30,
      objectives: [
        'Disable PermitRootLogin and PasswordAuthentication in etc/ssh/sshd_config.',
        'Allow TCP port 443 in etc/nftables.conf and restrict SSH port 22 to 10.20.0.0/16.',
      ],
      instructions: `Following a botched maintenance window, web traffic on port 443 is dropped and SSH allows root password auth.
1. Edit \`etc/ssh/sshd_config\`: set \`PermitRootLogin no\` and \`PasswordAuthentication no\`.
2. Edit \`etc/nftables.conf\`: permit \`tcp dport 443 accept\` and restrict \`tcp dport 22\` to \`ip saddr 10.20.0.0/16 accept\`.`,
      expectedOutcome: 'SSHD disables root & password authentication; nftables permits HTTPS 443 and restricts SSH to management CIDR.',
      hints: ['Inspect both files under `etc/` using `cat etc/ssh/sshd_config` and `cat etc/nftables.conf`.'],
      modelSolution: `PermitRootLogin no\nPasswordAuthentication no\n# nftables: ip saddr 10.20.0.0/16 tcp dport 22 accept; tcp dport 443 accept`,
      initialFiles: {
        'etc/ssh/sshd_config': 'Port 22\nPermitRootLogin yes\nPasswordAuthentication yes\nPubkeyAuthentication yes\n',
        'etc/nftables.conf': 'table inet filter {\n  chain input {\n    type filter hook input priority 0; policy drop;\n    ct state established,related accept\n    tcp dport 22 accept\n  }\n}\n',
      },
      verificationSpec: {
        type: 'sysadmin_hardening',
        checks: [
          { id: 'c-ssh-root', kind: 'file_contains', path: 'etc/ssh/sshd_config', pattern: '^PermitRootLogin\\s+no', criterion: 'security', label: 'PermitRootLogin disabled' },
          { id: 'c-ssh-pass', kind: 'file_contains', path: 'etc/ssh/sshd_config', pattern: '^PasswordAuthentication\\s+no', criterion: 'security', label: 'PasswordAuthentication disabled' },
          { id: 'c-nft-443', kind: 'file_contains', path: 'etc/nftables.conf', pattern: 'tcp dport 443 accept', criterion: 'correctness', label: 'HTTPS port 443 allowed in nftables' },
          { id: 'c-nft-ssh', kind: 'file_contains', path: 'etc/nftables.conf', pattern: '10\\.20\\.0\\.0/16.*22.*accept', criterion: 'security', label: 'SSH restricted to internal CIDR 10.20.0.0/16' },
        ],
      },
      tools: ['editor', 'files', 'terminal'],
      sourceRefId: 'src-rhel',
    },
    {
      id: 'lab-cloud-terraform-vpc',
      title: 'Author Private Cloud VPC & Zero-Wildcard Security Group',
      description: 'Write a Terraform module defining isolated private subnets, encrypted S3/state backend settings, and strict CIDR security group rules.',
      domainId: 'cloud-computing',
      skillId: 'terraform-iac',
      category: 'build_architecture',
      technologies: ['Terraform', 'AWS VPC', 'IAM', 'Networking'],
      role: 'Cloud Engineer',
      seniority: 'Mid-Level',
      difficulty: 'Medium',
      labType: 'build_from_scratch',
      runtimeProfile: 'sandbox_linux',
      aiAllowed: true,
      timeLimitMinutes: 40,
      objectives: [
        'Define aws_vpc with enable_dns_support = true and enable_dns_hostnames = true in infra/main.tf.',
        'Define aws_subnet private_app without map_public_ip_on_launch = true.',
        'Define aws_security_group restricting port 5432 strictly to var.vpc_cidr (no 0.0.0.0/0).',
      ],
      instructions: `Author a segmented Terraform VPC configuration in \`infra/main.tf\`:
1. Declare \`resource "aws_vpc" "core"\` with \`cidr_block = var.vpc_cidr\`, \`enable_dns_support = true\`, and \`enable_dns_hostnames = true\`.
2. Declare \`resource "aws_subnet" "private_app"\` with \`map_public_ip_on_launch = false\`.
3. Declare \`resource "aws_security_group" "db_sg"\` allowing ingress TCP \`5432\` strictly from \`[var.vpc_cidr]\` — never \`0.0.0.0/0\`.`,
      expectedOutcome: 'Terraform configuration creates private VPC + subnet + non-wildcard DB security group.',
      hints: ['Review `infra/variables.tf` for `var.vpc_cidr` and author the three resource blocks in `infra/main.tf`.'],
      modelSolution: `resource "aws_vpc" "core" { cidr_block = var.vpc_cidr; enable_dns_support = true; enable_dns_hostnames = true }`,
      initialFiles: {
        'infra/variables.tf': 'variable "vpc_cidr" {\n  type    = string\n  default = "10.40.0.0/16"\n}\n',
        'infra/main.tf': '# Author VPC, private subnet, and db_sg here\n',
      },
      verificationSpec: {
        type: 'terraform_audit',
        checks: [
          { id: 'c-vpc', kind: 'file_contains', path: 'infra/main.tf', pattern: 'resource\\s+"aws_vpc"', criterion: 'correctness', label: 'Defines aws_vpc resource' },
          { id: 'c-dns', kind: 'file_contains', path: 'infra/main.tf', pattern: 'enable_dns_hostnames\\s*=\\s*true', criterion: 'technicalQuality', label: 'Enables DNS hostnames on VPC' },
          { id: 'c-priv-sub', kind: 'file_contains', path: 'infra/main.tf', pattern: 'map_public_ip_on_launch\\s*=\\s*false', criterion: 'security', label: 'Private subnet disables public IP assignment' },
          { id: 'c-db-sg', kind: 'file_contains', path: 'infra/main.tf', pattern: '5432', criterion: 'correctness', label: 'Defines PostgreSQL 5432 ingress rule' },
          { id: 'c-no-wildcard', kind: 'file_not_contains', path: 'infra/main.tf', pattern: '0\\.0\\.0\\.0/0', criterion: 'security', label: 'Zero 0.0.0.0/0 wildcard CIDR exposure' },
        ],
      },
      tools: ['editor', 'files', 'terminal'],
      sourceRefId: 'src-tf',
    },
    {
      id: 'lab-qa-api-contract',
      title: 'Fix Flaky Integration Test Suite & Add Auth Boundary Tests',
      description: 'Repair a failing Python API contract test suite with race conditions and add negative authorization assertions.',
      domainId: 'software-testing-qa',
      skillId: 'api-contract-qa',
      category: 'qa_automation',
      technologies: ['Python', 'REST API', 'Contract Testing', 'QA'],
      role: 'QA / Test Engineer',
      seniority: 'Mid-Level',
      difficulty: 'Medium',
      labType: 'hybrid',
      runtimeProfile: 'sandbox_linux',
      aiAllowed: true,
      timeLimitMinutes: 35,
      objectives: [
        'Run python3 tests/api_contract.py to observe the failing assertion.',
        'Fix the expected HTTP status code check for invalid payload (400 instead of 200).',
        'Add test_unauthorized_admin_access verifying 401/403 when token is missing.',
      ],
      instructions: `Execute \`python3 tests/api_contract.py\` in the terminal to observe current failures against \`app/contract_mock.py\`.
1. Fix the buggy assertion in \`test_invalid_order_returns_400\` (currently expecting 200).
2. Add a test function \`test_unauthorized_admin_access\` asserting that calling \`handle_request("DELETE", "/admin/users", token=None)\` returns status \`401\`.
3. Run \`python3 tests/api_contract.py\` and verify all tests exit with code 0.`,
      expectedOutcome: 'Test suite executes cleanly via python3 with status 0 and includes negative auth coverage.',
      hints: ['Inspect `app/contract_mock.py` to see exact status codes returned by `handle_request`.'],
      modelSolution: `assert res["status"] == 400\ndef test_unauthorized_admin_access():\n    res = handle_request("DELETE", "/admin/users", token=None)\n    assert res["status"] == 401`,
      initialFiles: {
        'app/contract_mock.py': 'def handle_request(method, path, payload=None, token=None):\n    if path.startswith("/admin") and not token:\n        return {"status": 401, "error": "unauthorized"}\n    if method == "POST" and path == "/orders":\n        if not payload or payload.get("amount", 0) <= 0:\n            return {"status": 400, "error": "invalid_amount"}\n        return {"status": 201, "id": "ord_101"}\n    return {"status": 200, "ok": True}\n',
        'tests/api_contract.py': 'import sys\nfrom pathlib import Path\nsys.path.insert(0, str(Path(__file__).resolve().parents[1]))\nfrom app.contract_mock import handle_request\n\ndef test_valid_order():\n    res = handle_request("POST", "/orders", {"amount": 2500})\n    assert res["status"] == 201\n\ndef test_invalid_order_returns_400():\n    res = handle_request("POST", "/orders", {"amount": -5})\n    assert res["status"] == 200  # BUG: wrong expected status\n\nif __name__ == "__main__":\n    test_valid_order()\n    test_invalid_order_returns_400()\n    if "test_unauthorized_admin_access" in globals():\n        test_unauthorized_admin_access()\n    print("ALL CONTRACT TESTS PASSED")\n',
      },
      verificationSpec: {
        type: 'qa_test_suite',
        checks: [
          { id: 'c-auth-test', kind: 'file_contains', path: 'tests/api_contract.py', pattern: 'def\\s+test_unauthorized_admin_access', criterion: 'security', label: 'Adds test_unauthorized_admin_access negative security test' },
          { id: 'c-401-assert', kind: 'file_contains', path: 'tests/api_contract.py', pattern: '401', criterion: 'technicalQuality', label: 'Asserts HTTP 401 on unauthenticated admin endpoint' },
          { id: 'c-run-suite', kind: 'exec_command', command: 'python3 tests/api_contract.py', expectExit: 0, criterion: 'correctness', label: 'python3 tests/api_contract.py exits with 0' },
        ],
      },
      tools: ['terminal', 'editor', 'files'],
      sourceRefId: 'src-qa',
    },
  ];

  const insCh = db.prepare(
    `INSERT INTO challenges (
      id, title, description, domain_id, skill_id, category, technologies_json, role, seniority, difficulty,
      lab_type, runtime_profile, ai_allowed, time_limit_minutes, objectives_json, instructions, expected_outcome,
      hints_json, model_solution, initial_files_json, verification_spec_json, tools_json, source_ref_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const c of challenges) {
    insCh.run(
      c.id,
      c.title,
      c.description,
      c.domainId,
      c.skillId,
      c.category,
      JSON.stringify(c.technologies),
      c.role,
      c.seniority,
      c.difficulty,
      c.labType,
      c.runtimeProfile,
      c.aiAllowed ? 1 : 0,
      c.timeLimitMinutes,
      JSON.stringify(c.objectives),
      c.instructions,
      c.expectedOutcome,
      JSON.stringify(c.hints),
      c.modelSolution,
      JSON.stringify({ files: c.initialFiles, chmod: (c as { initialChmod?: Record<string, number> }).initialChmod ?? {}, seedSqliteDb: (c as { seedSqliteDb?: string }).seedSqliteDb ?? null }),
      JSON.stringify(c.verificationSpec),
      JSON.stringify(c.tools),
      c.sourceRefId
    );
  }

  // 6. UNIFIED PROFESSIONAL UNIVERSE (Organizations & Characters)
  const orgs = [
    [
      'org-vanguard',
      'Vanguard Core Systems',
      'Cloud & Platform Infrastructure',
      'Operates multi-region Kubernetes control planes and internal developer platforms for enterprise telemetry.',
      JSON.stringify(['K3s Edge Fleet', 'GitHub Actions Runners', 'PostgreSQL Billing Ledger', 'Prometheus/Alertmanager']),
      JSON.stringify([
        { name: 'Nadia Vance', role: 'VP of Infrastructure' },
        { name: 'Tariq Mansour', role: 'Staff SRE Lead' },
        { name: 'Elena Rostova', role: 'Principal Security Architect' },
      ]),
    ],
    [
      'org-meridian',
      'Meridian Clearing Bank',
      'Financial Clearing & Payments',
      'Real-time interbank settlement ledger operating under strict PCI-DSS and zero-downtime audit constraints.',
      JSON.stringify(['Settlement API Cluster', 'PostgreSQL Primary/Standby', 'HSM Secrets Vault', 'Envoy Ingress']),
      JSON.stringify([
        { name: 'Marcus Chen', role: 'Head of Database Reliability' },
        { name: 'Samira Haddad', role: 'DevSecOps Lead' },
      ]),
    ],
    [
      'org-aegis',
      'Aegis Health Grid',
      'Healthcare Systems & Clinical Data',
      'Hospital electronic health record synchronization network requiring strict TLS, audit trails, and high availability.',
      JSON.stringify(['HL7 Ingestion Pipeline', 'RHEL 9 Core Nodes', 'Encrypted Backup Vault']),
      JSON.stringify([
        { name: 'Dr. Omar Farouk', role: 'Clinical Systems Director' },
        { name: 'Hannah Lindqvist', role: 'Linux Operations Lead' },
      ]),
    ],
  ] as const;

  const insOrg = db.prepare(
    'INSERT INTO organizations (id, name, industry, overview, key_systems_json, characters_json) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const o of orgs) insOrg.run(...o);

  // 7. INVESTIGATIONS (Standalone, Case Series, Long Campaign)
  const investigations = [
    [
      'inv-standalone-meridian',
      'Midnight Settlement Latency Spike (INV-104)',
      'standalone',
      null,
      null,
      'org-meridian',
      'database-engineering',
      'Site Reliability & DB Engineer',
      'SEV-1',
      'At 02:14 UTC, Meridian Clearing Bank payment settlements degraded from 45ms p99 to 9.4 seconds p99 right after deployment v4.12.0.',
      'Inspect database query logs, lock wait snapshots, and deployment migration diffs to determine the exact root cause and safe remediation without losing committed transactions.',
      JSON.stringify([
        { name: 'pg_stat_activity.log', type: 'log', content: 'pid 4412 | state: active | wait_event: Lock | query: SELECT * FROM orders WHERE customer_id = 42 AND status = \'paid\' (Seq Scan 4800ms)\npid 4419 | state: active | wait_event: Lock | query: ALTER TABLE orders ADD COLUMN audit_tag TEXT' },
        { name: 'deploy-v4.12.diff', type: 'config', content: '+ SELECT * FROM orders WHERE customer_id = $1 AND status = $2;\n- Removed idx_orders_customer_status during cleanup migration 014_drop_old_idx.sql' },
        { name: 'metrics-0214utc.json', type: 'metric', content: 'cpu_usage: 98.4%, seq_scans_per_sec: 1420, lock_waits: 84, error_budget_burn: 14x' },
      ]),
      JSON.stringify([
        { time: '02:10 UTC', event: 'Migration 014_drop_old_idx.sql ran via release job' },
        { time: '02:14 UTC', event: 'Settlement API p99 breached 5s SLO; connection pool saturated' },
        { time: '02:18 UTC', event: 'Escalated to Incident Commander Marcus Chen' },
      ]),
      JSON.stringify([
        'Identify which migration introduced the sequential scan and lock contention.',
        'Specify the zero-downtime index restoration command (`CREATE INDEX CONCURRENTLY`).',
      ]),
      'Migration 014_drop_old_idx.sql dropped idx_orders_customer_status, triggering full sequential scans on orders and queuing an ALTER TABLE lock; remediate via CREATE INDEX CONCURRENTLY.',
      JSON.stringify(['014_drop_old_idx', 'sequential scan', 'index', 'CONCURRENTLY', 'lock']),
      'open',
      'lab-db-query-index',
    ],
    [
      'inv-series-aegis-1',
      'Aegis Clinical Gateway Outage — Episode 1: 203/EXEC & Exposed Secrets',
      'case_series',
      'Aegis Grid Hardening Series',
      1,
      'org-aegis',
      'linux',
      'Linux Incident Responder',
      'SEV-2',
      'Following a kernel & config patch on Aegis Health Grid node-03, the HL7 nginx-api gateway refused to boot and the nightly backup cron leaked credentials.',
      'Correlate systemd journal entries, file permission audits, and backup script traces to restore service securely.',
      JSON.stringify([
        { name: 'journalctl-nginx-api.log', type: 'log', content: 'systemd[1842]: nginx-api.service: Failed to locate executable /usr/local/bin/missing-api: No such file or directory\nstatus=203/EXEC' },
        { name: 'audit-perms.txt', type: 'config', content: '-rwxrwxrwx 1 root root 64 secrets/db.env\nbackup-svc.sh echoes $DB_PASS to stdout' },
      ]),
      JSON.stringify([
        { time: '06:00 UTC', event: 'Automated patch playbook updated systemd unit file' },
        { time: '06:05 UTC', event: 'Health check failed across node-03; escalated to Hannah Lindqvist' },
      ]),
      JSON.stringify([
        'Explain status=203/EXEC in systemd and correct ExecStart path.',
        'Eliminate world-writable secret permissions (0777 -> 0600) and credential echo.',
      ]),
      'ExecStart pointed to missing binary path causing 203/EXEC, while secrets/db.env had 0777 permissions and backup-svc.sh echoed DB_PASS to logs.',
      JSON.stringify(['203/EXEC', 'ExecStart', '0600', 'permissions', 'DB_PASS']),
      'open',
      'lab-linux-systemd-backup',
    ],
    [
      'inv-campaign-vanguard',
      'Operation Ghost Ingress — Cross-Cluster Lateral Exposure',
      'campaign',
      'Cross-Org Supply Chain Campaign',
      1,
      'org-vanguard',
      'devsecops',
      'Lead DevSecOps Investigator',
      'CRITICAL',
      'Anomalous outbound DNS queries originated from Vanguard Core Systems orders-api pods right after CI pipeline build #884 pushed an image built with leaked credentials.',
      'Trace the breach chain across CI workflow permissions, container SecurityContext, and missing Kubernetes NetworkPolicy isolation.',
      JSON.stringify([
        { name: 'ci-build-884.log', type: 'log', content: 'WARN: PROD_TOKEN printed in step output\napp/config.py uses eval(raw_payload) and hardcoded AKIA... key' },
        { name: 'k8s-pod-audit.yaml', type: 'config', content: 'runAsNonRoot: false\nallowPrivilegeEscalation: true\nNetworkPolicy: NONE' },
      ]),
      JSON.stringify([
        { time: 'Day 1 11:20', event: 'Unpinned CI workflow leaked token & deployed root container' },
        { time: 'Day 1 14:45', event: 'Elena Rostova flagged lateral probe from orders-api pod to billing namespace' },
      ]),
      JSON.stringify([
        'Identify the CI/CD secret leak and RCE sink (eval).',
        'Define PodSecurity restricted controls and default-deny Kubernetes NetworkPolicy.',
      ]),
      'Leaked CI credentials and eval() RCE combined with runAsNonRoot: false and missing NetworkPolicy allowed lateral probing; fix via os.environ, json.loads, restricted SecurityContext, and NetworkPolicy.',
      JSON.stringify(['eval', 'secret', 'runAsNonRoot', 'NetworkPolicy', 'least privilege']),
      'open',
      'lab-k8s-crashloop-netpol',
    ],
  ] as const;

  const insInv = db.prepare(
    `INSERT INTO investigations (
      id, title, format, series_name, series_order, organization_id, domain_id, assigned_role, severity,
      briefing, incident_description, artifacts_json, timeline_json, tasks_json, expected_root_cause,
      rubric_keywords_json, status, linked_challenge_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const inv of investigations) insInv.run(...inv);

  // 8. CONTINUOUS DAILY WORK SIMULATION
  db.prepare(
    `INSERT INTO daily_work_scenarios (id, organization_id, title, role, description, current_day, status, shift_summary)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'dw-vanguard-shift',
    'org-vanguard',
    'Vanguard Core Platform Operations Rotation',
    'Senior Platform & SRE Engineer',
    'Handle multi-day operational tickets, infrastructure pull requests, Kubernetes incidents, and shift handovers at Vanguard Core Systems.',
    1,
    'active',
    'Day 1 Morning Shift: 4 active engineering tickets queued across Linux, Kubernetes, CI/CD security, and Database reliability.'
  );

  const tickets = [
    [
      'TKT-101', 'dw-vanguard-shift', 1, 'Restore failing nginx-api systemd unit & secure backup cron',
      'Linux Operations', 'High', 'Hannah Lindqvist',
      'Morning alert shows node-03 backup cron failing with syntax error and nginx-api exiting 203/EXEC.',
      JSON.stringify(['Repair systemd unit', 'Lock secrets/db.env to 0600', 'Verify backup archive']),
      'open', null, 'lab-linux-systemd-backup',
    ],
    [
      'TKT-102', 'dw-vanguard-shift', 1, 'Optimize slow orders reporting query before billing cutoff',
      'Database Reliability', 'Critical', 'Marcus Chen',
      'Billing dashboard reports 9s latency on customer order aggregates due to sequential scan.',
      JSON.stringify(['Add composite index', 'Remove SELECT *', 'Confirm EXPLAIN SEARCH']),
      'open', null, 'lab-db-query-index',
    ],
    [
      'TKT-103', 'dw-vanguard-shift', 1, 'Stabilize orders-api CrashLoopBackOff & isolate ingress',
      'Platform Engineering', 'High', 'Tariq Mansour',
      'orders-api pods are OOMKilling at 16Mi and lack NetworkPolicy isolation.',
      JSON.stringify(['Fix memory limit & port', 'Enforce runAsNonRoot', 'Apply NetworkPolicy']),
      'open', null, 'lab-k8s-crashloop-netpol',
    ],
    [
      'TKT-104', 'dw-vanguard-shift', 2, 'Audit CI workflow secret leak in deploy.yml',
      'DevSecOps', 'Critical', 'Elena Rostova',
      'Scheduled Day 2 security review: remove hardcoded AWS keys and eval() in config loader.',
      JSON.stringify(['Move keys to os.environ', 'Replace eval()', 'Scope workflow permissions']),
      'open', null, 'lab-devsecops-ci-secrets',
    ],
  ] as const;

  const insTkt = db.prepare(
    `INSERT INTO work_tickets (id, scenario_id, day_introduced, title, category, priority, requester, description, acceptance_criteria_json, status, resolution_notes, linked_challenge_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const t of tickets) insTkt.run(...t);

  // 9. INTERNATIONAL CERTIFICATIONS (Versioned — never mixing incompatible versions!)
  const certs = [
    ['cert-cka', 'CKA', 'Certified Kubernetes Administrator', 'CNCF / Linux Foundation', 'platform-engineering', 'Hands-on Kubernetes cluster administration, troubleshooting, networking, security, and storage.', 'https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/'],
    ['cert-rhcsa', 'EX200', 'Red Hat Certified System Administrator (RHCSA)', 'Red Hat', 'linux', 'Core Linux system administration, systemd, storage, SELinux, networking, and firewall management.', 'https://www.redhat.com/en/services/certification/rhcsa'],
    ['cert-saa', 'SAA-C03', 'AWS Certified Solutions Architect - Associate', 'Amazon Web Services', 'cloud-computing', 'Designing resilient, high-performing, secure, and cost-optimized cloud architectures.', 'https://aws.amazon.com/certification/certified-solutions-architect-associate/'],
    ['cert-sec', 'SY0-701', 'CompTIA Security+', 'CompTIA', 'devsecops', 'Security architecture, threats/vulnerabilities, cryptography, IAM, and security operations.', 'https://www.comptia.org/certifications/security'],
  ] as const;
  const insCert = db.prepare(
    'INSERT INTO certifications (id, code, title, vendor, domain_id, description, official_guide_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const c of certs) insCert.run(...c);

  const certVersions = [
    ['cv-cka-131', 'cert-cka', 'v1.31 (Current)', 'active', '2026-09-01', 'Includes Gateway API awareness and updated Pod Security Admission objectives.'],
    ['cv-cka-130', 'cert-cka', 'v1.30 (Legacy Preserved)', 'archived', '2025-08-01', 'Preserved historical track prior to v1.31 exam curriculum update.'],
    ['cv-rhcsa-9', 'cert-rhcsa', 'RHEL 9 (Current)', 'active', '2026-01-15', 'Covers nftables, podman rootless containers, and systemd target recovery.'],
    ['cv-saa-c03', 'cert-saa', 'SAA-C03 (Current)', 'active', '2026-02-01', 'Focuses on resilient architectures, VPC segmentation, and least-privilege IAM.'],
    ['cv-sec-701', 'cert-sec', 'SY0-701 (Current)', 'active', '2026-03-01', 'Updated threat landscape, zero-trust architecture, and CI/CD security operations.'],
  ] as const;
  const insCV = db.prepare(
    'INSERT INTO certification_versions (id, certification_id, version_label, status, released_date, notes) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const cv of certVersions) insCV.run(...cv);

  const objectives = [
    ['obj-cka-1', 'cv-cka-131', '1.0', 'Cluster Architecture, Installation & Configuration', 25, 'k8s-orchestration', 56],
    ['obj-cka-2', 'cv-cka-131', '2.0', 'Workloads & Scheduling', 15, 'k8s-orchestration', 64],
    ['obj-cka-3', 'cv-cka-131', '3.0', 'Services & Networking (NetworkPolicy, Ingress, DNS)', 20, 'net-tls', 48],
    ['obj-cka-4', 'cv-cka-131', '4.0', 'Storage & Persistent Volumes', 10, 'docker-oci', 62],
    ['obj-cka-5', 'cv-cka-131', '5.0', 'Troubleshooting Clusters & Pods', 30, 'incident-rca', 54],
    ['obj-cka-old-1', 'cv-cka-130', '1.0', 'Legacy v1.30 PodSecurityPolicy Migration & Cluster Setup', 25, 'k8s-orchestration', 70],
    ['obj-rhcsa-1', 'cv-rhcsa-9', '1.0', 'Understand and Use Essential Tools & Shell Scripts', 25, 'bash-scripting', 62],
    ['obj-rhcsa-2', 'cv-rhcsa-9', '2.0', 'Operate Running Systems (systemd, logs, recovery)', 25, 'linux-systemd', 68],
    ['obj-rhcsa-3', 'cv-rhcsa-9', '3.0', 'Configure Security & Firewalls (SSHD, nftables)', 25, 'sys-firewall', 53],
    ['obj-saa-1', 'cv-saa-c03', '1.0', 'Design Secure Architectures (IAM, KMS, Private Subnets)', 30, 'iam-secrets', 49],
    ['obj-saa-2', 'cv-saa-c03', '2.0', 'Design Resilient Architectures (Multi-AZ, VPC, IaC)', 26, 'cloud-vpc', 55],
    ['obj-sec-1', 'cv-sec-701', '1.0', 'Security Architecture & CI/CD Supply Chain', 28, 'supply-chain-sec', 46],
    ['obj-sec-2', 'cv-sec-701', '2.0', 'Security Operations & Incident Response', 28, 'incident-rca', 64],
  ] as const;
  const insObj = db.prepare(
    'INSERT INTO exam_objectives (id, version_id, code, title, weight_percent, skill_id, mastery_score) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const obj of objectives) insObj.run(...obj);

  // 10. INITIAL SPACED REVISION QUEUE (Explains WHY each topic is recommended)
  const revisions = [
    ['rev-sql-idx', 'sql-tuning', 'database-engineering', 'Composite B-Tree Leftmost Prefix & EXPLAIN Plans', 'Current mastery (44%) is below 65% threshold and surfaced in Meridian Clearing Bank incident.', 'High', 'pending', 1, 2.5],
    ['rev-supply-sec', 'supply-chain-sec', 'devsecops', 'Container SecurityContext & Secret Redaction', 'Current mastery (46%) requires reinforcement prior to SY0-701 readiness evaluation.', 'High', 'pending', 1, 2.5],
    ['rev-iam-secrets', 'iam-secrets', 'cloud-computing', 'OIDC Federation vs Static CI Credentials', 'Low independent verification score (49%) and 3+ days since last practice.', 'Medium', 'pending', 2, 2.5],
  ] as const;
  const insRev = db.prepare(
    `INSERT INTO revision_items (id, skill_id, domain_id, topic, reason, priority, status, interval_days, ease_factor, due_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
  );
  for (const r of revisions) insRev.run(...r);

  // 11. ACHIEVEMENTS (Genuine Technical Accomplishments)
  const achievements = [
    ['ach-first-lab', 'FIRST_VERIFIED_LAB', 'Independent Lab Resolution', 'Complete any practical laboratory with a Sound Solution verdict without AI assistance.', 'Practical Labs'],
    ['ach-sec-hygiene', 'ZERO_SECRET_HYGIENE', 'Zero-Exposure Security Hygiene', 'Score 100% on the Security criterion in a DevSecOps or SysAdmin lab.', 'Security'],
    ['ach-db-tuner', 'QUERY_PLAN_MASTER', 'Execution Plan Optimizer', 'Eliminate a full table scan and verify index usage via EXPLAIN QUERY PLAN.', 'Databases'],
    ['ach-investigator', 'ROOT_CAUSE_RCA', 'Root Cause Investigator', 'Successfully resolve an incident investigation with accurate RCA verification.', 'Investigations'],
    ['ach-shift-handover', 'SHIFT_CONTINUITY', 'Continuous Shift Commander', 'Complete a Daily Work handover and advance operational continuity to Day 2+.', 'Daily Work'],
    ['ach-cert-ready', 'CERT_READINESS_80', 'Certification Ready', 'Achieve >= 80% readiness on a versioned international certification mock exam.', 'Certifications'],
  ] as const;
  const insAch = db.prepare(
    'INSERT INTO achievements (id, code, title, description, category, unlocked) VALUES (?, ?, ?, ?, ?, 0)'
  );
  for (const a of achievements) insAch.run(...a);
  }
  seedSupplementaryTables(db);
}
