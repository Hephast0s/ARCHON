# System Architecture — ARCHON

## 1. Environment Inspection & Technical Boundaries

### Preview / Container Runtime (`4.19.0-gvisor`, Debian 12, Node 22.23.5)
- Available natively: Node.js v22 (`node:sqlite`), `bash`, `python3`, `git`, `curl`, `ss`, `ip`, `ps`, `awk`, `sed`, `grep`, `find`.
- Not installed inside the preview gVisor container: Docker daemon, `kubectl`/K3s, QEMU/KVM (`virsh`), PostgreSQL server, Redis server.

### Runtime Separation Strategy
To guarantee zero fake terminals while remaining immediately functional AND deployable on full Linux hosts:
1. **Modular Monolith Control Plane (`server.ts` + `server/modules/*`)**:
   - Single Express + `ws` WebSocket server on port 3000 serving both REST API (`/api/*`), authenticated terminal WebSocket (`/ws/terminal`), and the Vite-built React SPA.
   - Relational SQLite persistence (`node:sqlite`) for standalone/container mode, paired with PostgreSQL + Redis Docker Compose definitions in `compose.yaml` and `infrastructure/` for multi-service Linux deployment.
2. **Pluggable Lab Plane (`server/labs/*`)**:
   - `LabManager` owns the formal 10-state session lifecycle (`Requested -> Provisioning -> Preparing -> Ready -> Active -> Evaluating -> Completed -> Expired -> Failed -> CleaningUp`).
   - `LocalSandboxProvider`: Executes real isolated `bash` subshells and session-scoped SQLite/file environments inside `/tmp/archon-labs/<sessionId>` with scrubbed environment variables (all control-plane secrets stripped), `ulimit` resource caps, and strict path confinement.
   - `DockerLabProvider`, `KubernetesLabProvider`, `VirtualMachineLabProvider`: Probe host capabilities (`docker`, `kubectl`, `virsh`), generate exact hardened manifests/commands (rootless Docker `--cap-drop=ALL`, K3s `ResourceQuota` + `NetworkPolicy` + `PodSecurity=restricted`, libvirt KVM XML), execute natively when running on a provisioned Linux host, and surface honest `host_daemon_unavailable` capability metadata in preview environments without fabricating container/cluster success.

## 2. First Vertical Slice
1. Owner claims/authenticates single-user account (`POST /api/auth/claim` or `/api/auth/login`).
2. Dashboard loads real 9-domain specialization scores, active quests, weak skills, and recent activity.
3. User opens a Practical Challenge in the Integrated Workspace (Instructions + File Explorer + Code Editor + Real `xterm.js` Terminal + Logs + Database Console + Verification + AI Mentor).
4. User clicks **Start Lab** -> `LabManager` provisions an isolated Linux sandbox with broken service/configuration artifacts -> WebSocket streams live `bash` I/O to `xterm.js`.
5. User fixes the configuration in the terminal or CodeMirror editor and clicks **Verify & Submit**.
6. `VerificationEngine` runs deterministic checks, calculates the 5-criteria weighted score (Correctness, Technical Quality, Security, Efficiency, Troubleshooting), records the attempt, updates Skill/Domain mastery, unlocks eligible achievements, and schedules spaced-repetition items for weak areas.
