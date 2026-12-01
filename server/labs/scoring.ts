import type {
  ChallengeCategory,
  FiveCriteriaScores,
  LabSessionState,
  ScoringWeights,
  SeniorityLevel,
  VerificationCheckResult,
} from '../../shared/types';

export const CATEGORY_SCORING_WEIGHTS: Record<ChallengeCategory, ScoringWeights> = {
  debugging: {
    correctness: 0.3,
    technicalQuality: 0.15,
    security: 0.15,
    efficiency: 0.1,
    troubleshooting: 0.3,
  },
  build_architecture: {
    correctness: 0.3,
    technicalQuality: 0.3,
    security: 0.2,
    efficiency: 0.15,
    troubleshooting: 0.05,
  },
  security_ctf: {
    correctness: 0.25,
    technicalQuality: 0.15,
    security: 0.35,
    efficiency: 0.05,
    troubleshooting: 0.2,
  },
  database_optimization: {
    correctness: 0.3,
    technicalQuality: 0.2,
    security: 0.1,
    efficiency: 0.25,
    troubleshooting: 0.15,
  },
  qa_automation: {
    correctness: 0.35,
    technicalQuality: 0.25,
    security: 0.15,
    efficiency: 0.1,
    troubleshooting: 0.15,
  },
  performance: {
    correctness: 0.25,
    technicalQuality: 0.2,
    security: 0.1,
    efficiency: 0.3,
    troubleshooting: 0.15,
  },
  code_config: {
    correctness: 0.3,
    technicalQuality: 0.3,
    security: 0.2,
    efficiency: 0.1,
    troubleshooting: 0.1,
  },
};

export const VALID_SESSION_TRANSITIONS: Record<LabSessionState, LabSessionState[]> = {
  Requested: ['Provisioning', 'Failed', 'CleaningUp'],
  Provisioning: ['Preparing', 'Failed', 'CleaningUp'],
  Preparing: ['Ready', 'Failed', 'CleaningUp'],
  Ready: ['Active', 'Evaluating', 'Expired', 'CleaningUp'],
  Active: ['Evaluating', 'Expired', 'Failed', 'CleaningUp'],
  Evaluating: ['Completed', 'Active', 'Failed', 'CleaningUp'],
  Completed: ['Active', 'CleaningUp', 'Expired'],
  Expired: ['CleaningUp'],
  Failed: ['CleaningUp', 'Provisioning'],
  CleaningUp: ['Requested'],
};

export function canTransitionSessionState(from: LabSessionState, to: LabSessionState): boolean {
  return VALID_SESSION_TRANSITIONS[from]?.includes(to) ?? false;
}

export function evaluateFiveCriteria(
  checks: VerificationCheckResult[],
  category: ChallengeCategory,
  hasDiagnosticEvidence = false
): FiveCriteriaScores {
  const weights = CATEGORY_SCORING_WEIGHTS[category];

  const avgFor = (
    criterion: keyof Omit<FiveCriteriaScores, 'weightedTotal' | 'outcomeClassification' | 'summary'>
  ): number => {
    const relevant = checks.filter((c) => c.criterion === criterion);
    if (relevant.length === 0) {
      // Fall back to correctness pass rate if a criterion has no separate assertion
      const corr = checks.filter((c) => c.criterion === 'correctness');
      if (corr.length === 0) return 0;
      return Math.round((corr.filter((c) => c.passed).length / corr.length) * 100);
    }
    return Math.round((relevant.filter((c) => c.passed).length / relevant.length) * 100);
  };

  const correctness = avgFor('correctness');
  const technicalQuality = avgFor('technicalQuality');
  const security = avgFor('security');
  const efficiency = avgFor('efficiency');
  let troubleshooting = avgFor('troubleshooting');
  if (hasDiagnosticEvidence && troubleshooting < 60) {
    troubleshooting = Math.min(100, troubleshooting + 25);
  }

  const weightedTotal = Math.round(
    correctness * weights.correctness +
      technicalQuality * weights.technicalQuality +
      security * weights.security +
      efficiency * weights.efficiency +
      troubleshooting * weights.troubleshooting
  );

  let outcomeClassification: FiveCriteriaScores['outcomeClassification'];
  let summary: string;

  if (correctness >= 85 && security >= 80 && technicalQuality >= 75 && troubleshooting >= 70) {
    outcomeClassification = 'sound_solution';
    summary = 'Professionally sound resolution addressing root cause, quality, and security controls.';
  } else if (correctness >= 85 && security < 60) {
    outcomeClassification = 'insecure_working_solution';
    summary = 'Functional output achieved, but introduced or left unresolved security weaknesses.';
  } else if (correctness >= 85 && (technicalQuality < 60 || troubleshooting < 50)) {
    outcomeClassification = 'accidental_pass';
    summary = 'Target outcome passed, but quality or root-cause verification checks indicate brittle fixes.';
  } else if (weightedTotal >= 45 || correctness >= 40) {
    outcomeClassification = 'partial_solution';
    summary = 'Partial remediation completed; remaining verification checks require attention.';
  } else if (troubleshooting >= 50 || hasDiagnosticEvidence) {
    outcomeClassification = 'diagnostic_progress';
    summary = 'Outcome failed, yet diagnostic investigation and troubleshooting steps demonstrated valid reasoning.';
  } else {
    outcomeClassification = 'failed';
    summary = 'Verification checks did not meet required technical objectives.';
  }

  return {
    correctness,
    technicalQuality,
    security,
    efficiency,
    troubleshooting,
    weightedTotal,
    outcomeClassification,
    summary,
  };
}

