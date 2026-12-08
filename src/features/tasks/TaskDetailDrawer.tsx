import {
  Bell,
  CheckSquare,
  ExternalLink,
  ListTree,
  MessageSquare,
  Paperclip,
  Plus,
  Repeat,
  Send,
  Share2,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatDateTime, formatFileSize, toDateTimeLocalValue } from '../../lib/dateUtils';
import { formatRecurrenceSummary } from '../../lib/recurrence';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type {
  RecurrenceFrequency,
  RecurrenceRule,
  ReminderPresetType,
  TaskPriority,
  TaskStatus,
} from '../../types/models';

export function TaskDetailDrawer() {
  const {
    selectedTaskDetail: task,
    projects,
    labels,
    reminders,
    members,
    taskComments,
    openTaskDetail,
    updateTask,
    deleteTask,
    createTask,
    addChecklistItem,
    toggleChecklistItem,
    deleteChecklistItem,
    attachFiles,
    openAttachment,
    deleteAttachment,
    createReminder,
    snoozeReminder,
    markReminderDone,
    deleteReminder,
    addComment,
    deleteComment,
    openShareModal,
  } = usePlanoraStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [newSubtask, setNewSubtask] = useState('');
  const [newCheckItem, setNewCheckItem] = useState('');
  const [newTag, setNewTag] = useState('');
  const [customReminderAt, setCustomReminderAt] = useState('');
  const [commentText, setCommentText] = useState('');
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);

  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
    }
  }, [task]);

  if (!task) return null;

  const commitTitle = () => {
    const clean = title.trim();
    if (clean && clean !== task.title) {
      void updateTask(task.id, { title: clean });
    }
  };

  const commitDescription = () => {
    if (description !== task.description) {
      void updateTask(task.id, { description });
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    await createTask({
      title: newSubtask.trim(),
      projectId: task.projectId,
      parentTaskId: task.id,
    });
    setNewSubtask('');
  };

  const handleAddChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckItem.trim()) return;
    await addChecklistItem(task.id, newCheckItem.trim());
    setNewCheckItem('');
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTag.trim().replace(/^#/, '');
    if (!clean) return;
    const next = [...new Set([...task.tags.map((t) => t.name), clean])];
    await updateTask(task.id, { tagNames: next });
    setNewTag('');
  };

  const handleRemoveTag = (tagName: string) => {
    const next = task.tags.map((t) => t.name).filter((n) => n !== tagName);
    void updateTask(task.id, { tagNames: next });
  };

  const handleRecurrenceChange = (freq: string) => {
    if (!freq) {
      void updateTask(task.id, { recurrenceRule: null });
      return;
    }
    const rule: RecurrenceRule = {
      frequency: freq as RecurrenceFrequency,
      interval: task.recurrenceRule?.interval ?? 1,
    };
    void updateTask(task.id, { recurrenceRule: rule });
  };

  const taskReminders = reminders.filter((r) => r.taskId === task.id);

  const handlePresetReminder = async (presetType: Exclude<ReminderPresetType, 'custom'>) => {
    if (!task.dueAt) return;
    await createReminder({
      taskId: task.id,
      title: task.title,
      labelId: task.labelId,
      presetType,
      taskDueAt: task.dueAt,
    });
  };

  const handleCustomReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customReminderAt) return;
    await createReminder({
      taskId: task.id,
      title: task.title,
      labelId: task.labelId,
      presetType: 'custom',
      remindAt: new Date(customReminderAt).toISOString(),
    });
    setCustomReminderAt('');
  };

  const handleCommentInputChange = (val: string) => {
    setCommentText(val);
    const match = val.match(/@([a-zA-Z0-9._-]*)$/);
    setMentionQuery(match ? match[1].toLowerCase() : null);
  };

  const insertMention = (handle: string) => {
    setCommentText((prev) => prev.replace(/@([a-zA-Z0-9._-]*)$/, `@${handle} `));
    setMentionQuery(null);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    await addComment(task.id, commentText.trim());
    setCommentText('');
    setMentionQuery(null);
  };

  const mentionCandidates =
    mentionQuery !== null
      ? members.filter(
          (m) =>
            (m.fullName ?? '').toLowerCase().includes(mentionQuery) ||
            m.email.toLowerCase().includes(mentionQuery)
        )
      : [];

  return (
    <aside className="flex h-full w-[420px] shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Drawer Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          {task.parentTaskId && (
            <button
              type="button"
              onClick={() => void openTaskDetail(task.parentTaskId)}
              className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            >
              ← Parent Task
            </button>
          )}
          <span className="text-xs font-medium text-slate-400">Task Details</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void openShareModal('task', task.id, task.title)}
            title="Share or export task"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
          >
            <Share2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void deleteTask(task.id)}
            title="Delete task"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void openTaskDetail(null)}
            title="Close (Esc)"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {/* Title & Description */}
        <div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            className="w-full bg-transparent text-base font-semibold text-slate-900 focus:outline-none dark:text-white"
          />
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={commitDescription}
            placeholder="Add notes or description..."
            className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200"
          />
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-slate-500">Project</label>
            <select
              value={task.projectId ?? ''}
              onChange={(e) =>
                void updateTask(task.id, { projectId: e.target.value || null })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Inbox (No project)</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-500">Status</label>
            <select
              value={task.status}
              onChange={(e) =>
                void updateTask(task.id, { status: e.target.value as TaskStatus })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="in_review">In Review</option>
              <option value="done">Done</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-500">Priority</label>
            <select
              value={task.priority}
              onChange={(e) =>
                void updateTask(task.id, { priority: e.target.value as TaskPriority })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-500">Color Label</label>
            <select
              value={task.labelId ?? ''}
              onChange={(e) =>
                void updateTask(task.id, { labelId: e.target.value || null })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">None</option>
              {labels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2">
            <label className="mb-1 block font-medium text-slate-500">Assignee</label>
            <select
              value={task.assigneeId ?? ''}
              onChange={(e) =>
                void updateTask(task.id, { assigneeId: e.target.value || null })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.id} value={m.userId}>
                  {m.fullName ? `${m.fullName} (${m.email})` : m.email}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-500">Start</label>
            <input
              type="datetime-local"
              value={toDateTimeLocalValue(task.startAt)}
              onChange={(e) =>
                void updateTask(task.id, {
                  startAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block font-medium text-slate-500">Due</label>
            <input
              type="datetime-local"
              value={toDateTimeLocalValue(task.dueAt)}
              onChange={(e) =>
                void updateTask(task.id, {
                  dueAt: e.target.value ? new Date(e.target.value).toISOString() : null,
                })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Recurrence */}
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
              <Repeat className="h-3.5 w-3.5 text-indigo-500" />
              Recurrence
            </span>
            <span className="text-[11px] text-slate-400">
              {formatRecurrenceSummary(task.recurrenceRule)}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <select
              value={task.recurrenceRule?.frequency ?? ''}
              onChange={(e) => handleRecurrenceChange(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="">Does not repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
            {task.recurrenceRule && (
              <input
                type="number"
                min={1}
                max={99}
                value={task.recurrenceRule.interval}
                onChange={(e) =>
                  void updateTask(task.id, {
                    recurrenceRule: {
                      ...task.recurrenceRule!,
                      interval: Math.max(1, Number(e.target.value) || 1),
                    },
                  })
                }
                className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                title="Repeat interval"
              />
            )}
          </div>
        </div>

        {/* Tags */}
        <div>
          <label className="mb-1.5 block text-xs font-medium text-slate-500">Tags</label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {task.tags.map((tg) => (
              <span
                key={tg.id}
                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                #{tg.name}
                <button
                  type="button"
                  onClick={() => handleRemoveTag(tg.name)}
                  className="text-slate-400 hover:text-rose-500"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <form onSubmit={(e) => void handleAddTag(e)} className="flex gap-1.5">
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Add tag (e.g. design)"
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Add
            </button>
          </form>
        </div>

        {/* Subtasks */}
        {!task.parentTaskId && (
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <ListTree className="h-3.5 w-3.5" />
              Subtasks ({task.subtasks.filter((s) => s.status === 'done').length}/
              {task.subtasks.length})
            </div>
            <div className="space-y-1.5">
              {task.subtasks.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-2.5 py-1.5 text-xs dark:border-slate-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        void updateTask(st.id, {
                          status: st.status === 'done' ? 'todo' : 'done',
                        })
                      }
                    >
                      {st.status === 'done' ? (
                        <CheckSquare className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Square className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void openTaskDetail(st.id)}
                      className={`truncate text-left hover:underline ${
                        st.status === 'done' ? 'text-slate-400 line-through' : ''
                      }`}
                    >
                      {st.title}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteTask(st.id)}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={(e) => void handleAddSubtask(e)} className="mt-2 flex gap-1.5">
              <input
                type="text"
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                placeholder="Add a subtask..."
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-lg border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}

        {/* Checklist */}
        <div>
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <CheckSquare className="h-3.5 w-3.5" />
            Checklist ({task.checklist.filter((c) => c.isCompleted).length}/{task.checklist.length})
          </div>
          <div className="space-y-1.5">
            {task.checklist.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 px-2.5 py-1.5 text-xs dark:border-slate-800"
              >
                <button
                  type="button"
                  onClick={() =>
                    void toggleChecklistItem(task.id, item.id, !item.isCompleted)
                  }
                  className="flex items-center gap-2 min-w-0 text-left"
                >
                  {item.isCompleted ? (
                    <CheckSquare className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  ) : (
                    <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                  <span
                    className={`truncate ${
                      item.isCompleted ? 'text-slate-400 line-through' : ''
                    }`}
                  >
                    {item.title}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void deleteChecklistItem(task.id, item.id)}
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <form onSubmit={(e) => void handleAddChecklist(e)} className="mt-2 flex gap-1.5">
            <input
              type="text"
              value={newCheckItem}
              onChange={(e) => setNewCheckItem(e.target.value)}
              placeholder="Add checklist item..."
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-lg border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {/* Attachments */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Paperclip className="h-3.5 w-3.5" />
              Attachments ({task.attachments.length})
            </span>
            <button
              type="button"
              onClick={() => void attachFiles(task.id)}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              + Attach File
            </button>
          </div>
          {task.attachments.length > 0 && (
            <div className="space-y-1.5">
              {task.attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-2.5 py-1.5 text-xs dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => void openAttachment(att.id)}
                    className="flex items-center gap-1.5 min-w-0 text-left text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" />
                    <span className="truncate">{att.fileName}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      ({formatFileSize(att.fileSize)})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteAttachment(task.id, att.id)}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reminders */}
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Bell className="h-3.5 w-3.5 text-indigo-500" />
              Reminders ({taskReminders.length})
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5 mb-2">
            {(
              [
                ['at_due', 'At due'],
                ['15m', '15m before'],
                ['1h', '1h before'],
                ['1d', '1d before'],
              ] as const
            ).map(([preset, text]) => (
              <button
                key={preset}
                type="button"
                disabled={!task.dueAt}
                onClick={() => void handlePresetReminder(preset)}
                title={task.dueAt ? `Remind ${text.toLowerCase()}` : 'Set a due date first'}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                + {text}
              </button>
            ))}
          </div>

          <form onSubmit={(e) => void handleCustomReminder(e)} className="flex gap-1.5 mb-2">
            <input
              type="datetime-local"
              value={customReminderAt}
              onChange={(e) => setCustomReminderAt(e.target.value)}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Custom
            </button>
          </form>

          {taskReminders.length > 0 && (
            <div className="space-y-1.5">
              {taskReminders.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] dark:bg-slate-800/60"
                >
                  <div className="min-w-0">
                    <span
                      className={
                        r.status === 'done'
                          ? 'text-slate-400 line-through'
                          : 'font-medium text-slate-700 dark:text-slate-200'
                      }
                    >
                      {formatDateTime(r.snoozedUntil ?? r.remindAt)}
                    </span>
                    <span className="ml-1.5 text-slate-400">({r.status})</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {r.status !== 'done' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void snoozeReminder(r.id, 10)}
                          className="rounded px-1.5 py-0.5 text-[10px] text-amber-600 hover:bg-amber-50 dark:text-amber-400"
                        >
                          +10m
                        </button>
                        <button
                          type="button"
                          onClick={() => void markReminderDone(r.id)}
                          className="rounded px-1.5 py-0.5 text-[10px] text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400"
                        >
                          Done
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void deleteReminder(r.id)}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Comments & @mentions */}
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />
            Comments ({taskComments.length})
          </div>

          {taskComments.length > 0 && (
            <div className="mb-3 space-y-2">
              {taskComments.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60"
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                      {c.authorName}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-slate-400">
                        {formatDateTime(c.createdAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteComment(task.id, c.id)}
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                    {c.body.split(/(@[a-zA-Z0-9._-]+)/g).map((part, i) =>
                      part.startsWith('@') ? (
                        <span
                          key={i}
                          className="rounded bg-indigo-100 px-1 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        >
                          {part}
                        </span>
                      ) : (
                        part
                      )
                    )}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="relative">
            {mentionCandidates.length > 0 && (
              <div className="absolute bottom-full left-0 right-0 z-20 mb-1 max-h-36 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {mentionCandidates.map((m) => {
                  const handle = m.email.split('@')[0] || m.fullName || 'user';
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => insertMention(handle)}
                      className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs hover:bg-indigo-50 dark:hover:bg-slate-800"
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        @{handle}
                      </span>
                      <span className="text-[10px] text-slate-400">{m.email}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <form onSubmit={(e) => void handleAddComment(e)} className="flex gap-1.5">
              <input
                type="text"
                value={commentText}
                onChange={(e) => handleCommentInputChange(e.target.value)}
                placeholder="Write a comment... Type @ to mention"
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-white hover:bg-indigo-700"
                title="Send comment"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </aside>
  );
}
