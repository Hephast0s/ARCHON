import type { DatabaseSync } from 'node:sqlite';

export function logAuditEvent(
  db: DatabaseSync,
  eventType: string,
  actor: string,
  target: string | null,
  details: Record<string, unknown> = {}
): void {
  try {
    db.prepare(
      'INSERT INTO audit_events (event_type, actor, target, details_json) VALUES (?, ?, ?, ?)'
    ).run(eventType, actor, target, JSON.stringify(details));
  } catch {
    // Non-fatal audit write failure
  }
}
