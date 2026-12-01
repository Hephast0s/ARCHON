# ARCHON — Prioritized Remediation Plan (P0–P3)

Created: 2026-12-01  
Status: P0–P3 Engineering Implementation Completed (32/32 tests passing in `npm test`, `tsc --noEmit` clean, headless Chromium dossier PDFs generated). Live Docker/K3s/KVM/Postgres/Redis daemons remain environment-bound (`BLOCKED_BY_INFRASTRUCTURE` inside Debian gVisor preview container; deploy via `compose.yaml` on target Linux server).
Scope: Transform existing ARCHON baseline repository into the hardened, complete platform across Sections 1–22.

## P0 — Critical Security & Runtime Isolation Repairs (Immediate Blockers)
1. **Eliminate Answer & Evaluation Leaks (`server.ts`, `server/modules/engines.ts`)**
   - Introduce explicit public DTO serializers (`toPublicChallengeDto`, `toPublicQuestionDto`, `toPublicInterviewDto`, `toPublicInvestigationDto`).
   - Strip `model_solution`, `expected_outcome` (when gated), `hints` reveal control, `correct_answer_json`, `rubric_keywords_json`, `rubric_json`, `expected_root_cause`, and `answer-key.sealed` from all client-facing GET/POST endpoints.
   - Add dedicated `/api/challenges/:id/solution` gated strictly by verified lab completion or explicit post-completion policy.
2. **Eliminate Unsafe Host-Shell Lab Execution (`server/labs/*`, `server/modules/terminalGateway.ts`)**
   - Separate Control Plane from `server/labs/LabWorker.ts` using allowlisted, schema-validated operations.
   - Replace open host `/bin/bash` and host `bash -lc` verification:
     - Implement `LocalSandboxLabProvider` and `DatabaseLabProvider` inside an `unshare` namespace (`--user --map-root-user --pid --mount --net --ipc --uts`) with minimal chroot/bind sysroot mounting ONLY `/bin`, `/usr`, `/lib`, `/lib64`, private `/proc`, and session `/workspace` — zero visibility of host `/app/applet`, host `data/archon.db`, `.env`, or peer sessions.
     - Implement real `DockerLabProvider`, `KubernetesLabProvider`, and `VirtualMachineLabProvider` modules with full 11-step lifecycle (`provision`, `prepare`, `start`, `healthCheck`, `connect`, `stop`, `reset`, `evaluate`, `collectArtifacts`, `cleanup`, `recover`).
     - When `docker`, `kubectl`, or `virsh` daemons are absent (as in preview container), return explicit `provider_unavailable` / `BLOCKED_BY_INFRASTRUCTURE` with missing dependency explanation — **NEVER** silently downgrade Docker/K8s/VM tasks onto host bash!
3. **Auth, Session, CSRF, WebSocket & Symlink Hardening (`server/modules/auth.ts`, `terminalGateway.ts`)**
   - Fail startup cleanly in `NODE_ENV=production` when `SESSION_SECRET` is absent or `< 32` characters.
   - Track issued session `jti` / revocation table (`revoked_tokens`) for real logout invalidation + `/api/auth/rotate` session rotation.
   - Enforce `Origin`/`Host` validation on cookie-authenticated state mutations AND WebSocket `/ws/terminal` upgrades.
   - Add `fs.realpathSync` containment checks on both `sandboxRoot` and target paths (including parent directories) to prevent symlink traversal escapes.
4. **Mandatory P0 Security Test Suite (`server/tests/security.test.ts`)**
   - Prove terminal/sandbox filesystem & DB isolation, symlink escape rejection, cross-session separation, zero answer/rubric/sealed-key API leaks, WS origin/ticket protection, fail-closed `SESSION_SECRET`, and rejection of unvalidated host command injection.

## P1 — Unified Linux Infrastructure, Core Engines & Data Parity
1. **Database & Worker Infrastructure (Phase 2)**
   - Create full `prisma/schema.prisma` covering all 28+ entities + full `infrastructure/postgres/schema.sql` matching SQLite schema parity cleanly.
   - Create Redis/BullMQ queue abstraction (`server/lib/jobQueue.ts`) & standalone `server/worker.ts` daemon with graceful local fallback when Redis is absent in preview.
   - Update `Dockerfile`, `compose.yaml` (add `worker`, healthchecks, volumes, `.dockerignore`), and `infrastructure/reverse-proxy/Caddyfile`.
   - Upgrade `scripts/backup.sh` + `scripts/restore.sh` (with manifest + checksum verification + investigations/artifacts + PostgreSQL/SQLite support) and verify with `server/tests/backup_restore.test.ts`.
2. **Core Product Engines (Phase 4)**
   - **Assessments**: Fix `multiple_select` penalty calculation for extra wrong selections; add `short_answer`, `scenario`, and `code_config` formats & objective mappings.
   - **Interview Simulator**: Upgrade to variable 5–7 turn adaptive plans across Junior/Mid-Level/Senior/Lead with theoretical, practical, role-specific, and troubleshooting modes and 6 evaluation dimensions.
   - **Investigations Engine**: Add hypotheses, investigator notes, evidence download API, structured final report submission & multi-factor evaluation (evidence, chronology, RCA, remediation), zero leak of sealed keys.
   - **Daily Work Simulation**: Expand to multi-day continuous scenarios with meetings, change requests, peer reviews, carry-over, new daily incidents, and shift handovers.
   - **Certification Prep**: Replace checkbox self-attestation with real question-backed timed mock exams + objective mastery levels (`unassessed`, `weak`, `developing`, `demonstrated`, `verified_practical`) + practical lab mappings.
   - **Challenge Library & 9 Domains**: Support all 5 challenge categories (`security_ctf`, `debugging`, `build_architecture`, `performance`, `code_config`) and populate complete coverage across all 9 domains with coverage matrix tracking.

## P2 — THE SILENT INFRASTRUCTURE (39-Case Red Hat Linux Investigation Series — Phase 5)
1. Design coherent overarching narrative arc & `SERIES_BIBLE.{html,pdf}`, `MASTER_CASE_INDEX.{html,pdf}`, `CONTENT_COVERAGE_MATRIX.csv`.
2. Generate all 39 discrete case directories under `investigations/the-silent-infrastructure/RH124/CASE-001..020` and `RH134/CASE-021..039` matching every RHEL 10.0 course unit (including both Comprehensive Reviews).
3. Produce `DOSSIER.html`, print-ready `DOSSIER.pdf` (verified rendered via headless Chromium), `report-template.pdf`, `case.json`, `evidence/`, `lab/`, `attachments/`, and strictly separated `answer-key.sealed` for all 39 cases.
4. Integrate full catalog, filter, dossier viewer/downloader (HTML/PDF), hypothesis/notes/report workflow, and interactive lab links into ARCHON Investigation Center.

## P3 — AI Mentor Abstraction, Progress/Revision, Full RTL UI & Operations Docs (Phases 6–8)
1. Refactor `aiMentor.ts` behind `AIProvider` interface with `AI_MODEL` env configurability (`gemini-4-hydrogen` default), transient retry/backoff, secret redaction, and clean offline resilience.
2. Add missing `Domains` and `Achievements` views (all 15 nav items), dynamic `Browser Preview` and `Monitoring` workspace tabs, and complete Arabic RTL localization (`src/lib/i18n.ts` + translated views).
3. Author complete Linux deployment, operations, security, data model, backup, content validation, and series documentation, run full test + browser verification, and compile honest Acceptance Gates A–I report.
