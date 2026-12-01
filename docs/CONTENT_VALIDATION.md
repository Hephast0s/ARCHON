# Content Trustworthiness, Provenance & Leak Prevention — ARCHON

## 1. Content Trust & Source Attribution Rules
- Every published question, practical challenge, certification blueprint, and technical technology entry is linked via foreign key (`source_ref_id`) to `source_references` (`provider`, `title`, `url`, `version_tag`).
- Items declare `content_version` (semantic version string) and `review_status` (`verified` vs `draft`) so learners know what content has been validated against current upstream official documentation (Red Hat RHEL 10.0, Kubernetes v1.31, Terraform, AWS, NIST/OWASP, PostgreSQL).
- Certification versions preserve historical blueprints (e.g., CKA v1.30 retained alongside active v1.31) rather than destructively overwriting prior exam history.

## 2. Answer & Evaluation Protection Policy
ARCHON enforces strict separation between public learner views and server-side grading truth:
1. **DTO Whitelisting (`server/modules/dtos.ts`)**: Public endpoints explicitly project only safe display columns. `correct_answer_json`, `rubric_json`, `rubric_keywords_json`, `expected_root_cause`, `model_solution`, and unrequested `hints` are never serialized to clients.
2. **Graduated Hint Disclosure**: Hints must be requested sequentially via `POST /api/challenges/:id/hint`, logging hint level usage on the active lab session so independent vs hint-assisted performance remains distinct.
3. **Verification-Gated Solution Reveal**: `GET /api/challenges/:id/solution` verifies at least one passing `verification_runs` row exists for the challenge before returning `modelSolution` (HTTP `403` otherwise).
4. **Sealed Case Files**: `investigations/**/answer-key.sealed` files live outside served public routes; file access guards return HTTP `403` for any sealed filename pattern.

## 3. Automated Content Checks
- `server/tests/security.test.ts` asserts zero leakage of private keys across Challenge, Question, Interview, Investigation, and Certification DTOs and tests HTTP `403` gating on unpassed solutions.
- `server/tests/silent_infrastructure.test.ts` asserts that all 39 RH124/RH134 `case.json` and `DOSSIER.html` files omit `sealedAnswerKey` and solution strings while maintaining `answer-key.sealed` files intact on disk.
