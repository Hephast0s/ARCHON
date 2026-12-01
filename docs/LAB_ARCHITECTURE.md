# Lab Plane Architecture

## 1. Formal Session State Machine
Every lab session transitions strictly through validated states:
`Requested` -> `Provisioning` -> `Preparing` -> `Ready` -> `Active` -> `Evaluating` -> `Completed` | `Failed` | `Expired` -> `CleaningUp`

Resetting a session invokes `CleaningUp` on the old sandbox and re-provisions a fresh initial state (`Ready`). Automatic TTL reaping transitions idle expired sessions to `Expired` -> `CleaningUp`.

## 2. Mandatory Laboratory Execution Models
Every challenge declares `lab_type`:
- `preconfigured`: Environment boots with broken configs, failing scripts, or incident logs for investigation and repair.
- `build_from_scratch`: Clean workspace where the user authors Dockerfiles, Kubernetes YAML, SQL schemas, or automation scripts from scratch.
- `hybrid`: User configures/builds a component and then diagnoses an injected failure or operational constraint.

## 3. Runtime Providers
| Provider | Runtime | Isolation Controls | Preview Status |
|---|---|---|---|
| `LocalSandboxProvider` | Linux `bash` + `python3` + `node:sqlite` | Dedicated `/tmp/archon-labs/<id>`, scrubbed `env`, `path.resolve` confinement, `ulimit` caps, TTL reaper | Active & Verified |
| `DockerLabProvider` | Rootless Docker Engine | `--network=archon-lab-net --internal`, `--cap-drop=ALL`, `--read-only`, memory/CPU/pids limits, no Docker socket mount | Host-Probed (requires Docker daemon) |
| `KubernetesLabProvider` | K3s (Profile A Namespace / Profile B Dedicated VM) | `ResourceQuota`, `LimitRange`, default-deny `NetworkPolicy`, `PodSecurity=restricted`, short-lived SA token | Host-Probed (requires K3s/kubectl) |
| `VirtualMachineLabProvider` | KVM/QEMU via `libvirt` | Dedicated qcow2 overlay, snapshot/restore, isolated `virbr-lab` bridge, CPU/RAM caps | Host-Probed (requires KVM/virsh) |

## 4. Deterministic Verification Engine
Practical verification executes server-side assertions hidden from the user workspace (`checks[]` stored in DB, never mounted in the user sandbox):
- Exit status & command output assertions
- File existence, permissions (`stat`), and regex/structural config checks
- SQL query result & `EXPLAIN QUERY PLAN` index checks
- Security anti-pattern checks (no hardcoded secrets, no `0777` permissions, non-root `USER` in Dockerfiles, restricted `securityContext` in K8s manifests)

Each challenge type uses documented weights across the 5 mandatory criteria:
- **Correctness** · **Technical Quality** · **Security** · **Efficiency** · **Troubleshooting**
