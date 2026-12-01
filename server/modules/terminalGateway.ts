import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import type http from 'node:http';
import { URL } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { getDb } from '../db/database';
import { connectTerminalSession, getLabSession, markSessionActive } from '../labs/LabManager';
import { logAuditEvent } from './audit';
import { consumeTerminalTicket, validateWebSocketOrigin } from './auth';

export function attachTerminalWebSocket(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname !== '/ws/terminal') {
        return; // Allow other upgrade paths if present
      }

      if (!validateWebSocketOrigin(request)) {
        logAuditEvent(getDb(), 'security.ws_origin_blocked', 'unknown', url.pathname, {
          origin: request.headers.origin || null,
          host: request.headers.host || null,
        });
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      const sessionId = url.searchParams.get('sessionId') || '';
      const ticket = url.searchParams.get('ticket');
      if (!sessionId || !consumeTerminalTicket(ticket, sessionId)) {
        logAuditEvent(getDb(), 'security.ws_auth_failed', 'unknown', sessionId || null, {});
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const labSession = getLabSession(sessionId);
      if (
        !labSession ||
        labSession.state === 'Expired' ||
        labSession.state === 'CleaningUp' ||
        labSession.state === 'Failed'
      ) {
        socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request, labSession.id);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on(
    'connection',
    (ws: WebSocket, _req: http.IncomingMessage, sessionId: string) => {
      markSessionActive(sessionId);
      const db = getDb();
      logAuditEvent(db, 'terminal.connected', 'owner', sessionId, { isolated: true });

      let proc: ChildProcessWithoutNullStreams | null = null;
      try {
        proc = connectTerminalSession(sessionId, 100, 28);
      } catch (err) {
        ws.send(
          `\r\n[Lab Runtime Unavailable] ${err instanceof Error ? err.message : 'Isolated terminal refused'}\r\n`
        );
        ws.close();
        return;
      }

      proc.stdout.on('data', (chunk: Buffer) => {
        if (ws.readyState === ws.OPEN) {
          ws.send(chunk.toString('utf8'));
        }
      });

      proc.stderr.on('data', (chunk: Buffer) => {
        if (ws.readyState === ws.OPEN) {
          ws.send(chunk.toString('utf8'));
        }
      });

      proc.on('exit', () => {
        logAuditEvent(db, 'terminal.disconnected', 'owner', sessionId, {});
        if (ws.readyState === ws.OPEN) {
          ws.send('\r\n[Isolated lab session exited]\r\n');
          ws.close();
        }
      });

      ws.on('message', (raw) => {
        if (!proc || proc.killed) return;
        const msg = raw.toString('utf8');
        try {
          if (msg.startsWith('{')) {
            const parsed = JSON.parse(msg) as {
              type?: string;
              data?: string;
              cols?: number;
              rows?: number;
            };
            if (parsed.type === 'resize' && parsed.cols && parsed.rows) {
              proc.stdin.write(
                `\x1b]999;${Math.max(20, Math.min(300, parsed.cols))};${Math.max(8, Math.min(120, parsed.rows))}\x07`
              );
              return;
            }
            if (parsed.type === 'input' && typeof parsed.data === 'string') {
              proc.stdin.write(parsed.data);
              return;
            }
          }
        } catch {
          // Raw PTY stream passthrough
        }
        proc.stdin.write(msg);
      });

      ws.on('close', () => {
        if (proc && !proc.killed) {
          proc.kill('SIGTERM');
        }
      });
    }
  );

  return wss;
}
