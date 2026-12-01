# Security Architecture & Hardening — ARCHON

## 1. Threat Model & Control Boundaries
- **Single-User Owner Model**: No public signup; first-run password claim (`POST /api/auth/claim`) locks permanently once claimed. Passwords hashed with salted `crypto.scryptSync`.
- **Fail-Closed Secrets (`server/modules/auth.ts`)**:
  - Production (`NODE_ENV=production`) refuses startup if `SESSION_SECRET` is unset or shorter than 32 characters.
  - Session tokens embed cryptographic `jti` claims tracked in `revoked_tokens`. Logout revokes the token immediately; `/api/auth/rotate` issues a fresh token and revokes the superseded `jti`.
- **CSRF & Origin Enforcement**:
  - Cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) verify `Origin` / `Referer` against `Host` or `ALLOWED_ORIGINS` (bypassed only for explicit API Bearer-token clients).
  - Terminal WebSocket (`/ws/terminal`) upgrades validate both single-use session ticket (`terminal_tickets`) AND HTTP `Origin`/`Host` header, and require an active lab session (`Ready` or `Active`).

## 2. Lab Runtime Isolation (`server/labs/sandboxIsolation.ts`, `LabManager.ts`)
- **Host Shell Elimination**: Control Plane never executes unrestricted `/bin/bash` in the host `/app/applet` root or exposes `archon.db` / `.env` to learner terminals.
- **Namespace + Minimal Sysroot Sandbox**:
  - `LocalSandboxLabProvider` and `DatabaseLabProvider` run shells and verification commands via `unshare --user --map-root-user --pid --mount --ipc --uts --fork` combined with `/usr/sbin/chroot` onto a per-session minimal sysroot (`bin`, `usr`, `lib`, `lib64`, `proc`, `tmp`, and the session `/workspace`).
  - Environment variables are stripped to a safe baseline (`PATH`, `HOME=/workspace`, `TERM`, `ARCHON_SANDBOX=1`); `GEMINI_API_KEY`, `SESSION_SECRET`, `DATABASE_URL`, and `OWNER_PASSWORD` never enter sandbox child processes.
- **Path & Symlink Containment (`safeResolveInSandbox`)**:
  - Uses both `path.resolve` containment AND `fs.realpathSync` resolution across target files and nearest existing ancestor directories to reject symlink escape attempts (`../../app/applet/...` or host DB reads).
- **No Silent Provider Downgrade**:
  - `DockerLabProvider`, `KubernetesLabProvider`, and `VirtualMachineLabProvider` implement the full 11-step provider lifecycle interface (`provision`, `prepare`, `start`, `healthCheck`, `connect`, `stop`, `reset`, `evaluate`, `collectArtifacts`, `cleanup`, `recover`).
  - When native daemons (`docker`, `kubectl`, `virsh`) are unavailable, provisioning explicitly fails closed with `provider_unavailable` / `host_daemon_unavailable` — never falling back to host shell execution.

## 3. Zero-Leak Public API & Dossier Separation (`server/modules/dtos.ts`)
- All public endpoints filter records through strict DTO serializers (`toPublicChallengeDto`, `toPublicQuestionDto`, `toPublicInterviewSessionDto`, `toPublicInvestigationDto`, `toPublicCertQuestionDto`).
- Stripped from public responses: `correct_answer_json`, `rubric_json`, `rubric_keywords_json`, `expected_root_cause`, `model_solution`, `hints`, and `answer-key.sealed`.
- Hints must be unlocked step-by-step via `POST /api/challenges/:id/hint`.
- Reference solutions (`GET /api/challenges/:id/solution`) return HTTP `403` until at least one passing verification run exists for that challenge (verified server-side).
- Sealed case keys (`investigations/the-silent-infrastructure/**/answer-key.sealed`) are denied by explicit route guards and never exposed through `/api/investigations/files/*`.

## 4. AI Mentor Redaction (`server/labs/scoring.ts`, `server/modules/aiMentor.ts`)
- All learner messages and code snippets pass through `redactSecrets()` before persistence or transmission, masking Bearer tokens, JWTs, PEM private keys, AWS keys, Google API keys, database credentials URIs, and password assignments.
- Server-only `GEMINI_API_KEY`; client bundles receive zero API keys.
