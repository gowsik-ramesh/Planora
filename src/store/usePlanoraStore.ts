import { create } from 'zustand';
import { getSupabaseClient } from '../lib/supabase';
import type {
  ActivityLog,
  CalendarConnection,
  CalendarItem,
  CalendarProvider,
  CalendarSyncResult,
  CreateLabelInput,
  CreateProjectInput,
  CreateReminderInput,
  CreateShareLinkInput,
  CreateTaskInput,
  DashboardSummary,
  Label,
  Project,
  Reminder,
  ShareLink,
  ShareResourceType,
  SyncStatus,
  Tag,
  Task,
  TaskComment,
  TaskDetail,
  TaskFilter,
  TaskStatus,
  ThemeMode,
  UpdateLabelInput,
  UpdateProjectInput,
  UpdateState,
  UpdateTaskInput,
  UserProfile,
  Workspace,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceRole,
} from '../types/models';

export type NavDestination =
  | { type: 'dashboard' }
  | { type: 'inbox' }
  | { type: 'all_tasks' }
  | { type: 'reminders' }
  | { type: 'calendar' }
  | { type: 'team' }
  | { type: 'project'; projectId: string };

export type ProjectViewMode = 'list' | 'kanban' | 'timeline' | 'activity';

interface PlanoraState {
  isReady: boolean;
  isLoading: boolean;
  error: string | null;
  theme: ThemeMode;
  activeWorkspace: Workspace | null;
  workspaces: Workspace[];
  members: WorkspaceMember[];
  invitations: WorkspaceInvitation[];
  projects: Project[];
  archivedProjects: Project[];
  labels: Label[];
  tags: Tag[];
  tasks: Task[];
  reminders: Reminder[];
  taskComments: TaskComment[];
  projectActivity: ActivityLog[];
  syncStatus: SyncStatus | null;
  calendarItems: CalendarItem[];
  calendarConnections: CalendarConnection[];
  calendarRange: { start: string; end: string } | null;
  dashboard: DashboardSummary | null;
  selectedTaskDetail: TaskDetail | null;
  nav: NavDestination;
  viewMode: ProjectViewMode;
  filter: TaskFilter;
  showArchived: boolean;
  quickAddOpen: boolean;
  labelManagerOpen: boolean;
  projectModal: { open: boolean; project: Project | null };
  shareModal: {
    open: boolean;
    resourceType: ShareResourceType;
    resourceId: string;
    title: string;
  } | null;
  shareLinks: ShareLink[];
  updateState: UpdateState;

  // Actions
  init: () => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
  setNav: (nav: NavDestination) => Promise<void>;
  setViewMode: (mode: ProjectViewMode) => void;
  setFilter: (partial: Partial<TaskFilter>) => Promise<void>;
  setShowArchived: (show: boolean) => Promise<void>;
  setQuickAddOpen: (open: boolean) => void;
  setLabelManagerOpen: (open: boolean) => void;
  openProjectModal: (project?: Project | null) => void;
  closeProjectModal: () => void;

  createLabel: (input: CreateLabelInput) => Promise<Label>;
  updateLabel: (id: string, input: UpdateLabelInput) => Promise<Label>;
  reorderLabels: (orderedIds: string[]) => Promise<void>;
  deleteLabel: (id: string) => Promise<void>;

  refreshAll: () => Promise<void>;
  refreshTasks: () => Promise<void>;
  openTaskDetail: (taskId: string | null) => Promise<void>;

  createProject: (input: CreateProjectInput) => Promise<Project>;
  updateProject: (id: string, input: UpdateProjectInput) => Promise<Project>;
  archiveProject: (id: string, isArchived: boolean) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;

  createTask: (input: CreateTaskInput) => Promise<TaskDetail>;
  updateTask: (id: string, input: UpdateTaskInput) => Promise<TaskDetail>;
  moveTaskStatus: (id: string, status: TaskStatus, position: number) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  addChecklistItem: (taskId: string, title: string) => Promise<void>;
  toggleChecklistItem: (taskId: string, itemId: string, isCompleted: boolean) => Promise<void>;
  deleteChecklistItem: (taskId: string, itemId: string) => Promise<void>;

