import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Users,
  ScrollText,
  KeyRound,
  RefreshCw,
  Trash2,
  Search,
  AlertCircle,
  AlertTriangle,
  Info,
  CheckCircle2,
  X
} from 'lucide-react';
import type { User, ServerLog, ServerLogLevel } from '@trousseau/shared';
import { ApiClient } from '../api/client.js';

interface AdminPanelProps {
  currentUser: User;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ currentUser }) => {
  const [section, setSection] = useState<'users' | 'logs'>('users');

  // Users state
  const [users, setUsers] = useState<User[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  // Logs state
  const [logs, setLogs] = useState<ServerLog[]>([]);
  const [logsTotal, setLogsTotal] = useState(0);
  const [logsLoading, setLogsLoading] = useState(false);
  const [levelFilter, setLevelFilter] = useState<ServerLogLevel | ''>('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  // Feedback
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setUsersLoading(true);
    setError(null);
    try {
      const res = await ApiClient.adminGetUsers();
      setUsers(res.users);
    } catch (err: any) {
      setError(err.message || 'Failed to load users');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    setError(null);
    try {
      const res = await ApiClient.adminGetLogs({
        level: levelFilter,
        category: categoryFilter || undefined,
        search: searchQuery || undefined,
        limit: 200
      });
      setLogs(res.logs);
      setLogsTotal(res.total);
    } catch (err: any) {
      setError(err.message || 'Failed to load server logs');
    } finally {
      setLogsLoading(false);
    }
  }, [levelFilter, categoryFilter, searchQuery]);

  useEffect(() => {
    if (section === 'users') {
      loadUsers();
    } else {
      loadLogs();
    }
  }, [section, loadUsers, loadLogs]);

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setError(null);
    setNotice(null);

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setResetBusy(true);
    try {
      const res = await ApiClient.adminResetPassword(resetTarget.id, newPassword);
      setNotice(res.message);
      setResetTarget(null);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setError(err.message || 'Failed to reset user password');
    } finally {
      setResetBusy(false);
    }
  };

  const handleToggleAdmin = async (target: User) => {
    setError(null);
    setNotice(null);
    try {
      const res = await ApiClient.adminSetUserRole(target.id, !target.isAdmin);
      setUsers((prev) => prev.map((u) => (u.id === target.id ? res.user : u)));
      setNotice(`${res.user.username} is now ${res.user.isAdmin ? 'an Admin' : 'a regular User'}.`);
    } catch (err: any) {
      setError(err.message || 'Failed to update user role');
    }
  };

  const handleClearLogs = async () => {
    if (!window.confirm('Clear all stored server logs?')) return;
    setError(null);
    setNotice(null);
    try {
      await ApiClient.adminClearLogs();
      setNotice('Server logs cleared.');
      await loadLogs();
    } catch (err: any) {
      setError(err.message || 'Failed to clear logs');
    }
  };

  const renderLevelBadge = (level: ServerLogLevel) => {
    if (level === 'error') {
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
          <AlertCircle className="w-3 h-3" />
          <span>ERROR</span>
        </span>
      );
    }
    if (level === 'warn') {
      return (
        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
          <AlertTriangle className="w-3 h-3" />
          <span>WARN</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-700">
        <Info className="w-3 h-3" />
        <span>INFO</span>
      </span>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-700 dark:text-amber-400">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">Admin Console</h1>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Manage users, reset passwords, and inspect live server logs.
            </p>
          </div>
        </div>

        <div className="inline-flex bg-white dark:bg-stone-900 p-1 rounded-xl border border-stone-200 dark:border-stone-800 shadow-sm">
          <button
            type="button"
            onClick={() => setSection('users')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              section === 'users'
                ? 'bg-stone-900 dark:bg-amber-600 text-white'
                : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Users ({users.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('logs')}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              section === 'logs'
                ? 'bg-stone-900 dark:bg-amber-600 text-white'
                : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            <ScrollText className="w-4 h-4" />
            <span>Server Logs</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800 rounded-xl text-xs">
          {error}
        </div>
      )}

      {notice && (
        <div role="status" className="p-3 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* USERS SECTION */}
      {section === 'users' && (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">Registered Accounts</h2>
            <button
              type="button"
              onClick={loadUsers}
              disabled={usersLoading}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-lg transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${usersLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 dark:bg-stone-800/60 text-stone-500 dark:text-stone-400 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-5 py-3">User</th>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-stone-50/60 dark:hover:bg-stone-800/30">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-stone-900 dark:text-stone-100">
                          {u.displayName} {isSelf && <span className="text-[10px] text-amber-600 dark:text-amber-400 ml-1">(you)</span>}
                        </div>
                        <div className="text-stone-500 dark:text-stone-400 font-mono">@{u.username}</div>
                      </td>
                      <td className="px-5 py-3.5 text-stone-600 dark:text-stone-300">
                        {u.email || <span className="text-stone-400 italic">No email</span>}
                      </td>
                      <td className="px-5 py-3.5">
                        {u.isAdmin ? (
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            <Shield className="w-3 h-3" />
                            <span>Admin</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400">
                            User
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-stone-500 dark:text-stone-400">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword('');
                            setConfirmPassword('');
                            setError(null);
                          }}
                          className="inline-flex items-center space-x-1 px-3 py-1.5 bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-white rounded-lg font-semibold transition-colors"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Reset Password</span>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => handleToggleAdmin(u)}
                            className="inline-flex items-center px-3 py-1.5 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-lg font-semibold transition-colors"
                          >
                            {u.isAdmin ? 'Revoke Admin' : 'Make Admin'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {users.length === 0 && !usersLoading && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-stone-400">
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LOGS SECTION */}
      {section === 'logs' && (
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-stone-100 dark:border-stone-800 flex flex-wrap items-center gap-3 justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-stone-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search logs..."
                  className="pl-8 pr-3 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100 w-48 sm:w-64"
                />
              </div>

              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as ServerLogLevel | '')}
                aria-label="Filter by log level"
                className="px-3 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100"
              >
                <option value="">All Levels</option>
                <option value="error">Errors Only</option>
                <option value="warn">Warnings</option>
                <option value="info">Info</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by log category"
                className="px-3 py-1.5 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-lg text-xs text-stone-900 dark:text-stone-100"
              >
                <option value="">All Categories</option>
                <option value="auth">Auth</option>
                <option value="http">HTTP</option>
                <option value="validation">Validation</option>
                <option value="error">Error</option>
                <option value="admin">Admin</option>
                <option value="system">System</option>
              </select>
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-xs text-stone-400">{logsTotal} entries</span>
              <button
                type="button"
                onClick={loadLogs}
                disabled={logsLoading}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 rounded-lg transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${logsLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleClearLogs}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/70 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-stone-100 dark:divide-stone-800 max-h-[600px] overflow-y-auto">
            {logs.map((log) => {
              const isExpanded = expandedLogId === log.id;
              const hasDetails = log.details && Object.keys(log.details).length > 0;
              return (
                <div
                  key={log.id}
                  onClick={() => hasDetails && setExpandedLogId(isExpanded ? null : log.id)}
                  className={`px-4 py-3 text-xs transition-colors ${
                    hasDetails ? 'cursor-pointer hover:bg-stone-50 dark:hover:bg-stone-800/40' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-stone-400">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                    {renderLevelBadge(log.level)}
                    <span className="px-2 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-mono text-[11px]">
                      {log.category}
                    </span>
                    <span className="text-stone-900 dark:text-stone-100 font-medium flex-1 min-w-[200px]">
                      {log.message}
                    </span>
                    {hasDetails && (
                      <span className="text-[10px] text-amber-700 dark:text-amber-400 font-semibold">
                        {isExpanded ? 'Hide details' : 'Details'}
                      </span>
                    )}
                  </div>
                  {isExpanded && hasDetails && (
                    <pre className="mt-2 p-3 rounded-xl bg-stone-950 text-stone-200 font-mono text-[11px] overflow-x-auto">
                      {JSON.stringify(log.details, null, 2)}
                    </pre>
                  )}
                </div>
              );
            })}
            {logs.length === 0 && !logsLoading && (
              <div className="px-5 py-10 text-center text-stone-400 text-xs">
                No log entries match your filters.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Admin Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 !mt-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-stone-900 rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 dark:border-stone-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold font-serif text-stone-900 dark:text-stone-100">
                  Reset Password
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Set a new password for <span className="font-mono font-semibold">@{resetTarget.username}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Close"
                className="p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResetUserPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  New Password <span className="text-stone-400 font-normal">(min. 8 characters)</span>
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="px-5 py-2 bg-stone-900 hover:bg-stone-800 dark:bg-amber-600 dark:hover:bg-amber-500 text-white rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {resetBusy ? 'Resetting...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
