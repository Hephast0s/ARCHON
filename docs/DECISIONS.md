# Architecture Decision Records (ADRs)

## ADR-001: Modular Monolith with Express + `node:sqlite` Runtime & PostgreSQL/Prisma Production Parity
- **Decision**: Run a single Express + `ws` TypeScript control server (`server.ts`) backed by Node 22 built-in `node:sqlite` (`DatabaseSync`) for zero-dependency execution, alongside canonical `prisma/schema.prisma`, `infrastructure/postgres/schema.sql`, and multi-service `compose.yaml` (`app`, `worker`, `postgres`, `redis`, `proxy`).
- **Rationale**: Eliminates external database daemon blockers in standalone/preview sandboxes while preserving full PostgreSQL + Redis BullMQ worker deployment on Linux servers.

## ADR-002: Namespace/Chroot Sandbox Isolation + Fail-Closed Container/K8s/VM Providers
- **Decision**: Execute local Linux and SQLite labs inside `unshare --user --map-root-user --pid --mount --ipc --uts` + `/usr/sbin/chroot` minimal sysroots (`LocalSandboxLabProvider`, `DatabaseLabProvider`), and fail closed (`provider_unavailable`) in `DockerLabProvider`, `KubernetesLabProvider`, and `VirtualMachineLabProvider` when native daemons are absent.
- **Rationale**: Prevents host filesystem/DB/secret leakage inside learner shells and never silently downgrades container, cluster, or VM tasks onto host bash.

## ADR-003: Server-Side Zero-Leak DTO Serialization
- **Decision**: Isolate all public API projections in `server/modules/dtos.ts`, stripping answers, evaluation rubrics, hints, and `answer-key.sealed` payloads, while gating hints through `POST /api/challenges/:id/hint` and reference solutions through verification-checked `GET /api/challenges/:id/solution`.
- **Rationale**: Prevents browser DevTools/network inspection from bypassing technical learning or forensic investigation rigor.

## ADR-004: Configurable 5-Criteria Challenge Scoring Weights
- **Decision**: Define explicit weight profiles per challenge category (`debugging`, `build_architecture`, `security_ctf`, `performance`, `code_config`, `database_optimization`, `qa_automation`) across Correctness, Technical Quality, Security, Efficiency, and Troubleshooting.
- **Rationale**: Enforces realistic engineering evaluation (e.g., Security carries highest weight in DevSecOps CTF tasks while Efficiency leads in performance and query optimization).

## ADR-005: Headless Chromium Dossier PDF Generation & Sealed Keys
- **Decision**: Generate `THE SILENT INFRASTRUCTURE` print-ready `DOSSIER.pdf`, `report-template.pdf`, `MASTER_CASE_INDEX.pdf`, and `SERIES_BIBLE.pdf` reproducibly via headless Chromium while keeping `answer-key.sealed` excluded from served endpoints.
- **Rationale**: Guarantees crisp print typography and mathematical parity between web dossiers and downloadable PDF case files without external cloud services.

## ADR-006: CodeMirror 6 for Offline-Safe In-Browser Editing
- **Decision**: Bundle `codemirror` and `@xterm/xterm` directly rather than loading remote CDN editor workers.
- **Rationale**: Guarantees zero external network failures inside isolated home/LAN Linux deployments.
