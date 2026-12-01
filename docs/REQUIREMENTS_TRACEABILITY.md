# ARCHON — Requirements Traceability Matrix

Last Audited: 2026-12-01  
Verification Suite: `npm test` (32/32 passing across `backup_restore.test.ts`, `engines.test.ts`, `integration.test.ts`, `providers.test.ts`, `scoring.test.ts`, `security.test.ts`, `silent_infrastructure.test.ts`, `worker.test.ts`), `npm run lint` (`tsc --noEmit` exit 0), `npm run build` (`vite build` exit 0), plus headless Chromium browser verification (`playwright-cli` on desktop `1440x900`, mobile `390x844`, and Arabic RTL).

Status Legend:
- `VERIFIED` — Implemented cleanly and proven via automated tests + runtime verification
- `BLOCKED_BY_INFRASTRUCTURE` — Implemented + config/mock-tested cleanly; native multi-host/daemon live execution requires external host daemons (`dockerd`, `k3s`, `libvirt`, `postgresql`, `redis-server`) absent inside the Debian gVisor preview container

| Req ID | Section / Description | Implementation Location | Status | Verification Evidence |
| :--- | :--- | :--- | :--- | :--- |
| REQ-01 | Audit & Remediation Planning (Sec 2) | `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/REMEDIATION_PLAN.md` | VERIFIED | Authored & aligned against audited repository |
| REQ-02 | Eliminate Host-Shell Lab Execution (Sec 3.1) | `server/labs/sandboxIsolation.ts`, `server/labs/LabManager.ts` | VERIFIED | `security.test.ts` test 24 (`unshare_chroot` cannot see host `/app/applet`, `.env`, `archon.db`, sibling sessions) |
| REQ-03 | Lab Plane / Worker Boundary (Sec 3.2, 3.4) | `server/labs/LabWorker.ts`, `server/labs/LabManager.ts` | VERIFIED | Allowlisted worker command execution + namespace boundary enforced |
| REQ-04 | Real Lab Providers & No Silent Downgrade (Sec 3.3) | `server/labs/providers/*`, `server/labs/LabManager.ts` | VERIFIED (`BLOCKED_BY_INFRASTRUCTURE` for live daemon run) | `providers.test.ts` tests 13–16 prove fail-closed `provider_unavailable` + hardened args/manifests; live daemon absent in gVisor preview |
| REQ-05 | Hardened Terminal Gateway (Sec 3.5) | `server/modules/terminalGateway.ts` | VERIFIED | `security.test.ts` test 26 proves WebSocket Origin/Host check, single-use ticket consumption & active session enforcement |
| REQ-06 | Safe Verification Execution (Sec 3.6) | `server/labs/LabManager.ts` | VERIFIED | `integration.test.ts` tests 9–10 + `security.test.ts` test 24 execute checks inside session namespace/sandbox |
| REQ-07 | Zero Answer & Evaluation Leaks (Sec 3.7) | `server/modules/dtos.ts`, `server.ts`, `engines.ts` | VERIFIED | `security.test.ts` test 27 + `engines.test.ts` + `silent_infrastructure.test.ts` test 30 prove zero API/dossier leaks & passing-gated reveal |
| REQ-08 | Auth, Session Rotation, CSRF, Secret Enforcement & Symlink Safety (Sec 3.8) | `server/modules/auth.ts`, `server/labs/LabManager.ts` | VERIFIED | `security.test.ts` tests 22–26 prove prod `SESSION_SECRET` guard, `realpathSync` symlink escape defense, JWT revocation/rotation & CSRF check |
| REQ-09 | PostgreSQL + Prisma Canonical Schema & SQLite Parity (Sec 4.1) | `prisma/schema.prisma`, `infrastructure/postgres/schema.sql`, `server/db/database.ts` | VERIFIED (`BLOCKED_BY_INFRASTRUCTURE` for live PG) | Canonical parity defined across all tables; SQLite verified via 32 tests; live PG server not installed in preview container |
| REQ-10 | Redis + BullMQ Worker Process (Sec 4.2) | `server/lib/jobQueue.ts`, `server/worker.ts` | VERIFIED (`BLOCKED_BY_INFRASTRUCTURE` for live Redis) | `worker.test.ts` test 32 verifies BullMQ fallback queue dispatch cleanly; live `redis-server` absent in preview |
| REQ-11 | Docker Compose, Worker, Proxy, `.dockerignore` (Sec 4.3, 4.4, 4.6) | `compose.yaml`, `Dockerfile`, `.dockerignore`, `infrastructure/reverse-proxy/Caddyfile` | VERIFIED (`BLOCKED_BY_INFRASTRUCTURE` for `docker compose up`) | All config & build manifests present cleanly; `docker` daemon absent in preview container |
| REQ-12 | Backup & Repeatable Restore Verification (Sec 4.5) | `scripts/backup.sh`, `scripts/restore.sh` | VERIFIED | `backup_restore.test.ts` proves space-safe `SHA256SUMS`, archive creation & round-trip DB/docs/investigations restoration |
| REQ-13 | Assessment Engine Multi-Select Penalty & Mapping (Sec 5.1) | `server/modules/engines.ts` | VERIFIED | `engines.test.ts` test 2 proves multi-select wrong-option penalty & scenario/short-answer scoring |
| REQ-14 | Multi-Turn Adaptive Interview Simulator (Sec 5.2) | `server/modules/engines.ts`, `src/views/InterviewView.tsx` | VERIFIED | `engines.test.ts` test 3 verifies 4–6 turn adaptive interview, hidden rubrics, and 6-dimension report |
| REQ-15 | Investigation Engine + Hypotheses/Notes/Report (Sec 5.3, Sec 9) | `server/modules/engines.ts`, `src/views/InvestigationsView.tsx` | VERIFIED | `engines.test.ts` test 4 proves hypotheses, field notes, multi-factor RCA scoring & leak-free response |
| REQ-16 | Continuous Daily Work Simulation (Sec 5.4) | `server/modules/engines.ts`, `src/views/DailyWorkView.tsx` | VERIFIED | `integration.test.ts` test 11 proves persisted tickets, `daily_work_activities` & Day 1->2 handover |
| REQ-17 | Question-Backed Certification Prep (Sec 5.5) | `server/modules/engines.ts`, `src/views/CertificationsView.tsx` | VERIFIED | `integration.test.ts` test 12 proves server-graded mock exam, explanations, and 5 objective readiness tiers |
| REQ-18 | Exact 9 Domains, Coverage Matrix & Challenge Library (Sec 6, Sec 7) | `server/db/seed.ts`, `server/db/supplementarySeed.ts`, `src/views/DomainsAndAchievementsView.tsx` | VERIFIED | `integration.test.ts` test 6 proves all 9 domains & seeded technologies matrix |
| REQ-19 | THE SILENT INFRASTRUCTURE — 39 RH124/RH134 Cases (Sec 8) | `investigations/the-silent-infrastructure/`, `scripts/generate-silent-infrastructure.ts` | VERIFIED | `silent_infrastructure.test.ts` tests 29–31 verify 39 exact RH124/RH134 units, 80 print-ready Chromium PDFs, sealed keys & sandbox labs |
| REQ-20 | 5-Criteria Evaluation Engine (Sec 10) | `server/labs/scoring.ts` | VERIFIED | `scoring.test.ts` tests 17–21 verify 5 criteria, category weights, and outcome classification |
| REQ-21 | AI Mentor Abstraction & Controls (Sec 11) | `server/modules/aiMentor.ts` | VERIFIED | `engines.test.ts` test 5 & `security.test.ts` test 28 verify `gemini-4-hydrogen` default, transient retry, no-429 retry, redaction & toggle |
| REQ-22 | Progress, Revision, Achievements (Sec 12) | `server/modules/engines.ts`, `src/views/*` | VERIFIED | Dedicated Domains/Achievements views, SM-2 revision intervals, rank tiers tested |
| REQ-23 | Complete 15-Item Nav, Full RTL/LTR Arabic Support & Integrated Workspace Tools (Sec 14) | `src/App.tsx`, `src/lib/i18n.ts`, `src/components/LabWorkspace.tsx` | VERIFIED | Compiled (`tsc --noEmit` + `vite build`) & visually inspected via `playwright-cli` |
| REQ-24 | Comprehensive Docs & Handover Gates A–I (Sec 17, 20, 21) | `README.md`, `docs/*` | VERIFIED | Complete docs suite aligned strictly with tested codebase & container boundaries |
