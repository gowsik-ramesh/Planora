import { Activity } from 'lucide-react';
import { formatDateTime } from '../../lib/dateUtils';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { ActivityLog } from '../../types/models';

export function ActivityFeedView() {
  const { projectActivity, openTaskDetail } = usePlanoraStore();

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Activity className="h-4 w-4 text-indigo-500" />
          Project Activity Feed
        </h2>

        {projectActivity.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            No activity recorded in this project yet.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {projectActivity.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 py-3 text-xs">
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {item.actorName}
                  </span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">
                    {formatActivityMessage(item)}
                  </span>
                  {item.taskId && (
                    <button
                      type="button"
                      onClick={() => void openTaskDetail(item.taskId!)}
                      className="ml-2 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      View task
                    </button>
                  )}
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {formatDateTime(item.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function formatActivityMessage(log: ActivityLog): string {
  const meta = log.metadata;
  const taskTitle = typeof meta.taskTitle === 'string' ? `"${meta.taskTitle}"` : 'a task';
  switch (log.action) {
    case 'project_created':
      return `created project "${String(meta.projectName ?? '')}"`;
    case 'project_status_changed':
      return `changed project status from ${String(meta.from)} to ${String(meta.to)}`;
    case 'task_created':
      return `created task ${taskTitle}`;
    case 'task_status_changed':
      return `moved ${taskTitle} from ${String(meta.from)} to ${String(meta.to)}`;
    case 'task_assigned':
      return meta.assigneeId ? `assigned ${taskTitle}` : `unassigned ${taskTitle}`;
    case 'comment_added':
      return `commented on ${taskTitle}`;
    default:
      return log.action.replace(/_/g, ' ');
  }
}