  attachFiles: (taskId: string) => Promise<void>;
  openAttachment: (attachmentId: string) => Promise<void>;
  deleteAttachment: (taskId: string, attachmentId: string) => Promise<void>;

  refreshReminders: () => Promise<void>;
  createReminder: (input: CreateReminderInput) => Promise<Reminder>;
  snoozeReminder: (id: string, minutes: number) => Promise<void>;
  markReminderDone: (id: string) => Promise<void>;
  dismissReminder: (id: string) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;
  sendTestNotification: () => Promise<void>;

  loadCalendar: (rangeStart: string, rangeEnd: string) => Promise<void>;
  rescheduleCalendarTask: (taskId: string, newDueAt: string) => Promise<void>;
  exportCalendarIcs: () => Promise<{ filePath: string | null; eventCount: number }>;
  loadCalendarConnections: () => Promise<void>;
  connectCalendarProvider: (provider: CalendarProvider) => Promise<CalendarConnection>;
  disconnectCalendarProvider: (connectionId: string) => Promise<void>;
  syncCalendarNow: (connectionId: string) => Promise<CalendarSyncResult>;

  createWorkspace: (name: string) => Promise<Workspace>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  inviteMember: (input: {
    email?: string | null;
    role: Exclude<WorkspaceRole, 'owner'>;
  }) => Promise<WorkspaceInvitation>;
  acceptInvitation: (token: string, profile: UserProfile) => Promise<void>;
  revokeInvitation: (invitationId: string) => Promise<void>;
  updateMemberRole: (memberId: string, role: WorkspaceRole) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;
  addComment: (taskId: string, body: string) => Promise<void>;
  deleteComment: (taskId: string, commentId: string) => Promise<void>;
  loadProjectActivity: (projectId: string) => Promise<void>;
  refreshSyncStatus: () => Promise<void>;
  setSyncStatus: (status: SyncStatus) => void;
  runSyncNow: () => Promise<void>;
  signInSupabase: (email: string, password: string) => Promise<void>;
  signUpSupabase: (email: string, password: string, fullName: string) => Promise<void>;
  signOutSupabase: () => Promise<void>;

  openShareModal: (resourceType: ShareResourceType, resourceId: string, title: string) => Promise<void>;
  closeShareModal: () => void;
  createShareLink: (input: CreateShareLinkInput) => Promise<ShareLink>;
  revokeShareLink: (id: string) => Promise<void>;
  exportResourceCsv: (resourceType: ShareResourceType, resourceId: string) => Promise<{ filePath: string | null; rowCount: number }>;
  exportResourcePdf: (resourceType: ShareResourceType, resourceId: string) => Promise<{ filePath: string | null }>;
  checkForUpdates: () => Promise<void>;
  installUpdate: () => Promise<void>;
  setUpdateState: (state: UpdateState) => void;
}

