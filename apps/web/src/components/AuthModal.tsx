import React, { useState } from 'react';
import { Shirt, Lock, Mail, User, MapPin, KeyRound, ArrowLeft } from 'lucide-react';
import { ApiClient } from '../api/client.js';
import type { User as UserType } from '@trousseau/shared';

interface AuthModalProps {
  onSuccess: (user: UserType) => void;
}

type AuthMode = 'login' | 'register' | 'reset';

export const AuthModal: React.FC<AuthModalProps> = ({ onSuccess }) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState('New York');

  // Password reset state
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetCodeRequested, setResetCodeRequested] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setNotice(null);
    if (next !== 'reset') {
      setResetCodeRequested(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsLoading(true);

    try {
      if (mode === 'register') {
        const trimmedEmail = email.trim();
        const res = await ApiClient.register({
          username: username.trim(),
          displayName: (displayName || username).trim(),
          ...(trimmedEmail ? { email: trimmedEmail } : {}),
          password,
          locationCity: city,
          locationLat: 40.7128,
          locationLon: -74.0060
        });
        onSuccess(res.user);
      } else if (mode === 'login') {
        const res = await ApiClient.login({
          usernameOrEmail: (username || email).trim(),
          password
        });
        onSuccess(res.user);
      } else if (mode === 'reset') {
        if (!resetCodeRequested) {
          const res = await ApiClient.forgotPassword(username.trim());
          setResetCodeRequested(true);
          setNotice(res.message);
        } else {
          if (newPassword !== confirmNewPassword) {
            setError('New passwords do not match');
            setIsLoading(false);
            return;
          }
          const res = await ApiClient.resetPassword(username.trim(), resetCode.trim(), newPassword);
          setResetCode('');
          setNewPassword('');
          setConfirmNewPassword('');
          setResetCodeRequested(false);
          setPassword('');
          setMode('login');
          setNotice(res.message);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-100 dark:bg-stone-950 flex items-center justify-center p-4 transition-colors">
      <div className="bg-white dark:bg-stone-900 rounded-3xl max-w-md w-full p-8 shadow-xl border border-stone-200 dark:border-stone-800 space-y-6">
        <div className="text-center space-y-2">
          {mode === 'reset' ? (
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-700 via-amber-600 to-amber-500 flex items-center justify-center text-white shadow-md mx-auto">
              <KeyRound className="w-7 h-7" />
            </div>
          ) : (
            <img
              src="/icon.png"
              alt="Trousseau"
              className="w-16 h-16 rounded-2xl shadow-lg mx-auto object-cover border border-stone-800/30"
            />
          )}
          <h2 className="text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">
            {mode === 'reset' ? 'Reset Your Password' : 'Welcome to Trousseau'}
          </h2>
          <p className="text-stone-500 dark:text-stone-400 text-xs">
            {mode === 'reset'
              ? 'Request a reset code or enter a code provided by your administrator.'
              : 'Self-hostable wardrobe management & weather-adapted daily styling.'}
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-xl text-xs">
            {error}
          </div>
        )}

        {notice && (
          <div role="status" className="p-3 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
              Username {mode === 'register' ? '' : 'or Email'}
            </label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={mode === 'register' ? 'e.g. style_aficionado' : 'Username or email'}
                className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
              />
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Alex"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Email <span className="text-stone-400 font-normal">(optional)</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@example.com (optional)"
                    className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">City / Region (For Weather)</label>
                <div className="relative">
                  <MapPin className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. New York, London, Tokyo"
                    className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>
            </>
          )}

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Password {mode === 'register' && <span className="text-stone-400 font-normal">(min. 8 characters)</span>}
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs text-amber-700 dark:text-amber-400 hover:underline font-medium"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : undefined}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>
          )}

          {mode === 'reset' && resetCodeRequested && (
            <>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Reset Code
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                  <input
                    type="text"
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="e.g. A3F9-K2M8"
                    className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm font-mono uppercase text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  New Password <span className="text-stone-400 font-normal">(min. 8 characters)</span>
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-2.5 bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-white rounded-xl text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
          >
            {isLoading
              ? 'Processing...'
              : mode === 'register'
              ? 'Create Account'
              : mode === 'login'
              ? 'Sign In'
              : resetCodeRequested
              ? 'Reset Password'
              : 'Request Reset Code'}
          </button>

          {mode === 'reset' && !resetCodeRequested && (
            <button
              type="button"
              onClick={() => setResetCodeRequested(true)}
              className="w-full text-xs text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200 font-medium"
            >
              Already have a reset code? Enter it now
            </button>
          )}
        </form>

        <div className="text-center pt-2 border-t border-stone-100 dark:border-stone-800">
          {mode === 'reset' ? (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="inline-flex items-center space-x-1 text-xs text-amber-800 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-300 font-semibold"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchMode(mode === 'register' ? 'login' : 'register')}
              className="text-xs text-amber-800 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-300 font-semibold"
            >
              {mode === 'register'
                ? 'Already have an account? Sign In'
                : "Don't have an account yet? Create one"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
