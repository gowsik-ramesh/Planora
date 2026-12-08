import {
  Activity,
  Archive,
  CalendarRange,
  Columns3,
  Edit3,
  List,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
} from 'lucide-react';
import type { RefObject } from 'react';
import { PROJECT_STATUS_META } from '../../lib/dateUtils';
import { usePlanoraStore, type ProjectViewMode } from '../../store/usePlanoraStore';
import type { TaskFilter, TaskPriority, TaskStatus } from '../../types/models';

export function TopBar({ searchInputRef }: { searchInputRef: RefObject<HTMLInputElement | null> }) {
  const {
    nav,
    projects,
    archivedProjects,
    labels,
    tags,
    viewMode,
    filter,
    setViewMode,
    setFilter,
    setQuickAddOpen,
    setLabelManagerOpen,
    openProjectModal,
    openShareModal,
    archiveProject,
  } = usePlanoraStore();

  const activeProject =
    nav.type === 'project'
      ? [...projects, ...archivedProjects].find((p) => p.id === nav.projectId) ?? null
      : null;

  const title =
    nav.type === 'dashboard'
      ? 'Dashboard'
      : nav.type === 'inbox'
      ? 'Inbox'
      : nav.type === 'all_tasks'
      ? 'All Tasks'
      : nav.type === 'reminders'
      ? 'Reminders'
      : nav.type === 'calendar'
      ? 'Calendar'
      : nav.type === 'team'
      ? 'Team & Cloud Sync'
      : activeProject?.name ?? 'Project';

  const isTaskWorkspace =
    nav.type !== 'dashboard' &&
    nav.type !== 'reminders' &&
    nav.type !== 'calendar' &&
    nav.type !== 'team';

  return (
    <header className="border-b border-slate-200 bg-white px-6 py-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {activeProject && (
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: activeProject.colorHex ?? '#6366f1' }}
            />
          )}
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h1>
          {activeProject && (
            <>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  PROJECT_STATUS_META[activeProject.status].badgeClass
                }`}
              >
                {PROJECT_STATUS_META[activeProject.status].label}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {activeProject.completedTasks}/{activeProject.totalTasks} done ({activeProject.progress}%)
              </span>
              <button
                type="button"
                onClick={() => openProjectModal(activeProject)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="Edit project"
              >
                <Edit3 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void archiveProject(activeProject.id, !activeProject.isArchived)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title={activeProject.isArchived ? 'Unarchive project' : 'Archive project'}
              >
                <Archive className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  void openShareModal('project', activeProject.id, activeProject.name)
                }
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Share or export project"
              >
                <Share2 className="h-3 w-3" />
                Share
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isTaskWorkspace && (
            <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <ViewButton
                active={viewMode === 'list'}
                icon={<List className="h-3.5 w-3.5" />}
                label="List"
                onClick={() => setViewMode('list')}
              />
              <ViewButton
                active={viewMode === 'kanban'}
                icon={<Columns3 className="h-3.5 w-3.5" />}
                label="Board"
                onClick={() => setViewMode('kanban')}
              />
              <ViewButton
                active={viewMode === 'timeline'}
                icon={<CalendarRange className="h-3.5 w-3.5" />}
                label="Timeline"
                onClick={() => setViewMode('timeline')}
              />
              {nav.type === 'project' && (
                <ViewButton
                  active={viewMode === 'activity'}
                  icon={<Activity className="h-3.5 w-3.5" />}
                  label="Activity"
                  onClick={() => setViewMode('activity')}
                />
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>New Task</span>
          </button>
        </div>
      </div>

      {/* Filter & search bar on task views */}
      {isTaskWorkspace && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              ref={searchInputRef}
              type="text"
              value={filter.search ?? ''}
              onChange={(e) => void setFilter({ search: e.target.value })}
              placeholder="Search tasks or tags... (/)"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </div>

          <select
            value={filter.statuses?.[0] ?? ''}
            onChange={(e) =>
              void setFilter({
                statuses: e.target.value ? [e.target.value as TaskStatus] : undefined,
              })
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">All statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="in_review">In Review</option>
            <option value="done">Done</option>
          </select>

          <select
            value={filter.priorities?.[0] ?? ''}
            onChange={(e) =>
              void setFilter({
                priorities: e.target.value ? [e.target.value as TaskPriority] : undefined,
              })
            }
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={filter.labelId ?? ''}
            onChange={(e) => void setFilter({ labelId: e.target.value || null })}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">All labels</option>
            {labels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setLabelManagerOpen(true)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          >
            Manage Labels
          </button>

          {tags.length > 0 && (
            <select
              value={filter.tagName ?? ''}
              onChange={(e) => void setFilter({ tagName: e.target.value || null })}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">All tags</option>
              {tags.map((t) => (
                <option key={t.id} value={t.name}>
                  #{t.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={`${filter.sortBy ?? 'position'}:${filter.sortDir ?? 'asc'}`}
            onChange={(e) => {
              const [sortBy, sortDir] = e.target.value.split(':') as [
                NonNullable<TaskFilter['sortBy']>,
                NonNullable<TaskFilter['sortDir']>,
              ];
              void setFilter({ sortBy, sortDir });
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="position:asc">Sort: Manual</option>
            <option value="due_at:asc">Sort: Due date (earliest)</option>
            <option value="due_at:desc">Sort: Due date (latest)</option>
            <option value="priority:asc">Sort: Priority (highest)</option>
            <option value="created_at:desc">Sort: Newest</option>
            <option value="title:asc">Sort: Title (A–Z)</option>
          </select>
        </div>
      )}
    </header>
  );
}

function ViewButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
        active
          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
          : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

export type { ProjectViewMode };
