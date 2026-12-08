import { useEffect, useRef } from 'react';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { CalendarView } from './features/calendar/CalendarView';
import { LabelManagerModal } from './features/labels/LabelManagerModal';
import { ActivityFeedView } from './features/projects/ActivityFeedView';
import { DashboardView } from './features/projects/DashboardView';
import { KanbanView } from './features/projects/KanbanView';
import { ListView } from './features/projects/ListView';
import { ProjectModal } from './features/projects/ProjectModal';
import { TimelineView } from './features/projects/TimelineView';
import { RemindersView } from './features/reminders/RemindersView';
import { QuickAddModal } from './features/tasks/QuickAddModal';
import { TaskDetailDrawer } from './features/tasks/TaskDetailDrawer';
import { ShareModal } from './features/sharing/ShareModal';
import { TeamView } from './features/team/TeamView';
import { applyThemeToDocument, usePlanoraStore } from './store/usePlanoraStore';

export function App() {
  const {
    isReady,
    error,
    nav,
    viewMode,
    theme,
    init,
    setQuickAddOpen,
    setLabelManagerOpen,
    setViewMode,
    openTaskDetail,
    closeProjectModal,
    closeShareModal,
    refreshReminders,
    setSyncStatus,
    setUpdateState,
  } = usePlanoraStore();

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void init();
  }, [init]);

  // Listen to native global shortcut & background reminder events from Electron
  useEffect(() => {
    const unsubQuickAdd = window.planora.app.onQuickAdd(() => {
      setQuickAddOpen(true);
    });
    const unsubReminders = window.planora.reminders.onChanged(() => {
      void refreshReminders();
    });
    const unsubSync = window.planora.sync.onStatusChanged((status) => {
      setSyncStatus(status);
    });
    const unsubUpdate = window.planora.app.onUpdateState((state) => {
      setUpdateState(state);
    });
    return () => {
      unsubQuickAdd();
      unsubReminders();
      unsubSync();
      unsubUpdate();
    };
  }, [setQuickAddOpen, refreshReminders, setSyncStatus, setUpdateState]);

  // React to OS color-scheme changes when theme is set to 'system'
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return;
    const handler = () => {
      if (theme === 'system') applyThemeToDocument('system');
    };
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [theme]);

  // In-app keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setQuickAddOpen(false);
        setLabelManagerOpen(false);
        closeProjectModal();
        closeShareModal();
        void openTaskDetail(null);
        return;
      }

      if (isTyping) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setQuickAddOpen(true);
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '1') {
        setViewMode('list');
      } else if (e.key === '2') {
        setViewMode('kanban');
      } else if (e.key === '3') {
        setViewMode('timeline');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setQuickAddOpen, setLabelManagerOpen, closeProjectModal, closeShareModal, openTaskDetail, setViewMode]);

  if (error) {
    return (
      <div className="flex h-full items-center justify-center p-8 text-center">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          <h2 className="text-base font-semibold">Unable to start Planora</h2>
          <p className="mt-2 text-xs">{error}</p>
        </div>
      </div>
    );
  }

  if (!isReady) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Starting Planora...
      </div>
    );
  }

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar searchInputRef={searchInputRef} />

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="min-w-0 flex-1 overflow-hidden">
            {nav.type === 'dashboard' ? (
              <DashboardView />
            ) : nav.type === 'reminders' ? (
              <RemindersView />
            ) : nav.type === 'calendar' ? (
              <CalendarView />
            ) : nav.type === 'team' ? (
              <TeamView />
            ) : viewMode === 'activity' && nav.type === 'project' ? (
              <ActivityFeedView />
            ) : viewMode === 'kanban' ? (
              <KanbanView />
            ) : viewMode === 'timeline' ? (
              <TimelineView />
            ) : (
              <ListView />
            )}
          </main>

          <TaskDetailDrawer />
        </div>
      </div>

      <QuickAddModal />
      <ProjectModal />
      <LabelManagerModal />
      <ShareModal />
    </div>
  );
}
