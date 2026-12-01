# Canonical Data Model — ARCHON

ARCHON maintains structural parity across:
- **SQLite Runtime (`server/db/database.ts`)** — zero-daemon standalone engine via Node 22 `node:sqlite`.
- **PostgreSQL Schema (`infrastructure/postgres/schema.sql`)** — production relational deployment script.
- **Prisma Canonical Definition (`prisma/schema.prisma`)** — strongly typed domain entity reference.

## Entity Groups

### 1. Identity, Settings, Audit & Security
- `owner_account` — Single owner record (`id=1`), scrypt password hash + salt, claimed timestamp.
- `revoked_tokens` — JWT `jti` revocation ledger for immediate logout & token rotation invalidation.
- `user_settings` — Locale (`en`/`ar`), layout direction (`ltr`/`rtl`), primary target role, AI enablement & daily cap, preferred provider.
- `audit_logs` — Append-only actor event stream (`auth.*`, `assessment.completed`, `lab.*`, `investigation.submitted`, `ai.*`).
- `terminal_tickets` — Single-use short-lived WebSocket authorization tickets bound to `session_id`.

### 2. Knowledge Taxonomy & Source Trustworthiness
- `source_references` — Approved engineering citations (`title`, `provider`, `url`, `version_tag`).
- `domains` — Exactly 9 fixed domains (`devops`, `devsecops`, `platform-engineering`, `system-administrator`, `linux`, `cloud-computing`, `sre`, `database-engineering`, `software-testing-qa`).
- `domain_technologies` — Explicit sub-skills and tooling coverage checklist per domain.
- `skills` / `domain_skills` — Weighted competency nodes storing `mastery_score`, attempts, and last practiced timestamps.
- `score_history` — Time-series skill & domain score events distinguishing independent vs `ai_assisted`.

### 3. Assessment, Interview & Certification Engines
- `questions` / `assessment_attempts` — Domain-mapped questions supporting `multiple_choice`, `multiple_select`, `true_false`, `open_ended`, `short_answer`, `scenario`, `code_config`.
- `interview_sessions` / `interview_turns` — Variable 4–6 turn adaptive interview sessions storing prompt, user answer, follow-up rationale, score, and 6-dimension breakdowns (server-private `rubric_json`).
- `certifications` / `certification_versions` / `exam_objectives` / `certification_questions` / `certification_attempts` — Multi-version exam blueprints, 5 objective mastery tiers (`unassessed` .. `verified_practical`), practical lab links, and timed mock exam attempts.

### 4. Practical Laboratory Plane
- `challenges` — Practical tasks specifying `category` (`security_ctf`, `debugging`, `build_architecture`, `performance`, `code_config`), `lab_type` (`preconfigured`, `build_from_scratch`, `hybrid`), `provider`, `runtime_profile`, workspace tool visibility, `ai_allowed`, `content_version`, and `review_status` (`verified`/`draft`).
- `lab_sessions` — 10-state lifecycle machine (`Requested` -> `CleaningUp`), workspace path, expiration timestamp, `isolation_mode`, and AI assistance flag.
- `verification_runs` — Deterministic 5-criteria results (`correctness`, `technical_quality`, `security`, `efficiency`, `troubleshooting`), weighted score, and outcome classification (`sound_solution`, `insecure_working_solution`, `accidental_pass`, `diagnostic_failure`, etc.).

### 5. Organizations, Investigations & Daily Work Simulation
- `organizations` — Realistic synthetic employers (e.g., Vanguard Grid Systems, Solaris Health Network, Meridian Metro Transit).
- `investigations` — Standalone incidents, campaigns, and the 39-case `THE SILENT INFRASTRUCTURE` RH124/RH134 series linking `case_dir` & companion labs.
- `investigation_hypotheses` / `investigation_notes` / `investigation_runs` — Hypothesis lifecycle tracker, forensic logbook notes, and multi-section RCA report evaluations.
- `daily_work_scenarios` / `work_tickets` / `daily_work_activities` / `work_handovers` — Multi-day persistent operational queues, change requests, team meetings, peer reviews, and shift transitions.

### 6. Revision, Progression & AI Mentor
- `revision_items` — SM-2 style interval/ease scheduler triggered by weaknesses or manual additions.
- `achievements` — Verifiable milestone badges gated on real evidence.
- `ai_conversations` / `ai_messages` / `ai_usage_records` — Sanitized prompt/response transcripts, secret redaction counts, and daily quota tracking.
