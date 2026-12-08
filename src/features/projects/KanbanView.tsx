import { Paperclip, Plus, Repeat } from 'lucide-react';
import { useState } from 'react';
import {
  formatShortDate,
  isOverdue,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
} from '../../lib/dateUtils';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { Task, TaskStatus } from '../../types/models';

const COLUMNS: TaskStatus[] = ['todo', 'in_progress', 'in_review', 'done'];

export function KanbanView() {
  const { tasks, nav, createTask, moveTaskStatus, openTaskDetail, selectedTaskDetail } =
    usePlanoraStore();

  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [hoverCol, setHoverCol] = useState<TaskStatus | null>(null);
  const [addingCol, setAddingCol] = useState<TaskStatus | null>(null);
  const [newTitle, setNewTitle] = useState('');

  const grouped: Record<TaskStatus, Task[]> = {
    todo: [],
    in_progress: [],
    in_review: [],
    done: [],
  };
  for (const t of tasks) {
    grouped[t.status].push(t);
  }

  const handleDropOnColumn = async (targetStatus: TaskStatus) => {
    setHoverCol(null);
    if (!draggedTaskId) return;
    const colTasks = grouped[targetStatus];
    const lastPos = colTasks.length > 0 ? colTasks[colTasks.length - 1].position : 0;
    await moveTaskStatus(draggedTaskId, targetStatus, lastPos + 1000);
    setDraggedTaskId(null);
  };

  const handleAddInCol = async (e: React.FormEvent, status: TaskStatus) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    await createTask({
      title: newTitle.trim(),
      status,
      projectId: nav.type === 'project' ? nav.projectId : null,
    });
    setNewTitle('');
    setAddingCol(null);
  };

  return (
    <div className="flex h-full gap-4 overflow-x-auto p-6">
      {COLUMNS.map((status) => {
        const meta = TASK_STATUS_META[status];
        const colTasks = grouped[status];
        const isOver = hoverCol === status;

        return (
          <div
            key={status}
            onDragOver={(e) => {
              e.preventDefault();
              if (hoverCol !== status) setHoverCol(status);
            }}
            onDragLeave={() => {
              if (hoverCol === status) setHoverCol(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              void handleDropOnColumn(status);
            }}
            className={`flex h-full w-80 shrink-0 flex-col rounded-2xl border p-3 transition ${
              isOver
                ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/20'
                : 'border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/60'
            }`}
          >
            {/* Column Header */}
            <div className="mb-3 flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                  {meta.label}
                </h3>
                <span className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                  {colTasks.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddingCol(status);
                  setNewTitle('');
                }}
                className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800"
                title={`Add task to ${meta.label}`}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            {/* Cards */}
            <div className="flex-1 space-y-2.5 overflow-y-auto pr-0.5">
              {addingCol === status && (
                <form
                  onSubmit={(e) => void handleAddInCol(e, status)}
                  className="rounded-xl border border-indigo-300 bg-white p-2.5 shadow-sm dark:border-indigo-700 dark:bg-slate-900"
                >
                  <input
                    autoFocus
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Task title..."
                    className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
                  />
                  <div className="mt-2 flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAddingCol(null)}
                      className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Add
                    </button>
                  </div>
                </form>
              )}

              {colTasks.map((task) => {
                const overdue = isOverdue(task.dueAt, task.status);
                const selected = selectedTaskDetail?.id === task.id;
                return (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={() => setDraggedTaskId(task.id)}
                    onDragEnd={() => {
                      setDraggedTaskId(null);
                      setHoverCol(null);
                    }}
                    onClick={() => void openTaskDetail(task.id)}
                    className={`cursor-pointer rounded-xl border bg-white p-3 shadow-xs transition hover:shadow-md dark:bg-slate-900 ${
                      selected
                        ? 'border-indigo-500 ring-1 ring-indigo-500'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          TASK_PRIORITY_META[task.priority].badgeClass
                        }`}
                      >
                        {TASK_PRIORITY_META[task.priority].label}
                      </span>
                      {task.colorHex && (
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: task.colorHex }}
                          title={task.labelName ?? undefined}
                        />
                      )}
                    </div>

                    <p
                      className={`text-sm font-medium ${
                        task.status === 'done'
                          ? 'text-slate-400 line-through'
                          : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </p>

                    {task.tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {task.tags.map((tg) => (
                          <span
                            key={tg.id}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            #{tg.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                      <span className={overdue ? 'font-semibold text-rose-500' : ''}>
                        {task.dueAt ? formatShortDate(task.dueAt) : 'No due date'}
                      </span>
                      <div className="flex items-center gap-2">
                        {task.recurrenceRule && <Repeat className="h-3 w-3 text-indigo-500" />}
                        {task.subtaskCount > 0 && (
                          <span>
                            {task.completedSubtaskCount}/{task.subtaskCount} sub
                          </span>
                        )}
                        {task.checklistCount > 0 && (
                          <span>
                            {task.completedChecklistCount}/{task.checklistCount} chk
                          </span>
                        )}
                        {task.attachmentCount > 0 && (
                          <span className="flex items-center gap-0.5">
                            <Paperclip className="h-3 w-3" />
                            {task.attachmentCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
