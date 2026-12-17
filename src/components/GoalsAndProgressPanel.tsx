import { useMemo, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, Circle, Gift, Plus, Target, Trash2, TrendingUp } from 'lucide-react';
import { useStepwiseStore } from '../store/useStepwiseStore';
import type { GoalDurationType } from '../types/stepwise';
import { getCompletedLocalDateKey, getPlannedDateKey, toLocalDateKey } from './HomeDashboard';

export function GoalsPanel() {
  const goals = useStepwiseStore((s) => s.goals);
  const rewards = useStepwiseStore((s) => s.rewards);
  const tasks = useStepwiseStore((s) => s.tasks);
  const addGoal = useStepwiseStore((s) => s.addGoal);
  const toggleGoalCompleted = useStepwiseStore((s) => s.toggleGoalCompleted);
  const deleteGoal = useStepwiseStore((s) => s.deleteGoal);
  const linkTaskToGoal = useStepwiseStore((s) => s.linkTaskToGoal);
  const addReward = useStepwiseStore((s) => s.addReward);
  const toggleRewardClaimed = useStepwiseStore((s) => s.toggleRewardClaimed);
  const deleteReward = useStepwiseStore((s) => s.deleteReward);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationType, setDurationType] = useState<GoalDurationType>('Weekly');
  const [targetValue, setTargetValue] = useState('3');
  const [unit, setUnit] = useState('tasks');
  const [startDate, setStartDate] = useState(() => toLocalDateKey(new Date()));
  const [targetDate, setTargetDate] = useState('');
  const [linkSelections, setLinkSelections] = useState<Record<string, string>>({});

  const [rewardTitle, setRewardTitle] = useState('');
  const [rewardDesc, setRewardDesc] = useState('');
  const [rewardBudget, setRewardBudget] = useState('');
  const [rewardCriteria, setRewardCriteria] = useState('');
  const [rewardGoalId, setRewardGoalId] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoalSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setErrorMsg(null);
    try {
      await addGoal({
        title: title.trim(),
        description: description.trim(),
        durationType,
        targetValue: Math.max(1, Number.parseInt(targetValue, 10) || 1),
        unit: unit.trim() || 'tasks',
        startDate: startDate || null,
        targetDate: targetDate || null,
      });
      setTitle('');
      setDescription('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRewardSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rewardTitle.trim()) return;
    setErrorMsg(null);
    try {
      await addReward({
        goalId: rewardGoalId || null,
        title: rewardTitle.trim(),
        description: rewardDesc.trim(),
        budget: rewardBudget.trim(),
        criteria: rewardCriteria.trim(),
      });
      setRewardTitle('');
      setRewardDesc('');
      setRewardBudget('');
      setRewardCriteria('');
      setRewardGoalId('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-5">
      {errorMsg && (
        <p className="text-xs text-red-400" role="alert">
          {errorMsg}
        </p>
      )}

      {/* Create Goal */}
      <form onSubmit={(e) => void handleGoalSubmit(e)} className="pace-card p-4">
        <h2 className="mb-3 text-sm font-semibold">Create Goal</h2>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Complete 5 DSA problems"
            aria-label="Goal title"
            className="pace-input px-3 py-2 text-sm sm:col-span-2"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Why this matters (optional)"
            aria-label="Goal description"
            className="pace-input px-3 py-2 text-xs sm:col-span-2"
          />
          <select
            value={durationType}
            onChange={(e) => setDurationType(e.target.value as GoalDurationType)}
            aria-label="Goal duration"
            className="pace-input px-3 py-2 text-xs"
          >
            <option value="Daily">Daily</option>
            <option value="Weekly">Weekly</option>
            <option value="Monthly">Monthly</option>
            <option value="Custom">Custom</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={1000}
              value={targetValue}
              onChange={(e) => setTargetValue(e.target.value)}
              aria-label="Target value"
              className="pace-input w-20 px-2.5 py-2 text-xs"
            />
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="unit (e.g., problems, sessions)"
              aria-label="Unit of measurement"
              className="pace-input flex-1 px-2.5 py-2 text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--sw-muted)' }}>
            <span>Start:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              aria-label="Goal start date"
              className="pace-input flex-1 px-2 py-1.5 text-xs"
            />
          </label>
          <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--sw-muted)' }}>
            <span>End:</span>
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              aria-label="Goal end date"
              className="pace-input flex-1 px-2 py-1.5 text-xs"
            />
          </label>
        </div>
        <button
          type="submit"
          className="pace-btn-primary mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Goal
        </button>
      </form>

      {/* Goals List */}
      <div className="space-y-3">
        {goals.map((goal) => {
          const linked = tasks.filter((t) => goal.taskIds.includes(t.id));
          const done = linked.filter((t) => t.status === 'Completed').length;
          const denom = Math.max(goal.targetValue, linked.length, 1);
          const pct = goal.completed ? 100 : Math.min(100, Math.round((done / denom) * 100));
          const unlinked = tasks.filter(
            (t) => !goal.taskIds.includes(t.id) && t.status !== 'Archived',
          );

          return (
            <article key={goal.id} className="pace-card space-y-2.5 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => void toggleGoalCompleted(goal.id)}
                    aria-label={
                      goal.completed ? `Reopen ${goal.title}` : `Mark ${goal.title} completed`
                    }
                    className="mt-0.5"
                    style={{ color: goal.completed ? 'var(--sw-accent)' : 'var(--sw-muted)' }}
                  >
                    {goal.completed ? (
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Circle className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Target
                        className="h-3.5 w-3.5"
                        style={{ color: 'var(--sw-accent)' }}
                        aria-hidden="true"
                      />
                      <h3
                        className={`text-sm font-semibold ${goal.completed ? 'line-through opacity-70' : ''}`}
                      >
                        {goal.title}
                      </h3>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: 'var(--sw-surface-elevated)',
                          color: 'var(--sw-muted)',
                        }}
                      >
                        {goal.durationType}
                      </span>
                    </div>
                    {goal.description && (
                      <p className="mt-1 text-xs" style={{ color: 'var(--sw-muted)' }}>
                        {goal.description}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs" style={{ color: 'var(--sw-muted)' }}>
                    {done}/{goal.targetValue} {goal.unit} ({pct}%)
                  </span>
                  <button
                    type="button"
                    onClick={() => void deleteGoal(goal.id)}
                    aria-label={`Delete goal ${goal.title}`}
                    className="p-1 text-red-400 hover:opacity-80"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div
                className="h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--sw-surface-elevated)' }}
              >
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${pct}%`, backgroundColor: 'var(--sw-accent)' }}
                />
              </div>

              {unlinked.length > 0 && (
                <div className="flex gap-2 pt-1">
                  <select
                    value={linkSelections[goal.id] ?? ''}
                    onChange={(e) =>
                      setLinkSelections((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    aria-label={`Link task to ${goal.title}`}
                    className="pace-input flex-1 px-2 py-1 text-xs"
                  >
                    <option value="">Link a task to this goal...</option>
                    {unlinked.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const tid = linkSelections[goal.id];
                      if (!tid) return;
                      void linkTaskToGoal(goal.id, tid);
                      setLinkSelections((prev) => ({ ...prev, [goal.id]: '' }));
                    }}
                    className="pace-btn-secondary px-2.5 py-1 text-xs"
                  >
                    Link
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Optional Personal Rewards */}
      <section aria-label="Personal rewards" className="pace-card space-y-3 p-4">
        <div className="flex items-center gap-2">
          <Gift className="h-4 w-4" style={{ color: 'var(--sw-accent)' }} aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold">Personal Rewards (Optional)</h2>
            <p className="text-xs" style={{ color: 'var(--sw-muted)' }}>
              Celebrate consistency with small, guilt-free rewards.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleRewardSubmit(e)} className="grid gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={rewardTitle}
            onChange={(e) => setRewardTitle(e.target.value)}
            placeholder="Reward title (e.g., Iced coffee & walk)"
            aria-label="Reward title"
            className="pace-input px-3 py-1.5 text-xs"
          />
          <input
            type="text"
            value={rewardBudget}
            onChange={(e) => setRewardBudget(e.target.value)}
            placeholder="Budget (optional, e.g., $10)"
            aria-label="Reward budget"
            className="pace-input px-3 py-1.5 text-xs"
          />
          <input
            type="text"
            value={rewardCriteria}
            onChange={(e) => setRewardCriteria(e.target.value)}
            placeholder="Completion criteria (e.g., Finish 3 sessions)"
            aria-label="Reward criteria"
            className="pace-input px-3 py-1.5 text-xs"
          />
          <select
            value={rewardGoalId}
            onChange={(e) => setRewardGoalId(e.target.value)}
            aria-label="Link reward to goal"
            className="pace-input px-3 py-1.5 text-xs"
          >
            <option value="">Any milestone (optional goal)</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={rewardDesc}
            onChange={(e) => setRewardDesc(e.target.value)}
            placeholder="Description (optional)"
            aria-label="Reward description"
            className="pace-input px-3 py-1.5 text-xs sm:col-span-2"
          />
          <div>
            <button type="submit" className="pace-btn-primary px-3 py-1.5 text-xs font-medium">
              Add Reward
            </button>
          </div>
        </form>

        <div className="space-y-2">
          {rewards.map((reward) => (
            <div
              key={reward.id}
              className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
              style={{
                borderColor: reward.claimed ? 'var(--sw-accent)' : 'var(--sw-border)',
                backgroundColor: 'var(--sw-surface-elevated)',
              }}
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <Award
                    className="h-3.5 w-3.5"
                    style={{ color: reward.claimed ? 'var(--sw-accent)' : 'var(--sw-muted)' }}
                    aria-hidden="true"
                  />
                  <span className="font-medium">{reward.title}</span>
                  {reward.budget && (
                    <span style={{ color: 'var(--sw-muted)' }}>({reward.budget})</span>
                  )}
                </div>
                {reward.criteria && (
                  <p className="mt-0.5" style={{ color: 'var(--sw-muted)' }}>
                    Criteria: {reward.criteria}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void toggleRewardClaimed(reward.id)}
                  className={
                    reward.claimed
                      ? 'pace-btn-secondary px-2.5 py-1'
                      : 'pace-btn-primary px-2.5 py-1'
                  }
                >
                  {reward.claimed ? 'Claimed' : 'Claim'}
                </button>
                <button
                  type="button"
                  onClick={() => void deleteReward(reward.id)}
                  aria-label={`Delete reward ${reward.title}`}
                  className="p-1 text-red-400 hover:opacity-80"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function ProgressPanel() {
  const tasks = useStepwiseStore((s) => s.tasks);
  const goals = useStepwiseStore((s) => s.goals);
  const reflections = useStepwiseStore((s) => s.reflections);
  const saveReflection = useStepwiseStore((s) => s.saveReflection);

  const [accomplished, setAccomplished] = useState('');
  const [difficult, setDifficult] = useState('');
  const [improve, setImprove] = useState('');

  const analytics = useMemo(() => {
    const now = new Date();
    const todayKey = toLocalDateKey(now);
    const weekAgo = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
    const weekAgoKey = toLocalDateKey(weekAgo);
    const monthPrefix = todayKey.slice(0, 7);

    const completedTasks = tasks.filter((t) => t.status === 'Completed');
    const completedSubtasks = tasks.reduce(
      (acc, t) => acc + t.subtasks.filter((s) => s.completed).length,
      0,
    );
    const activeDaySet = new Set<string>();
    let dailyDone = 0;
    let weeklyDone = 0;
    let monthlyDone = 0;

    for (const t of completedTasks) {
      const cKey = getCompletedLocalDateKey(t);
      if (!cKey) continue;
      activeDaySet.add(cKey);
      if (cKey === todayKey) dailyDone += 1;
      if (cKey >= weekAgoKey && cKey <= todayKey) weeklyDone += 1;
      if (cKey.startsWith(monthPrefix)) monthlyDone += 1;
    }

    // Last 7 days trend (planned vs completed)
    const trendDays: { label: string; planned: number; completed: number }[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now.getTime() - offset * 24 * 60 * 60 * 1000);
      const key = toLocalDateKey(d);
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      const planned = tasks.filter((t) => getPlannedDateKey(t) === key).length;
      const completed = completedTasks.filter((t) => getCompletedLocalDateKey(t) === key).length;
      trendDays.push({ label, planned, completed });
    }

    const byPriority = (['Urgent', 'High', 'Medium', 'Low'] as const).map((p) => ({
      label: p,
      count: completedTasks.filter((t) => t.priority === p).length,
    }));

    const byBucket = [
      { label: 'Must Do', key: 'MustDo' },
      { label: 'Would Like', key: 'WouldLikeToDo' },
      { label: 'If Energy', key: 'IfIHaveEnergy' },
    ].map((b) => ({
      label: b.label,
      count: completedTasks.filter((t) => t.scheduleBucket === b.key).length,
    }));

    return {
      dailyDone,
      weeklyDone,
      monthlyDone,
      completedSubtasks,
      activeDays: activeDaySet.size,
      trendDays,
      byPriority,
      byBucket,
      totalCompleted: completedTasks.length,
    };
  }, [tasks]);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (!accomplished.trim() && !difficult.trim() && !improve.trim()) return;
    void saveReflection({
      weekStart: toLocalDateKey(new Date()),
      accomplished: accomplished.trim(),
      difficult: difficult.trim(),
      postponed: '',
      worked: '',
      improve: improve.trim(),
    });
    setAccomplished('');
    setDifficult('');
    setImprove('');
  };

  const maxTrend = Math.max(1, ...analytics.trendDays.map((d) => Math.max(d.planned, d.completed)));

  return (
    <div className="space-y-4">
      {/* Daily / Weekly / Monthly / Subtasks / Active Days */}
      <div className="grid gap-3 sm:grid-cols-5">
        {[
          { label: 'Today', value: analytics.dailyDone },
          { label: 'Last 7 Days', value: analytics.weeklyDone },
          { label: 'This Month', value: analytics.monthlyDone },
          { label: 'Subtasks Done', value: analytics.completedSubtasks },
          { label: 'Active Days', value: analytics.activeDays },
        ].map((stat) => (
          <div key={stat.label} className="pace-card p-3.5">
            <p className="text-[11px]" style={{ color: 'var(--sw-muted)' }}>
              {stat.label}
            </p>
            <p className="mt-1 text-xl font-semibold">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* 7-Day Planned vs Completed Trend */}
      <section aria-label="7-day completion trend" className="pace-card p-4">
        <h2 className="mb-3 text-sm font-semibold">7-Day Trend (Planned vs Completed)</h2>
        <div className="grid grid-cols-7 items-end gap-2">
          {analytics.trendDays.map((day, idx) => (
            <div key={`${day.label}-${idx}`} className="flex flex-col items-center gap-1.5">
              <div className="flex h-20 items-end gap-1">
                <div
                  title={`${day.planned} planned`}
                  className="w-2.5 rounded-t"
                  style={{
                    height: `${Math.max(4, Math.round((day.planned / maxTrend) * 100))}%`,
                    backgroundColor: 'var(--sw-border)',
                  }}
                />
                <div
                  title={`${day.completed} completed`}
                  className="w-2.5 rounded-t"
                  style={{
                    height: `${Math.max(4, Math.round((day.completed / maxTrend) * 100))}%`,
                    backgroundColor: 'var(--sw-accent)',
                  }}
                />
              </div>
              <span className="text-[10px]" style={{ color: 'var(--sw-muted)' }}>
                {day.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Priority, Bucket & Goal Progress */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="pace-card p-4 text-xs">
          <h3 className="mb-2.5 text-sm font-semibold">By Priority</h3>
          <div className="space-y-1.5">
            {analytics.byPriority.map((p) => (
              <div key={p.label} className="flex items-center justify-between">
                <span style={{ color: 'var(--sw-muted)' }}>{p.label}</span>
                <span className="font-semibold">{p.count}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="pace-card p-4 text-xs">
          <h3 className="mb-2.5 text-sm font-semibold">By Schedule Bucket</h3>
          <div className="space-y-1.5">
            {analytics.byBucket.map((b) => (
              <div key={b.label} className="flex items-center justify-between">
                <span style={{ color: 'var(--sw-muted)' }}>{b.label}</span>
                <span className="font-semibold">{b.count}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="pace-card p-4 text-xs">
          <h3 className="mb-2.5 text-sm font-semibold">Goal Progress</h3>
          <p style={{ color: 'var(--sw-muted)' }}>
            {goals.filter((g) => g.completed).length} / {goals.length} goals completed
          </p>
          <p className="mt-1" style={{ color: 'var(--sw-muted)' }}>
            {analytics.totalCompleted} total tasks completed all-time
          </p>
        </div>
      </div>

      {/* Weekly Reflection */}
      <form onSubmit={handleSave} className="pace-card p-4">
        <div className="mb-2.5 flex items-center gap-2">
          <TrendingUp
            className="h-4 w-4"
            style={{ color: 'var(--sw-accent)' }}
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold">Optional Weekly Reflection (Local Only)</h2>
        </div>
        <div className="space-y-2">
          <input
            type="text"
            value={accomplished}
            onChange={(e) => setAccomplished(e.target.value)}
            placeholder="What did I accomplish?"
            aria-label="What did I accomplish?"
            className="pace-input w-full px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={difficult}
            onChange={(e) => setDifficult(e.target.value)}
            placeholder="What was difficult or repeatedly postponed?"
            aria-label="What was difficult?"
            className="pace-input w-full px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={improve}
            onChange={(e) => setImprove(e.target.value)}
            placeholder="What should I adjust next week?"
            aria-label="What should I adjust?"
            className="pace-input w-full px-3 py-2 text-sm"
          />
        </div>
        <button type="submit" className="pace-btn-primary mt-3 px-3.5 py-1.5 text-xs font-semibold">
          Save Reflection
        </button>
      </form>

      {reflections.length > 0 && (
        <div className="space-y-2">
          {reflections.map((r) => (
            <div key={r.id} className="pace-card p-3 text-xs">
              <p className="font-semibold">Week of {r.weekStart}</p>
              {r.accomplished && <p className="mt-1">Accomplished: {r.accomplished}</p>}
              {r.difficult && <p className="mt-0.5">Difficult: {r.difficult}</p>}
              {r.improve && <p className="mt-0.5">Adjust: {r.improve}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
