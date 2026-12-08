import { AlertTriangle, CalendarClock, CheckCircle2, FolderKanban, Plus } from 'lucide-react';
import {
  formatShortDate,
  PROJECT_STATUS_META,
  TASK_PRIORITY_META,
} from '../../lib/dateUtils';
import { usePlanoraStore } from '../../store/usePlanoraStore';

export function DashboardView() {
  const { dashboard, filter, labels, setFilter, setNav, openProjectModal, openTaskDetail, setQuickAddOpen } =
    usePlanoraStore();

  if (!dashboard) {
    return (
      <div className="p-8 text-sm text-slate-500 dark:text-slate-400">Loading dashboard...</div>
    );
  }

  const activeLabel = filter.labelId ? labels.find((l) => l.id === filter.labelId) ?? null : null;
  const projects = filter.labelId
    ? dashboard.projects.filter((p) => p.labelId === filter.labelId)
    : dashboard.projects;
  const overdueTasks = filter.labelId
    ? dashboard.overdueTasks.filter((t) => t.labelId === filter.labelId)
    : dashboard.overdueTasks;
  const upcomingTasks = filter.labelId
    ? dashboard.upcomingTasks.filter((t) => t.labelId === filter.labelId)
    : dashboard.upcomingTasks;
  const { stats } = dashboard;

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      {activeLabel && (
        <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-2 text-xs dark:border-indigo-900 dark:bg-indigo-950/30">
          <span className="flex items-center gap-2 font-medium text-indigo-800 dark:text-indigo-200">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: activeLabel.colorHex }}
            />
            Filtering dashboard by label: {activeLabel.name}
          </span>
          <button
            type="button"
            onClick={() => void setFilter({ labelId: null })}
            className="font-medium text-indigo-600 hover:underline dark:text-indigo-300"
          >
            Clear filter
          </button>
        </div>
      )}
      {/* KPI summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Active Projects"
          value={stats.totalProjects}
          sub={`${stats.activeProjects} in progress`}
          icon={<FolderKanban className="h-5 w-5 text-indigo-500" />}
        />
        <StatCard
          label="Open Tasks"
          value={stats.activeTasks}
          sub={`${stats.completedTasks} completed`}
          icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
        />
        <StatCard
          label="Overdue Tasks"
          value={stats.overdueCount}
          sub="Needs attention"
          tone={stats.overdueCount > 0 ? 'danger' : 'neutral'}
          icon={<AlertTriangle className="h-5 w-5 text-rose-500" />}
        />
        <StatCard
          label="Due Next 7 Days"
          value={stats.dueSoonCount}
          sub="Upcoming schedule"
          icon={<CalendarClock className="h-5 w-5 text-amber-500" />}
        />
      </div>

      {/* Overdue & Upcoming split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              Overdue Tasks ({overdueTasks.length})
            </h2>
          </div>
          {overdueTasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No overdue tasks. You are on track.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {overdueTasks.slice(0, 8).map((t) => (
                <li
                  key={t.id}
                  onClick={() => void openTaskDetail(t.id)}
                  className="flex cursor-pointer items-center justify-between py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-md px-2 -mx-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                      {t.title}
                    </p>
                    <p className="text-xs text-slate-400">
                      {t.projectName ?? 'Inbox'} · Due {formatShortDate(t.dueAt)}
                    </p>
                  </div>
                  <span
                    className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      TASK_PRIORITY_META[t.priority].badgeClass
                    }`}
                  >
                    {TASK_PRIORITY_META[t.priority].label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <CalendarClock className="h-4 w-4 text-amber-500" />
              Upcoming (Next 7 Days)
            </h2>
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              + Add task
            </button>
          </div>
          {upcomingTasks.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Nothing due in the next 7 days.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {upcomingTasks.slice(0, 8).map((t) => (
                <li
                  key={t.id}
                  onClick={() => void openTaskDetail(t.id)}
                  className="flex cursor-pointer items-center justify-between py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-md px-2 -mx-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                      {t.title}
                    </p>
                    <p className="text-xs text-slate-400">
                      {t.projectName ?? 'Inbox'} · Due {formatShortDate(t.dueAt)}
                    </p>
                  </div>
                  <span
                    className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      TASK_PRIORITY_META[t.priority].badgeClass
                    }`}
                  >
                    {TASK_PRIORITY_META[t.priority].label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Projects Overview */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Projects</h2>
          <button
            type="button"
            onClick={() => openProjectModal(null)}
            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            New Project
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Create your first project to start tracking tasks
            </p>
            <button
              type="button"
              onClick={() => openProjectModal(null)}
              className="mt-3 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Create Project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((p) => (
              <div
                key={p.id}
                onClick={() => void setNav({ type: 'project', projectId: p.id })}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 transition hover:border-indigo-400 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: p.colorHex ?? '#6366f1' }}
                    />
                    <h3 className="truncate font-semibold text-slate-900 dark:text-white">
                      {p.name}
                    </h3>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      PROJECT_STATUS_META[p.status].badgeClass
                    }`}
                  >
                    {PROJECT_STATUS_META[p.status].label}
                  </span>
                </div>

                {p.description && (
                  <p className="mt-1.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                    {p.description}
                  </p>
                )}

                <div className="mt-4">
                  <div className="mb-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      {p.completedTasks}/{p.totalTasks} tasks
                    </span>
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {p.progress}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${p.progress}%`,
                        backgroundColor: p.colorHex ?? '#6366f1',
                      }}
                    />
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Due {formatShortDate(p.dueDate)}</span>
                  {p.overdueTasks > 0 && (
                    <span className="font-medium text-rose-500">
                      {p.overdueTasks} overdue
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  icon,
  tone = 'neutral',
}: {
  label: string;
  value: number;
  sub: string;
  icon: React.ReactNode;
  tone?: 'neutral' | 'danger';
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
        {icon}
      </div>
      <div
        className={`mt-2 text-2xl font-bold ${
          tone === 'danger'
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-slate-900 dark:text-white'
        }`}
      >
        {value}
      </div>
      <div className="mt-0.5 text-xs text-slate-400">{sub}</div>
    </div>
  );
}
