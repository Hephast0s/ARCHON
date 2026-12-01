import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { apiFetch, setAuthToken } from '../lib/api';

interface AuthGateProps {
  needsClaim: boolean;
  envPasscodeConfigured: boolean;
  onAuthenticated: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  needsClaim,
  envPasscodeConfigured,
  onAuthenticated,
}) => {
  const [ownerName, setOwnerName] = useState('System Operator');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; token: string }>('/api/auth/claim', {
        method: 'POST',
        body: JSON.stringify({ password, ownerName }),
      });
      setAuthToken(res.token);
      onAuthenticated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to configure owner password');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Enter your owner password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      setAuthToken(res.token);
      onAuthenticated();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060913] flex items-center justify-center p-6">
      <div className="w-full max-w-md sys-panel-active rounded-lg p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-md bg-sky-500/10 border border-sky-400/30 flex items-center justify-center text-sky-400">
            {needsClaim ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-100">
              {needsClaim ? 'Initialize Owner Access' : 'ARCHON Operator Sign In'}
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Single-user technical assessment &amp; isolated lab platform
            </p>
          </div>
        </div>

        {needsClaim ? (
          <form onSubmit={handleClaim} className="space-y-4">
            <p className="text-sm text-slate-300 leading-relaxed">
              Set the personal owner password for this instance. Public registration is disabled; once claimed, this setup route locks permanently.
            </p>
            <div>
              <label htmlFor="owner-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Operator Name
              </label>
              <input
                id="owner-name"
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-md bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label htmlFor="claim-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                Owner Password (min 8 chars)
              </label>
              <input
                id="claim-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                className="w-full px-3 py-2 rounded-md bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
              />
            </div>
            <div>
              <label htmlFor="claim-confirm" className="block text-xs font-medium text-slate-300 mb-1.5">
                Confirm Password
              </label>
              <input
                id="claim-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                className="w-full px-3 py-2 rounded-md bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
              />
            </div>
            {error && (
              <div role="alert" className="text-xs text-red-400 bg-red-950/40 border border-red-800/60 rounded px-3 py-2">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50"
            >
              {submitting ? 'Configuring...' : 'Claim Owner Access'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <p className="text-sm text-slate-300">
              {envPasscodeConfigured
                ? 'Authenticate using your configured OWNER_PASSWORD environment credential.'
                : 'Enter your personal owner password to unlock the command workspace.'}
            </p>
            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-300 mb-1.5">
                Owner Password
              </label>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-md bg-slate-950 border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
              />
            </div>
            {error && (
              <div role="alert" className="text-xs text-red-400 bg-red-950/40 border border-red-800/60 rounded px-3 py-2">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors disabled:opacity-50"
            >
              {submitting ? 'Verifying...' : 'Sign In'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
