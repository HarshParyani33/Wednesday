import { Check, Clock, ShieldAlert, X } from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';

export function BacklogPanel() {
  const getPendingSuggestions = useStepwiseStore((s) => s.getPendingSuggestions);
  const acceptSuggestion = useStepwiseStore((s) => s.acceptSuggestion);
  const rejectSuggestion = useStepwiseStore((s) => s.rejectSuggestion);
  const postponeTask = useStepwiseStore((s) => s.postponeTask);

  const suggestions = getPendingSuggestions();

  return (
    <div className="space-y-4">
      <div
        className="rounded-xl border p-4"
        style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
      >
        <h2 className="text-sm font-semibold">Smart Backlog Suggestions</h2>
        <p className="mt-1 text-xs" style={{ color: 'var(--sw-muted)' }}>
          Wednesday never changes priorities silently. Review each suggestion and decide what fits
          your week.
        </p>
      </div>

      {suggestions.length === 0 ? (
        <div
          className="rounded-xl border p-6 text-center text-sm"
          style={{
            backgroundColor: 'var(--sw-surface)',
            borderColor: 'var(--sw-border)',
            color: 'var(--sw-muted)',
          }}
        >
          Your backlog looks balanced right now — no priority changes suggested.
        </div>
      ) : (
        <div className="space-y-3">
          {suggestions.map((sug) => (
            <article
              key={sug.id}
              className="rounded-xl border p-4"
              style={{ backgroundColor: 'var(--sw-surface)', borderColor: 'var(--sw-border)' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div
                    className="flex items-center gap-2 text-xs font-medium"
                    style={{ color: 'var(--sw-accent)' }}
                  >
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                    {sug.currentPriority} → {sug.suggestedPriority}
                  </div>
                  <h3 className="mt-1 text-sm font-semibold">{sug.taskTitle}</h3>
                  <p className="mt-1 text-xs" style={{ color: 'var(--sw-muted)' }}>
                    {sug.explanation}
                  </p>
                  <ul className="mt-2 list-disc pl-4 text-xs" style={{ color: 'var(--sw-muted)' }}>
                    {sug.supportingConditions.map((cond) => (
                      <li key={cond}>{cond}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void acceptSuggestion(sug)}
                  className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-white"
                  style={{ backgroundColor: 'var(--sw-accent)' }}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => void rejectSuggestion(sug)}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: 'var(--sw-border)' }}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void postponeTask(sug.taskId);
                    void rejectSuggestion(sug);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: 'var(--sw-border)' }}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Reschedule
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
