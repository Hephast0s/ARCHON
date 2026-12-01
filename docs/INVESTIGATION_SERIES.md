# THE SILENT INFRASTRUCTURE — 39-Case RHEL 10 Investigation Series

## 1. Curriculum & Narrative Design
`THE SILENT INFRASTRUCTURE` is an interconnected 39-case Red Hat Enterprise Linux operational forensics and recovery series seeded across **Meridian Metro Transit** and **Solaris Health Network** (`investigations/the-silent-infrastructure/`).

- **Part I — RH124 (`CASE-001` through `CASE-020`)**: Mirrors every official **RH124 RHEL 10.0** unit verbatim, progressing from basic shell/help/system registration through file access control, RPM/Flatpak, removable media, processes, systemd units, networking/SSH, and **Unit 20 Comprehensive Review**.
- **Part II — RH134 (`CASE-021` through `CASE-039`)**: Mirrors every official **RH134 RHEL 10.0** unit verbatim, progressing from shell scripting, regex, at/cron/systemd timers, rsyslog/journald, SELinux, tar/rsync, tuned, parted/LVM, boot & root password recovery, firewalld, NFS/autofs, Kickstart/RPM, Podman, image-based RHEL (`bootc`), and **Unit 19 Comprehensive Review**.

> **Environment Basis Notice**: All 39 case scenarios follow authentic **Red Hat Enterprise Linux 10.0 (RHEL 10.0)** architecture, commands, and workflows. Companion practical labs executed inside the preview runtime run on isolated **AlmaLinux 10 / Debian Linux namespace sandboxes** with explicit fidelity disclaimers (e.g., live kernel reboot/LVM block devices/SELinux kernel hooks simulated via sandbox artifacts where restricted by the container kernel; full KVM/libvirt and container execution paths supported on dedicated Linux servers).

## 2. Generated Disk Structure
Running `npm run seed:series` (`scripts/generate-silent-infrastructure.ts`) produces:
- `investigations/the-silent-infrastructure/MASTER_CASE_INDEX.{html,pdf}`
- `investigations/the-silent-infrastructure/SERIES_BIBLE.{html,pdf}`
- `investigations/the-silent-infrastructure/CONTENT_COVERAGE_MATRIX.csv`
- `investigations/the-silent-infrastructure/{RH124|RH134}/CASE-001..039/`:
  - `DOSSIER.html` & print-ready `DOSSIER.pdf` (rendered via headless Chromium)
  - `report-template.html` & `report-template.pdf`
  - `case.json` (public leak-free case metadata)
  - `evidence/` (realistic authentic system logs, config dumps, journal snippets, socket snapshots)
  - `lab/` (`lab-manifest.json` + broken initial artifacts for companion sandbox provisioning)
  - `attachments/CHAIN_OF_CUSTODY.txt`
  - `answer-key.sealed` (strictly isolated server-side ground truth — never leaked to learners)

## 3. Platform Integration
- Registered automatically in `investigations`, `challenges`, `organizations`, and `source_references` via `server/db/supplementarySeed.ts`.
- Browsable inside **Investigations Center** with course filter (`RH124` / `RH134`), search, authenticated HTML/PDF dossier downloads (`/api/investigations/:id/files/:filename`), live Hypothesis & Field Notes tracker, structured 9-section Final Report grading, and one-click companion Lab launch.