export const usePlanoraStore = create<PlanoraState>((set, get) => ({
  isReady: false,
  isLoading: false,
  error: null,
  theme: 'system',
  activeWorkspace: null,
  workspaces: [],
  members: [],
  invitations: [],
  projects: [],
  archivedProjects: [],
  labels: [],
  tags: [],
  tasks: [],
  reminders: [],
  taskComments: [],
  projectActivity: [],
  syncStatus: null,
  calendarItems: [],
  calendarConnections: [],
  calendarRange: null,
  dashboard: null,
  selectedTaskDetail: null,
  nav: { type: 'dashboard' },
  viewMode: 'list',
  filter: { sortBy: 'position', sortDir: 'asc' },
  showArchived: false,
  quickAddOpen: false,
  labelManagerOpen: false,
  projectModal: { open: false, project: null },
  shareModal: null,
  shareLinks: [],
  updateState: { status: 'idle' },

  init: async () => {
    set({ isLoading: true, error: null });
    try {
      const [theme, workspace, workspaces, syncStatus] = await Promise.all([
        window.planora.app.getTheme(),
        window.planora.workspaces.getActive(),
        window.planora.workspaces.list(),
        window.planora.sync.getStatus(),
      ]);
      applyThemeToDocument(theme);
      set({ theme, activeWorkspace: workspace, workspaces, syncStatus });

      const supabase = getSupabaseClient();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session?.user) {
          const u = data.session.user;
          const nextSync = await window.planora.sync.setAuthSession({
            accessToken: data.session.access_token,
            user: {
              id: u.id,
              email: u.email ?? '',
              fullName: (u.user_metadata?.full_name as string | undefined) ?? null,
              avatarUrl: null,
            },
          });
          set({ syncStatus: nextSync });
        }
      }

      await get().refreshAll();
      set({ isReady: true, isLoading: false });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : 'Failed to initialize Planora',
      });
    }
  },

  setTheme: async (theme) => {
    await window.planora.app.setTheme(theme);
    applyThemeToDocument(theme);
    set({ theme });
  },

  setNav: async (nav) => {
    set({ nav, selectedTaskDetail: null, taskComments: [] });
    await get().refreshTasks();
    if (nav.type === 'dashboard') {
      const wsId = get().activeWorkspace?.id;
      const dashboard = await window.planora.projects.getDashboard(wsId);
      set({ dashboard });
    } else if (nav.type === 'project') {
      const activity = await window.planora.team.listProjectActivity(nav.projectId);
      set({ projectActivity: activity });
    }
  },

  setViewMode: (viewMode) => set({ viewMode }),

  setFilter: async (partial) => {
    set((s) => ({ filter: { ...s.filter, ...partial } }));
    await get().refreshTasks();
  },

  setShowArchived: async (showArchived) => {
    set({ showArchived });
    const wsId = get().activeWorkspace?.id;
    if (showArchived) {
      const all = await window.planora.projects.list({ workspaceId: wsId, includeArchived: true });
      set({ archivedProjects: all.filter((p) => p.isArchived) });
    }
  },

  setQuickAddOpen: (quickAddOpen) => set({ quickAddOpen }),
  setLabelManagerOpen: (labelManagerOpen) => set({ labelManagerOpen }),

  openProjectModal: (project = null) => set({ projectModal: { open: true, project } }),
  closeProjectModal: () => set({ projectModal: { open: false, project: null } }),

  createLabel: async (input) => {
    const wsId = get().activeWorkspace?.id;
    const created = await window.planora.labels.create({ ...input, workspaceId: wsId });
    await get().refreshAll();
    return created;
  },

  updateLabel: async (id, input) => {
    const updated = await window.planora.labels.update(id, input);
    await get().refreshAll();
    if (get().selectedTaskDetail?.labelId === id) {
      await get().openTaskDetail(get().selectedTaskDetail!.id);
    }
    return updated;
  },

  reorderLabels: async (orderedIds) => {
    const wsId = get().activeWorkspace?.id;
    const reordered = await window.planora.labels.reorder(orderedIds, wsId);
    set({ labels: reordered });
  },

  deleteLabel: async (id) => {
    await window.planora.labels.delete(id);
    if (get().filter.labelId === id) {
      set((s) => ({ filter: { ...s.filter, labelId: null } }));
    }
    await get().refreshAll();
  },

  refreshAll: async () => {
    const wsId = get().activeWorkspace?.id;
    const [allProjects, labels, tags, reminders, members, invitations, dashboard, syncStatus] =
      await Promise.all([
        window.planora.projects.list({ workspaceId: wsId, includeArchived: true }),
        window.planora.labels.list(wsId),
        window.planora.tags.list(wsId),
        window.planora.reminders.list({ workspaceId: wsId, includeCompleted: true }),
        window.planora.team.listMembers(wsId),
        window.planora.team.listInvitations(wsId),
        window.planora.projects.getDashboard(wsId),
        window.planora.sync.getStatus(),
      ]);
    set({
      projects: allProjects.filter((p) => !p.isArchived),
      archivedProjects: allProjects.filter((p) => p.isArchived),
      labels,
      tags,
      reminders,
      members,
      invitations,
      dashboard,
      syncStatus,
    });
    await get().refreshTasks();
    const nav = get().nav;
    if (nav.type === 'project') {
      const projectActivity = await window.planora.team.listProjectActivity(nav.projectId);
      set({ projectActivity });
    }
  },

  refreshTasks: async () => {
    const { nav, filter, activeWorkspace } = get();
    const projectId: TaskFilter['projectId'] =
      nav.type === 'inbox'
        ? 'inbox'
        : nav.type === 'project'
        ? nav.projectId
        : 'all';

    const tasks = await window.planora.tasks.list({
      ...filter,
      workspaceId: activeWorkspace?.id,
      projectId,
    });
    set({ tasks });
  },

  openTaskDetail: async (taskId) => {
    if (!taskId) {
      set({ selectedTaskDetail: null, taskComments: [] });
      return;
    }
    const [detail, comments] = await Promise.all([
      window.planora.tasks.getDetail(taskId),
      window.planora.team.listComments(taskId),
    ]);
    set({ selectedTaskDetail: detail, taskComments: comments });
  },

  createProject: async (input) => {
    const wsId = get().activeWorkspace?.id;
    const created = await window.planora.projects.create({ ...input, workspaceId: wsId });
    await get().refreshAll();
    return created;
  },

  updateProject: async (id, input) => {
    const updated = await window.planora.projects.update(id, input);
    await get().refreshAll();
    return updated;
  },

  archiveProject: async (id, isArchived) => {
    await window.planora.projects.archive(id, isArchived);
    const nav = get().nav;
    if (isArchived && nav.type === 'project' && nav.projectId === id) {
      set({ nav: { type: 'dashboard' } });
    }
    await get().refreshAll();
  },

  deleteProject: async (id) => {
    await window.planora.projects.delete(id);
    const nav = get().nav;
    if (nav.type === 'project' && nav.projectId === id) {
      set({ nav: { type: 'dashboard' } });
    }
    await get().refreshAll();
  },

  createTask: async (input) => {
    const wsId = get().activeWorkspace?.id;
    const created = await window.planora.tasks.create({ ...input, workspaceId: wsId });
    await get().refreshAll();
    if (get().selectedTaskDetail?.id === input.parentTaskId) {
      await get().openTaskDetail(input.parentTaskId ?? null);
    }
    return created;
  },

  updateTask: async (id, input) => {
    const updated = await window.planora.tasks.update(id, input);
    await get().refreshAll();
    if (get().selectedTaskDetail?.id === id) {
      set({ selectedTaskDetail: updated });
    } else if (get().selectedTaskDetail && updated.parentTaskId === get().selectedTaskDetail?.id) {
      await get().openTaskDetail(get().selectedTaskDetail?.id ?? null);
    }
    return updated;
  },

  moveTaskStatus: async (id, status, position) => {
    // Optimistically update list order in memory before IPC resolves
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === id ? { ...t, status, position } : t)),
    }));
    await window.planora.tasks.moveStatus(id, status, position);
    await get().refreshAll();
    if (get().selectedTaskDetail?.id === id) {
      await get().openTaskDetail(id);
    }
  },

  deleteTask: async (id) => {
    const currentDetail = get().selectedTaskDetail;
    await window.planora.tasks.delete(id);
    if (currentDetail?.id === id) {
      set({ selectedTaskDetail: null });
    } else if (currentDetail && currentDetail.subtasks.some((st) => st.id === id)) {
      await get().openTaskDetail(currentDetail.id);
    }
    await get().refreshAll();
  },

  addChecklistItem: async (taskId, title) => {
    await window.planora.tasks.addChecklistItem(taskId, title);
    await Promise.all([get().openTaskDetail(taskId), get().refreshTasks()]);
  },

  toggleChecklistItem: async (taskId, itemId, isCompleted) => {
    await window.planora.tasks.toggleChecklistItem(itemId, isCompleted);
    await Promise.all([get().openTaskDetail(taskId), get().refreshTasks()]);
  },

  deleteChecklistItem: async (taskId, itemId) => {
    await window.planora.tasks.deleteChecklistItem(itemId);
    await Promise.all([get().openTaskDetail(taskId), get().refreshTasks()]);
  },

  attachFiles: async (taskId) => {
    await window.planora.tasks.pickAndAttachFiles(taskId);
    await Promise.all([get().openTaskDetail(taskId), get().refreshTasks()]);
  },

  openAttachment: async (attachmentId) => {
    await window.planora.tasks.openAttachment(attachmentId);
  },

  deleteAttachment: async (taskId, attachmentId) => {
    await window.planora.tasks.deleteAttachment(attachmentId);
    await Promise.all([get().openTaskDetail(taskId), get().refreshTasks()]);
  },

  refreshReminders: async () => {
    const wsId = get().activeWorkspace?.id;
    const reminders = await window.planora.reminders.list({
      workspaceId: wsId,
      includeCompleted: true,
    });
    set({ reminders });
  },

  createReminder: async (input) => {
    const wsId = get().activeWorkspace?.id;
    const created = await window.planora.reminders.create({ ...input, workspaceId: wsId });
    await get().refreshReminders();
    return created;
  },

  snoozeReminder: async (id, minutes) => {
    await window.planora.reminders.snooze(id, minutes);
    await get().refreshReminders();
  },

  markReminderDone: async (id) => {
    await window.planora.reminders.markDone(id);
    await get().refreshReminders();
  },

  dismissReminder: async (id) => {
    await window.planora.reminders.dismiss(id);
    await get().refreshReminders();
  },

  deleteReminder: async (id) => {
    await window.planora.reminders.delete(id);
    await get().refreshReminders();
  },

  sendTestNotification: async () => {
    await window.planora.reminders.sendTestNotification();
  },

  loadCalendar: async (rangeStart, rangeEnd) => {
    const wsId = get().activeWorkspace?.id;
    const items = await window.planora.calendar.listItems(rangeStart, rangeEnd, wsId);
    set({ calendarItems: items, calendarRange: { start: rangeStart, end: rangeEnd } });
  },

  rescheduleCalendarTask: async (taskId, newDueAt) => {
    await window.planora.calendar.rescheduleTask(taskId, newDueAt);
    await get().refreshAll();
    const range = get().calendarRange;
    if (range) {
      await get().loadCalendar(range.start, range.end);
    }
    if (get().selectedTaskDetail?.id === taskId) {
      await get().openTaskDetail(taskId);
    }
  },

  exportCalendarIcs: async () => {
    const wsId = get().activeWorkspace?.id;
    const range = get().calendarRange;
    return window.planora.calendar.exportIcs({
      workspaceId: wsId,
      ...(range ? { rangeStart: range.start, rangeEnd: range.end } : {}),
    });
  },

  loadCalendarConnections: async () => {
    const calendarConnections = await window.planora.calendar.listConnections();
    set({ calendarConnections });
  },

  connectCalendarProvider: async (provider) => {
    const conn = await window.planora.calendar.connectProvider(provider);
    await get().loadCalendarConnections();
    return conn;
  },

  disconnectCalendarProvider: async (connectionId) => {
    await window.planora.calendar.disconnectProvider(connectionId);
    await get().loadCalendarConnections();
  },

  syncCalendarNow: async (connectionId) => {
    const res = await window.planora.calendar.syncNow(connectionId);
    await get().loadCalendarConnections();
    return res;
  },

  createWorkspace: async (name) => {
    const created = await window.planora.workspaces.create(name);
    const workspaces = await window.planora.workspaces.list();
    set({ activeWorkspace: created, workspaces, nav: { type: 'dashboard' } });
    await get().refreshAll();
    return created;
  },

  switchWorkspace: async (workspaceId) => {
    const active = await window.planora.workspaces.switchActive(workspaceId);
    set({ activeWorkspace: active, nav: { type: 'dashboard' }, selectedTaskDetail: null });
    await get().refreshAll();
  },

  inviteMember: async (input) => {
    const wsId = get().activeWorkspace?.id;
    const inv = await window.planora.team.inviteMember({ ...input, workspaceId: wsId });
    await get().refreshAll();
    return inv;
  },

  acceptInvitation: async (token, profile) => {
    await window.planora.team.acceptInvitation(token, profile);
    await get().refreshAll();
  },

  revokeInvitation: async (invitationId) => {
    await window.planora.team.revokeInvitation(invitationId);
    await get().refreshAll();
  },

  updateMemberRole: async (memberId, role) => {
    await window.planora.team.updateMemberRole(memberId, role);
    await get().refreshAll();
  },

  removeMember: async (memberId) => {
    await window.planora.team.removeMember(memberId);
    await get().refreshAll();
  },

  addComment: async (taskId, body) => {
    const owner = get().members.find((m) => m.role === 'owner') ?? get().members[0];
    await window.planora.team.addComment(taskId, body, owner?.userId ?? null);
    const taskComments = await window.planora.team.listComments(taskId);
    set({ taskComments });
    const nav = get().nav;
    if (nav.type === 'project') {
      const projectActivity = await window.planora.team.listProjectActivity(nav.projectId);
      set({ projectActivity });
    }
  },

  deleteComment: async (taskId, commentId) => {
    await window.planora.team.deleteComment(commentId);
    const taskComments = await window.planora.team.listComments(taskId);
    set({ taskComments });
  },

  loadProjectActivity: async (projectId) => {
    const projectActivity = await window.planora.team.listProjectActivity(projectId);
    set({ projectActivity });
  },

  refreshSyncStatus: async () => {
    const syncStatus = await window.planora.sync.getStatus();
    set({ syncStatus });
  },

  setSyncStatus: (syncStatus) => set({ syncStatus }),

  runSyncNow: async () => {
    const syncStatus = await window.planora.sync.runNow();
    set({ syncStatus });
    await get().refreshAll();
  },

  signInSupabase: async (email, password) => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase URL/Key not configured in .env');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    if (data.session?.user) {
      const status = await window.planora.sync.setAuthSession({
        accessToken: data.session.access_token,
        user: {
          id: data.session.user.id,
          email: data.session.user.email ?? email,
          fullName: (data.session.user.user_metadata?.full_name as string | undefined) ?? null,
          avatarUrl: null,
        },
      });
      set({ syncStatus: status });
    }
  },

  signUpSupabase: async (email, password, fullName) => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase URL/Key not configured in .env');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) throw new Error(error.message);
    if (data.session?.user) {
      const status = await window.planora.sync.setAuthSession({
        accessToken: data.session.access_token,
        user: {
          id: data.session.user.id,
          email: data.session.user.email ?? email,
          fullName,
          avatarUrl: null,
        },
      });
      set({ syncStatus: status });
    }
  },

  signOutSupabase: async () => {
    const supabase = getSupabaseClient();
    await supabase?.auth.signOut();
    const status = await window.planora.sync.setAuthSession({ accessToken: null, user: null });
    set({ syncStatus: status });
  },

  openShareModal: async (resourceType, resourceId, title) => {
    const wsId = get().activeWorkspace?.id;
    set({ shareModal: { open: true, resourceType, resourceId, title }, shareLinks: [] });
    const shareLinks = await window.planora.sharing.listLinks({
      workspaceId: wsId,
      resourceType,
      resourceId,
    });
    set({ shareLinks });
  },

  closeShareModal: () => set({ shareModal: null }),

  createShareLink: async (input) => {
    const wsId = get().activeWorkspace?.id;
    const created = await window.planora.sharing.createLink({ ...input, workspaceId: wsId });
    const shareLinks = await window.planora.sharing.listLinks({
      workspaceId: wsId,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
    });
    set({ shareLinks });
    return created;
  },

  revokeShareLink: async (id) => {
    await window.planora.sharing.revokeLink(id);
    const modal = get().shareModal;
    if (modal) {
      const shareLinks = await window.planora.sharing.listLinks({
        workspaceId: get().activeWorkspace?.id,
        resourceType: modal.resourceType,
        resourceId: modal.resourceId,
      });
      set({ shareLinks });
    }
  },

  exportResourceCsv: (resourceType, resourceId) =>
    window.planora.sharing.exportCsv({ resourceType, resourceId }),

  exportResourcePdf: (resourceType, resourceId) =>
    window.planora.sharing.exportPdf({ resourceType, resourceId }),

  checkForUpdates: async () => {
    const updateState = await window.planora.app.checkForUpdates();
    set({ updateState });
  },

  installUpdate: async () => {
    await window.planora.app.installUpdate();
  },

  setUpdateState: (updateState) => set({ updateState }),
}));

export function applyThemeToDocument(theme: ThemeMode): void {
  const root = document.documentElement;
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  const shouldDark = theme === 'dark' || (theme === 'system' && prefersDark);
  root.classList.toggle('dark', shouldDark);
}
