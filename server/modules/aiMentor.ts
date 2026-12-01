import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { AIRole, HelpLevel } from '../../shared/types';
import { getDb } from '../db/database';
import { redactSecrets } from '../labs/scoring';
import { logAuditEvent } from './audit';

export interface AIProviderRequest {
  model: string;
  systemInstruction: string;
  prompt: string;
}

export interface AIProvider {
  readonly name: string;
  isConfigured(): boolean;
  generate(request: AIProviderRequest): Promise<string>;
}

const HELP_LEVEL_PROMPTS: Record<HelpLevel, string> = {
  1: 'Level 1 (Nudge): Give ONLY a subtle 1-2 sentence diagnostic nudge pointing where to look. Do NOT give commands or solutions.',
  2: 'Level 2 (Hint): Provide a focused technical direction or diagnostic concept without writing the fix.',
  3: 'Level 3 (Guidance): Break the problem down into logical investigation checkpoints without solving the task for the user.',
  4: 'Level 4 (Step-by-Step): Provide structured step-by-step troubleshooting guidance while explaining the reasoning behind each step.',
  5: 'Level 5 (Full Explanation): Explain the root cause, complete remediation rationale, safer alternatives, and common operational mistakes.',
};

export function getConfiguredAIModel(): string {
  return process.env.AI_MODEL?.trim() || 'gemini-4-hydrogen';
}

class GeminiAIProvider implements AIProvider {
  readonly name = 'google-genai';

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  }

  async generate(request: AIProviderRequest): Promise<string> {
    const key = process.env.GEMINI_API_KEY?.trim();
    if (!key) {
      throw new Error('GEMINI_API_KEY_NOT_CONFIGURED');
    }
    const client = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    const response = await client.models.generateContent({
      model: request.model,
      contents: request.prompt,
      config: {
        systemInstruction: request.systemInstruction,
      },
    });
    return (response.text || 'No response text generated.').trim();
  }
}

let activeAIProvider: AIProvider = new GeminiAIProvider();

export function setAIProviderForTests(provider: AIProvider): void {
  activeAIProvider = provider;
}

export function resetAIProvider(): void {
  activeAIProvider = new GeminiAIProvider();
}

function isQuotaError(message: string): boolean {
  return /429|RESOURCE_EXHAUSTED|quota/i.test(message);
}

function isTransientError(message: string): boolean {
  return /500|502|503|504|ECONNRESET|ETIMEDOUT|timeout|fetch failed/i.test(message);
}

export function getAIStatus() {
  const db = getDb();
  const settings = db
    .prepare('SELECT ai_enabled, ai_daily_limit FROM user_settings WHERE id = 1')
    .get() as { ai_enabled: number; ai_daily_limit: number } | undefined;

  const todayUsage = db
    .prepare(
      "SELECT COUNT(*) as c FROM ai_usage_records WHERE date(created_at) = date('now') AND status = 'ok'"
    )
    .get() as { c: number };

  const keyConfigured = activeAIProvider.isConfigured();
  const dailyLimit = settings?.ai_daily_limit ?? 60;
  const usedToday = todayUsage?.c ?? 0;
  const model = getConfiguredAIModel();

  return {
    keyConfigured,
    provider: activeAIProvider.name,
    enabledByOwner: Boolean(settings?.ai_enabled ?? 1),
    dailyLimit,
    usedToday,
    remainingToday: Math.max(0, dailyLimit - usedToday),
    available: keyConfigured && Boolean(settings?.ai_enabled ?? 1) && usedToday < dailyLimit,
    model,
  };
}

