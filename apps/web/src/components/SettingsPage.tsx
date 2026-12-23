import React from 'react';
import {
  Settings as SettingsIcon,
  Sun,
  Moon,
  Thermometer,
  DownloadCloud,
  KeyRound,
  LogOut,
  Shield
} from 'lucide-react';
import type { User, TemperatureUnit } from '@trousseau/shared';

interface SettingsPageProps {
  user: User | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  tempUnit: TemperatureUnit;
  onToggleTempUnit: () => void;
  onOpenBackup: () => void;
  onOpenChangePassword: () => void;
  onGoToAdmin?: () => void;
  onLogout: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  user,
  theme,
  onToggleTheme,
  tempUnit,
  onToggleTempUnit,
  onOpenBackup,
  onOpenChangePassword,
  onGoToAdmin,
  onLogout
}) => {
  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-center space-x-3">
        <div className="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
          <SettingsIcon className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">Settings</h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
            Manage display preferences, temperature units, data backups, and account security.
          </p>
        </div>
      </div>

      {/* Display & Preferences */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden">
        <div className="px-6 py-4 bg-stone-50/70 dark:bg-stone-950/40">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Preferences
          </h2>
        </div>

        {/* Temperature Unit */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400">
              <Thermometer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Temperature Format</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Choose whether weather forecasts and temperature guidance display in Fahrenheit or Celsius.
              </p>
            </div>
          </div>

          <div className="flex items-center bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => tempUnit !== 'F' && onToggleTempUnit()}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                tempUnit === 'F'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
              }`}
            >
              Fahrenheit (°F)
            </button>
            <button
              type="button"
              onClick={() => tempUnit !== 'C' && onToggleTempUnit()}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                tempUnit === 'C'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
              }`}
            >
              Celsius (°C)
            </button>
          </div>
        </div>

        {/* Light / Dark Mode */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-amber-400">
              {theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Appearance Theme</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Switch between Light Mode and Dark Mode across the entire application.
              </p>
            </div>
          </div>

          <div className="flex items-center bg-stone-100 dark:bg-stone-800 p-1 rounded-xl border border-stone-200 dark:border-stone-700 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => theme !== 'light' && onToggleTheme()}
              className={`flex items-center space-x-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                theme === 'light'
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => theme !== 'dark' && onToggleTheme()}
              className={`flex items-center space-x-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                theme === 'dark'
                  ? 'bg-stone-100 text-stone-950 shadow-xs'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-900'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>
      </div>

      {/* Data & Account Security */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden">
        <div className="px-6 py-4 bg-stone-50/70 dark:bg-stone-950/40">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Data & Account
          </h2>
        </div>

        {/* Backup & Restore */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400">
              <DownloadCloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Backup & Restore Data</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Export your entire wardrobe, outfits, photos, and history as a ZIP archive, or restore from a backup.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenBackup}
            className="px-4 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 transition-colors self-start sm:self-auto"
          >
            Backup / Restore
          </button>
        </div>

        {/* Change Password */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Change Password</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Update the password for your account ({user?.username}).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenChangePassword}
            className="px-4 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 transition-colors self-start sm:self-auto"
          >
            Change Password
          </button>
        </div>

        {/* Admin Panel shortcut if admin */}
        {user?.isAdmin && onGoToAdmin && (
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start space-x-3">
              <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-400">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Admin Panel</h3>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  Manage users, reset passwords, and inspect server logs.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onGoToAdmin}
              className="px-4 py-2 bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 transition-colors self-start sm:self-auto"
            >
              Open Admin
            </button>
          </div>
        )}

        {/* Sign Out */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start space-x-3">
            <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400">
              <LogOut className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Sign Out</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Signed in as <span className="font-semibold text-stone-700 dark:text-stone-300">{user?.displayName}</span>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2 bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-950/60 text-red-700 dark:text-red-400 rounded-xl text-xs font-semibold border border-red-200 dark:border-red-900/60 transition-colors self-start sm:self-auto"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* How Trousseau Works Quick Guide */}
      <div className="bg-white dark:bg-stone-900 rounded-3xl border border-stone-200 dark:border-stone-800 shadow-sm overflow-hidden">
        <div className="px-6 py-4 bg-stone-50/70 dark:bg-stone-950/40 border-b border-stone-100 dark:border-stone-800">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            How Trousseau Works
          </h2>
        </div>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700 space-y-1">
              <div className="font-bold text-stone-900 dark:text-stone-100">1. Add Clothes to Wardrobe</div>
              <p className="text-stone-500 dark:text-stone-400 leading-relaxed">
                Catalog items with a photo, name, and category. Optional prices unlock automatic Cost-Per-Wear tracking.
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700 space-y-1">
              <div className="font-bold text-stone-900 dark:text-stone-100">2. Build Outfits</div>
              <p className="text-stone-500 dark:text-stone-400 leading-relaxed">
                Combine pieces into outfits by occasion so Trousseau can rank them daily by weather and variety.
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700 space-y-1">
              <div className="font-bold text-stone-900 dark:text-stone-100">3. Confirm Daily Wear</div>
              <p className="text-stone-500 dark:text-stone-400 leading-relaxed">
                Tap "I'm Wearing This" (and add extra outfits on multi-event days). Event tags prevent repeats for 14 days.
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200/80 dark:border-stone-700 space-y-1">
              <div className="font-bold text-stone-900 dark:text-stone-100">4. Automatic Laundry & Travel</div>
              <p className="text-stone-500 dark:text-stone-400 leading-relaxed">
                Items move to Laundry Bin automatically when they hit their wear limit, and mobile caches upcoming days for offline travel.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
