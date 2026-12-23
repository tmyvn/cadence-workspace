import React from 'react';
import { Calendar, Moon, RotateCcw, Sun, Timer } from 'lucide-react';
import { AppSettings, GoogleCalendarConnection } from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  googleCalendar: GoogleCalendarConnection;
  oauthConfigured: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onConnectGoogleOAuth: (scope: 'readonly' | 'events') => void;
  onEnableDemoCalendar: () => void;
  onDisconnectCalendar: () => void;
  onResetWorkspaceData: () => void;
}

export function SettingsView({
  settings,
  googleCalendar,
  oauthConfigured,
  onUpdateSettings,
  onConnectGoogleOAuth,
  onEnableDemoCalendar,
  onDisconnectCalendar,
  onResetWorkspaceData,
}: SettingsViewProps) {
  const isConnected =
    googleCalendar.status === 'connected' ||
    googleCalendar.status === 'demo_connected';

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-stone-900 dark:text-stone-100">
          Settings
        </h1>
        <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
          Customise Focus Mode durations, appearance, Google Calendar integration, and local data.
        </p>
      </div>

      {/* Focus Mode Durations */}
      <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
          <Timer className="w-3.5 h-3.5" />
          Focus Mode (Pomodoro)
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
              Focus (minutes)
            </label>
            <input
              type="number"
              min={1}
              max={120}
              value={settings.focusMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  focusMinutes: Math.max(
                    1,
                    Math.min(120, parseInt(e.target.value, 10) || 25)
                  ),
                })
              }
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
              Short break (minutes)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={settings.shortBreakMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  shortBreakMinutes: Math.max(
                    1,
                    Math.min(60, parseInt(e.target.value, 10) || 5)
                  ),
                })
              }
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
              Long break (minutes)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={settings.longBreakMinutes}
              onChange={(e) =>
                onUpdateSettings({
                  longBreakMinutes: Math.max(
                    1,
                    Math.min(60, parseInt(e.target.value, 10) || 15)
                  ),
                })
              }
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100 dark:border-stone-800">
          <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) =>
                onUpdateSettings({ soundEnabled: e.target.checked })
              }
              className="rounded border-stone-300"
            />
            Play a subtle chime when a focus or break timer finishes
          </label>
          <span className="text-[11px] text-stone-400">
            Long break suggested every {settings.longBreakInterval} focus sessions
          </span>
        </div>
      </section>

      {/* Appearance */}
      <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Appearance
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            Minimal warm-neutral palette in light or dark mode.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-100 dark:bg-stone-950 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => onUpdateSettings({ theme: 'light' })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium ${
              settings.theme === 'light'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-500'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            Light
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ theme: 'dark' })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium ${
              settings.theme === 'dark'
                ? 'bg-stone-800 text-stone-100 shadow-xs'
                : 'text-stone-500'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            Dark
          </button>
        </div>
      </section>

      {/* Google Calendar Integration */}
      <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            <Calendar className="w-3.5 h-3.5" />
            Google Calendar Integration
          </div>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300">
            {isConnected
              ? googleCalendar.mode === 'oauth'
                ? 'Connected (OAuth)'
                : 'Demonstration Mode'
              : oauthConfigured
              ? 'Ready to connect'
              : 'Not configured'}
          </span>
        </div>

        <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
          {oauthConfigured
            ? 'Server-side Google OAuth 2.0 is configured. Tokens are stored in encrypted HttpOnly cookies and never exposed to frontend JavaScript.'
            : 'Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and SESSION_SECRET in .env.local (or Vercel Environment Variables) to enable live Google Calendar OAuth. See README.md for step-by-step Google Cloud setup.'}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {!isConnected ? (
            oauthConfigured ? (
              <button
                type="button"
                onClick={() => onConnectGoogleOAuth('readonly')}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
              >
                Connect Google Calendar
              </button>
            ) : (
              <button
                type="button"
                onClick={onEnableDemoCalendar}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
              >
                Enable Demonstration Mode
              </button>
            )
          ) : (
            <>
              {googleCalendar.mode === 'oauth' &&
                googleCalendar.scopeLevel !== 'events' && (
                  <button
                    type="button"
                    onClick={() => onConnectGoogleOAuth('events')}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                  >
                    Enable event creation scope
                  </button>
                )}
              <button
                type="button"
                onClick={onDisconnectCalendar}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
              >
                Disconnect Google Calendar
              </button>
            </>
          )}
        </div>
      </section>

      {/* Local Data Clear */}
      <section className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Local Workspace Storage
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            All projects, resources, deliverables, tasks, reflections, and focus sessions persist locally in your browser.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetWorkspaceData}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Clear all local data
        </button>
      </section>
    </div>
  );
}
