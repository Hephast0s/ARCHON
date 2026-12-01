import crypto from 'node:crypto';
import type http from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import { getDb } from '../db/database';
import { logAuditEvent } from './audit';

const DEV_EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
const COOKIE_NAME = 'archon_session';
const MIN_PROD_SECRET_LEN = 32;

export function assertAuthSecurityConfig(): void {
  const isProd = process.env.NODE_ENV === 'production';
  const configured = process.env.SESSION_SECRET?.trim() || '';
  if (isProd && configured.length < MIN_PROD_SECRET_LEN) {
    throw new Error(
      `FATAL SECURITY CONFIG: SESSION_SECRET must be set to at least ${MIN_PROD_SECRET_LEN} characters in production mode (NODE_ENV=production). Refusing to boot with an ephemeral fallback secret.`
    );
  }
}

export function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim() || '';
  if (process.env.NODE_ENV === 'production') {
    if (configured.length < MIN_PROD_SECRET_LEN) {
      throw new Error(
        `SESSION_SECRET missing or shorter than ${MIN_PROD_SECRET_LEN} chars in production mode.`
      );
    }
    return configured;
  }
  return configured.length >= 16 ? configured : DEV_EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  const expected = Buffer.from(hex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

interface SessionPayload {
  sub: 'owner';
  iat: number;
  exp: number;
  jti: string;
}

export function signSessionToken(ttlSeconds = 60 * 60 * 12): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: 'owner',
    iat: now,
    exp: now + ttlSeconds,
    jti: crypto.randomBytes(16).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function parseAndVerifySessionPayload(token: string | undefined | null): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  let secret: string;
  try {
    secret = getSessionSecret();
  } catch {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SessionPayload>;
    if (payload.sub !== 'owner' || !payload.exp || !payload.jti || !payload.iat) return null;
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp <= now) return null;

    // Enforce revocation list
    const db = getDb();
    const revoked = db
      .prepare('SELECT jti FROM revoked_session_tokens WHERE jti = ?')
      .get(payload.jti) as { jti: string } | undefined;
    if (revoked) return null;

    return payload as SessionPayload;
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string | undefined | null): boolean {
  return parseAndVerifySessionPayload(token) !== null;
}

export function revokeSessionToken(token: string | undefined | null): boolean {
  const payload = parseAndVerifySessionPayload(token);
  if (!payload) return false;
  const db = getDb();
  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM revoked_session_tokens WHERE expires_at < ?').run(now);
  db.prepare(
    'INSERT OR IGNORE INTO revoked_session_tokens (jti, expires_at) VALUES (?, ?)'
  ).run(payload.jti, payload.exp);
  return true;
}

export function rotateSessionToken(oldToken: string | undefined | null): string | null {
  const payload = parseAndVerifySessionPayload(oldToken);
  if (!payload) return null;
  revokeSessionToken(oldToken);
  const next = signSessionToken();
  logAuditEvent(getDb(), 'auth.session_rotated', 'owner', payload.jti, {});
  return next;
}

// Short-lived single-use terminal WebSocket tickets
const terminalTickets = new Map<string, { sessionId: string; expiresAt: number }>();

export function issueTerminalTicket(sessionId: string): string {
  const now = Date.now();
  for (const [k, v] of terminalTickets.entries()) {
    if (v.expiresAt < now) terminalTickets.delete(k);
  }
  const ticket = crypto.randomBytes(24).toString('base64url');
  terminalTickets.set(ticket, { sessionId, expiresAt: now + 60_000 });
  return ticket;
}

export function consumeTerminalTicket(ticket: string | null, expectedSessionId: string): boolean {
  if (!ticket) return false;
  const entry = terminalTickets.get(ticket);
  terminalTickets.delete(ticket);
  if (!entry) return false;
  if (entry.expiresAt < Date.now()) return false;
  return entry.sessionId === expectedSessionId;
}