export function computeNextRevisionSchedule(
  previousIntervalDays: number,
  easeFactor: number,
  scorePercent: number
): { nextIntervalDays: number; nextEaseFactor: number; dueAtIso: string } {
  // SM-2 adapted for 0-100 technical competence score
  const quality = scorePercent >= 90 ? 5 : scorePercent >= 75 ? 4 : scorePercent >= 60 ? 3 : scorePercent >= 40 ? 2 : 1;
  const nextEase = Math.max(
    1.3,
    Number((easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))).toFixed(2))
  );

  let nextIntervalDays: number;
  if (quality < 3) {
    nextIntervalDays = 1;
  } else if (previousIntervalDays <= 1) {
    nextIntervalDays = 3;
  } else if (previousIntervalDays <= 3) {
    nextIntervalDays = 7;
  } else {
    nextIntervalDays = Math.round(previousIntervalDays * nextEase);
  }

  const due = new Date(Date.now() + nextIntervalDays * 24 * 60 * 60 * 1000);
  return {
    nextIntervalDays,
    nextEaseFactor: nextEase,
    dueAtIso: due.toISOString(),
  };
}

export function deriveCareerRank(domainScores: number[]): {
  level: SeniorityLevel;
  averageMastery: number;
  systemRank: 'E' | 'D' | 'C' | 'B' | 'A' | 'S';
} {
  if (domainScores.length === 0) {
    return { level: 'Junior', averageMastery: 0, systemRank: 'E' };
  }
  const avg = Math.round(domainScores.reduce((a, b) => a + b, 0) / domainScores.length);
  if (avg >= 88) return { level: 'Lead', averageMastery: avg, systemRank: 'S' };
  if (avg >= 78) return { level: 'Lead', averageMastery: avg, systemRank: 'A' };
  if (avg >= 66) return { level: 'Senior', averageMastery: avg, systemRank: 'B' };
  if (avg >= 50) return { level: 'Mid-Level', averageMastery: avg, systemRank: 'C' };
  if (avg >= 30) return { level: 'Junior', averageMastery: avg, systemRank: 'D' };
  return { level: 'Junior', averageMastery: avg, systemRank: 'E' };
}

export function redactSecrets(input: string): { redacted: string; redactedCount: number } {
  let count = 0;
  let out = input;

  const patterns: Array<[RegExp, string]> = [
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]'],
    [/\bAIza[0-9A-Za-z\-_]{20,}\b/g, '[REDACTED_GOOGLE_API_KEY]'],
    [/\bsk-[A-Za-z0-9\-_]{16,}\b/g, '[REDACTED_API_KEY]'],
    [/\bAKIA[0-9A-Z]{16}\b/g, '[REDACTED_AWS_ACCESS_KEY]'],
    [/\bghp_[0-9A-Za-z]{20,}\b/g, '[REDACTED_GITHUB_TOKEN]'],
    [/(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED_TOKEN]'],
    [/((?:password|passwd|pwd|secret|api_key|apikey|token|db_pass)\s*[:=]\s*["']?)[^\s"';\n]+(["']?)/gi, '$1[REDACTED_SECRET]$2'],
    [/([a-z]+:\/\/[^:\s/]+:)[^@\s]+(@[^\s]+)/gi, '$1[REDACTED_CREDENTIAL]$2'],
  ];

  for (const [regex, replacement] of patterns) {
    out = out.replace(regex, (...args) => {
      count += 1;
      // Handle capture-group replacements safely
      return replacement
        .replace('$1', typeof args[1] === 'string' ? args[1] : '')
        .replace('$2', typeof args[2] === 'string' ? args[2] : '');
    });
  }

  return { redacted: out, redactedCount: count };
}
