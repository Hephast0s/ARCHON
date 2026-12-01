import React, { useState } from 'react';
import { Bot, Send, ShieldAlert } from 'lucide-react';
import type { AIRole, HelpLevel } from '../../shared/types';
import { apiFetch } from '../lib/api';

interface AIMentorDrawerProps {
  contextType: 'general' | 'lab' | 'assessment' | 'interview' | 'investigation' | 'daily_work' | 'certification';
  contextId?: string;
  roleMode?: AIRole;
  contextSnippet?: string;
  aiAllowed?: boolean;
}

const HELP_LEVELS: Array<{ level: HelpLevel; label: string; desc: string }> = [
  { level: 1, label: '1 · Nudge', desc: 'Subtle pointer' },
  { level: 2, label: '2 · Hint', desc: 'Technical direction' },
  { level: 3, label: '3 · Guidance', desc: 'Structured breakdown' },
  { level: 4, label: '4 · Step-by-Step', desc: 'Guided path' },
  { level: 5, label: '5 · Full Explain', desc: 'Root cause & rationale' },
];

export const AIMentorDrawer: React.FC<AIMentorDrawerProps> = ({
  contextType,
  contextId,
  roleMode = 'Lab Assistant',
  contextSnippet = '',
  aiAllowed = true,
}) => {
  const [helpLevel, setHelpLevel] = useState<HelpLevel>(1);
  const [prompt, setPrompt] = useState('');
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<
    Array<{ sender: 'user' | 'assistant' | 'notice'; text: string; level?: HelpLevel }>
  >([]);
  const [loading, setLoading] = useState(false);

  if (!aiAllowed) {
    return (
      <div className="p-4 sys-panel rounded-md text-sm text-slate-300 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-slate-100">AI Mentor Disabled for This Challenge</p>
          <p className="text-xs text-slate-400 mt-1">
            Independent assessment mode is active. Solve and verify using the terminal, logs, and documentation.
          </p>
        </div>
      </div>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    const text = prompt.trim();
    setPrompt('');
    setMessages((prev) => [...prev, { sender: 'user', text, level: helpLevel }]);
    setLoading(true);
    try {
      const res = await apiFetch<{
        conversationId: string;
        reply: string;
        redactedSecretsCount: number;
        status: string;
        errorMessage?: string;
      }>('/api/ai/mentor', {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          contextType,
          contextId,
          roleMode,
          helpLevel,
          userMessage: text,
          contextSnippet,
        }),
      });
      if (res.conversationId) setConversationId(res.conversationId);
      if (res.status === 'ok') {
        const notice =
          res.redactedSecretsCount > 0
            ? `[Redacted ${res.redactedSecretsCount} secret pattern(s) before transmission]\n\n`
            : '';
        setMessages((prev) => [
          ...prev,
          { sender: 'assistant', text: notice + res.reply, level: helpLevel },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            sender: 'notice',
            text: res.errorMessage || 'AI Mentor unavailable right now. Continue working independently.',
          },
        ]);
      }
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          sender: 'notice',
          text: err instanceof Error ? err.message : 'AI Mentor request failed.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full sys-panel rounded-md overflow-hidden">
      <div className="px-3.5 py-2.5 border-b sys-divider flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium text-sky-300">
          <Bot className="w-4 h-4" />
          <span>{roleMode}</span>
        </div>
        <select
          aria-label="Select AI Help Level"
          value={helpLevel}
          onChange={(e) => setHelpLevel(Number(e.target.value) as HelpLevel)}
          className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-400"
        >
          {HELP_LEVELS.map((h) => (
            <option key={h.level} value={h.level}>
              {h.label} — {h.desc}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[200px] max-h-[380px]">
        {messages.length === 0 && (
          <p className="text-xs text-slate-400 leading-relaxed">
            Ask a targeted technical question. Context is sanitized automatically to strip secrets, tokens, and passwords before calling the server AI provider.
          </p>
        )}
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`text-xs rounded-md px-3 py-2 whitespace-pre-wrap leading-relaxed ${
              m.sender === 'user'
                ? 'bg-sky-950/60 border border-sky-800/50 text-slate-100 ml-6'
                : m.sender === 'notice'
                  ? 'bg-amber-950/40 border border-amber-800/50 text-amber-200'
                  : 'bg-slate-900/90 border border-slate-800 text-slate-200 mr-4'
            }`}
          >
            {m.text}
          </div>
        ))}
      </div>

      <form onSubmit={handleSend} className="p-2.5 border-t sys-divider flex items-center gap-2">
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask for a diagnostic clue or review..."
          className="flex-1 bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          aria-label="Send to AI Mentor"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-medium text-xs transition-colors disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          Ask
        </button>
      </form>
    </div>
  );
};
