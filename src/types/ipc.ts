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
  ResolvedShareResource,
  ShareLink,
  ShareResourceType,
  SyncStatus,
  Tag,
  Task,
  TaskAttachment,
  TaskChecklistItem,
  TaskComment,
  TaskDetail,
  TaskFilter,
  TaskStatus,
  ThemeMode,
  UpdateLabelInput,
  UpdateProjectInput,
  UpdateReminderInput,
  UpdateState,
  UpdateTaskInput,
  UserProfile,
  Workspace,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceRole,
} from './models';

export interface PlanoraAPI {
  app: {
    getInfo: () => Promise<{ version: string; platform: string; dbPath: string }>;
    getTheme: () => Promise<ThemeMode>;
    setTheme: (theme: ThemeMode) => Promise<ThemeMode>;
    onQuickAdd: (callback: () => void) => () => void;
    checkForUpdates: () => Promise<UpdateState>;
    installUpdate: () => Promise<void>;
    onUpdateState: (callback: (state: UpdateState) => void) => () => void;
  };
  workspaces: {
    getActive: () => Promise<Workspace>;
    list: () => Promise<Workspace[]>;
    create: (name: string) => Promise<Workspace>;
    switchActive: (workspaceId: string) => Promise<Workspace>;
  };
  labels: {
    list: (workspaceId?: string) => Promise<Label[]>;
    create: (input: CreateLabelInput) => Promise<Label>;
    update: (id: string, input: UpdateLabelInput) => Promise<Label>;
    reorder: (orderedIds: string[], workspaceId?: string) => Promise<Label[]>;
    delete: (id: string) => Promise<void>;
  };
  tags: {
    list: (workspaceId?: string) => Promise<Tag[]>;
  };
  projects: {
    list: (options?: { workspaceId?: string; includeArchived?: boolean }) => Promise<Project[]>;
    getById: (id: string) => Promise<Project | null>;
    create: (input: CreateProjectInput) => Promise<Project>;
    update: (id: string, input: UpdateProjectInput) => Promise<Project>;
    archive: (id: string, isArchived: boolean) => Promise<Project>;
    delete: (id: string) => Promise<void>;
    getDashboard: (workspaceId?: string) => Promise<DashboardSummary>;
  };
  tasks: {
    list: (filter?: TaskFilter) => Promise<Task[]>;
    getDetail: (id: string) => Promise<TaskDetail | null>;
    create: (input: CreateTaskInput) => Promise<TaskDetail>;
    update: (id: string, input: UpdateTaskInput) => Promise<TaskDetail>;
    moveStatus: (id: string, status: TaskStatus, position: number) => Promise<TaskDetail>;
    delete: (id: string) => Promise<void>;
    // Checklists
    addChecklistItem: (taskId: string, title: string) => Promise<TaskChecklistItem>;
    toggleChecklistItem: (itemId: string, isCompleted: boolean) => Promise<TaskChecklistItem>;
    deleteChecklistItem: (itemId: string) => Promise<void>;
    // Attachments
    pickAndAttachFiles: (taskId: string) => Promise<TaskAttachment[]>;
    openAttachment: (attachmentId: string) => Promise<void>;
    deleteAttachment: (attachmentId: string) => Promise<void>;
  };
  reminders: {
    list: (options?: {
      workspaceId?: string;
      taskId?: string;
      includeCompleted?: boolean;
    }) => Promise<Reminder[]>;
    create: (input: CreateReminderInput) => Promise<Reminder>;
    update: (id: string, input: UpdateReminderInput) => Promise<Reminder>;
    snooze: (id: string, minutes: number) => Promise<Reminder>;
    markDone: (id: string) => Promise<Reminder>;
    dismiss: (id: string) => Promise<Reminder>;
    delete: (id: string) => Promise<void>;
    sendTestNotification: () => Promise<void>;
    onChanged: (callback: () => void) => () => void;
  };
  calendar: {
    listItems: (rangeStart: string, rangeEnd: string, workspaceId?: string) => Promise<CalendarItem[]>;
    rescheduleTask: (taskId: string, newDueAt: string) => Promise<TaskDetail>;
    exportIcs: (options?: {
      rangeStart?: string;
      rangeEnd?: string;
      workspaceId?: string;
    }) => Promise<{ filePath: string | null; eventCount: number }>;
    listConnections: () => Promise<CalendarConnection[]>;
    connectProvider: (provider: CalendarProvider) => Promise<CalendarConnection>;
    disconnectProvider: (connectionId: string) => Promise<void>;
    syncNow: (connectionId: string) => Promise<CalendarSyncResult>;
  };
  team: {
    listMembers: (workspaceId?: string) => Promise<WorkspaceMember[]>;
    listInvitations: (workspaceId?: string) => Promise<WorkspaceInvitation[]>;
    inviteMember: (input: {
      workspaceId?: string;
      email?: string | null;
      role: Exclude<WorkspaceRole, 'owner'>;
    }) => Promise<WorkspaceInvitation>;
    acceptInvitation: (token: string, profile: UserProfile) => Promise<WorkspaceMember>;
    revokeInvitation: (invitationId: string) => Promise<void>;
    updateMemberRole: (memberId: string, role: WorkspaceRole) => Promise<WorkspaceMember>;
    removeMember: (memberId: string) => Promise<void>;
    listComments: (taskId: string) => Promise<TaskComment[]>;
    addComment: (taskId: string, body: string, authorId?: string | null) => Promise<TaskComment>;
    deleteComment: (commentId: string) => Promise<void>;
    listProjectActivity: (projectId: string, limit?: number) => Promise<ActivityLog[]>;
  };
  sync: {
    getStatus: () => Promise<SyncStatus>;
    setAuthSession: (session: {
      accessToken: string | null;
      user: UserProfile | null;
    }) => Promise<SyncStatus>;
    runNow: () => Promise<SyncStatus>;
    onStatusChanged: (callback: (status: SyncStatus) => void) => () => void;
  };
  sharing: {
    listLinks: (options?: {
      workspaceId?: string;
      resourceType?: ShareResourceType;
      resourceId?: string;
    }) => Promise<ShareLink[]>;
    createLink: (input: CreateShareLinkInput) => Promise<ShareLink>;
    revokeLink: (id: string) => Promise<void>;
    resolveToken: (token: string) => Promise<ResolvedShareResource>;
    exportCsv: (options: {
      resourceType: ShareResourceType;
      resourceId: string;
    }) => Promise<{ filePath: string | null; rowCount: number }>;
    exportPdf: (options: {
      resourceType: ShareResourceType;
      resourceId: string;
    }) => Promise<{ filePath: string | null }>;
  };
}

declare global {
  interface Window {
    planora: PlanoraAPI;
  }
}
