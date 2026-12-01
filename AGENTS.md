# AGENTS.md — Engineering Rules & Project Context

## Product Vision
ARCHON is a single-user personal Technical Assessment, Real Practical Laboratory, and Professional Work Simulation Platform covering **exactly nine technical domains**:
1. DevOps
2. DevSecOps
3. Platform Engineering
4. System Administrator
5. Linux
6. Cloud Computing
7. Site Reliability Engineering (SRE)
8. Database Administration and Engineering
9. Software Testing and QA

Core philosophy: **Test existing knowledge. Expose weaknesses. Practice real skills. Simulate real work. Evaluate technical competence. Prepare for professional interviews and international certifications.**

## Architectural & Security Rules
- **Single-User Personal Platform**: No public registration, no billing/SaaS multi-tenancy, no social feeds.
- **Control Plane vs Lab Plane Separation**:
  - Control Plane (`server.ts` + `server/modules/*`) handles auth, persistence, assessments, interviews, investigations, daily work, certifications, analytics, revision, and AI Mentor.
  - Lab Plane (`server/labs/*`) manages isolated session sandboxes, real shell/database execution, deterministic verification, resource limits, and expiration cleanup.
  - Browser clients NEVER access Docker sockets, Kubernetes APIs, host credentials, or `GEMINI_API_KEY`.
- **Mandatory 5-Criteria Evaluation**: Every practical challenge grades across **Correctness**, **Technical Quality**, **Security**, **Efficiency**, and **Troubleshooting**, with challenge-type-specific weights.
- **Mandatory Lab Models**: Challenges declare `preconfigured`, `build_from_scratch`, or `hybrid` execution models.
- **AI Independence**: `@google/genai` (`gemini-4-hydrogen`) runs strictly server-side with mandatory secret redaction (`server/modules/redactSecrets.ts`), 5 help levels, challenge-level enable/disable toggle, and usage tracking. If `GEMINI_API_KEY` is absent or quota-limited, all core platform features remain 100% operational.
- **Content Trustworthiness**: Published content carries official source references, versions, and `verified` vs `draft` review status.
- **Open-Source First & Linux Portability**: Runs standalone via Node.js 22 (`tsx server.ts`) with built-in SQLite (`node:sqlite`) AND ships Docker Compose + PostgreSQL + Caddy + K3s + KVM/libvirt templates for full Linux server deployment.

## Repository Layout
- `server.ts` — Express + WebSocket + Vite dev/prod unified server on port 3000
- `server/db/` — Relational schema, migrations, seed data across all 9 domains & 14 systems
- `server/modules/` — Modular backend services (auth, assessments, interviews, investigations, dailyWork, certifications, analytics, revision, content, aiMentor, audit)
- `server/labs/` — Lab Manager, 10-state session machine, runtime providers (`LocalSandboxProvider`, `DockerLabProvider`, `KubernetesLabProvider`, `VirtualMachineLabProvider`, `DatabaseLabProvider`), and deterministic Verification Engine
- `server/tests/` — Node built-in `node:test` unit & integration suites (`npm test`)
- `src/` — React + TypeScript + Tailwind v4 frontend (Solo Leveling System-inspired dark UI, LTR/RTL support, xterm.js terminal, CodeMirror editor)
- `infrastructure/` — Linux deployment configs (Dockerfiles, Compose, K3s manifests, libvirt KVM XML, Caddy reverse proxy)
- `scripts/` — Backup, restore, and Linux health-check scripts
- `docs/` — Architecture, threat model, decisions (ADRs), deployment, and live `IMPLEMENTATION_STATUS.md`
