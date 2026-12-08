import {
  Archive,
  Bell,
  Calendar,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Monitor,
  Moon,
  Palette,
  Plus,
  Sun,
  Users,
} from 'lucide-react';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { ThemeMode } from '../../types/models';

export function Sidebar() {
  const {
    activeWorkspace,
    workspaces,
    projects,
    archivedProjects,
    labels,
    reminders,
    syncStatus,
    updateState,
    filter,
    showArchived,
    nav,
    theme,
    setNav,
    setFilter,
    setShowArchived,
    setTheme,
    switchWorkspace,
    openProjectModal,
    setLabelManagerOpen,
    checkForUpdates,
    installUpdate,
  } = usePlanoraStore();

  const cycleTheme = () => {
    const order: ThemeMode[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    void setTheme(next);
  };

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* macOS traffic light drag spacer */}
      <div className="app-drag-region flex h-12 items-center justify-between px-4 pt-2">
        <div className="app-no-drag ml-16 flex items-center gap-2 font-semibold tracking-tight text-slate-900 dark:text-white">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
            P
          </span>
          <span>Planora</span>
        </div>
      </div>

      {/* Workspace selector */}
      <div className="px-3 pb-2">
        <select
          value={activeWorkspace?.id ?? ''}
          onChange={(e) => {
            if (e.target.value) void switchWorkspace(e.target.value);
          }}
          className="w-full rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:outline-none dark:bg-slate-800 dark:text-slate-200"
        >
          {workspaces.map((ws) => (
            <option key={ws.id} value={ws.id}>
              {ws.name} Workspace
            </option>
          ))}
        </select>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-2">
        <NavButton
          active={nav.type === 'dashboard'}
          icon={<LayoutDashboard className="h-4 w-4" />}
          label="Dashboard"
          onClick={() => void setNav({ type: 'dashboard' })}
        />
        <NavButton
          active={nav.type === 'inbox'}
          icon={<Inbox className="h-4 w-4" />}
          label="Inbox"
          onClick={() => void setNav({ type: 'inbox' })}
        />
        <NavButton
          active={nav.type === 'all_tasks'}
          icon={<ListChecks className="h-4 w-4" />}
          label="All Tasks"
          onClick={() => void setNav({ type: 'all_tasks' })}
        />
        <NavButton
          active={nav.type === 'reminders'}
          icon={<Bell className="h-4 w-4" />}
          label="Reminders"
          badge={
            reminders.filter((r) => r.status === 'pending' || r.status === 'fired' || r.status === 'snoozed')
              .length
          }
          onClick={() => void setNav({ type: 'reminders' })}
        />
        <NavButton
          active={nav.type === 'calendar'}
          icon={<Calendar className="h-4 w-4" />}
          label="Calendar"
          onClick={() => void setNav({ type: 'calendar' })}
        />
        <NavButton
          active={nav.type === 'team'}
          icon={<Users className="h-4 w-4" />}
          label="Team & Sync"
          badge={syncStatus?.pendingCount}
          onClick={() => void setNav({ type: 'team' })}
        />

        {/* Projects header */}
        <div className="mt-5 flex items-center justify-between px-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <span className="flex items-center gap-1.5">
            <FolderKanban className="h-3.5 w-3.5" />
            Projects
          </span>
          <button
            type="button"
            onClick={() => openProjectModal(null)}
            title="New project"
            className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-0.5">
          {projects.length === 0 ? (
            <p className="px-3 py-2 text-xs text-slate-400">No projects yet</p>
          ) : (
            projects.map((p) => {
              const isActive = nav.type === 'project' && nav.projectId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void setNav({ type: 'project', projectId: p.id })}
                  className={`group flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-sm transition ${
                    isActive
                      ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: p.colorHex ?? '#6366f1' }}
                    />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="ml-2 shrink-0 text-[11px] text-slate-400">
                    {p.progress}%
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Archived Projects */}
        <div className="pt-3">
          <button
            type="button"
            onClick={() => void setShowArchived(!showArchived)}
            className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {showArchived ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            <Archive className="h-3.5 w-3.5" />
            <span>Archived</span>
          </button>

          {showArchived && (
            <div className="mt-1 space-y-0.5 pl-3">
              {archivedProjects.length === 0 ? (
                <p className="px-2 py-1 text-xs text-slate-400">None archived</p>
              ) : (
                archivedProjects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void setNav({ type: 'project', projectId: p.id })}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1 text-left text-xs text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  >
                    <span className="truncate">{p.name}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Color Labels */}
        <div className="mt-4 flex items-center justify-between px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          <span className="flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5" />
            Labels
          </span>
          <button
            type="button"
            onClick={() => setLabelManagerOpen(true)}
            title="Manage labels"
            className="rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 px-2 pb-2">
          {labels.map((l) => {
            const active = filter.labelId === l.id;
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => void setFilter({ labelId: active ? null : l.id })}
                title={`Filter by ${l.name}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: l.colorHex }}
                />
                <span className="max-w-[90px] truncate">{l.name}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Footer: Theme & Shortcuts hint */}
      <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2.5 dark:border-slate-800">
        <button
          type="button"
          onClick={cycleTheme}
          className="flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Switch theme (Light / Dark / System)"
        >
          {theme === 'light' ? (
            <Sun className="h-3.5 w-3.5" />
          ) : theme === 'dark' ? (
            <Moon className="h-3.5 w-3.5" />
          ) : (
            <Monitor className="h-3.5 w-3.5" />
          )}
          <span className="capitalize">{theme}</span>
        </button>
        <button
          type="button"
          onClick={() =>
            updateState.status === 'downloaded'
              ? void installUpdate()
              : void checkForUpdates()
          }
          className="text-[11px] text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
          title={updateState.message ?? 'Check for app updates (⌘⇧Space quick-add)'}
        >
          {updateState.status === 'checking'
            ? 'Checking...'
            : updateState.status === 'downloaded'
            ? 'Install Update'
            : 'Check Updates'}
        </button>
      </div>
    </aside>
  );
}

function NavButton({
  active,
  icon,
  label,
  badge,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition ${
        active
          ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
          : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
      }`}
    >
      <span className="flex items-center gap-2.5">
        {icon}
        <span>{label}</span>
      </span>
      {badge !== undefined && badge > 0 && (
        <span className="rounded-full bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200">
          {badge}
        </span>
      )}
    </button>
  );
}