export async function askAIMentor(params: {
  conversationId?: string;
  contextType: 'general' | 'lab' | 'assessment' | 'interview' | 'investigation' | 'daily_work' | 'certification';
  contextId?: string;
  roleMode: AIRole;
  helpLevel: HelpLevel;
  userMessage: string;
  contextSnippet?: string;
}): Promise<{
  conversationId: string;
  reply: string;
  redactedSecretsCount: number;
  status: 'ok' | 'unavailable' | 'quota_exceeded' | 'disabled_for_challenge' | 'error';
  errorMessage?: string;
}> {
  const db = getDb();
  const aiStatus = getAIStatus();
  const model = aiStatus.model;

  if (params.contextType === 'lab' && params.contextId) {
    const ch = db
      .prepare('SELECT ai_allowed FROM challenges WHERE id = ?')
      .get(params.contextId) as { ai_allowed: number } | undefined;
    if (ch && ch.ai_allowed === 0) {
      return {
        conversationId: params.conversationId || '',
        reply: '',
        redactedSecretsCount: 0,
        status: 'disabled_for_challenge',
        errorMessage: 'AI Mentor is disabled for this independent verification challenge.',
      };
    }
  }

  // Strictly redact secrets BEFORE storing or transmitting
  const msgRedacted = redactSecrets(params.userMessage);
  const ctxRedacted = redactSecrets(params.contextSnippet || '');
  const totalRedacted = msgRedacted.redactedCount + ctxRedacted.redactedCount;

  let conversationId = params.conversationId;
  if (!conversationId) {
    conversationId = `conv-${crypto.randomBytes(6).toString('hex')}`;
    db.prepare(
      'INSERT INTO ai_conversations (id, context_type, context_id, role_mode, title) VALUES (?, ?, ?, ?, ?)'
    ).run(
      conversationId,
      params.contextType,
      params.contextId || null,
      params.roleMode,
      `${params.roleMode}: ${msgRedacted.redacted.slice(0, 48)}`
    );
  }

  db.prepare(
    "INSERT INTO ai_messages (conversation_id, sender, help_level, content, redacted_secrets_count) VALUES (?, 'user', ?, ?, ?)"
  ).run(conversationId, params.helpLevel, msgRedacted.redacted, totalRedacted);

  if (params.contextType === 'lab' && params.contextId) {
    db.prepare(
      "UPDATE lab_sessions SET ai_assisted = 1, hint_level_used = MAX(hint_level_used, ?) WHERE challenge_id = ? AND state IN ('Ready', 'Active')"
    ).run(params.helpLevel, params.contextId);
  }

  if (!aiStatus.enabledByOwner) {
    return {
      conversationId,
      reply: '',
      redactedSecretsCount: totalRedacted,
      status: 'unavailable',
      errorMessage: 'AI Mentor is paused in Settings. Core platform assessments and labs remain active.',
    };
  }

  if (aiStatus.remainingToday <= 0) {
    return {
      conversationId,
      reply: '',
      redactedSecretsCount: totalRedacted,
      status: 'quota_exceeded',
      errorMessage: 'Daily AI Mentor quota reached. Continue working independently or adjust daily quota in Settings.',
    };
  }

  if (!activeAIProvider.isConfigured()) {
    return {
      conversationId,
      reply: '',
      redactedSecretsCount: totalRedacted,
      status: 'unavailable',
      errorMessage: 'AI provider API key is not configured on the server. All labs, assessments, and simulations remain fully usable offline without AI.',
    };
  }

  const systemInstruction = [
    `You are ARCHON's ${params.roleMode}, an engineering mentor for DevOps, DevSecOps, Platform Engineering, SysAdmin, Linux, Cloud, SRE, Databases, and QA.`,
    HELP_LEVEL_PROMPTS[params.helpLevel],
    'Never fabricate verification results. Never instruct the user to bypass security controls or disable verification.',
    'Keep responses concise, technical, and strictly grounded in official engineering practices.',
  ].join('\n');

  const promptContent = ctxRedacted.redacted
    ? `Sanitized Technical Context:\n${ctxRedacted.redacted.slice(0, 3500)}\n\nOperator Question:\n${msgRedacted.redacted}`
    : msgRedacted.redacted;

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const replyText = await activeAIProvider.generate({
        model,
        systemInstruction,
        prompt: promptContent,
      });

      db.prepare(
        "INSERT INTO ai_messages (conversation_id, sender, help_level, content, redacted_secrets_count) VALUES (?, 'assistant', ?, ?, ?)"
      ).run(conversationId, params.helpLevel, replyText, totalRedacted);

      db.prepare(
        "INSERT INTO ai_usage_records (model, help_level, prompt_chars, response_chars, redacted_count, status) VALUES (?, ?, ?, ?, ?, 'ok')"
      ).run(model, params.helpLevel, promptContent.length, replyText.length, totalRedacted);

      logAuditEvent(db, 'ai.mentor_query', 'owner', conversationId, {
        roleMode: params.roleMode,
        helpLevel: params.helpLevel,
        redactedCount: totalRedacted,
        model,
      });

      return {
        conversationId,
        reply: replyText,
        redactedSecretsCount: totalRedacted,
        status: 'ok',
      };
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do NOT retry on quota errors (Sec 11/16 requirement)
      if (isQuotaError(msg) || !isTransientError(msg)) {
        break;
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  const errMsg = lastErr instanceof Error ? lastErr.message : 'Upstream AI provider error';
  const quotaHit = isQuotaError(errMsg);

  db.prepare(
    'INSERT INTO ai_usage_records (model, help_level, prompt_chars, response_chars, redacted_count, status) VALUES (?, ?, ?, 0, ?, ?)'
  ).run(model, params.helpLevel, promptContent.length, totalRedacted, quotaHit ? 'quota_exceeded' : 'error');

  return {
    conversationId,
    reply: '',
    redactedSecretsCount: totalRedacted,
    status: quotaHit ? 'quota_exceeded' : 'error',
    errorMessage: quotaHit
      ? 'Cloud AI quota exhausted. You can continue all labs, assessments, and investigations independently without AI.'
      : `AI Mentor request failed: ${errMsg}`,
  };
}
