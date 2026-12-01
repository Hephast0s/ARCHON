# Implementation Status — ARCHON

Last Updated: 2026-12-01

## Completed & Verified Systems
- **P0 Security & Isolation (`server/modules/auth.ts`, `dtos.ts`, `sandboxIsolation.ts`, `terminalGateway.ts`)**:
  - Fail-closed `SESSION_SECRET` (>= 32 chars in `NODE_ENV=production`), salted scrypt auth, `revoked_tokens` JWT revocation + `/api/auth/rotate`, strict CSRF `Origin`/`Referer` enforcement, WebSocket `/ws/terminal` Origin + single-use ticket validation.
  - Real `unshare` (`--user --map-root-user --pid --mount --ipc --uts`) + `/usr/sbin/chroot` minimal sysroot isolation for `LocalSandboxLabProvider` and `DatabaseLabProvider`, `realpathSync` symlink containment, scrubbed child environment.
  - Zero-leak public DTOs (`toPublicChallengeDto`, `toPublicQuestionDto`, `toPublicInterviewSessionDto`, `toPublicInvestigationDto`, `toPublicCertQuestionDto`) + passing-gated `/api/challenges/:id/solution`.
- **Lab Providers & Lifecycle (`server/labs/*`, `LabWorker.ts`)**:
  - Control Plane -> `LabWorker` allowlisted IPC boundary.
  - Discrete 11-step lifecycle providers (`LocalSandboxLabProvider`, `DatabaseLabProvider`, `DockerLabProvider`, `KubernetesLabProvider`, `VirtualMachineLabProvider`) with fail-closed `provider_unavailable` when host daemons are absent (zero host-bash fallback).
- **Database, Queue, Backup & Deploy (`prisma/schema.prisma`, `infrastructure/`, `scripts/`)**:
  - Full canonical entity alignment across `node:sqlite`, `infrastructure/postgres/schema.sql`, and `prisma/schema.prisma`.
  - BullMQ + Redis worker (`server/lib/jobQueue.ts`, `server/worker.ts`) with clean standalone fallback when Redis is offline.
  - Multi-service `compose.yaml` (`app`, `worker`, `postgres`, `redis`, `proxy`), `.dockerignore`, Caddyfile, space-safe `scripts/backup.sh` (`find -print0 | xargs -0 sha256sum`) & `scripts/restore.sh`.
- **Core Product Engines (`server/modules/engines.ts`, `labs/scoring.ts`)**:
  - Assessment wrong-option multi-select penalty + `short_answer`, `scenario`, `code_config`.
  - Adaptive 4–6 turn Interview Simulator across domains/modes + 6-dimension grading rubric.
  - Investigations Center: hypotheses, field notes, multi-factor RCA report evaluation, authenticated HTML/PDF dossier downloads.
  - Continuous Daily Work Simulation: multi-day tickets, `daily_work_activities` (team meetings, CAB changes, peer reviews), shift handovers.
  - Question-backed Certification Prep with 5 readiness tiers (`unassessed` .. `verified_practical`) + practical lab links.
  - AI Mentor `AIProvider` (`gemini-4-hydrogen` default, transient retry, no quota retry, secret redaction, challenge disable toggle, full offline resilience).
- **THE SILENT INFRASTRUCTURE (`investigations/the-silent-infrastructure/`)**:
  - 39 discrete RHEL 10.0-based forensic cases (20 RH124 + 19 RH134), `MASTER_CASE_INDEX.{html,pdf}`, `SERIES_BIBLE.{html,pdf}`, `CONTENT_COVERAGE_MATRIX.csv`, leak-free `case.json`, `DOSSIER.{html,pdf}`, `report-template.{html,pdf}`, `evidence/`, `lab/`, `attachments/`, and strictly protected `answer-key.sealed`.
- **Frontend (`src/`)**:
  - All 15 navigation sections including `Domains` 9/9 matrix and `Achievements`, dynamic `preview` & `monitoring` workspace tabs, leak-free progressive hints, English LTR + Arabic RTL localization.

## Infrastructure Boundaries (`BLOCKED_BY_INFRASTRUCTURE` in Preview Container)
- Host daemons absent inside Debian 12 gVisor preview container: `dockerd`, `k3s`/`kubectl`, `libvirtd`/`qemu`, live `postgresql` daemon, live `redis-server` daemon.
- Those providers and infrastructure stacks are verified via config inspection, mocked command/queue unit suites, and host probes cleanly returning `provider_unavailable`, while end-to-end live container/cluster/VM execution must run on a dedicated Linux host (`compose.yaml`, `infrastructure/`).
