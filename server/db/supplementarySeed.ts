import type { DatabaseSync } from 'node:sqlite';
import { RH124_CASES } from '../data/rh124Cases';
import { RH134_CASES } from '../data/rh134Cases';
import { TSI_ORGANIZATIONS } from '../data/silentInfrastructureTypes';

export function seedSupplementaryTables(db: DatabaseSync): void {
  // Additional authoritative RHEL 10 source reference
  db.prepare(
    `INSERT OR IGNORE INTO source_references (id, title, url, provider, technology_version, exam_version, verified_date, last_reviewed_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'src-rhel10',
    'Red Hat Enterprise Linux 10 Official Product Documentation & RH124/RH134 Curriculum Basis',
    'https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/10/',
    'Red Hat',
    'RHEL 10.0 (AlmaLinux 10 compatible)',
    'RHCSA EX200 v10',
    '2026-10-15',
    '2026-11-20'
  );

  // Domain Technologies Coverage Matrix across ALL 9 Approved Domains
  const domainTechs: Array<[string, string, string, string[], string, string]> = [
    // 1. DevOps
    ['dt-devops-docker', 'devops', 'Docker & OCI BuildKit', ['Multi-stage builds', 'Non-root USER', 'HEALTHCHECK', 'Layer caching', 'Digest pinning'], 'https://docs.docker.com/build/', 'covered'],
    ['dt-devops-cicd', 'devops', 'GitHub Actions & GitLab CI', ['OIDC workload identity', 'Matrix pipelines', 'Artifact provenance', 'Environment promotion gates'], 'https://docs.github.com/actions', 'covered'],
    ['dt-devops-compose', 'devops', 'Docker Compose & Local Stacks', ['Service healthchecks', 'Isolated bridge networks', 'Read-only volumes', 'Secret injection'], 'https://docs.docker.com/compose/', 'covered'],
    // 2. DevSecOps
    ['dt-sec-secrets', 'devsecops', 'Secrets Hygiene & Vaulting', ['Redaction filters', 'Secret scanning gates', 'Credential rotation', 'Zero-secret containers'], 'https://owasp.org/www-project-top-10-ci-cd-security-risks/', 'covered'],
    ['dt-sec-supply', 'devsecops', 'SBOM & Container Hardening', ['Trivy vulnerability gating', 'Distroless bases', 'Seccomp/AppArmor', 'Least-privilege CI tokens'], 'https://slsa.dev/', 'covered'],
    // 3. Platform Engineering
    ['dt-plat-k8s', 'platform-engineering', 'Kubernetes Workloads & Probes', ['Deployments & HPA', 'Readiness/Liveness probes', 'PodSecurity restricted', 'Resource requests/limits'], 'https://kubernetes.io/docs/home/', 'covered'],
    ['dt-plat-netpol', 'platform-engineering', 'Kubernetes NetworkPolicy & Ingress', ['Default-deny ingress/egress', 'Namespace isolation', 'Gateway API routing', 'CoreDNS service discovery'], 'https://kubernetes.io/docs/concepts/services-networking/network-policies/', 'covered'],
    // 4. System Administrator
    ['dt-sys-fw', 'system-administrator', 'OpenSSH & nftables / firewalld', ['sshd_config hardening', 'Key-only authentication', 'nftables input chains', 'Rich firewalld zones'], 'https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/10/', 'covered'],
    ['dt-sys-idm', 'system-administrator', 'Users, sudoers, ACLs & SELinux', ['POSIX ACLs', 'visudo drop-ins', 'semanage fcontext', 'restorecon & boolean audits'], 'https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/10/', 'covered'],
    // 5. Linux
    ['dt-lnx-systemd', 'linux', 'systemd, Boot Targets & Journal', ['Service unit repair', 'Slice resource quotas', 'journalctl filtering', 'Emergency/rescue target recovery'], 'https://www.freedesktop.org/software/systemd/man/latest/', 'covered'],
    ['dt-lnx-storage', 'linux', 'Storage, LVM, Stratis & Filesystems', ['LVM PV/VG/LV resize', 'XFS/ext4 repair', '/etc/fstab UUIDs', 'NFSv4 & autofs'], 'https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/10/', 'covered'],
    ['dt-lnx-net', 'linux', 'NetworkManager, ss, tcpdump & DNS', ['nmcli connections', 'Socket state diagnosis', 'systemd-resolved/unbound', 'Packet capture analysis'], 'https://man7.org/linux/man-pages/', 'covered'],
    // 6. Cloud Computing
    ['dt-cld-tf', 'cloud-computing', 'Terraform & OpenTofu IaC', ['State locking', 'Modular VPC topology', 'Strict CIDR security groups', 'Plan drift inspection'], 'https://developer.hashicorp.com/terraform/language', 'covered'],
    ['dt-cld-iam', 'cloud-computing', 'Cloud VPC, NAT & IAM Least Privilege', ['Private subnets', 'VPC endpoints', 'Role assumption policies', 'Condition keys'], 'https://docs.aws.amazon.com/', 'covered'],
    // 7. SRE
    ['dt-sre-slo', 'sre', 'SLIs, SLOs & Error Budgets', ['Multi-window burn-rate alerts', 'Prometheus PromQL', 'Latency histogram_quantile', 'Release freeze triggers'], 'https://sre.google/workbook/implementing-slos/', 'covered'],
    ['dt-sre-ir', 'sre', 'Incident Command & Postmortems', ['Blameless RCA', 'Timeline reconstruction', 'Corrective action tracking', 'MTTR reduction'], 'https://sre.google/sre-book/managing-incidents/', 'covered'],
    // 8. Database Administration and Engineering
    ['dt-db-pg', 'database-engineering', 'PostgreSQL Indexing & Query Plans', ['EXPLAIN (ANALYZE, BUFFERS)', 'Composite B-Tree indexes', 'CREATE INDEX CONCURRENTLY', 'Lock wait inspection'], 'https://www.postgresql.org/docs/16/', 'covered'],
    ['dt-db-dr', 'database-engineering', 'Backup, WAL Archiving & Migrations', ['pg_dump / pg_restore verification', 'Expand-contract zero-downtime migrations', 'Connection pooling', 'Isolation anomalies'], 'https://www.postgresql.org/docs/16/backup.html', 'covered'],
    // 9. Software Testing and QA
    ['dt-qa-api', 'software-testing-qa', 'API Contract & Security Boundary QA', ['Negative auth assertions (401/403)', 'Schema validation', 'Idempotency checks', 'Race-free test isolation'], 'https://restfulapi.net/http-status-codes/', 'covered'],
    ['dt-qa-ci', 'software-testing-qa', 'Flaky Suite Diagnosis & Regression Gates', ['Test data isolation', 'Deterministic readiness polling', 'Pre-merge contract checks'], 'https://martinfowler.com/articles/nonDeterminism.html', 'covered'],
  ];

  const insDT = db.prepare(
    `INSERT OR IGNORE INTO domain_technologies (id, domain_id, name, subskills_json, official_url, coverage_status)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  for (const [id, domainId, name, subskills, url, status] of domainTechs) {
    insDT.run(id, domainId, name, JSON.stringify(subskills), url, status);
  }

  // Additional Questions covering short_answer, scenario, code_config across missing styles/domains
  const extraQuestions: Array<readonly [string, string, string, string, string, string, string, string, string | null, string, string, string, string]> = [
    [
      'q-linux-short-1', 'linux', 'linux-systemd', 'Linux Internals', 'short_answer', 'Medium', 'Mid-Level',
      'What exact command shows only SELinux AVC denials from the current boot or recent audit log on RHEL systems?',
      null,
      JSON.stringify('ausearch -m AVC,USER_AVC -ts recent'),
      'ausearch -m AVC filters auditd access vector cache denials directly, making SELinux troubleshooting deterministic without disabling enforcing mode.',
      JSON.stringify(['ausearch', 'AVC']),
      'src-rhel10',
    ],
    [
      'q-sre-scenario-1', 'sre', 'incident-rca', 'Troubleshooting Concepts', 'scenario', 'Hard', 'Senior',
      'Scenario: After a canary deployment of checkout-api v3.2, p99 latency jumps from 120ms to 4.1s while CPU utilization stays at 25% and HTTP 500s remain near zero. Describe your diagnostic hypothesis and immediate triage actions.',
      null,
      JSON.stringify('Low CPU with high p99 latency indicates downstream blocking I/O, lock contention, or exhausted connection pools rather than compute saturation. Check connection pool wait queues, pg_stat_activity locks, thread dumps, and rollback the canary if error budget burn accelerates.'),
      'Flat CPU + surging latency signals blocking waits (DB locks, connection pool exhaustion, synchronous timeout). Inspect active waits/pools and execute fast canary rollback before SLO exhaustion.',
      JSON.stringify(['connection pool', 'lock', 'blocking', 'rollback']),
      'src-sre',
    ],
    [
      'q-db-codecfg-1', 'database-engineering', 'sql-tuning', 'Performance Optimization', 'code_config', 'Hard', 'Senior',
      'Write the exact PostgreSQL statement to add a composite index named idx_settlements_acct_created on settlements(account_id, created_at) in production WITHOUT blocking concurrent writes.',
      null,
      JSON.stringify('CREATE INDEX CONCURRENTLY idx_settlements_acct_created ON settlements (account_id, created_at);'),
      'Standard CREATE INDEX acquires a SHARE lock that blocks INSERT/UPDATE/DELETE. Adding CONCURRENTLY builds the index without blocking write transactions.',
      JSON.stringify(['CREATE INDEX CONCURRENTLY', 'account_id', 'created_at']),
      'src-pg',
    ],
    [
      'q-sysadmin-codecfg-1', 'system-administrator', 'sys-firewall', 'Configuration & Operations', 'code_config', 'Medium', 'Mid-Level',
      'Write the firewall-cmd commands to permanently open TCP port 8443 in the active zone AND activate the rule immediately.',
      null,
      JSON.stringify('firewall-cmd --permanent --add-port=8443/tcp && firewall-cmd --reload'),
      'Omitting --permanent loses the rule across reload/reboot; omitting --reload leaves the live kernel netfilter table unchanged.',
      JSON.stringify(['firewall-cmd', '--permanent', '8443/tcp', '--reload']),
      'src-rhel10',
    ],
    [
      'q-qa-scenario-1', 'software-testing-qa', 'api-contract-qa', 'Security', 'scenario', 'Medium', 'Mid-Level',
      'Scenario: A developer writes an API test for GET /api/challenges and notices it returns HTTP 200 without verifying whether modelSolution is absent from JSON keys. Why is HTTP 200 insufficient here?',
      null,
      JSON.stringify('Security regression requires explicit negative contract assertions ensuring private fields (modelSolution, expectedRootCause, correctAnswer) are never serialized in public response DTOs.'),
      'Contract tests must assert both allowed schema fields AND forbidden private field absence so future SQL SELECT * changes cannot leak answer keys.',
      JSON.stringify(['negative', 'modelSolution', 'DTO', 'assert']),
      'src-qa',
    ],
  ];

  const insQ = db.prepare(
    `INSERT OR IGNORE INTO questions (id, domain_id, skill_id, category, format, difficulty, seniority, prompt, options_json, correct_answer_json, explanation, rubric_keywords_json, source_ref_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const q of extraQuestions) insQ.run(...q);

  // Additional Practical Challenges covering `code_config` and `performance` + SRE domain
  const extraChallenges = [
    {
      id: 'lab-sre-prometheus-slo',
      title: 'Fix Broken Prometheus Scrape Config & Multi-Window SLO Alert Rule',
      description: 'Performance & Observability lab: repair scrape interval waste, fix PromQL histogram latency alert syntax, and configure a 2% fast-burn SLO alert rule.',
      domainId: 'sre',
      skillId: 'observability-slo',
      category: 'performance',
      technologies: ['Prometheus', 'PromQL', 'SLOs', 'YAML'],
      role: 'Site Reliability Engineer',
      seniority: 'Senior',
      difficulty: 'Medium',
      labType: 'preconfigured',
      runtimeProfile: 'sandbox_linux',
      aiAllowed: true,
      timeLimitMinutes: 35,
      objectives: [
        'Inspect prometheus/prometheus.yml and normalize scrape_interval from wasteful 1s to 15s.',
        'Fix the broken PromQL expression in prometheus/alerts.yml to compute p99 latency via histogram_quantile(0.99, ...).',
        'Ensure alert severity: page triggers on 5xx error burn > 0.02 and keeps target metrics endpoint scoped internally.',
      ],
      instructions: `Monitoring storage cardinality spiked 10x and SLO alerts stopped firing in \`prometheus/\`:
1. In \`prometheus/prometheus.yml\`, change global \`scrape_interval\` from \`1s\` (causing extreme cardinality/CPU load) to \`15s\` and ensure TLS verification is NOT skipped (\`insecure_skip_verify: false\`).
2. In \`prometheus/alerts.yml\`, replace the broken \`avg(http_request_duration_seconds)\` expression with \`histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))\` exceeding \`0.5\`.
3. Add a \`severity: page\` label on \`HighErrorBudgetBurn\`.`,
      expectedOutcome: 'Scrape interval 15s, TLS verified, valid PromQL histogram_quantile(0.99, ...), and page severity label present.',
      hints: [
        'Inspect `prometheus/prometheus.yml` for `scrape_interval: 1s` and `insecure_skip_verify: true`.',
        'In `prometheus/alerts.yml`, p99 latency requires `histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))`.',
      ],
      modelSolution: `scrape_interval: 15s\ninsecure_skip_verify: false\nexpr: histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket[5m]))) > 0.5\nlabels:\n  severity: page`,
      initialFiles: {
        'prometheus/prometheus.yml': 'global:\n  scrape_interval: 1s\nscrape_configs:\n  - job_name: checkout-api\n    scheme: https\n    tls_config:\n      insecure_skip_verify: true\n    static_configs:\n      - targets: ["checkout.internal:9443"]\n',
        'prometheus/alerts.yml': 'groups:\n  - name: slo-rules\n    rules:\n      - alert: HighLatencyP99\n        expr: avg(http_request_duration_seconds) > 0.5\n        for: 5m\n      - alert: HighErrorBudgetBurn\n        expr: sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m])) > 0.02\n        for: 2m\n        labels:\n          severity: warning\n',
      },
      verificationSpec: {
        type: 'sre_prometheus_audit',
        checks: [
          { id: 'c-scrape-15s', kind: 'file_contains', path: 'prometheus/prometheus.yml', pattern: 'scrape_interval:\\s*15s', criterion: 'efficiency', label: 'Scrape interval normalized to 15s' },
          { id: 'c-tls-verify', kind: 'file_contains', path: 'prometheus/prometheus.yml', pattern: 'insecure_skip_verify:\\s*false', criterion: 'security', label: 'TLS certificate validation enforced' },
          { id: 'c-promql-hist', kind: 'file_contains', path: 'prometheus/alerts.yml', pattern: 'histogram_quantile\\(\\s*0\\.99', criterion: 'correctness', label: 'Computes true p99 latency with histogram_quantile(0.99, ...)' },
          { id: 'c-promql-bucket', kind: 'file_contains', path: 'prometheus/alerts.yml', pattern: 'http_request_duration_seconds_bucket', criterion: 'technicalQuality', label: 'Uses _bucket metric counter rate' },
          { id: 'c-burn-page', kind: 'file_contains', path: 'prometheus/alerts.yml', pattern: 'severity:\\s*page', criterion: 'troubleshooting', label: 'Escalates fast-burn SLO alert to page severity' },
        ],
      },
      tools: ['editor', 'files', 'monitoring', 'terminal'],
      sourceRefId: 'src-sre',
    },
    {
      id: 'lab-devops-caddy-codeconfig',
      title: 'Configure Production Caddy Reverse Proxy & Security Headers',
      description: 'Code & Configuration challenge: configure TLS termination, upstream proxy headers, security headers, and rate-safe request body limits.',
      domainId: 'devops',
      skillId: 'net-tls',
      category: 'code_config',
      technologies: ['Caddy', 'TLS', 'Reverse Proxy', 'Security Headers'],
      role: 'DevOps / Infrastructure Engineer',
      seniority: 'Mid-Level',
      difficulty: 'Easy',
      labType: 'build_from_scratch',
      runtimeProfile: 'sandbox_linux',
      aiAllowed: true,
      timeLimitMinutes: 25,
      objectives: [
        'Route HTTPS site traffic in caddy/Caddyfile to reverse_proxy 127.0.0.1:3000.',
        'Enforce Strict-Transport-Security and X-Content-Type-Options: nosniff headers.',
        'Enable gzip/zstd compression without exposing server version banners (-Server).',
      ],
      instructions: `Author \`caddy/Caddyfile\` to reverse-proxy ARCHON safely:
1. Configure virtual host \`archon.internal\` with \`reverse_proxy 127.0.0.1:3000\`.
2. Add a \`header\` block setting \`Strict-Transport-Security "max-age=31536000;"\`, \`X-Content-Type-Options "nosniff"\`, and \`-Server\`.
3. Enable \`encode zstd gzip\`.`,
      expectedOutcome: 'Valid hardened Caddyfile with reverse_proxy upstream, security headers, and compression.',
      hints: ['Inside `caddy/Caddyfile`, start with `archon.internal { ... }` and nest `encode`, `header`, and `reverse_proxy`.'],
      modelSolution: `archon.internal {\n  encode zstd gzip\n  header {\n    Strict-Transport-Security "max-age=31536000;"\n    X-Content-Type-Options "nosniff"\n    -Server\n  }\n  reverse_proxy 127.0.0.1:3000\n}`,
      initialFiles: {
        'caddy/Caddyfile': '# Configure hardened reverse proxy for 127.0.0.1:3000\n',
      },
      verificationSpec: {
        type: 'caddy_config_audit',
        checks: [
          { id: 'c-rp', kind: 'file_contains', path: 'caddy/Caddyfile', pattern: 'reverse_proxy\\s+127\\.0\\.0\\.1:3000', criterion: 'correctness', label: 'Routes upstream traffic to 127.0.0.1:3000' },
          { id: 'c-hsts', kind: 'file_contains', path: 'caddy/Caddyfile', pattern: 'Strict-Transport-Security', criterion: 'security', label: 'Sets Strict-Transport-Security header' },
          { id: 'c-nosniff', kind: 'file_contains', path: 'caddy/Caddyfile', pattern: 'X-Content-Type-Options', criterion: 'security', label: 'Sets X-Content-Type-Options nosniff header' },
          { id: 'c-strip-srv', kind: 'file_contains', path: 'caddy/Caddyfile', pattern: '-Server', criterion: 'security', label: 'Strips Server fingerprint header' },
          { id: 'c-encode', kind: 'file_contains', path: 'caddy/Caddyfile', pattern: 'encode\\s+.*gzip', criterion: 'efficiency', label: 'Enables HTTP response compression' },
        ],
      },
      tools: ['editor', 'files', 'preview', 'terminal'],
      sourceRefId: 'src-docker',
    },
  ];

  const insCh = db.prepare(
    `INSERT OR IGNORE INTO challenges (
      id, title, description, domain_id, skill_id, category, technologies_json, role, seniority, difficulty,
      lab_type, runtime_profile, ai_allowed, time_limit_minutes, objectives_json, instructions, expected_outcome,
      hints_json, model_solution, initial_files_json, verification_spec_json, tools_json, source_ref_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const c of extraChallenges) {
    insCh.run(
      c.id, c.title, c.description, c.domainId, c.skillId, c.category, JSON.stringify(c.technologies),
      c.role, c.seniority, c.difficulty, c.labType, c.runtimeProfile, c.aiAllowed ? 1 : 0, c.timeLimitMinutes,
      JSON.stringify(c.objectives), c.instructions, c.expectedOutcome, JSON.stringify(c.hints),
      c.modelSolution, JSON.stringify({ files: c.initialFiles, chmod: {} }), JSON.stringify(c.verificationSpec),
      JSON.stringify(c.tools), c.sourceRefId
    );
  }

  // Link practical challenges onto existing exam_objectives
  db.prepare("UPDATE exam_objectives SET practical_challenge_id = 'lab-k8s-crashloop-netpol' WHERE id IN ('obj-cka-2', 'obj-cka-3') AND practical_challenge_id IS NULL").run();
  db.prepare("UPDATE exam_objectives SET practical_challenge_id = 'lab-linux-systemd-backup' WHERE id = 'obj-rhcsa-2' AND practical_challenge_id IS NULL").run();
  db.prepare("UPDATE exam_objectives SET practical_challenge_id = 'lab-sysadmin-ssh-nftables' WHERE id = 'obj-rhcsa-3' AND practical_challenge_id IS NULL").run();
  db.prepare("UPDATE exam_objectives SET practical_challenge_id = 'lab-cloud-terraform-vpc' WHERE id = 'obj-saa-2' AND practical_challenge_id IS NULL").run();
  db.prepare("UPDATE exam_objectives SET practical_challenge_id = 'lab-devsecops-ci-secrets' WHERE id = 'obj-sec-1' AND practical_challenge_id IS NULL").run();

  // Certification Exam Questions Bank across ALL Active Certification Versions
  const certQuestions: Array<[string, string, string, string, string[], string, string, string]> = [
    // CKA v1.31
    ['cq-cka-1', 'cv-cka-131', 'obj-cka-1', 'Which etcd command backs up the cluster datastore safely prior to a Kubernetes control-plane upgrade?', ['etcdctl snapshot save /backup/etcd.db --endpoints=... --cacert=... --cert=... --key=...', 'kubectl get all -A -o yaml > etcd.db', 'kubeadm reset --save-etcd', 'crictl checkpoint etcd'], 'etcdctl snapshot save /backup/etcd.db --endpoints=... --cacert=... --cert=... --key=...', 'Use etcdctl snapshot save with mTLS certificates to capture a consistent cluster state snapshot.', 'Medium'],
    ['cq-cka-2', 'cv-cka-131', 'obj-cka-2', 'A Deployment Pod is immediately terminated with exit code 137 right after startup. What event occurred?', ['Kernel cgroup OOM killer killed the container for exceeding its memory limit', 'The scheduler failed node affinity taint checks', 'ReadinessProbe succeeded on wrong port', 'Service ClusterIP collided with NodePort'], 'Kernel cgroup OOM killer killed the container for exceeding its memory limit', 'Exit code 137 (128+9 SIGKILL) in Kubernetes signals OOMKilled when container memory exceeds spec.limits.memory.', 'Easy'],
    ['cq-cka-3', 'cv-cka-131', 'obj-cka-3', 'A pod is selected by a NetworkPolicy whose policyTypes contains ONLY ["Ingress"]. What is true about its outbound Egress traffic?', ['Egress traffic from the pod remains completely unrestricted', 'All DNS UDP/53 egress is dropped automatically', 'All egress traffic is denied by implicit default', 'kube-proxy blocks pod-to-Service routing'], 'Egress traffic from the pod remains completely unrestricted', 'Kubernetes NetworkPolicy isolates only directions listed in policyTypes.', 'Medium'],
    ['cq-cka-4', 'cv-cka-131', 'obj-cka-4', 'When changing a PersistentVolumeClaim reclaim policy for an existing PV bound to stateful data, what prevents accidental deletion if the PVC is deleted?', ['Set persistentVolumeReclaimPolicy: Retain on the PV', 'Change accessModes to ReadOnlyMany', 'Delete the StorageClass first', 'Mount subPath as tmpfs'], 'Set persistentVolumeReclaimPolicy: Retain on the PV', 'Retain preserves the underlying storage volume and data after PVC deletion for manual administrator recovery.', 'Medium'],
    ['cq-cka-5', 'cv-cka-131', 'obj-cka-5', 'Worker node logs show kubelet failing to reach kube-apiserver after a TLS certificate expiry. Which kubeadm command renews control plane certs?', ['kubeadm certs renew all', 'kubectl delete csr --all', 'systemctl mask kubelet', 'kubeadm token create --ttl 0'], 'kubeadm certs renew all', 'kubeadm certs renew all renews expired control-plane PKI certificates without wiping etcd.', 'Hard'],
    // RHCSA (RHEL 9 / RHEL 10 basis)
    ['cq-rhcsa-1', 'cv-rhcsa-9', 'obj-rhcsa-1', 'You changed the SSH Port and PermitRootLogin directives on RHEL 10, and the service fails to bind under enforcing mode. Which SELinux utility permits SSH on custom TCP port 2222?', ['semanage port -a -t ssh_port_t -p tcp 2222', 'setenforce 0 && systemctl restart sshd', 'chcon -t bin_t /etc/ssh/sshd_config', 'restorecon -Rv /usr/sbin/sshd'], 'semanage port -a -t ssh_port_t -p tcp 2222', 'Always register non-standard service ports via semanage port -a -t <port_type> rather than disabling SELinux.', 'Medium'],
    ['cq-rhcsa-2', 'cv-rhcsa-9', 'obj-rhcsa-2', 'After extending logical volume /dev/vg_app/lv_data with lvextend, df -h still reports the old size on XFS. Which flag or command grows the filesystem online?', ['xfs_growfs /mount/point (or lvextend -r)', 'resize2fs /dev/vg_app/lv_data', 'mkfs.xfs -f /dev/vg_app/lv_data', 'tune2fs -m 0 /dev/vg_app/lv_data'], 'xfs_growfs /mount/point (or lvextend -r)', 'XFS uses xfs_growfs on the mounted path (or -r passed to lvextend); never run mkfs on live data.', 'Easy'],
    ['cq-rhcsa-3', 'cv-rhcsa-9', 'obj-rhcsa-2', 'A systemd unit fails during startup with status=203/EXEC. Which condition explains this code?', ['execve() failed due to bad ExecStart path, missing execute bit, bad shebang, or wrong SELinux bin_t label', 'Kernel ran out of PID slots in systemd-journald', 'Service exited normally with zero status', 'Swap partition exceeded threshold'], 'execve() failed due to bad ExecStart path, missing execute bit, bad shebang, or wrong SELinux bin_t label', 'Status 203/EXEC occurs before userland code runs because the kernel could not execute the target binary.', 'Medium'],
    ['cq-rhcsa-4', 'cv-rhcsa-9', 'obj-rhcsa-3', 'Which command permanently adds HTTPS service access to the default firewalld zone and applies it immediately?', ['firewall-cmd --permanent --add-service=https && firewall-cmd --reload', 'iptables -A INPUT -p tcp --dport 443 -j DROP', 'firewall-cmd --add-service=https (without reload)', 'systemctl disable --now nftables'], 'firewall-cmd --permanent --add-service=https && firewall-cmd --reload', 'Combining --permanent with --reload commits firewalld rules persistently and activates them in nftables.', 'Easy'],
    // AWS SAA-C03
    ['cq-saa-1', 'cv-saa-c03', 'obj-saa-1', 'Compute instances in private subnets need to pull encrypted objects from Amazon S3 at high throughput without NAT Gateway data processing charges. Which architecture is optimal?', ['Deploy a Gateway VPC Endpoint for S3 and associate it with the private route table', 'Attach Elastic IPs directly to private instances', 'Route S3 traffic over Direct Connect public VIF', 'Store bucket objects unencrypted in HTTP CloudFront'], 'Deploy a Gateway VPC Endpoint for S3 and associate it with the private route table', 'S3 Gateway VPC Endpoints route traffic over the AWS backbone with zero NAT data-processing fees.', 'Medium'],
    ['cq-saa-2', 'cv-saa-c03', 'obj-saa-1', 'GitHub Actions needs temporary AWS deployment permissions without long-lived IAM access keys. What should you configure?', ['IAM OIDC Identity Provider with short-lived STS AssumeRoleWithWebIdentity', 'Store AWS_SECRET_ACCESS_KEY in public repo variables', 'Grant AdministratorAccess to an IAM user root key', 'Pass static tokens in Docker ENV args'], 'IAM OIDC Identity Provider with short-lived STS AssumeRoleWithWebIdentity', 'OIDC federation eliminates static secrets and scopes trust policies to repository/branch claims.', 'Easy'],
    ['cq-saa-3', 'cv-saa-c03', 'obj-saa-2', 'An RDS PostgreSQL deployment requires automatic failover across Availability Zones (<60s) AND higher read scaling for analytics dashboards. Which combination meets both goals?', ['Enable Multi-AZ standby failover plus Read Replicas for analytics queries', 'Use a single-AZ instance with nightly EBS snapshots', 'Put read traffic onto the Multi-AZ synchronous standby', 'Switch to S3 Glacier Instant Retrieval'], 'Enable Multi-AZ standby failover plus Read Replicas for analytics queries', 'Multi-AZ handles synchronous HA failover while Read Replicas offload asynchronous read workloads.', 'Medium'],
    // CompTIA Security+ SY0-701
    ['cq-sec-1', 'cv-sec-701', 'obj-sec-1', 'An engineer accidentally pushes a private signing key in commit 3a9f1b. What is the mandatory FIRST containment action?', ['Immediately revoke/rotate the exposed key everywhere, then audit access logs and purge git history', 'Amend the last commit message only', 'Delete the local .git directory on the laptop', 'Make the branch read-only without revoking the key'], 'Immediately revoke/rotate the exposed key everywhere, then audit access logs and purge git history', 'Once pushed, any secret must be treated as compromised—rotate/revoke immediately before cleaning history.', 'Easy'],
    ['cq-sec-2', 'cv-sec-701', 'obj-sec-1', 'Which container hardening setting prevents a process inside a Kubernetes container from gaining higher privileges via setuid binaries?', ['allowPrivilegeEscalation: false', 'hostNetwork: true', 'imagePullPolicy: Always', 'privileged: true'], 'allowPrivilegeEscalation: false', 'allowPrivilegeEscalation: false sets Linux prctl no_new_privs, blocking setuid/file-capability escalation.', 'Medium'],
    ['cq-sec-3', 'cv-sec-701', 'obj-sec-2', 'During incident triage, why should investigators hash captured log/disk evidence immediately after acquisition?', ['To prove chain-of-custody integrity (non-tampering) via SHA-256 checksums throughout analysis', 'To compress log files 90% smaller on disk', 'To decrypt TLS 1.3 session keys automatically', 'To bypass SELinux audit rules'], 'To prove chain-of-custody integrity (non-tampering) via SHA-256 checksums throughout analysis', 'Cryptographic hashing establishes verifiable integrity so forensic artifacts remain trustworthy.', 'Easy'],
  ];

  const insCQ = db.prepare(
    `INSERT OR IGNORE INTO certification_questions (id, version_id, objective_id, prompt, options_json, correct_answer_json, explanation, difficulty)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const [id, vid, oid, prompt, opts, ans, exp, diff] of certQuestions) {
    insCQ.run(id, vid, oid, prompt, JSON.stringify(opts), JSON.stringify(ans), exp, diff);
  }

  // Day 3 Work Ticket + Daily Work Activities (Meetings, Change Reviews, PR Audits)
  db.prepare(
    `INSERT OR IGNORE INTO work_tickets (id, scenario_id, day_introduced, title, category, priority, requester, description, acceptance_criteria_json, status, resolution_notes, linked_challenge_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'TKT-105',
    'dw-vanguard-shift',
    3,
    'Fix high-cardinality Prometheus scrape interval & p99 SLO burn alert',
    'Site Reliability Engineering',
    'High',
    'Tariq Mansour',
    'Day 3 capacity review detected 1s scrape intervals overloading Prometheus TSDB and broken PromQL latency alerts.',
    JSON.stringify(['Normalize scrape_interval to 15s', 'Enforce TLS verification', 'Fix histogram_quantile(0.99, ...) rule']),
    'open',
    null,
    'lab-sre-prometheus-slo'
  );

  const activities: Array<[string, string, number, string, string, string, string]> = [
    ['act-d1-standup', 'dw-vanguard-shift', 1, 'team_meeting', '09:00 UTC Core Infra Standup', 'Nadia Vance (VP Infra)', 'Confirm priority order for TKT-101 (node-03 outage) and TKT-102 (Meridian billing latency) before European market open.'],
    ['act-d1-cab', 'dw-vanguard-shift', 1, 'change_request', 'CAB #412: Approve Emergency Billing Index Migration', 'Marcus Chen (DB Lead)', 'Review zero-downtime migration plan (`CREATE INDEX CONCURRENTLY`) and acknowledge rollback procedure.'],
    ['act-d2-sec-review', 'dw-vanguard-shift', 2, 'peer_review', 'PR #884 Post-Incident CI Workflow Hardening Review', 'Elena Rostova (Security)', 'Verify PR removes eval() and scopes GitHub Actions GITHUB_TOKEN to read-only prior to merge.'],
    ['act-d3-slo-sync', 'dw-vanguard-shift', 3, 'team_meeting', 'Weekly Error Budget & Capacity Governance Sync', 'Tariq Mansour (Staff SRE)', 'Confirm 2% burn-rate paging thresholds and release freeze triggers after Week 1 burn spike.'],
  ];
  const insAct = db.prepare(
    `INSERT OR IGNORE INTO daily_work_activities (id, scenario_id, day_introduced, activity_type, title, stakeholder, details, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`
  );
  for (const act of activities) insAct.run(...act);

  // Additional organizations for THE SILENT INFRASTRUCTURE
  const insTsiOrg = db.prepare(
    'INSERT OR IGNORE INTO organizations (id, name, industry, overview, key_systems_json, characters_json) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const org of TSI_ORGANIZATIONS) {
    insTsiOrg.run(
      org.id,
      org.name,
      org.industry,
      org.overview,
      JSON.stringify(org.keySystems),
      JSON.stringify(org.characters)
    );
  }

  // Register all 39 THE SILENT INFRASTRUCTURE investigations & companion practical labs
  const allTsiCases = [...RH124_CASES, ...RH134_CASES];
  const insTsiInv = db.prepare(
    `INSERT OR IGNORE INTO investigations (
      id, title, format, series_name, series_order, organization_id, domain_id, assigned_role, severity,
      briefing, incident_description, artifacts_json, timeline_json, tasks_json, expected_root_cause,
      rubric_keywords_json, status, linked_challenge_id, rh_course, rh_unit_number, rh_unit_title, difficulty, case_dir
    ) VALUES (?, ?, 'case_series', 'THE SILENT INFRASTRUCTURE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?)`
  );

  for (let idx = 0; idx < allTsiCases.length; idx += 1) {
    const c = allTsiCases[idx];
    const orderNum = idx + 1;
    const category = c.labType === 'build_from_scratch' ? 'code_config' : c.domainId === 'devsecops' ? 'security_ctf' : 'debugging';
    const expectedOutcome = `Verify ${c.rhCourse} Unit ${c.rhUnitNumber} (${c.rhUnitTitle}) remediation checks pass.`;

    insCh.run(
      c.labSpec.challengeId,
      `${c.caseNumber} Lab: ${c.rhUnitTitle}`,
      `${c.storyArc} (${c.labSpec.osBasis})`,
      c.domainId,
      c.labSpec.skillId,
      category,
      JSON.stringify([c.rhCourse, 'RHEL 10', ...c.skills]),
      'Linux Incident Responder',
      'Mid-Level',
      c.difficulty,
      c.labType,
      c.labSpec.runtimeProfile,
      1,
      45,
      JSON.stringify(c.objectives),
      `${c.briefing}\n\n${c.labSpec.compatibilityNote}\nRequired utilities: ${c.labSpec.requiredCommands.join(', ')}\n\nTasks:\n${c.tasks.map((t, i) => `${i + 1}. ${t}`).join('\n')}`,
      expectedOutcome,
      JSON.stringify(c.sealedAnswerKey.hintsByLevel),
      c.sealedAnswerKey.modelSolution,
      JSON.stringify({ files: c.labSpec.initialFiles, chmod: {} }),
      JSON.stringify({ type: 'tsi_linux_audit', checks: c.labSpec.checks }),
      JSON.stringify(['files', 'editor', 'terminal', 'logs']),
      'src-rhel10'
    );

    const artifacts = c.evidenceRegister.map((ev) => ({
      id: ev.id,
      name: ev.filename,
      type: ev.format,
      description: ev.description,
      content: c.forensicsFiles[ev.filename] || '',
    }));

    const caseDir = `investigations/the-silent-infrastructure/${c.rhCourse}/${c.caseNumber}`;

    insTsiInv.run(
      c.id,
      c.title,
      orderNum,
      c.organizationId,
      c.domainId,
      `${c.department} Responder`,
      c.severity,
      c.briefing,
      `${c.storyArc} — Official Basis: ${c.rhCourse} Unit ${c.rhUnitNumber} (${c.rhUnitTitle}). ${c.labSpec.compatibilityNote}`,
      JSON.stringify(artifacts),
      JSON.stringify(c.timeline),
      JSON.stringify(c.tasks),
      c.sealedAnswerKey.correctRootCause,
      JSON.stringify(c.sealedAnswerKey.rubricKeywords),
      c.labSpec.challengeId,
      c.rhCourse,
      c.rhUnitNumber,
      c.rhUnitTitle,
      c.difficulty,
      caseDir
    );
  }

  // Additional achievements covering Interviews & Multi-domain Excellence
  const extraAchievements = [
    ['ach-interview-clear', 'INTERVIEW_PASS_80', 'Senior Bar Interview Clearance', 'Complete a 5+ turn Technical Interview simulation at >= 80% overall.', 'Interviews'],
    ['ach-nine-domains', 'NINE_DOMAIN_PIONEER', 'Nine-Domain Operator', 'Record verified assessment or lab scores across at least 5 distinct technical domains.', 'Progression'],
  ];
  const insAch = db.prepare(
    'INSERT OR IGNORE INTO achievements (id, code, title, description, category, unlocked) VALUES (?, ?, ?, ?, ?, 0)'
  );
  for (const [id, code, title, desc, cat] of extraAchievements) {
    insAch.run(id, code, title, desc, cat);
  }
}
