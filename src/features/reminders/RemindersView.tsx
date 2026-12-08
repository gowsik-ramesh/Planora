import { AlarmClock, Bell, BellRing, Check, Clock, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { formatDateTime } from '../../lib/dateUtils';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { Reminder } from '../../types/models';

export function RemindersView() {
  const {
    reminders,
    labels,
    filter,
    createReminder,
    snoozeReminder,
    markReminderDone,
    dismissReminder,
    deleteReminder,
    sendTestNotification,
    openTaskDetail,
  } = usePlanoraStore();

  const [title, setTitle] = useState('');
  const [remindAt, setRemindAt] = useState('');
  const [labelId, setLabelId] = useState('');
  const [notes, setNotes] = useState('');

  const visibleReminders = filter.labelId
    ? reminders.filter((r) => r.labelId === filter.labelId)
    : reminders;

  const active = visibleReminders.filter(
    (r) => r.status === 'pending' || r.status === 'fired' || r.status === 'snoozed'
  );
  const completed = visibleReminders.filter(
    (r) => r.status === 'done' || r.status === 'dismissed'
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !remindAt) return;
    await createReminder({
      title: title.trim(),
      notes,
      labelId: labelId || null,
      presetType: 'custom',
      remindAt: new Date(remindAt).toISOString(),
    });
    setTitle('');
    setNotes('');
    setRemindAt('');
  };

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      {/* Top action bar + Standalone Reminder Creator */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              New Standalone Reminder
            </h2>
            <p className="text-xs text-slate-400">
              Reminders keep running in the menu bar / system tray even when you close the window.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void sendTestNotification()}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <BellRing className="h-3.5 w-3.5 text-indigo-500" />
            Test Desktop Notification
          </button>
        </div>

        <form onSubmit={(e) => void handleCreate(e)} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <input
            required
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Reminder title..."
            className="md:col-span-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            required
            type="datetime-local"
            value={remindAt}
            onChange={(e) => setRemindAt(e.target.value)}
            className="md:col-span-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <select
            value={labelId}
            onChange={(e) => setLabelId(e.target.value)}
            className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">No label</option>
            {labels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional)"
            className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            className="md:col-span-1 flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </form>
      </div>

      {/* Active Reminders */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Bell className="h-4 w-4 text-indigo-500" />
          Active & Upcoming ({active.length})
        </h3>
        {active.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No active reminders. Add one above or attach presets inside any task.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {active.map((r) => (
              <ReminderItemRow
                key={r.id}
                reminder={r}
                onSnooze={(mins) => void snoozeReminder(r.id, mins)}
                onDone={() => void markReminderDone(r.id)}
                onDismiss={() => void dismissReminder(r.id)}
                onDelete={() => void deleteReminder(r.id)}
                onOpenTask={r.taskId ? () => void openTaskDetail(r.taskId!) : undefined}
              />
            ))}
          </div>
        )}
      </section>

      {/* Completed / Dismissed */}
      {completed.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Completed & Dismissed ({completed.length})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {completed.map((r) => (
              <ReminderItemRow
                key={r.id}
                reminder={r}
                onSnooze={(mins) => void snoozeReminder(r.id, mins)}
                onDone={() => void markReminderDone(r.id)}
                onDismiss={() => void dismissReminder(r.id)}
                onDelete={() => void deleteReminder(r.id)}
                onOpenTask={r.taskId ? () => void openTaskDetail(r.taskId!) : undefined}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ReminderItemRow({
  reminder,
  onSnooze,
  onDone,
  onDismiss,
  onDelete,
  onOpenTask,
}: {
  reminder: Reminder;
  onSnooze: (minutes: number) => void;
  onDone: () => void;
  onDismiss: () => void;
  onDelete: () => void;
  onOpenTask?: () => void;
}) {
  const isFinished = reminder.status === 'done' || reminder.status === 'dismissed';
  const effectiveTime = reminder.snoozedUntil ?? reminder.remindAt;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: reminder.colorHex ?? '#6366f1' }}
          />
          <span
            className={`text-sm font-medium ${
              isFinished
                ? 'text-slate-400 line-through'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {reminder.title}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${
              reminder.status === 'fired'
                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                : reminder.status === 'snoozed'
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : reminder.status === 'done'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {reminder.status}
          </span>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {reminder.status === 'snoozed' ? 'Snoozed until ' : ''}
            {formatDateTime(effectiveTime)}
          </span>
          {reminder.taskTitle && onOpenTask && (
            <button
              type="button"
              onClick={onOpenTask}
              className="text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Task: {reminder.taskTitle}
            </button>
          )}
          {reminder.notes && <span className="truncate">{reminder.notes}</span>}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {!isFinished && (
          <>
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
              <AlarmClock className="ml-2 h-3 w-3 text-slate-400" />
              <select
                defaultValue=""
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (val > 0) onSnooze(val);
                  e.target.value = '';
                }}
                className="bg-transparent px-1.5 py-1 text-xs text-slate-600 focus:outline-none dark:text-slate-200"
                title="Snooze reminder"
              >
                <option value="" disabled>
                  Snooze
                </option>
                <option value="10">10 min</option>
                <option value="30">30 min</option>
                <option value="60">1 hour</option>
                <option value="1440">1 day</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onDone}
              title="Mark done"
              className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              <Check className="h-3 w-3" />
              Done
            </button>

            <button
              type="button"
              onClick={onDismiss}
              title="Dismiss"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onDelete}
          title="Delete reminder"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
