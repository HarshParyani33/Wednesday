import { useState, type FormEvent } from 'react';
import { Cpu, Download, FolderOpen, Gamepad2, Info, Moon, RotateCcw, Sun } from 'lucide-react';
import { StepwiseBridge } from '../lib/bridge';
import { useStepwiseStore } from '../store/useStepwiseStore';
import { PaceLogo } from './PaceLogo';

export function SettingsPanel() {
  const theme = useStepwiseStore((s) => s.theme);
  const telemetry = useStepwiseStore((s) => s.telemetry);
  const guardianSettings = useStepwiseStore((s) => s.guardianSettings);
  const backups = useStepwiseStore((s) => s.backups);
  const widgetAlwaysOnTop = useStepwiseStore((s) => s.widgetAlwaysOnTop);
  const dataLocation = useStepwiseStore((s) => s.dataLocation);
  const toggleTheme = useStepwiseStore((s) => s.toggleTheme);
  const toggleWidgetAlwaysOnTop = useStepwiseStore((s) => s.toggleWidgetAlwaysOnTop);
  const toggleGamingMode = useStepwiseStore((s) => s.toggleGamingMode);
  const refreshTelemetry = useStepwiseStore((s) => s.refreshTelemetry);
  const refreshBackups = useStepwiseStore((s) => s.refreshBackups);
  const restoreBackup = useStepwiseStore((s) => s.restoreBackup);
  const updateGuardianSettings = useStepwiseStore((s) => s.updateGuardianSettings);

  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [selectedBackupPath, setSelectedBackupPath] = useState<string | null>(null);
  const [pendingConfirmPath, setPendingConfirmPath] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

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
    a.download = `pace_tasks.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveThresholds = (e: FormEvent) => {
    e.preventDefault();
    const low = Math.max(512, Number.parseInt(lowMb, 10) || 1024);
    const crit = Math.max(256, Number.parseInt(critMb, 10) || 384);
    void updateGuardianSettings({
      ...guardianSettings,
      lowMemoryEnterMb: low,
      lowMemoryExitMb: low + 256,
      criticalEnterMb: crit,
    });
  };

  return (
    <div className="space-y-4">
      <section className="pace-card p-4">
        <h2 className="text-sm font-semibold">Appearance & Widget Preferences</h2>
        <div className="mt-3 flex items-center justify-between">
          <span className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Theme ({theme === 'dark' ? 'Carbon & Crisp Emerald' : 'Warm Paper & Terracotta'})
          </span>
          <button
            type="button"
            onClick={() => void toggleTheme()}
            className="pace-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            {theme === 'dark' ? (
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Switch Theme
          </button>
        </div>
        <div
          className="mt-3 flex items-center justify-between border-t pt-3"
          style={{ borderColor: 'var(--sw-border)' }}
        >
          <span className="text-xs" style={{ color: 'var(--sw-muted)' }}>
            Pin Floating Widget Always on Top
          </span>
          <button
            type="button"
            onClick={() => void toggleWidgetAlwaysOnTop()}
            className="pace-btn-secondary px-3 py-1.5 text-xs font-medium"
          >
            {widgetAlwaysOnTop ? 'Pinned (On)' : 'Unpinned (Off)'}
          </button>
        </div>
      </section>

      <section className="pace-card p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4" style={{ color: 'var(--sw-accent)' }} aria-hidden="true" />
            <h2 className="text-sm font-semibold">Resource Guardian & Gaming Mode</h2>
          </div>
          <button
            type="button"
            onClick={() => void refreshTelemetry()}
            className="pace-btn-secondary px-2.5 py-1 text-xs"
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
              className="pace-input ml-1.5 w-20 px-2 py-1"
            />
          </label>
          <label style={{ color: 'var(--sw-muted)' }}>
            Critical (MB):
            <input
              type="number"
              value={critMb}
              onChange={(e) => setCritMb(e.target.value)}
              className="pace-input ml-1.5 w-20 px-2 py-1"
            />
          </label>
          <button type="submit" className="pace-btn-secondary px-2.5 py-1">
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

      <section className="pace-card p-4">
        <h2 className="text-sm font-semibold">Local Data, Backup, Restore & Export</h2>
        <p className="mt-1 text-xs" style={{ color: 'var(--sw-muted)' }}>
          All data stays local on your machine. Back up SQLite, restore a validated `.db` backup, or
          export tasks anytime.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleBackup()}
            className="pace-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Create Local Backup
          </button>
          <button
            type="button"
            onClick={() => void handleExport('json')}
            className="pace-btn-secondary px-3 py-1.5 text-xs font-medium"
          >
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => void handleExport('csv')}
            className="pace-btn-secondary px-3 py-1.5 text-xs font-medium"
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
              className="pace-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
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
                borderColor: 'var(--sw-warning)',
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
                  className="pace-btn-primary inline-flex items-center gap-1 px-2.5 py-1 font-medium"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  {restoring ? 'Restoring...' : 'Confirm Restore'}
                </button>
                <button
                  type="button"
                  disabled={restoring}
                  onClick={() => setPendingConfirmPath(null)}
                  className="pace-btn-secondary px-2.5 py-1"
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
                    className="pace-btn-secondary shrink-0 px-2 py-0.5"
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

      <section className="pace-card p-4 text-xs">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4" style={{ color: 'var(--sw-accent)' }} aria-hidden="true" />
            <h2 className="text-sm font-semibold">About PACE</h2>
          </div>
          <PaceLogo variant="full" className="h-9 w-auto" />
        </div>
        <p className="font-medium">PACE — Progress at your own pace.</p>
        <p className="mt-1" style={{ color: 'var(--sw-muted)' }}>
          Plan. Act. Celebrate. Evolve. Offline-first Windows productivity companion (v0.2.0).
        </p>
        <p className="mt-2" style={{ color: 'var(--sw-muted)' }}>
          Data location: <code className="break-all">{dataLocation || 'Local SQLite'}</code>
        </p>
      </section>
    </div>
  );
}
