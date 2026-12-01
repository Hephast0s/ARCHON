-- Full PostgreSQL 16 Production Schema Parity for ARCHON
-- Synchronized cleanly with /prisma/schema.prisma and /server/db/database.ts

CREATE TABLE IF NOT EXISTS user_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  owner_name TEXT NOT NULL DEFAULT 'Operator',
  primary_role TEXT NOT NULL DEFAULT 'DevOps Engineer',
  password_hash TEXT,
  locale TEXT NOT NULL DEFAULT 'en',
  direction TEXT NOT NULL DEFAULT 'ltr',
  ai_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ai_daily_limit INTEGER NOT NULL DEFAULT 60,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS revoked_session_tokens (
  jti TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS domains (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  domain_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  mastery_score NUMERIC(5,2) NOT NULL DEFAULT 45,
  attempts_count INTEGER NOT NULL DEFAULT 0,
  last_practiced_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS domain_skills (
  domain_id TEXT NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  weight NUMERIC(5,2) NOT NULL DEFAULT 1.0,
  PRIMARY KEY (domain_id, skill_id)
);

CREATE TABLE IF NOT EXISTS domain_technologies (
  id TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subskills_json JSONB NOT NULL,
  official_url TEXT NOT NULL,
  coverage_status TEXT NOT NULL DEFAULT 'covered'
);

CREATE TABLE IF NOT EXISTS score_history (
  id SERIAL PRIMARY KEY,
  domain_id TEXT NOT NULL,
  skill_id TEXT,
  score NUMERIC(5,2) NOT NULL,
  source_type TEXT NOT NULL,
  ai_assisted BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS source_references (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  provider TEXT NOT NULL,
  technology_version TEXT NOT NULL,
  exam_version TEXT,
  verified_date TEXT NOT NULL,
  last_reviewed_date TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL REFERENCES domains(id),
  skill_id TEXT NOT NULL REFERENCES skills(id),
  objective_id TEXT,
  category TEXT NOT NULL,
  format TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  seniority TEXT NOT NULL,
  prompt TEXT NOT NULL,
  options_json JSONB,
  correct_answer_json JSONB NOT NULL,
  explanation TEXT NOT NULL,
  rubric_keywords_json JSONB NOT NULL,
  source_ref_id TEXT NOT NULL REFERENCES source_references(id),
  content_version TEXT NOT NULL DEFAULT '1.0.0',
  review_status TEXT NOT NULL DEFAULT 'verified',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assessment_attempts (
  id TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  score NUMERIC(5,2) NOT NULL,
  total_questions INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  answers_json JSONB NOT NULL,
  ai_assisted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS challenges (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  domain_id TEXT NOT NULL REFERENCES domains(id),
  skill_id TEXT NOT NULL REFERENCES skills(id),
  category TEXT NOT NULL,
  technologies_json JSONB NOT NULL,
  role TEXT NOT NULL,
  seniority TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  lab_type TEXT NOT NULL,
  runtime_profile TEXT NOT NULL,
  ai_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  time_limit_minutes INTEGER NOT NULL DEFAULT 45,
  objectives_json JSONB NOT NULL,
  instructions TEXT NOT NULL,
  expected_outcome TEXT NOT NULL,
  hints_json JSONB NOT NULL,
  model_solution TEXT NOT NULL,
  initial_files_json JSONB NOT NULL,
  verification_spec_json JSONB NOT NULL,
  tools_json JSONB NOT NULL,
  source_ref_id TEXT NOT NULL REFERENCES source_references(id),
  content_version TEXT NOT NULL DEFAULT '1.0.0',
  review_status TEXT NOT NULL DEFAULT 'verified'
);

CREATE TABLE IF NOT EXISTS lab_sessions (
  id TEXT PRIMARY KEY,
  challenge_id TEXT NOT NULL REFERENCES challenges(id),
  state TEXT NOT NULL,
  provider TEXT NOT NULL,
  lab_type TEXT NOT NULL,
  runtime_profile TEXT NOT NULL,
  workspace_path TEXT NOT NULL,
  resources_json JSONB NOT NULL,
  hint_level_used INTEGER NOT NULL DEFAULT 0,
  ai_assisted BOOLEAN NOT NULL DEFAULT FALSE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS verification_runs (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES lab_sessions(id) ON DELETE CASCADE,
  challenge_id TEXT NOT NULL REFERENCES challenges(id),
  correctness NUMERIC(5,2) NOT NULL,
  technical_quality NUMERIC(5,2) NOT NULL,
  security NUMERIC(5,2) NOT NULL,
  efficiency NUMERIC(5,2) NOT NULL,
  troubleshooting NUMERIC(5,2) NOT NULL,
  weighted_total NUMERIC(5,2) NOT NULL,
  outcome_classification TEXT NOT NULL,
  summary TEXT NOT NULL,
  passed BOOLEAN NOT NULL,
  ai_assisted BOOLEAN NOT NULL DEFAULT FALSE,
  checks_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS interview_sessions (
  id TEXT PRIMARY KEY,
  domain_id TEXT NOT NULL REFERENCES domains(id),
  role TEXT NOT NULL,
  seniority TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'full',
  total_turns INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL,
  current_turn INTEGER NOT NULL DEFAULT 1,
  overall_score NUMERIC(5,2),
  weaknesses_json JSONB,
  dimensions_json JSONB,
  report_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS interview_turns (
  id SERIAL PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
  turn_index INTEGER NOT NULL,
  question_type TEXT NOT NULL,
  prompt TEXT NOT NULL,
  rubric_json JSONB NOT NULL,
  user_answer TEXT,
  score NUMERIC(5,2),
  feedback TEXT,
  follow_up_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  industry TEXT NOT NULL,
  overview TEXT NOT NULL,
  key_systems_json JSONB NOT NULL,
  characters_json JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS investigations (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  format TEXT NOT NULL,
  series_name TEXT,
  series_order INTEGER,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  domain_id TEXT NOT NULL REFERENCES domains(id),
  assigned_role TEXT NOT NULL,
  severity TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'Medium',
  rh_course TEXT,
  rh_unit_number INTEGER,
  rh_unit_title TEXT,
  case_dir TEXT,
  briefing TEXT NOT NULL,
  incident_description TEXT NOT NULL,
  artifacts_json JSONB NOT NULL,
  timeline_json JSONB NOT NULL,
  tasks_json JSONB NOT NULL,
  expected_root_cause TEXT NOT NULL,
  rubric_keywords_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  linked_challenge_id TEXT
);

CREATE TABLE IF NOT EXISTS investigation_runs (
  id TEXT PRIMARY KEY,
  investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
  root_cause_submitted TEXT NOT NULL,
  remediation_submitted TEXT NOT NULL,
  decisions_json JSONB NOT NULL,
  report_json JSONB,
  score NUMERIC(5,2) NOT NULL,
  feedback TEXT NOT NULL,
  passed BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS investigation_hypotheses (
  id TEXT PRIMARY KEY,
  investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
  statement TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'proposed',
  evidence_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS investigation_notes (
  id SERIAL PRIMARY KEY,
  investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
  note_type TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_work_scenarios (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id),
  title TEXT NOT NULL,
  role TEXT NOT NULL,
  description TEXT NOT NULL,
  current_day INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active',
  shift_summary TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS work_tickets (
  id TEXT PRIMARY KEY,
  scenario_id TEXT NOT NULL REFERENCES daily_work_scenarios(id) ON DELETE CASCADE,
  day_introduced INTEGER NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  priority TEXT NOT NULL,
  requester TEXT NOT NULL,
  description TEXT NOT NULL,
  acceptance_criteria_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  resolution_notes TEXT,
  linked_challenge_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS daily_work_activities (
  id TEXT PRIMARY KEY,
  scenario_id TEXT NOT NULL REFERENCES daily_work_scenarios(id) ON DELETE CASCADE,
  day_introduced INTEGER NOT NULL,
  activity_type TEXT NOT NULL,
  title TEXT NOT NULL,
  stakeholder TEXT NOT NULL,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  response_notes TEXT
);

CREATE TABLE IF NOT EXISTS work_handovers (
  id SERIAL PRIMARY KEY,
  scenario_id TEXT NOT NULL REFERENCES daily_work_scenarios(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL,
  handover_notes TEXT NOT NULL,
  open_ticket_count INTEGER NOT NULL,
  completed_ticket_count INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS certifications (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  vendor TEXT NOT NULL,
  domain_id TEXT NOT NULL REFERENCES domains(id),
  description TEXT NOT NULL,
  official_guide_url TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS certification_versions (
  id TEXT PRIMARY KEY,
  certification_id TEXT NOT NULL REFERENCES certifications(id) ON DELETE CASCADE,
  version_label TEXT NOT NULL,
  status TEXT NOT NULL,
  released_date TEXT NOT NULL,
  notes TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_objectives (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES certification_versions(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  weight_percent INTEGER NOT NULL,
  skill_id TEXT NOT NULL REFERENCES skills(id),
  mastery_score NUMERIC(5,2) NOT NULL DEFAULT 40,
  mastery_tier TEXT NOT NULL DEFAULT 'unassessed',
  practical_challenge_id TEXT
);

CREATE TABLE IF NOT EXISTS certification_questions (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES certification_versions(id) ON DELETE CASCADE,
  objective_id TEXT NOT NULL REFERENCES exam_objectives(id) ON DELETE CASCADE,
  prompt TEXT NOT NULL,
  options_json JSONB NOT NULL,
  correct_answer_json JSONB NOT NULL,
  explanation TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'Medium'
);

CREATE TABLE IF NOT EXISTS certification_attempts (
  id TEXT PRIMARY KEY,
  version_id TEXT NOT NULL REFERENCES certification_versions(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  score NUMERIC(5,2) NOT NULL,
  duration_seconds INTEGER NOT NULL,
  objective_breakdown_json JSONB NOT NULL,
  readiness_verdict TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS revision_items (
  id TEXT PRIMARY KEY,
  skill_id TEXT NOT NULL REFERENCES skills(id),
  domain_id TEXT NOT NULL REFERENCES domains(id),
  topic TEXT NOT NULL,
  reason TEXT NOT NULL,
  priority TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  interval_days INTEGER NOT NULL DEFAULT 1,
  ease_factor NUMERIC(4,2) NOT NULL DEFAULT 2.5,
  due_at TIMESTAMPTZ NOT NULL,
  last_reviewed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS achievements (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  unlocked_at TIMESTAMPTZ,
  evidence TEXT
);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id TEXT PRIMARY KEY,
  context_type TEXT NOT NULL,
  context_id TEXT,
  role_mode TEXT NOT NULL,
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_messages (
  id SERIAL PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
  sender TEXT NOT NULL,
  help_level INTEGER,
  content TEXT NOT NULL,
  redacted_secrets_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_usage_records (
  id SERIAL PRIMARY KEY,
  model TEXT NOT NULL,
  help_level INTEGER NOT NULL,
  prompt_chars INTEGER NOT NULL,
  response_chars INTEGER NOT NULL,
  redacted_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id SERIAL PRIMARY KEY,
  event_type TEXT NOT NULL,
  actor TEXT NOT NULL,
  target TEXT,
  details_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lab_sessions_state_exp ON lab_sessions(state, expires_at);
CREATE INDEX IF NOT EXISTS idx_verification_runs_ch ON verification_runs(challenge_id, passed);
CREATE INDEX IF NOT EXISTS idx_score_history_domain ON score_history(domain_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_events_type ON audit_events(event_type, created_at DESC);
