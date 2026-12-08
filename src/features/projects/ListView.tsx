import { CheckCircle2, Circle, Paperclip, Repeat, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  formatShortDate,
  isOverdue,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
} from '../../lib/dateUtils';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { TaskStatus } from '../../types/models';

export function ListView() {
  const {
    tasks,
    nav,
    createTask,
    updateTask,
    deleteTask,
    openTaskDetail,
    selectedTaskDetail,
  } = usePlanoraStore();

  const [inlineTitle, setInlineTitle] = useState('');

  const handleInlineCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inlineTitle.trim()) return;
    await createTask({
      title: inlineTitle.trim(),
      projectId: nav.type === 'project' ? nav.projectId : null,
    });
    setInlineTitle('');
  };

  return (
    <div className="flex h-full flex-col overflow-hidden p-6">
      {/* Inline quick-create bar */}
      <form onSubmit={(e) => void handleInlineCreate(e)} className="mb-4 flex gap-2">
        <input
          type="text"
          value={inlineTitle}
          onChange={(e) => setInlineTitle(e.target.value)}
          placeholder="Add a task and press Enter..."
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-white"
        />
        <button
          type="submit"
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
        >
          Add Task
        </button>
      </form>

      <div className="flex-1 overflow-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {tasks.length === 0 ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center p-8 text-center">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              No matching tasks
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Type above or press <kbd className="rounded bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">N</kbd> to add one.
            </p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-400">
              <tr>
                <th className="w-10 px-4 py-2.5"></th>
                <th className="px-3 py-2.5">Task</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Priority</th>
                <th className="px-3 py-2.5">Due Date</th>
                <th className="px-3 py-2.5">Tags</th>
                <th className="w-10 px-3 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {tasks.map((task) => {
                const overdue = isOverdue(task.dueAt, task.status);
                const selected = selectedTaskDetail?.id === task.id;
                return (
                  <tr
                    key={task.id}
                    onClick={() => void openTaskDetail(task.id)}
                    className={`cursor-pointer transition ${
                      selected
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <td
                      className="px-4 py-2.5"
                      onClick={(e) => {
                        e.stopPropagation();
                        const nextStatus: TaskStatus = task.status === 'done' ? 'todo' : 'done';
                        void updateTask(task.id, { status: nextStatus });
                      }}
                    >
                      {task.status === 'done' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-300 hover:text-indigo-500 dark:text-slate-600" />
                      )}
                    </td>

                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        {task.colorHex && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: task.colorHex }}
                          />
                        )}
                        <span
                          className={`font-medium ${
                            task.status === 'done'
                              ? 'text-slate-400 line-through'
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </span>
                        {task.recurrenceRule && (
                          <span title="Recurring task">
                            <Repeat className="h-3.5 w-3.5 text-indigo-500" />
                          </span>
                        )}
                        {task.subtaskCount > 0 && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            {task.completedSubtaskCount}/{task.subtaskCount} sub
                          </span>
                        )}
                        {task.checklistCount > 0 && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                            {task.completedChecklistCount}/{task.checklistCount} chk
                          </span>
                        )}
                        {task.attachmentCount > 0 && (
                          <span className="flex items-center gap-0.5 text-[11px] text-slate-400">
                            <Paperclip className="h-3 w-3" />
                            {task.attachmentCount}
                          </span>
                        )}
                      </div>
                      {nav.type !== 'project' && task.projectName && (
                        <span className="text-[11px] text-slate-400">{task.projectName}</span>
                      )}
                    </td>

                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={task.status}
                        onChange={(e) =>
                          void updateTask(task.id, { status: e.target.value as TaskStatus })
                        }
                        className={`rounded-full px-2 py-0.5 text-xs font-medium focus:outline-none ${
                          TASK_STATUS_META[task.status].badgeClass
                        }`}
                      >
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="in_review">In Review</option>
                        <option value="done">Done</option>
                      </select>
                    </td>

                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          TASK_PRIORITY_META[task.priority].badgeClass
                        }`}
                      >
                        {TASK_PRIORITY_META[task.priority].label}
                      </span>
                    </td>

                    <td
                      className={`px-3 py-2.5 text-xs ${
                        overdue
                          ? 'font-semibold text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {formatShortDate(task.dueAt)}
                    </td>

                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {task.tags.map((tg) => (
                          <span
                            key={tg.id}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            #{tg.name}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => void deleteTask(task.id)}
                        title="Delete task"
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
