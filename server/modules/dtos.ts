import type {
  ChallengeCategory,
  ChallengeDefinition,
  LabType,
  ProviderCapability,
  ReviewStatus,
  RuntimeProfile,
  SeniorityLevel,
} from '../../shared/types';
import { CATEGORY_SCORING_WEIGHTS } from '../labs/scoring';

/**
 * Strict Public DTO serializers.
 * NEVER spread `...row` on private DB entities, and NEVER return:
 *   - model_solution, expected_outcome, hints_json, verification_spec_json
 *   - correct_answer_json, rubric_keywords_json, explanation (before grading)
 *   - rubric_json (interviews)
 *   - expected_root_cause, rubric_keywords_json, answer-key.sealed (investigations)
 */

export function toPublicChallengeDto(
  row: Record<string, unknown>,
  capabilities: ProviderCapability[],
  completedByUser = false
): ChallengeDefinition {
  const profile = row.runtime_profile as RuntimeProfile;
  const cap = capabilities.find((c) => c.runtimeProfile === profile);
  const hints = JSON.parse((row.hints_json as string) || '[]') as string[];
  const category = row.category as ChallengeCategory;

  return {
    id: row.id as string,
    title: row.title as string,
    description: row.description as string,
    domainId: row.domain_id as ChallengeDefinition['domainId'],
    skillId: row.skill_id as string,
    category,
    technologies: JSON.parse((row.technologies_json as string) || '[]'),
    role: row.role as string,
    seniority: row.seniority as SeniorityLevel,
    difficulty: row.difficulty as ChallengeDefinition['difficulty'],
    labType: row.lab_type as LabType,
    runtimeProfile: profile,
    runtimeAvailable: cap ? cap.available : false,
    runtimeUnavailableReason: cap && !cap.available ? cap.detail : null,
    aiAllowed: Boolean(row.ai_allowed),
    timeLimitMinutes: Number(row.time_limit_minutes || 45),
    objectives: JSON.parse((row.objectives_json as string) || '[]'),
    instructions: row.instructions as string,
    hintsCount: hints.length,
    revealPolicy: 'after_completion',
    completedByUser,
    contentVersion: (row.content_version as string) || '1.0.0',
    reviewStatus: (row.review_status as ReviewStatus) || 'verified',
    weights: CATEGORY_SCORING_WEIGHTS[category] || CATEGORY_SCORING_WEIGHTS.debugging,
    tools: JSON.parse((row.tools_json as string) || '["terminal"]'),
    sourceRef: {
      id: row.source_ref_id as string,
      title: (row.source_title as string) || '',
      url: (row.source_url as string) || '',
      provider: (row.source_provider as string) || '',
      technologyVersion: (row.technology_version as string) || '',
      examVersion: (row.exam_version as string) || null,
      verifiedDate: (row.verified_date as string) || '',
      lastReviewedDate: (row.last_reviewed_date as string) || (row.verified_date as string) || '',
    },
  };
}

export function toPublicQuestionDto(row: Record<string, unknown>) {
  return {
    id: row.id as string,
    domain_id: row.domain_id as string,
    skill_id: row.skill_id as string,
    category: row.category as string,
    format: row.format as string,
    difficulty: row.difficulty as string,
    seniority: row.seniority as string,
    prompt: row.prompt as string,
    options: row.options_json ? (JSON.parse(row.options_json as string) as string[]) : null,
    source_title: row.source_title as string,
    source_url: row.source_url as string,
    source_provider: row.source_provider as string,
    content_version: row.content_version as string,
    review_status: row.review_status as string,
  };
}

export function toPublicInterviewSessionDto(
  session: Record<string, unknown>,
  turns: Array<Record<string, unknown>>
) {
  return {
    id: session.id as string,
    domain_id: session.domain_id as string,
    role: session.role as string,
    seniority: session.seniority as SeniorityLevel,
    mode: (session.mode as string) || 'full',
    status: session.status as 'in_progress' | 'completed',
    current_turn: Number(session.current_turn || 1),
    total_turns: Number(session.total_turns || 5),
    overall_score: session.overall_score ?? null,
    weaknesses: session.weaknesses_json ? JSON.parse(session.weaknesses_json as string) : [],
    dimensions: session.dimensions_json ? JSON.parse(session.dimensions_json as string) : null,
    report_summary: session.report_summary ?? null,
    created_at: session.created_at as string,
    updated_at: session.updated_at as string,
    turns: turns.map((t) => ({
      id: t.id as number,
      turn_index: t.turn_index as number,
      question_type: t.question_type as string,
      prompt: t.prompt as string,
      user_answer: (t.user_answer as string) ?? null,
      score: (t.score as number) ?? null,
      feedback: (t.feedback as string) ?? null,
      follow_up_reason: (t.follow_up_reason as string) ?? null,
      created_at: t.created_at as string,
      // Explicitly OMIT rubric_json
    })),
  };
}

export function toPublicInvestigationDto(row: Record<string, unknown>) {
  return {
    id: row.id as string,
    title: row.title as string,
    format: row.format as 'standalone' | 'case_series' | 'campaign',
    series_name: (row.series_name as string) ?? null,
    series_order: (row.series_order as number) ?? null,
    organization_id: row.organization_id as string,
    org_name: row.org_name as string,
    industry: row.industry as string,
    domain_id: row.domain_id as string,
    assigned_role: row.assigned_role as string,
    severity: row.severity as string,
    difficulty: (row.difficulty as string) || 'Medium',
    rh_course: (row.rh_course as string) ?? null,
    rh_unit_number: (row.rh_unit_number as number) ?? null,
    rh_unit_title: (row.rh_unit_title as string) ?? null,
    case_dir: (row.case_dir as string) ?? null,
    briefing: row.briefing as string,
    incident_description: row.incident_description as string,
    artifacts: JSON.parse((row.artifacts_json as string) || '[]'),
    timeline: JSON.parse((row.timeline_json as string) || '[]'),
    tasks: JSON.parse((row.tasks_json as string) || '[]'),
    status: row.status as string,
    linked_challenge_id: (row.linked_challenge_id as string) ?? null,
    // Explicitly OMIT expected_root_cause & rubric_keywords_json
  };
}

export function toPublicCertQuestionDto(row: Record<string, unknown>) {
  return {
    id: row.id as string,
    version_id: row.version_id as string,
    objective_id: row.objective_id as string,
    objective_code: (row.objective_code as string) || '',
    prompt: row.prompt as string,
    options: JSON.parse((row.options_json as string) || '[]') as string[],
    difficulty: (row.difficulty as string) || 'Medium',
    // Explicitly OMIT correct_answer_json & explanation
  };
}
