import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

let dbInstance: DatabaseSync | null = null;

export function getDatabasePath(): string {
  return path.resolve(process.env.DATABASE_PATH || './data/archon.db');
}

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dbPath = getDatabasePath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  runMigrations(db);
  dbInstance = db;
  return db;
}

export function resetDbForTests(customPath?: string): DatabaseSync {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  if (customPath) {
    process.env.DATABASE_PATH = customPath;
  }
  return getDb();
}

function runMigrations(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      owner_name TEXT NOT NULL DEFAULT 'Operator',
      primary_role TEXT NOT NULL DEFAULT 'DevOps Engineer',
      password_hash TEXT,
      locale TEXT NOT NULL DEFAULT 'en',
      direction TEXT NOT NULL DEFAULT 'ltr',
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      ai_daily_limit INTEGER NOT NULL DEFAULT 60,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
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
      mastery_score REAL NOT NULL DEFAULT 45,
      attempts_count INTEGER NOT NULL DEFAULT 0,
      last_practiced_at TEXT
    );

    CREATE TABLE IF NOT EXISTS domain_skills (
      domain_id TEXT NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
      skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
      weight REAL NOT NULL DEFAULT 1.0,
      PRIMARY KEY (domain_id, skill_id)
    );

    CREATE TABLE IF NOT EXISTS score_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain_id TEXT NOT NULL,
      skill_id TEXT,
      score REAL NOT NULL,
      source_type TEXT NOT NULL,
      ai_assisted INTEGER NOT NULL DEFAULT 0,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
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
      category TEXT NOT NULL,
      format TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      seniority TEXT NOT NULL,
      prompt TEXT NOT NULL,
      options_json TEXT,
      correct_answer_json TEXT NOT NULL,
      explanation TEXT NOT NULL,
      rubric_keywords_json TEXT NOT NULL,
      source_ref_id TEXT NOT NULL REFERENCES source_references(id),
      content_version TEXT NOT NULL DEFAULT '1.0.0',
      review_status TEXT NOT NULL DEFAULT 'verified',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assessment_attempts (
      id TEXT PRIMARY KEY,
      domain_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      score REAL NOT NULL,
      total_questions INTEGER NOT NULL,
      correct_count INTEGER NOT NULL,
      answers_json TEXT NOT NULL,
      ai_assisted INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS challenges (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      domain_id TEXT NOT NULL REFERENCES domains(id),
      skill_id TEXT NOT NULL REFERENCES skills(id),
      category TEXT NOT NULL,
      technologies_json TEXT NOT NULL,
      role TEXT NOT NULL,
      seniority TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      lab_type TEXT NOT NULL,
      runtime_profile TEXT NOT NULL,
      ai_allowed INTEGER NOT NULL DEFAULT 1,
      time_limit_minutes INTEGER NOT NULL DEFAULT 45,
      objectives_json TEXT NOT NULL,
      instructions TEXT NOT NULL,
      expected_outcome TEXT NOT NULL,
      hints_json TEXT NOT NULL,
      model_solution TEXT NOT NULL,
      initial_files_json TEXT NOT NULL,
      verification_spec_json TEXT NOT NULL,
      tools_json TEXT NOT NULL,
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
      resources_json TEXT NOT NULL,
      hint_level_used INTEGER NOT NULL DEFAULT 0,
      ai_assisted INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS verification_runs (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES lab_sessions(id) ON DELETE CASCADE,
      challenge_id TEXT NOT NULL REFERENCES challenges(id),
      correctness REAL NOT NULL,
      technical_quality REAL NOT NULL,
      security REAL NOT NULL,
      efficiency REAL NOT NULL,
      troubleshooting REAL NOT NULL,
      weighted_total REAL NOT NULL,
      outcome_classification TEXT NOT NULL,
      summary TEXT NOT NULL,
      passed INTEGER NOT NULL,
      ai_assisted INTEGER NOT NULL DEFAULT 0,
      checks_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS interview_sessions (
      id TEXT PRIMARY KEY,
      domain_id TEXT NOT NULL REFERENCES domains(id),
      role TEXT NOT NULL,
      seniority TEXT NOT NULL,
      status TEXT NOT NULL,
      current_turn INTEGER NOT NULL DEFAULT 1,
      overall_score REAL,
      weaknesses_json TEXT,
      report_summary TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS interview_turns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
      turn_index INTEGER NOT NULL,
      question_type TEXT NOT NULL,
      prompt TEXT NOT NULL,
      rubric_json TEXT NOT NULL,
      user_answer TEXT,
      score REAL,
      feedback TEXT,
      follow_up_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      industry TEXT NOT NULL,
      overview TEXT NOT NULL,
      key_systems_json TEXT NOT NULL,
      characters_json TEXT NOT NULL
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
      briefing TEXT NOT NULL,
      incident_description TEXT NOT NULL,
      artifacts_json TEXT NOT NULL,
      timeline_json TEXT NOT NULL,
      tasks_json TEXT NOT NULL,
      expected_root_cause TEXT NOT NULL,
      rubric_keywords_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      linked_challenge_id TEXT
    );

    CREATE TABLE IF NOT EXISTS investigation_runs (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      root_cause_submitted TEXT NOT NULL,
      remediation_submitted TEXT NOT NULL,
      decisions_json TEXT NOT NULL,
      score REAL NOT NULL,
      feedback TEXT NOT NULL,
      passed INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
      acceptance_criteria_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      resolution_notes TEXT,
      linked_challenge_id TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS work_handovers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      scenario_id TEXT NOT NULL REFERENCES daily_work_scenarios(id) ON DELETE CASCADE,
      day_number INTEGER NOT NULL,
      handover_notes TEXT NOT NULL,
      open_ticket_count INTEGER NOT NULL,
      completed_ticket_count INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
      mastery_score REAL NOT NULL DEFAULT 40
    );

    CREATE TABLE IF NOT EXISTS certification_attempts (
      id TEXT PRIMARY KEY,
      version_id TEXT NOT NULL REFERENCES certification_versions(id) ON DELETE CASCADE,
      mode TEXT NOT NULL,
      score REAL NOT NULL,
      duration_seconds INTEGER NOT NULL,
      objective_breakdown_json TEXT NOT NULL,
      readiness_verdict TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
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
      ease_factor REAL NOT NULL DEFAULT 2.5,
      due_at TEXT NOT NULL,
      last_reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS achievements (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      unlocked INTEGER NOT NULL DEFAULT 0,
      unlocked_at TEXT,
      evidence TEXT
    );

    CREATE TABLE IF NOT EXISTS ai_conversations (
      id TEXT PRIMARY KEY,
      context_type TEXT NOT NULL,
      context_id TEXT,
      role_mode TEXT NOT NULL,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id TEXT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
      sender TEXT NOT NULL,
      help_level INTEGER,
      content TEXT NOT NULL,
      redacted_secrets_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS ai_usage_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model TEXT NOT NULL,
      help_level INTEGER NOT NULL,
      prompt_chars INTEGER NOT NULL,
      response_chars INTEGER NOT NULL,
      redacted_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      actor TEXT NOT NULL,
      target TEXT,
      details_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS revoked_session_tokens (
      jti TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      revoked_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS domain_technologies (
      id TEXT PRIMARY KEY,
      domain_id TEXT NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      subskills_json TEXT NOT NULL,
      official_url TEXT NOT NULL,
      coverage_status TEXT NOT NULL DEFAULT 'covered'
    );

    CREATE TABLE IF NOT EXISTS investigation_hypotheses (
      id TEXT PRIMARY KEY,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      statement TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'proposed',
      evidence_ref TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS investigation_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      investigation_id TEXT NOT NULL REFERENCES investigations(id) ON DELETE CASCADE,
      note_type TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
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

    CREATE TABLE IF NOT EXISTS certification_questions (
      id TEXT PRIMARY KEY,
      version_id TEXT NOT NULL REFERENCES certification_versions(id) ON DELETE CASCADE,
      objective_id TEXT NOT NULL REFERENCES exam_objectives(id) ON DELETE CASCADE,
      prompt TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_answer_json TEXT NOT NULL,
      explanation TEXT NOT NULL,
      difficulty TEXT NOT NULL DEFAULT 'Medium'
    );
  `);

  const safeAddColumn = (table: string, colDef: string) => {
    try {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${colDef};`);
    } catch {
      // Column already exists
    }
  };

  safeAddColumn('interview_sessions', "total_turns INTEGER NOT NULL DEFAULT 5");
  safeAddColumn('interview_sessions', "mode TEXT NOT NULL DEFAULT 'full'");
  safeAddColumn('interview_sessions', 'dimensions_json TEXT');
  safeAddColumn('investigations', 'rh_course TEXT');
  safeAddColumn('investigations', 'rh_unit_number INTEGER');
  safeAddColumn('investigations', 'rh_unit_title TEXT');
  safeAddColumn('investigations', "difficulty TEXT NOT NULL DEFAULT 'Medium'");
  safeAddColumn('investigations', 'case_dir TEXT');
  safeAddColumn('investigation_runs', 'report_json TEXT');
  safeAddColumn('exam_objectives', "mastery_tier TEXT NOT NULL DEFAULT 'unassessed'");
  safeAddColumn('exam_objectives', 'practical_challenge_id TEXT');
  safeAddColumn('questions', 'objective_id TEXT');
}

