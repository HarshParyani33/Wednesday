import { useState } from 'react';
import { Cpu, Download, Gamepad2, Moon, Sun } from 'lucide-react';
import { StepwiseBridge } from '../lib/bridge';
import { useStepwiseStore } from '../store/useStepwiseStore';

export function SettingsPanel() {
  const theme = useStepwiseStore((s) => s.theme);
  const telemetry = useStepwiseStore((s) => s.telemetry);
  const toggleTheme = useStepwiseStore((s) => s.toggleTheme);
  const toggleGamingMode = useStepwiseStore((s) => s.toggleGamingMode);
  const refreshTelemetry = useStepwiseStore((s) => s.refreshTelemetry);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  const handleBackup = async () => {
    const result = await StepwiseBridge.createBackup();
    setBackupMessage(
      result.endsWith('.db')
        ? `Backup saved to: ${result}`
        : 'Local JSON snapshot generated in browser mode.',
    );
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
        <h2 className="text-sm font-semibold">Local Data & Backup</h2>
        <p className="mt-1 text-xs" style={{ color: 'var(--sw-muted)' }}>
          All data stays local on your machine. Create an instant snapshot anytime.
        </p>
        <button
          type="button"
          onClick={() => void handleBackup()}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
          style={{ borderColor: 'var(--sw-border)', backgroundColor: 'var(--sw-surface-elevated)' }}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Create Local Backup
        </button>
        {backupMessage && (
          <p className="mt-2 text-xs" role="status" style={{ color: 'var(--sw-accent)' }}>
            {backupMessage}
          </p>
        )}
      </section>
    </div>
  );
}