// Rate limiter for auth routes
const authAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  if (authAttempts.size > 500) {
    for (const [k, v] of authAttempts.entries()) {
      if (v.resetAt < now) authAttempts.delete(k);
    }
  }
  const entry = authAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    authAttempts.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 15) return false;
  entry.count += 1;
  return true;
}

export function getAuthSetupState(): {
  needsClaim: boolean;
  envPasscodeConfigured: boolean;
} {
  const envPass = process.env.OWNER_PASSWORD?.trim();
  if (envPass && envPass.length > 0) {
    return { needsClaim: false, envPasscodeConfigured: true };
  }
  const db = getDb();
  const row = db
    .prepare('SELECT password_hash FROM user_settings WHERE id = 1')
    .get() as { password_hash: string | null } | undefined;
  return {
    needsClaim: !row?.password_hash,
    envPasscodeConfigured: false,
  };
}

export function setAuthCookie(res: Response, token: string): void {
  const cookieAttrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=43200',
  ];
  if (process.env.NODE_ENV === 'production' || process.env.APP_URL?.startsWith('https://')) {
    cookieAttrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    cookieAttrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', cookieAttrs.join('; '));
}

export function clearAuthCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0; SameSite=Lax`
  );
}

export function extractRequestToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  const cookieToken = req.cookies?.[COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  return null;
}

export function validateSameHostOrigin(
  originHeader: string | undefined,
  refererHeader: string | undefined,
  hostHeader: string | undefined
): boolean {
  if (!hostHeader) return false;
  const candidate = originHeader || refererHeader;
  if (!candidate) return false;
  try {
    const parsedHost = new URL(candidate).host;
    return parsedHost === hostHeader;
  } catch {
    return false;
  }
}

export function validateWebSocketOrigin(request: http.IncomingMessage): boolean {
  const host = (request.headers['x-forwarded-host'] as string) || request.headers.host;
  const origin = request.headers.origin;
  if (!host) return false;
  if (!origin) {
    // Allow non-browser CLI/test clients when valid ticket is supplied ONLY in dev/test; enforce in browser
    return process.env.NODE_ENV !== 'production';
  }
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function requireOwnerAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractRequestToken(req);
  if (!verifySessionToken(token)) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  // Strict CSRF Origin/Referer validation when authenticating via cookies on state-changing requests
  const usingBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  if (!usingBearer && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    if (!validateSameHostOrigin(req.headers.origin, req.headers.referer, host)) {
      logAuditEvent(getDb(), 'security.csrf_blocked', 'unknown', req.path, {
        origin: req.headers.origin || null,
        host: host || null,
      });
      res.status(403).json({ error: 'CSRF origin verification failed' });
      return;
    }
  }

  next();
}

export function verifyOwnerCredentials(password: string): boolean {
  const envPass = process.env.OWNER_PASSWORD?.trim();
  if (envPass && envPass.length > 0) {
    const a = Buffer.from(password);
    const b = Buffer.from(envPass);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const db = getDb();
  const row = db
    .prepare('SELECT password_hash FROM user_settings WHERE id = 1')
    .get() as { password_hash: string | null } | undefined;
  if (!row?.password_hash) return false;
  return verifyPassword(password, row.password_hash);
}

export function claimInitialOwnerPassword(password: string, ownerName?: string): { ok: boolean; error?: string } {
  const state = getAuthSetupState();
  if (!state.needsClaim) {
    return { ok: false, error: 'Owner password already configured' };
  }
  if (password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters' };
  }
  const db = getDb();
  const hash = hashPassword(password);
  const res = db
    .prepare(
      `UPDATE user_settings
       SET password_hash = ?, owner_name = COALESCE(?, owner_name), updated_at = datetime('now')
       WHERE id = 1 AND password_hash IS NULL`
    )
    .run(hash, ownerName?.trim() || null);
  if (res.changes === 0) {
    return { ok: false, error: 'Owner password already claimed' };
  }
  logAuditEvent(db, 'auth.claim', 'owner', 'user_settings:1', { claimed: true });
  return { ok: true };
}
