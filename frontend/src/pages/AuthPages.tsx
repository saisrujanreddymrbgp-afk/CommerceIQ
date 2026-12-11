import React, { useState } from 'react';
import { ArrowLeft, Lock, Mail, Sparkles, User } from 'lucide-react';
import { Logo } from '../components/Logo';

interface AuthPagesProps {
  mode: 'login' | 'signup';
  onSwitchMode: (mode: 'login' | 'signup') => void;
  onBackHome: () => void;
  onLogin: (email: string, password: string) => Promise<any>;
  onSignup: (name: string, email: string, password: string) => Promise<any>;
  onDemoLogin: () => Promise<any>;
}

export default function AuthPages({
  mode,
  onSwitchMode,
  onBackHome,
  onLogin,
  onSignup,
  onDemoLogin,
}: AuthPagesProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      if (mode === 'login') {
        await onLogin(email.trim(), password);
      } else {
        await onSignup(name.trim(), email.trim(), password);
      }
    } catch (err: any) {
      setError(err.message || 'Authentication error');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setLoading(true);
    setError('');
    try {
      await onDemoLogin();
    } catch (err: any) {
      setError(err.message || 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050816] text-slate-100 flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden">
      <div className="pointer-events-none fixed inset-0 bg-grid-navy opacity-70" />
      <div className="pointer-events-none absolute top-10 left-1/4 w-96 h-96 rounded-full bg-blue-600/20 blur-[120px]" />

      <div className="w-full max-w-md relative z-10">
        <button
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-cyan-400 mb-6"
        >
          <ArrowLeft size={14} /> Back to Landing Page
        </button>

        <div className="glass-card rounded-2xl p-7 shadow-2xl border border-white/15">
          <div className="mb-6">
            <Logo size={36} lightText showTagline />
            <h1 className="text-xl font-extrabold text-white mt-5">
              {mode === 'login' ? 'Sign in to your workspace' : 'Create your CommerceIQ account'}
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              {mode === 'login'
                ? 'Access your isolated datasets, trained ML models, and reports.'
                : 'Passwords are hashed locally using salted PBKDF2-HMAC-SHA256.'}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Full Name</label>
                <div className="relative">
                  <User size={15} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Academic Researcher"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0b1026] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail size={15} className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0b1026] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
              <div className="relative">
                <Lock size={15} className="absolute left-3 top-3 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={mode === 'signup' ? 6 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0b1026] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg font-bold text-sm text-white bg-gradient-to-r from-blue-600 to-violet-600 hover:brightness-110 disabled:opacity-60"
            >
              {loading ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-[11px] text-slate-500">
            <div className="flex-1 h-px bg-white/10" />
            OR
            <div className="flex-1 h-px bg-white/10" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleDemo}
            className="w-full py-2.5 rounded-lg font-semibold text-xs text-cyan-300 bg-cyan-500/10 border border-cyan-400/30 hover:bg-cyan-500/20 flex items-center justify-center gap-2"
          >
            <Sparkles size={14} /> Continue with Local Demo Account
          </button>

          <div className="mt-5 text-center text-xs text-slate-400">
            {mode === 'login' ? (
              <>
                New to CommerceIQ?{' '}
                <button onClick={() => onSwitchMode('signup')} className="text-cyan-400 font-semibold hover:underline">
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button onClick={() => onSwitchMode('login')} className="text-cyan-400 font-semibold hover:underline">
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
