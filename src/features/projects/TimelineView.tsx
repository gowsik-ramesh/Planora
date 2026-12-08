import { useMemo } from 'react';
import { formatShortDate, isOverdue, TASK_STATUS_META } from '../../lib/dateUtils';
import { usePlanoraStore } from '../../store/usePlanoraStore';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_WIDTH = 44;

export function TimelineView() {
  const { tasks, openTaskDetail } = usePlanoraStore();

  const { days, startMs, datedTasks, undatedTasks } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const withDates = tasks.filter((t) => t.startAt || t.dueAt);
    const withoutDates = tasks.filter((t) => !t.startAt && !t.dueAt);

    let minMs = today.getTime() - 3 * DAY_MS;
    let maxMs = today.getTime() + 18 * DAY_MS;

    for (const t of withDates) {
      const s = t.startAt ? new Date(t.startAt).getTime() : new Date(t.dueAt!).getTime();
      const e = t.dueAt ? new Date(t.dueAt).getTime() : s;
      if (s < minMs) minMs = s - 2 * DAY_MS;
      if (e > maxMs) maxMs = e + 3 * DAY_MS;
    }

    const startDate = new Date(minMs);
    startDate.setHours(0, 0, 0, 0);
    const totalDays = Math.max(14, Math.ceil((maxMs - startDate.getTime()) / DAY_MS) + 1);

    const dayList: Date[] = [];
    for (let i = 0; i < totalDays; i++) {
      dayList.push(new Date(startDate.getTime() + i * DAY_MS));
    }

    return {
      days: dayList,
      startMs: startDate.getTime(),
      datedTasks: withDates,
      undatedTasks: withoutDates,
    };
  }, [tasks]);

  const totalWidth = days.length * DAY_WIDTH;

  return (
    <div className="flex h-full flex-col overflow-hidden p-6">
      <div className="flex-1 overflow-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {datedTasks.length === 0 ? (
          <div className="flex h-48 items-center justify-center text-xs text-slate-400">
            Add start or due dates to tasks to plot them on the timeline.
          </div>
        ) : (
          <div style={{ minWidth: `${240 + totalWidth}px` }}>
            {/* Header row */}
            <div className="sticky top-0 z-10 flex border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
              <div className="w-60 shrink-0 border-r border-slate-200 px-4 py-2 text-xs font-semibold text-slate-500 dark:border-slate-800">
                Task
              </div>
              <div className="flex">
                {days.map((d) => {
                  const isToday = d.toDateString() === new Date().toDateString();
                  return (
                    <div
                      key={d.toISOString()}
                      style={{ width: `${DAY_WIDTH}px` }}
                      className={`shrink-0 border-r border-slate-100 py-2 text-center text-[10px] dark:border-slate-800/70 ${
                        isToday
                          ? 'bg-indigo-50 font-bold text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300'
                          : 'text-slate-400'
                      }`}
                    >
                      <div>{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</div>
                      <div>{d.getDate()}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Task rows */}
            {datedTasks.map((task) => {
              const sMs = new Date(task.startAt ?? task.dueAt!).getTime();
              const eMs = new Date(task.dueAt ?? task.startAt!).getTime();
              const leftOffset = Math.max(0, ((sMs - startMs) / DAY_MS) * DAY_WIDTH);
              const spanDays = Math.max(1, Math.ceil((Math.max(eMs, sMs) - sMs) / DAY_MS) + 0.5);
              const barWidth = Math.max(DAY_WIDTH * 0.8, spanDays * DAY_WIDTH);
              const overdue = isOverdue(task.dueAt, task.status);

              return (
                <div
                  key={task.id}
                  onClick={() => void openTaskDetail(task.id)}
                  className="flex cursor-pointer items-center border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800/70 dark:hover:bg-slate-800/40"
                >
                  <div className="flex w-60 shrink-0 items-center justify-between border-r border-slate-200 px-4 py-2.5 dark:border-slate-800">
                    <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
                      {task.title}
                    </span>
                    <span
                      className={`ml-2 shrink-0 rounded-full px-1.5 py-0.5 text-[10px] ${
                        TASK_STATUS_META[task.status].badgeClass
                      }`}
                    >
                      {TASK_STATUS_META[task.status].label}
                    </span>
                  </div>

                  <div className="relative h-10 flex-1" style={{ width: `${totalWidth}px` }}>
                    <div
                      style={{
                        left: `${leftOffset}px`,
                        width: `${barWidth}px`,
                        backgroundColor: overdue
                          ? '#f43f5e'
                          : task.colorHex ?? '#6366f1',
                      }}
                      className="absolute top-2 flex h-6 items-center truncate rounded-md px-2 text-[11px] font-medium text-white shadow-xs"
                      title={`${task.title} (${formatShortDate(task.startAt)} → ${formatShortDate(task.dueAt)})`}
                    >
                      <span className="truncate">{task.title}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {undatedTasks.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-medium">Unscheduled ({undatedTasks.length}):</span>
          {undatedTasks.slice(0, 6).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => void openTaskDetail(t.id)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-0.5 hover:border-indigo-400 dark:border-slate-800 dark:bg-slate-900"
            >
              {t.title}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
