# ARCHON — Personal Technical Assessment, Practical Lab & Engineering Operations Platform

ARCHON is a single-user, self-hosted technical mastery, practical laboratory, incident investigation, and continuous daily work simulation platform covering **nine core engineering domains**:

1. **DevOps**
2. **DevSecOps**
3. **Platform Engineering**
4. **System Administrator**
5. **Linux**
6. **Cloud Computing**
7. **Site Reliability Engineering (SRE)**
8. **Database Administration and Engineering**
9. **Software Testing and QA**

ARCHON separates its **Control Plane** (`server.ts`, `server/modules/*`) from its **Lab Plane** (`server/labs/*`). All browser-facing DTOs strip answers, rubrics, and sealed keys, while practical labs run in isolated namespaces or explicit host-probed container/K8s/VM providers without silently falling back onto the host shell.

---

## Quickstart (Standalone Node 22 + SQLite)

```bash
npm install
npm run seed:series   # Generate all 39 THE SILENT INFRASTRUCTURE cases + PDFs
npm test              # Execute backend, security, provider, backup & series tests
npm run dev           # Starts Control Plane + Vite UI + Terminal WS on http://127.0.0.1:3000
```

First launch displays the single-owner account claim screen (`POST /api/auth/claim`), or you may pre-configure `OWNER_PASSWORD` and `SESSION_SECRET` (minimum 32 characters in production).

---

## Linux Production Stack (Docker Compose)

Full production configuration is defined in `compose.yaml` and `infrastructure/`:

- **`app`**: Express + WebSocket + built React SPA (`Dockerfile`)
- **`worker`**: Standalone job queue worker (`server/worker.ts`) using Redis + BullMQ (`server/lib/jobQueue.ts`)
- **`postgres`**: PostgreSQL 16 initialized from `infrastructure/postgres/schema.sql` (parity with `prisma/schema.prisma`)
- **`redis`**: Redis 7 for background queues (`lab-lifecycle`, `verification`, `reports`, `revisions`)
- **`proxy`**: Caddy TLS reverse proxy (`infrastructure/reverse-proxy/Caddyfile`) with internal LAN + WireGuard/Tailscale posture

```bash
cp .env.example .env
# Set strong SESSION_SECRET (>= 32 chars), OWNER_PASSWORD, POSTGRES_PASSWORD, REDIS_PASSWORD
docker compose up -d --build
```

---

## Key Architecture Highlights

- **Practical Labs & Workspace (`LabWorkspace.tsx`)**: Dynamic workspace adapting to the task with xterm.js terminal, CodeMirror editor, File Explorer, Logs Viewer, Database Console, Application Preview, Monitoring Dashboard, Evidence/Verification panel, and gated AI Mentor.
- **THE SILENT INFRASTRUCTURE (`investigations/the-silent-infrastructure/`)**: 39-case Red Hat Linux (RH124 Units 1–20 + RH134 Units 1–19, RHEL 10.0 curriculum basis) forensic investigation series with HTML + print-ready Chromium PDF dossiers, `case.json`, `evidence/`, `lab/`, `attachments/`, and sealed answer keys (`answer-key.sealed`) strictly isolated from learners.
- **5-Criteria Scoring Engine (`server/labs/scoring.ts`)**: Grades across Correctness, Technical Quality, Security, Efficiency, and Troubleshooting using category-specific weight matrices.
- **AI Mentor (`server/modules/aiMentor.ts`)**: Configurable `AIProvider` defaulting to `gemini-4-hydrogen`, server-side only, 5 graduated help levels, pre-send secret redaction, challenge-level disable toggle, and 100% offline fallback when unconfigured.

---

## Documentation Index

- `docs/ARCHITECTURE.md` — Control Plane vs Lab Plane design
- `docs/SECURITY.md` — Hardening controls, namespace isolation, CSRF, zero-leak DTOs
- `docs/DATA_MODEL.md` — Canonical relational schema (`prisma/schema.prisma`, SQLite, PostgreSQL)
- `docs/OPERATIONS.md` — Service startup, health checks, worker queues, troubleshooting
- `docs/BACKUP_AND_RECOVERY.md` — Snapshot, checksum verification, and restore drill instructions
- `docs/CONTENT_VALIDATION.md` — Provenance policy, verified/draft status, sealed answer enforcement
- `docs/INVESTIGATION_SERIES.md` — THE SILENT INFRASTRUCTURE 39-case architecture & runtime scope
- `docs/DEPLOYMENT.md` — Linux server, Compose, Caddy, WireGuard/Tailscale deployment guide
- `docs/REQUIREMENTS_TRACEABILITY.md` — Auditable requirement verification matrix
