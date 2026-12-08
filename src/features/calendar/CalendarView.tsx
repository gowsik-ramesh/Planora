import {
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Flag,
  RefreshCw,
  Unplug,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { usePlanoraStore } from '../../store/usePlanoraStore';
import type { CalendarItem, CalendarProvider, CalendarViewMode } from '../../types/models';

const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 .. 22:00

export function CalendarView() {
  const {
    calendarItems,
    calendarConnections,
    filter,
    loadCalendar,
    rescheduleCalendarTask,
    exportCalendarIcs,
    loadCalendarConnections,
    connectCalendarProvider,
    disconnectCalendarProvider,
    syncCalendarNow,
    openTaskDetail,
    setNav,
  } = usePlanoraStore();

  const [mode, setMode] = useState<CalendarViewMode>('month');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragSourceTime, setDragSourceTime] = useState<string | null>(null);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const { rangeStart, rangeEnd, gridDays, headerTitle } = useMemo(() => {
    const base = new Date(cursorDate);
    base.setHours(0, 0, 0, 0);

    if (mode === 'month') {
      const firstOfMonth = new Date(base.getFullYear(), base.getMonth(), 1);
      const start = new Date(firstOfMonth);
      start.setDate(firstOfMonth.getDate() - firstOfMonth.getDay());
      const days: Date[] = [];
      for (let i = 0; i < 42; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        days.push(d);
      }
      const end = new Date(days[days.length - 1]);
      end.setHours(23, 59, 59, 999);
      return {
        rangeStart: start.toISOString(),
        rangeEnd: end.toISOString(),
        gridDays: days,
        headerTitle: base.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
      };
    }

    if (mode === 'week') {
      const start = new Date(base);
      start.setDate(base.getDate() - base.getDay());
      const days: Date[] = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        days.push(d);
      }
      const end = new Date(days[6]);
      end.setHours(23, 59, 59, 999);
      const label = `${days[0].toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      })} – ${days[6].toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}`;
      return {
        rangeStart: start.toISOString(),
        rangeEnd: end.toISOString(),
        gridDays: days,
        headerTitle: label,
      };
    }

    // day view
    const end = new Date(base);
    end.setHours(23, 59, 59, 999);
    return {
      rangeStart: base.toISOString(),
      rangeEnd: end.toISOString(),
      gridDays: [base],
      headerTitle: base.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      }),
    };
  }, [cursorDate, mode]);

  useEffect(() => {
    void loadCalendar(rangeStart, rangeEnd);
  }, [loadCalendar, rangeStart, rangeEnd]);

  useEffect(() => {
    if (syncModalOpen) {
      void loadCalendarConnections();
    }
  }, [syncModalOpen, loadCalendarConnections]);

  const visibleItems = useMemo(() => {
    if (!filter.labelId) return calendarItems;
    return calendarItems.filter((item) => item.labelId === filter.labelId);
  }, [calendarItems, filter.labelId]);

  const navigate = (delta: -1 | 1) => {
    const next = new Date(cursorDate);
    if (mode === 'month') next.setMonth(next.getMonth() + delta);
    else if (mode === 'week') next.setDate(next.getDate() + delta * 7);
    else next.setDate(next.getDate() + delta);
    setCursorDate(next);
  };

  const handleDropOnDay = async (targetDay: Date, targetHour?: number) => {
    if (!dragTaskId) return;
    const nextDate = new Date(targetDay);
    if (targetHour !== undefined) {
      nextDate.setHours(targetHour, 0, 0, 0);
    } else if (dragSourceTime) {
      const orig = new Date(dragSourceTime);
      nextDate.setHours(orig.getHours(), orig.getMinutes(), 0, 0);
    } else {
      nextDate.setHours(12, 0, 0, 0);
    }

    const id = dragTaskId;
    setDragTaskId(null);
    setDragSourceTime(null);
    await rescheduleCalendarTask(id, nextDate.toISOString());
  };

  const handleItemClick = (item: CalendarItem) => {
    if (item.kind === 'task') {
      void openTaskDetail(item.sourceId);
    } else if (item.kind === 'project_deadline') {
      void setNav({ type: 'project', projectId: item.sourceId });
    } else {
      void setNav({ type: 'reminders' });
    }
  };

  const handleExportIcs = async () => {
    const res = await exportCalendarIcs();
    if (res.filePath) {
      setStatusMessage(`Exported ${res.eventCount} events to ${res.filePath}`);
      setTimeout(() => setStatusMessage(null), 5000);
    }
  };

  const handleConnect = async (provider: CalendarProvider) => {
    setSyncError(null);
    try {
      await connectCalendarProvider(provider);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Connection failed');
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden p-5">
      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              title="Previous"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursorDate(new Date())}
              className="border-x border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              title="Next"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {headerTitle}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-900">
            {(['month', 'week', 'day'] as CalendarViewMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition ${
                  mode === m
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void handleExportIcs()}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export .ics
          </button>

          <button
            type="button"
            onClick={() => setSyncModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5 text-indigo-500" />
            Google / Outlook Sync
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          {statusMessage}
        </div>
      )}

      {/* Calendar Body */}
      {mode === 'month' ? (
        <MonthGrid
          days={gridDays}
          cursorMonth={cursorDate.getMonth()}
          items={visibleItems}
          onDragStart={(item) => {
            if (item.kind === 'task') {
              setDragTaskId(item.sourceId);
              setDragSourceTime(item.endAt);
            }
          }}
          onDropDay={(day) => void handleDropOnDay(day)}
          onItemClick={handleItemClick}
        />
      ) : (
        <HourlyScheduleGrid
          days={gridDays}
          items={visibleItems}
          onDragStart={(item) => {
            if (item.kind === 'task') {
              setDragTaskId(item.sourceId);
              setDragSourceTime(item.endAt);
            }
          }}
          onDropSlot={(day, hour) => void handleDropOnDay(day, hour)}
          onItemClick={handleItemClick}
        />
      )}

      {/* Google / Outlook Sync Modal */}
      {syncModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-indigo-500" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  External Calendar Sync
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSyncModalOpen(false);
                  setSyncError(null);
                }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Connect Google Calendar or Microsoft Outlook to push Planora tasks and reminders.
              Requires <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">GOOGLE_CLIENT_ID</code> or{' '}
              <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">MICROSOFT_CLIENT_ID</code> in <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">.env</code>.
            </p>

            {syncError && (
              <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                {syncError}
              </div>
            )}

            <div className="space-y-3">
              {(['google', 'outlook'] as CalendarProvider[]).map((provider) => {
                const conn = calendarConnections.find((c) => c.provider === provider);
                const label = provider === 'google' ? 'Google Calendar' : 'Microsoft Outlook';
                return (
                  <div
                    key={provider}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                  >
                    <div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {label}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {conn
                          ? `${conn.accountEmail ?? 'Connected'}${
                              conn.lastSyncedAt
                                ? ` · Synced ${new Date(conn.lastSyncedAt).toLocaleTimeString()}`
                                : ''
                            }`
                          : 'Not connected'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {conn ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void syncCalendarNow(conn.id)}
                            className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                          >
                            Sync Now
                          </button>
                          <button
                            type="button"
                            onClick={() => void disconnectCalendarProvider(conn.id)}
                            title="Disconnect"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          >
                            <Unplug className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleConnect(provider)}
                          className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          Connect
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MonthGrid({
  days,
  cursorMonth,
  items,
  onDragStart,
  onDropDay,
  onItemClick,
}: {
  days: Date[];
  cursorMonth: number;
  items: CalendarItem[];
  onDragStart: (item: CalendarItem) => void;
  onDropDay: (day: Date) => void;
  onItemClick: (item: CalendarItem) => void;
}) {
  const todayStr = new Date().toDateString();

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/80">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-7 grid-rows-6 overflow-y-auto">
        {days.map((day) => {
          const dayKey = day.toDateString();
          const inMonth = day.getMonth() === cursorMonth;
          const isToday = dayKey === todayStr;
          const dayItems = items.filter(
            (i) => new Date(i.endAt).toDateString() === dayKey
          );

          return (
            <div
              key={day.toISOString()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                onDropDay(day);
              }}
              className={`min-h-[92px] border-b border-r border-slate-100 p-1.5 dark:border-slate-800/80 ${
                inMonth ? '' : 'bg-slate-50/60 text-slate-400 dark:bg-slate-950/30'
              }`}
            >
              <div className="mb-1 flex justify-end">
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-medium ${
                    isToday
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {day.getDate()}
                </span>
              </div>
              <div className="space-y-1">
                {dayItems.slice(0, 3).map((item) => (
                  <CalendarItemChip
                    key={item.id}
                    item={item}
                    onDragStart={() => onDragStart(item)}
                    onClick={() => onItemClick(item)}
                  />
                ))}
                {dayItems.length > 3 && (
                  <div className="px-1 text-[10px] font-medium text-slate-400">
                    +{dayItems.length - 3} more
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function HourlyScheduleGrid({
  days,
  items,
  onDragStart,
  onDropSlot,
  onItemClick,
}: {
  days: Date[];
  items: CalendarItem[];
  onDragStart: (item: CalendarItem) => void;
  onDropSlot: (day: Date, hour?: number) => void;
  onItemClick: (item: CalendarItem) => void;
}) {
  const todayStr = new Date().toDateString();

  return (
    <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      {/* Day column headers + All-day row */}
      <div className="flex border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
        <div className="w-16 shrink-0 border-r border-slate-200 px-2 py-2 text-[10px] font-medium text-slate-400 dark:border-slate-800">
          All-day
        </div>
        <div className={`grid flex-1 ${days.length === 1 ? 'grid-cols-1' : 'grid-cols-7'}`}>
          {days.map((d) => {
            const isToday = d.toDateString() === todayStr;
            const allDayItems = items.filter(
              (i) =>
                (i.allDay || new Date(i.endAt).getHours() < 6) &&
                new Date(i.endAt).toDateString() === d.toDateString()
            );
            return (
              <div
                key={d.toISOString()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  onDropSlot(d);
                }}
                className="border-r border-slate-100 p-2 dark:border-slate-800"
              >
                <div
                  className={`text-xs font-semibold ${
                    isToday ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}
                </div>
                <div className="mt-1 space-y-1">
                  {allDayItems.map((item) => (
                    <CalendarItemChip
                      key={item.id}
                      item={item}
                      onDragStart={() => onDragStart(item)}
                      onClick={() => onItemClick(item)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Hourly grid */}
      <div className="flex-1 overflow-y-auto">
        {HOURS.map((hour) => (
          <div key={hour} className="flex min-h-[52px] border-b border-slate-100 dark:border-slate-800/70">
            <div className="w-16 shrink-0 border-r border-slate-200 px-2 py-1 text-right text-[10px] text-slate-400 dark:border-slate-800">
              {String(hour).padStart(2, '0')}:00
            </div>
            <div className={`grid flex-1 ${days.length === 1 ? 'grid-cols-1' : 'grid-cols-7'}`}>
              {days.map((day) => {
                const slotItems = items.filter((i) => {
                  if (i.allDay) return false;
                  const dt = new Date(i.endAt);
                  return dt.toDateString() === day.toDateString() && dt.getHours() === hour;
                });

                return (
                  <div
                    key={`${day.toISOString()}-${hour}`}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      onDropSlot(day, hour);
                    }}
                    className="border-r border-slate-100 p-1 hover:bg-slate-50/70 dark:border-slate-800/70 dark:hover:bg-slate-800/30"
                  >
                    <div className="space-y-1">
                      {slotItems.map((item) => (
                        <CalendarItemChip
                          key={item.id}
                          item={item}
                          onDragStart={() => onDragStart(item)}
                          onClick={() => onItemClick(item)}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CalendarItemChip({
  item,
  onDragStart,
  onClick,
}: {
  item: CalendarItem;
  onDragStart: () => void;
  onClick: () => void;
}) {
  const Icon =
    item.kind === 'project_deadline'
      ? Flag
      : item.kind === 'reminder'
      ? Bell
      : CheckCircle2;

  return (
    <div
      draggable={item.kind === 'task'}
      onDragStart={onDragStart}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      style={{ backgroundColor: item.colorHex }}
      title={
        item.kind === 'task'
          ? `${item.title} (drag to reschedule)`
          : item.title
      }
      className="flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-white shadow-2xs hover:opacity-90"
    >
      <Icon className="h-2.5 w-2.5 shrink-0" />
      <span className="truncate">{item.title}</span>
    </div>
  );
}
