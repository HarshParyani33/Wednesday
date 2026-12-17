import { useState, type FormEvent } from 'react';
import {
  Bell,
  Cpu,
  Download,
  FolderOpen,
  Gamepad2,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { StepwiseBridge } from '../lib/bridge';
import { useStepwiseStore } from '../store/useStepwiseStore';
import type { RecurrenceRule } from '../types/stepwise';

type RecurrenceChoice = 'OneTime' | RecurrenceRule;

export function SettingsPanel() {
  const theme = useStepwiseStore((s) => s.theme);
  const telemetry = useStepwiseStore((s) => s.telemetry);
  const reminders = useStepwiseStore((s) => s.reminders);
  const guardianSettings = useStepwiseStore((s) => s.guardianSettings);
  const backups = useStepwiseStore((s) => s.backups);
  const toggleTheme = useStepwiseStore((s) => s.toggleTheme);
  const toggleGamingMode = useStepwiseStore((s) => s.toggleGamingMode);
  const refreshTelemetry = useStepwiseStore((s) => s.refreshTelemetry);
  const createReminder = useStepwiseStore((s) => s.createReminder);
  const snoozeReminder = useStepwiseStore((s) => s.snoozeReminder);
  const cancelReminder = useStepwiseStore((s) => s.cancelReminder);
  const reconcileReminders = useStepwiseStore((s) => s.reconcileReminders);
  const refreshBackups = useStepwiseStore((s) => s.refreshBackups);
  const restoreBackup = useStepwiseStore((s) => s.restoreBackup);
  const updateGuardianSettings = useStepwiseStore((s) => s.updateGuardianSettings);

  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [selectedBackupPath, setSelectedBackupPath] = useState<string | null>(null);
  const [pendingConfirmPath, setPendingConfirmPath] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  const [remTitle, setRemTitle] = useState('');
  const [remMinutes, setRemMinutes] = useState('15');
  const [remChoice, setRemChoice] = useState<RecurrenceChoice>('OneTime');
  const [remError, setRemError] = useState<string | null>(null);
  const [remStatus, setRemStatus] = useState<string | null>(null);
  const [lowMb, setLowMb] = useState(String(guardianSettings.lowMemoryEnterMb));
  const [critMb, setCritMb] = useState(String(guardianSettings.criticalEnterMb));

  const handleBackup = async () => {
    setBackupError(null);
    try {
      const result = await StepwiseBridge.createBackup();
      await refreshBackups();
      setBackupMessage(
        result.endsWith('.db')
          ? `Backup saved to: ${result}`
          : 'Local JSON snapshot generated in browser mode.',
      );
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePickBackupFile = async () => {
    setBackupError(null);
    try {
      const picked = await StepwiseBridge.pickBackupFile();
      if (picked) {
        setSelectedBackupPath(picked);
        setPendingConfirmPath(picked);
      }
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleConfirmedRestore = async (pathToRestore: string) => {
    setBackupError(null);
    setBackupMessage(null);
    setRestoring(true);
    try {
      const preRestore = await restoreBackup(pathToRestore);
      setBackupMessage(`Database restored. Safety pre-restore backup saved at: ${preRestore}`);
      setPendingConfirmPath(null);
      setSelectedBackupPath(null);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : String(err));
    } finally {
      setRestoring(false);
    }
  };

  const handleExport = async (format: 'json' | 'csv') => {
    const payload =
      format === 'json'
        ? await StepwiseBridge.exportTasksJson()
        : await StepwiseBridge.exportTasksCsv();
    const blob = new Blob([payload], {
      type: format === 'json' ? 'application/json' : 'text/csv',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wednesday_tasks.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateReminder = async (e: FormEvent) => {
    e.preventDefault();
    setRemError(null);
    setRemStatus(null);
    if (!remTitle.trim()) {
      setRemError('Please enter a reminder message.');
      return;
    }
    const mins = Math.max(1, Number.parseInt(remMinutes, 10) || 15);
    const triggerAt = new Date(Date.now() + mins * 60 * 1000).toISOString();
    const isRecurring = remChoice !== 'OneTime';
    try {
      await createReminder({
        taskId: null,
        title: remTitle.trim(),
        kind: isRecurring ? 'Recurring' : 'OneTime',
        triggerAt,
        recurrenceRule: isRecurring ? remChoice : null,
      });
      setRemTitle('');
      setRemStatus('Reminder scheduled in SQLite and Windows Task Scheduler.');
    } catch (err) {
      setRemError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSnooze = async (id: string) => {
    setRemError(null);
    setRemStatus(null);
    try {
      await snoozeReminder(id, 15);
      setRemStatus('Reminder snoozed by 15 minutes.');
    } catch (err) {
      setRemError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCancel = async (id: string) => {
    setRemError(null);
    setRemStatus(null);
    try {
      await cancelReminder(id);
      setRemStatus('Reminder cancelled in SQLite and Windows Task Scheduler.');
    } catch (err) {
      setRemError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleReconcile = async () => {
    setRemError(null);
    setRemStatus(null);
    try {
      const report = await reconcileReminders();
      if (report.failures.length > 0) {
        setRemError(
          `Reconciliation completed with ${report.failures.length} failure(s): ${report.failures.join('; ')}`,
        );
      } else {
        setRemStatus(
          `Scheduler synced (${report.synced} active, ${report.cancelled} cancelled/fired).`,
        );
      }
    } catch (err) {
      setRemError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveThresholds = (e: FormEvent) => {
    e.preventDefault();
    const low = Math.max(512, Number.parseInt(lowMb, 10) || 4096);
    const crit = Math.max(256, Number.parseInt(critMb, 10) || 2048);
    void updateGuardianSettings({
      ...guardianSettings,
      lowMemoryEnterMb: low,
      lowMemoryExitMb: low + 256,
      criticalEnterMb: crit,
    });
  };

  return (
    <div className="space-y-4">
      <section
        className="rounded-xl border p-4"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
        <h2 className="text-sm font-semibold">Appearance & Accessibility</h2>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Theme ({theme === 'dark' ? 'Charcoal Dark' : 'Warm Cream Light'})
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{
              borderColor: 'var(--sw-border)',
              backgroundColor: 'var(--sw-surface-elevated)',
            }}
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Switch Theme
          </button>
        </div>
      </section>

      <section
        className="rounded-xl border p-4"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4" style={{ color: 'var(--sw-accent)' }} aria-hidden="true" />
            <h2 className="text-sm font-semibold">Independent Reminders (Task Scheduler)</h2>
          </div>
          <button
            type="button"
            onClick={() => void handleReconcile()}
            className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs"
            style={{ borderColor: 'var(--sw-border)' }}
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Sync Scheduler
          </button>
        </div>
        <form onSubmit={(e) => void handleCreateReminder(e)} className="mb-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            placeholder="Reminder message..."
            aria-label="Reminder message"
            className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          />
          <input
            type="number"
            min={1}
            max={1440}
            value={remMinutes}
            onChange={(e) => setRemMinutes(e.target.value)}
            aria-label="Minutes from now"
            className="w-20 rounded-lg border px-2 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          />
          <select
            value={remChoice}
            onChange={(e) => setRemChoice(e.target.value as RecurrenceChoice)}
            aria-label="Reminder recurrence"
            className="rounded-lg border px-2 py-1.5 text-xs"
            style={{
              backgroundColor: 'var(--sw-surface-elevated)',
              borderColor: 'var(--sw-border)',
            }}
          >
            <option value="OneTime">One-time</option>
            <option value="hourly">Hourly</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
          <button
            type="submit"
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-white"
            style={{ backgroundColor: 'var(--sw-accent)' }}
          >
            Schedule
          </button>
        </form>
        {remStatus && (
          <p className="mb-2 text-xs" role="status" style={{ color: 'var(--sw-accent)' }}>
            {remStatus}
          </p>
        )}
        {remError && (
          <p className="mb-2 text-xs text-red-400" role="alert">
            {remError}
          </p>
        )}
        <div className="space-y-1.5">
          {reminders.map((rem) => (
            <div
              key={rem.id}
              className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
              style={{
                borderColor: 'var(--sw-border)',
                backgroundColor: 'var(--sw-surface-elevated)',
              }}
            >
              <div>
                <p className="font-medium">{rem.title}</p>
                <p style={{ color: 'var(--sw-muted)' }}>
                  {rem.kind}
                  {rem.recurrenceRule ? ` (${rem.recurrenceRule})` : ''} · {rem.status} ·{' '}
                  {new Date(rem.triggerAt).toLocaleString()}
                  {rem.syncState && rem.syncState !== 'Synced' ? ` · Sync: ${rem.syncState}` : ''}
                  {rem.deliveryState && rem.deliveryState !== 'Pending'
                    ? ` · Delivery: ${rem.deliveryState}`
                    : ''}
                </p>
                {(rem.lastSyncError || rem.lastDeliveryError) && (
                  <p className="text-red-400">{rem.lastSyncError ?? rem.lastDeliveryError}</p>
                )}
              </div>
              {rem.status !== 'Cancelled' && rem.status !== 'Fired' && (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleSnooze(rem.id)}
                    className="rounded border px-2 py-1"
                    style={{ borderColor: 'var(--sw-border)' }}
                  >
                    +15m
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCancel(rem.id)}
                    className="rounded border px-2 py-1"
                    style={{ borderColor: 'var(--sw-border)' }}
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <section
        className="rounded-xl border p-4"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4" style={{ color: 'var(--sw-accent)' }} aria-hidden="true" />
            <h2 className="text-sm font-semibold">Resource Guardian & Gaming Mode</h2>
          </div>
          <button
            type="button"
            onClick={() => void refreshTelemetry()}
            className="rounded-lg border px-2.5 py-1 text-xs"
            style={{ borderColor: 'var(--sw-border)' }}
          >
            Refresh
          </button>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
          <div>
            <dt style={{ color: 'var(--sw-muted)' }}>Guardian State</dt>
            <dd className="font-medium">{telemetry.guardianState}</dd>
          </div>
          <div>
            <dt style={{ color: 'var(--sw-muted)' }}>Available RAM</dt>
            <dd className="font-medium">{telemetry.availableRamMb} MB</dd>
          </div>
          <div>
            <dt style={{ color: 'var(--sw-muted)' }}>Working Set</dt>
            <dd className="font-medium">{telemetry.processWorkingSetMb.toFixed(1)} MB</dd>
          </div>
        </dl>
        <form
          onSubmit={handleSaveThresholds}
          className="mt-3 flex flex-wrap items-end gap-2 text-xs"
        >
          <label style={{ color: 'var(--sw-muted)' }}>
            Low RAM (MB):
            <input
              type="number"
              value={lowMb}
              onChange={(e) => setLowMb(e.target.value)}
              className="ml-1.5 w-20 rounded border px-2 py-1"
              style={{
                backgroundColor: 'var(--sw-surface-elevated)',
                borderColor: 'var(--sw-border)',
                color: 'var(--sw-text)',
              }}
            />
          </label>
          <label style={{ color: 'var(--sw-muted)' }}>
            Critical (MB):
            <input
              type="number"
              value={critMb}
              onChange={(e) => setCritMb(e.target.value)}
              className="ml-1.5 w-20 rounded border px-2 py-1"
              style={{
                backgroundColor: 'var(--sw-surface-elevated)',
                borderColor: 'var(--sw-border)',
                color: 'var(--sw-text)',
              }}
            />
          </label>
          <button
            type="submit"
            className="rounded-lg border px-2.5 py-1"
            style={{ borderColor: 'var(--sw-border)' }}
          >
            Save Thresholds
          </button>
        </form>
        <div
          className="mt-3 flex items-center justify-between border-t pt-3"
          style={{ borderColor: 'var(--sw-border)' }}
        >
          <span className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Gaming Mode (hides widget, disables animations, keeps reminders)
          </span>
          <button
            type="button"
            onClick={() => void toggleGamingMode()}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
            style={{
              backgroundColor: telemetry.gamingModeActive ? '#b45309' : 'var(--sw-accent)',
            }}
          >
            <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
            {telemetry.gamingModeActive ? 'Disable Gaming Mode' : 'Enable Gaming Mode'}
          </button>
        </div>
      </section>

      <section
        className="rounded-xl border p-4"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
        <h2 className="text-sm font-semibold">Local Data, Backup, Restore & Export</h2>
        <p className="mt-1 text-xs" style={{ color: 'var(--sw-muted)' }}>
          All data stays local on your machine. Back up SQLite, restore a validated `.db` backup, or
          export tasks anytime.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleBackup()}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{
              borderColor: 'var(--sw-border)',
              backgroundColor: 'var(--sw-surface-elevated)',
            }}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Create Local Backup
          </button>
          <button
            type="button"
            onClick={() => void handleExport('json')}
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ borderColor: 'var(--sw-border)' }}
          >
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => void handleExport('csv')}
            className="rounded-lg border px-3 py-1.5 text-xs font-medium"
            style={{ borderColor: 'var(--sw-border)' }}
          >
            Export CSV
          </button>
        </div>

        <div className="mt-3 border-t pt-3" style={{ borderColor: 'var(--sw-border)' }}>
          <p className="mb-2 text-xs font-medium">Restore Database Backup</p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handlePickBackupFile()}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
              style={{
                borderColor: 'var(--sw-border)',
                backgroundColor: 'var(--sw-surface-elevated)',
              }}
            >
              <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Choose .db Backup File
            </button>
            {selectedBackupPath && (
              <span className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                Selected: {selectedBackupPath.split(/[\\/]/).pop()}
              </span>
            )}
          </div>

          {pendingConfirmPath && (
            <div
              className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-xs"
              style={{
                borderColor: '#b45309',
                backgroundColor: 'var(--sw-surface-elevated)',
              }}
            >
              <span>
                Restore <strong>{pendingConfirmPath.split(/[\\/]/).pop()}</strong>? A safety backup
                of your current database will be created first.
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => void handleConfirmedRestore(pendingConfirmPath)}
                  className="inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium text-white"
                  style={{ backgroundColor: 'var(--sw-accent)' }}
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  {restoring ? 'Restoring...' : 'Confirm Restore'}
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => setPendingConfirmPath(null)}
                  className="rounded border px-2.5 py-1"
                  style={{ borderColor: 'var(--sw-border)' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {backups.length > 0 && (
            <ul className="mt-2.5 space-y-1 text-xs">
              {backups.slice(0, 5).map((b) => (
                <li key={b} className="flex items-center justify-between gap-2">
                  <span className="truncate" style={{ color: 'var(--sw-muted)' }}>
                    {b}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingConfirmPath(b)}
                    className="shrink-0 rounded border px-2 py-0.5"
                    style={{ borderColor: 'var(--sw-border)' }}
                  >
                    Select
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {backupMessage && (
          <p className="mt-2 text-xs" role="status" style={{ color: 'var(--sw-accent)' }}>
            {backupMessage}
          </p>
        )}
        {backupError && (
          <p className="mt-2 text-xs text-red-400" role="alert">
            {backupError}
          </p>
        )}
      </section>
    </div>
  );
}
