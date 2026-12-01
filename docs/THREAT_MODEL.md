# Security Threat Model — ARCHON

## 1. Trust Boundaries
1. **Browser <-> Control Plane API**: Authenticated single-user sessions via HMAC-SHA256 tokens (`HttpOnly; Secure; SameSite=None; Partitioned` cookie + `Authorization: Bearer`) and Origin/Host CSRF validation on state-changing requests.
2. **Control Plane <-> Lab Plane**: Lab terminals and sandboxes run in scrubbed child processes (`/tmp/archon-labs/<sessionId>`) with `GEMINI_API_KEY`, `SESSION_SECRET`, `OWNER_PASSWORD`, and database paths stripped from `process.env`.
3. **Control Plane <-> External Gemini API**: Outbound calls pass through `redactSecrets()` before reaching `@google/genai`, stripping SSH private keys, Bearer tokens, AWS keys, passwords, and connection URIs.

## 2. Threats & Mitigations
| Threat | Mitigation |
|---|---|
| Unauthorized access / registration | Single-user owner auth; no public signup; first-run claim route atomically locks once claimed or when `OWNER_PASSWORD` is configured; scrypt password hashing with 16-byte salt; login rate-limiting. |
| Path traversal in Lab File Explorer | `path.resolve(sandboxRoot, userPath)` strictly checked with `resolved.startsWith(sandboxRoot + path.sep)` and symlink escape rejection. |
| Terminal WebSocket hijacking | Short-lived single-use/session-bound terminal tickets (`POST /api/labs/sessions/:id/terminal-ticket`) validated on WebSocket upgrade and bound to `sessionId`. |
| Shell command injection in Control Plane | Lab commands run strictly inside the user's sandbox shell stream or via parameterized `execFile` arrays; backend DB uses parameterized `node:sqlite` prepared statements exclusively. |
| Secret leakage to AI Mentor | Server-side `redactSecrets()` masks `AIza...`, `sk-...`, `AKIA...`, `-----BEGIN ... PRIVATE KEY-----`, `password=...`, `Bearer ...` prior to Gemini API dispatch. |
| Remote exposure of Lab/DB infra | `compose.yaml` binds PostgreSQL, Redis, and worker interfaces strictly to internal Docker networks; Caddy reverse proxy terminates HTTPS; remote access guide specifies WireGuard/Tailscale private ingress. |
