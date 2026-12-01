export type DomainId =
  | 'devops'
  | 'devsecops'
  | 'platform-engineering'
  | 'system-administrator'
  | 'linux'
  | 'cloud-computing'
  | 'sre'
  | 'database-engineering'
  | 'software-testing-qa';

export type SeniorityLevel = 'Junior' | 'Mid-Level' | 'Senior' | 'Lead';

export type LabType = 'preconfigured' | 'build_from_scratch' | 'hybrid';

export type RuntimeProfile =
  | 'sandbox_linux'
  | 'database'
  | 'docker'
  | 'kubernetes_ns'
  | 'kubernetes_dedicated'
  | 'vm_linux';

export type LabSessionState =
  | 'Requested'
  | 'Provisioning'
  | 'Preparing'
  | 'Ready'
  | 'Active'
  | 'Evaluating'
  | 'Completed'
  | 'Expired'
  | 'Failed'
  | 'CleaningUp';

export type ChallengeCategory =
  | 'debugging'
  | 'build_architecture'
  | 'security_ctf'
  | 'database_optimization'
  | 'qa_automation'
  | 'performance'
  | 'code_config';

export type ReviewStatus = 'verified' | 'draft';

export type HelpLevel = 1 | 2 | 3 | 4 | 5;

export type AIRole =
  | 'Technical Mentor'
  | 'Interview Partner'
  | 'Lab Assistant'
  | 'Investigation Partner'
  | 'Code Reviewer'
  | 'Performance Analyst';

export type ObjectiveMasteryTier =
  | 'unassessed'
  | 'weak'
  | 'developing'
  | 'demonstrated'
  | 'verified_practical';

export interface ScoringWeights {
  correctness: number;
  technicalQuality: number;
  security: number;
  efficiency: number;
  troubleshooting: number;
}

export interface FiveCriteriaScores {
  correctness: number;
  technicalQuality: number;
  security: number;
  efficiency: number;
  troubleshooting: number;
  weightedTotal: number;
  outcomeClassification:
    | 'sound_solution'
    | 'accidental_pass'
    | 'partial_solution'
    | 'insecure_working_solution'
    | 'diagnostic_progress'
    | 'failed';
  summary: string;
}

export interface DomainInfo {
  id: DomainId;
  name: string;
  slug: string;
  description: string;
  specializationScore: number;
  skillCount: number;
}

export interface SkillInfo {
  id: string;
  name: string;
  category: string;
  masteryScore: number;
  attemptsCount: number;
  lastPracticedAt: string | null;
  domainIds: DomainId[];
}

export interface SourceReference {
  id: string;
  title: string;
  url: string;
  provider: string;
  technologyVersion: string;
  examVersion: string | null;
  verifiedDate: string;
  lastReviewedDate: string;
}

export interface ChallengeDefinition {
  id: string;
  title: string;
  description: string;
  domainId: DomainId;
  skillId: string;
  category: ChallengeCategory;
  technologies: string[];
  role: string;
  seniority: SeniorityLevel;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert';
  labType: LabType;
  runtimeProfile: RuntimeProfile;
  runtimeAvailable: boolean;
  runtimeUnavailableReason?: string | null;
  aiAllowed: boolean;
  timeLimitMinutes: number;
  objectives: string[];
  instructions: string;
  hintsCount: number;
  revealPolicy: 'after_completion';
  completedByUser?: boolean;
  sourceRef: SourceReference;
  contentVersion: string;
  reviewStatus: ReviewStatus;
  weights: ScoringWeights;
  tools: Array<'terminal' | 'editor' | 'files' | 'logs' | 'database' | 'preview' | 'monitoring'>;
}

export interface LabSessionInfo {
  id: string;
  challengeId: string;
  state: LabSessionState;
  provider: string;
  labType: LabType;
  runtimeProfile: RuntimeProfile;
  workspacePath: string;
  isolationMode?: 'unshare_chroot' | 'docker_container' | 'k8s_namespace' | 'kvm_vm' | 'sqlite_sandbox';
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
  resources: {
    cpuLimit: string;
    memoryLimitMb: number;
    timeoutMinutes: number;
  };
  lastVerification?: VerificationRunResult | null;
}

export interface VerificationCheckResult {
  id: string;
  label: string;
  criterion: keyof Omit<FiveCriteriaScores, 'weightedTotal' | 'outcomeClassification' | 'summary'>;
  passed: boolean;
  details: string;
}

export interface VerificationRunResult {
  id: string;
  sessionId: string;
  challengeId: string;
  passed: boolean;
  aiAssisted: boolean;
  scores: FiveCriteriaScores;
  checks: VerificationCheckResult[];
  createdAt: string;
}

export interface ProviderCapability {
  provider: string;
  runtimeProfile: RuntimeProfile;
  available: boolean;
  mode: 'live_namespace_sandbox' | 'live_sandbox' | 'host_daemon_active' | 'host_daemon_unavailable';
  detail: string;
}
