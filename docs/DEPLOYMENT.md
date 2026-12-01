# Linux Deployment & Remote Access Guide

## 1. Deployment Modes
- **Standalone / Preview Mode**: `npm install && npm run build && npm start` (runs Node.js 22 + `node:sqlite` + `LocalSandboxProvider` on port `3000`).
- **Full Linux Server Mode (Docker Compose)**: Uses `compose.yaml` with Web/API container, PostgreSQL 16, Redis 7, Background Lab Worker, and Caddy HTTPS reverse proxy.

## 2. Step-by-Step Ubuntu/Debian Deployment
```bash
# 1. Clone and configure environment
cp .env.example .env
# Edit .env: set strong OWNER_PASSWORD, SESSION_SECRET (openssl rand -hex 32), and optional GEMINI_API_KEY

# 2. Launch core stack (Web/API, PostgreSQL, Redis, Caddy)
docker compose up -d --build

# 3. Verify health
curl -fsS http://127.0.0.1:3000/api/health
```

## 3. Remote Access Architecture (Home LAN + External Access)
- **Home LAN**: Access via Caddy HTTPS (`https://archon.lan`) on internal LAN interface only.
- **Outside Home Network**: Use a private mesh VPN (**WireGuard** or **Tailscale**) terminating on the Linux host so the platform is reachable without exposing ports `5432` (PostgreSQL), `6379` (Redis), Docker sockets, or Kubernetes `6443` to the public internet.
- **Lab Network Isolation**: Laboratory containers/VMs attach strictly to `archon-lab-isolated` (`internal: true` bridge with metadata IP `169.254.169.254` blocked via host nftables/iptables).

## 4. Backup & Restore
- Backup: `./scripts/backup.sh` (snapshots SQLite/PostgreSQL database + local artifacts into timestamped archive).
- Restore: `./scripts/restore.sh <archive-path>`.
