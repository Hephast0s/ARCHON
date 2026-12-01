import React, { useEffect, useRef, useState } from 'react';
import { FitAddon } from '@xterm/addon-fit';
import { Terminal } from '@xterm/xterm';
import { RefreshCw } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface XTermTerminalProps {
  sessionId: string;
  onConnected?: () => void;
}

export const XTermTerminal: React.FC<XTermTerminalProps> = ({ sessionId, onConnected }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;
  const [status, setStatus] = useState<'connecting' | 'connected' | 'disconnected' | 'error'>('connecting');
  const [reconnectSeed, setReconnectSeed] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let cancelled = false;
    const term = new Terminal({
      cursorBlink: true,
      fontFamily: '"JetBrains Mono", monospace',
      fontSize: 13,
      lineHeight: 1.35,
      theme: {
        background: '#050811',
        foreground: '#e2e8f0',
        cursor: '#38bdf8',
        selectionBackground: 'rgba(56, 189, 248, 0.25)',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(el);
    fitAddon.fit();
    termRef.current = term;

    term.writeln('\x1b[36m[ARCHON Lab Plane]\x1b[0m Requesting short-lived session ticket...');

    async function connect() {
      try {
        setStatus('connecting');
        const { ticket } = await apiFetch<{ ticket: string }>(
          `/api/labs/sessions/${encodeURIComponent(sessionId)}/terminal-ticket`,
          { method: 'POST' }
        );
        if (cancelled) return;

        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/ws/terminal?sessionId=${encodeURIComponent(
          sessionId
        )}&ticket=${encodeURIComponent(ticket)}`;
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (cancelled) return;
          setStatus('connected');
          onConnectedRef.current?.();
          fitAddon.fit();
          ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
        };

        ws.onmessage = (evt) => {
          term.write(typeof evt.data === 'string' ? evt.data : '');
        };

        ws.onclose = () => {
          if (!cancelled) setStatus('disconnected');
        };

        ws.onerror = () => {
          if (!cancelled) setStatus('error');
        };

        term.onData((data) => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'input', data }));
          }
        });
      } catch (err: unknown) {
        if (!cancelled) {
          setStatus('error');
          term.writeln(
            `\r\n\x1b[31mTerminal error: ${err instanceof Error ? err.message : 'connection failed'}\x1b[0m`
          );
        }
      }
    }

    connect();

    const handleResize = () => {
      fitAddon.fit();
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
      wsRef.current?.close();
      term.dispose();
    };
  }, [sessionId, reconnectSeed]);

  return (
    <div className="flex flex-col h-full bg-[#050811] border border-slate-800 rounded-md overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900/90 border-b border-slate-800 text-xs">
        <span className="font-mono text-slate-300">
          PTY Shell · {sessionId.slice(0, 12)} ·{' '}
          <span
            className={
              status === 'connected'
                ? 'text-emerald-400'
                : status === 'error'
                  ? 'text-red-400'
                  : 'text-amber-400'
            }
          >
            {status === 'connected' ? 'Connected' : status === 'connecting' ? 'Connecting' : 'Disconnected'}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setReconnectSeed((n) => n + 1)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors whitespace-nowrap"
        >
          <RefreshCw className="w-3 h-3" />
          Reconnect
        </button>
      </div>
      <div ref={containerRef} className="flex-1 min-h-[300px] p-1" data-testid="xterm-container" />
    </div>
  );
};
