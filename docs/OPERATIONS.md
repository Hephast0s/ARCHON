# Operations & Runbook — ARCHON

## 1. Processes & Ports
- **Control Plane + SPA + Terminal WebSocket (`server.ts`)**: Listens on port `3000` (`PORT` configurable). Serves React SPA, REST `/api/*`, and `/ws/terminal`.
- **Background Worker (`server/worker.ts`)**: Processes asynchronous jobs across queues (`lab-lifecycle`, `verification`, `reports`, `revisions`) backed by Redis + BullMQ when `REDIS_URL` is configured, falling back to an in-process queue cleanly for single-node standalone runs.
- **Health Endpoint (`GET /api/health`)**: Returns `{ ok, database, runtimeEnv, workerQueue, capabilities }` including live host detection for `unshare`, `chroot`, `docker`, `kubectl`, `virsh`, and `chromium`.

## 2. Starting & Stopping
### Standalone Development / Single-Host Node 22
```bash
npm install
npm run dev        # Development server (Express + Vite middlewares)
npm run build      # Build client assets into dist/
npm start          # Production server on PORT=3000
npm run worker     # Optional standalone worker process
```

### Multi-Service Docker Compose
```bash
docker compose up -d --build
docker compose ps
docker compose logs -f app worker postgres redis proxy
docker compose down
```

## 3. Environment Configuration
| Variable | Purpose | Production Requirement |
| :--- | :--- | :--- |
| `PORT` | HTTP/WS port (default `3000`) | Optional |
| `SESSION_SECRET` | HMAC-SHA256 signing key for owner sessions | **Required, >= 32 chars in production** |
| `OWNER_PASSWORD` | Initial password seed on clean DB boot | Recommended for unattended boot |
| `DATABASE_PATH` | SQLite path in standalone mode (`./data/archon.db`) | Persistent volume recommended |
| `DATABASE_URL` | PostgreSQL DSN for production container mode | Required with `postgres` service |
| `REDIS_URL` | Redis DSN for BullMQ queues (`redis://...`) | Required for external `worker` service |
| `AI_MODEL` | Active Gemini model alias (default `gemini-4-hydrogen`) | Optional |
| `GEMINI_API_KEY` | Server-side AI Mentor credential | Optional; offline platform unaffected if absent |
| `ALLOWED_ORIGINS` | Comma-separated additional permitted CORS/Origin hosts | Set behind reverse proxy |

## 4. Routine Troubleshooting
- **500/503 on `/api/ai/ask`**: Verify `GEMINI_API_KEY` and Settings daily quota. Quota errors (`429`) are not retried; non-AI features remain unaffected.
- **`provider_unavailable` on Docker/K8s/VM Labs**: Expected when host daemon (`docker`, `kubectl`, `virsh`) is absent or socket access is disabled. Provision on a host Linux machine or run `local_sandbox`/`database` challenges.
- **Terminal WebSocket 4001/4003 Close**: Ensure cookie/Bearer session is active, request originates from permitted Host/Origin, and the target lab session is in `Ready` or `Active` state.
- **Series Assets Missing in Investigation Center**: Run `npm run seed:series` to generate all 39 dossiers, PDFs, evidence, and `MASTER_CASE_INDEX.pdf`.
