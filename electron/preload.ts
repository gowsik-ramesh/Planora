import { contextBridge, ipcRenderer } from 'electron';
import type { PlanoraAPI } from '../src/types/ipc';
import type {
  CalendarProvider,
  CreateLabelInput,
  CreateProjectInput,
  CreateReminderInput,
  CreateShareLinkInput,
  CreateTaskInput,
  ShareResourceType,
  TaskFilter,
  TaskStatus,
  ThemeMode,
  UpdateLabelInput,
  UpdateProjectInput,
  UpdateReminderInput,
  UpdateTaskInput,
  UserProfile,
  WorkspaceRole,
} from '../src/types/models';

const api: PlanoraAPI = {
  app: {
    getInfo: () => ipcRenderer.invoke('app:getInfo'),
    getTheme: () => ipcRenderer.invoke('app:getTheme'),
    setTheme: (theme: ThemeMode) => ipcRenderer.invoke('app:setTheme', theme),
    onQuickAdd: (callback: () => void) => {
      const listener = () => callback();
      ipcRenderer.on('planora:quick-add', listener);
      return () => ipcRenderer.removeListener('planora:quick-add', listener);
    },
    checkForUpdates: () => ipcRenderer.invoke('app:checkForUpdates'),
    installUpdate: () => ipcRenderer.invoke('app:installUpdate'),
    onUpdateState: (callback) => {
      const listener = (_event: unknown, state: Parameters<typeof callback>[0]) =>
        callback(state);
      ipcRenderer.on('planora:update-state', listener);
      return () => ipcRenderer.removeListener('planora:update-state', listener);
    },
  },
  workspaces: {
    getActive: () => ipcRenderer.invoke('workspaces:getActive'),
    list: () => ipcRenderer.invoke('workspaces:list'),
    create: (name: string) => ipcRenderer.invoke('workspaces:create', name),
    switchActive: (workspaceId: string) =>
      ipcRenderer.invoke('workspaces:switchActive', workspaceId),
  },
  labels: {
    list: (workspaceId?: string) => ipcRenderer.invoke('labels:list', workspaceId),
    create: (input: CreateLabelInput) => ipcRenderer.invoke('labels:create', input),
    update: (id: string, input: UpdateLabelInput) =>
      ipcRenderer.invoke('labels:update', id, input),
    reorder: (orderedIds: string[], workspaceId?: string) =>
      ipcRenderer.invoke('labels:reorder', orderedIds, workspaceId),
    delete: (id: string) => ipcRenderer.invoke('labels:delete', id),
  },
  tags: {
    list: (workspaceId?: string) => ipcRenderer.invoke('tags:list', workspaceId),
  },
  projects: {
    list: (options?: { workspaceId?: string; includeArchived?: boolean }) =>
      ipcRenderer.invoke('projects:list', options),
    getById: (id: string) => ipcRenderer.invoke('projects:getById', id),
    create: (input: CreateProjectInput) => ipcRenderer.invoke('projects:create', input),
    update: (id: string, input: UpdateProjectInput) =>
      ipcRenderer.invoke('projects:update', id, input),
    archive: (id: string, isArchived: boolean) =>
      ipcRenderer.invoke('projects:archive', id, isArchived),
    delete: (id: string) => ipcRenderer.invoke('projects:delete', id),
    getDashboard: (workspaceId?: string) => ipcRenderer.invoke('projects:getDashboard', workspaceId),
  },
  tasks: {
    list: (filter?: TaskFilter) => ipcRenderer.invoke('tasks:list', filter),
    getDetail: (id: string) => ipcRenderer.invoke('tasks:getDetail', id),
    create: (input: CreateTaskInput) => ipcRenderer.invoke('tasks:create', input),
    update: (id: string, input: UpdateTaskInput) => ipcRenderer.invoke('tasks:update', id, input),
    moveStatus: (id: string, status: TaskStatus, position: number) =>
      ipcRenderer.invoke('tasks:moveStatus', id, status, position),
    delete: (id: string) => ipcRenderer.invoke('tasks:delete', id),
    addChecklistItem: (taskId: string, title: string) =>
      ipcRenderer.invoke('tasks:addChecklistItem', taskId, title),
    toggleChecklistItem: (itemId: string, isCompleted: boolean) =>
      ipcRenderer.invoke('tasks:toggleChecklistItem', itemId, isCompleted),
    deleteChecklistItem: (itemId: string) =>
      ipcRenderer.invoke('tasks:deleteChecklistItem', itemId),
    pickAndAttachFiles: (taskId: string) =>
      ipcRenderer.invoke('tasks:pickAndAttachFiles', taskId),
    openAttachment: (attachmentId: string) =>
      ipcRenderer.invoke('tasks:openAttachment', attachmentId),
    deleteAttachment: (attachmentId: string) =>
      ipcRenderer.invoke('tasks:deleteAttachment', attachmentId),
  },
  reminders: {
    list: (options?: { workspaceId?: string; taskId?: string; includeCompleted?: boolean }) =>
      ipcRenderer.invoke('reminders:list', options),
    create: (input: CreateReminderInput) => ipcRenderer.invoke('reminders:create', input),
    update: (id: string, input: UpdateReminderInput) =>
      ipcRenderer.invoke('reminders:update', id, input),
    snooze: (id: string, minutes: number) =>
      ipcRenderer.invoke('reminders:snooze', id, minutes),
    markDone: (id: string) => ipcRenderer.invoke('reminders:markDone', id),
    dismiss: (id: string) => ipcRenderer.invoke('reminders:dismiss', id),
    delete: (id: string) => ipcRenderer.invoke('reminders:delete', id),
    sendTestNotification: () => ipcRenderer.invoke('reminders:sendTestNotification'),
    onChanged: (callback: () => void) => {
      const listener = () => callback();
      ipcRenderer.on('planora:reminders-changed', listener);
      return () => ipcRenderer.removeListener('planora:reminders-changed', listener);
    },
  },
  calendar: {
    listItems: (rangeStart: string, rangeEnd: string, workspaceId?: string) =>
      ipcRenderer.invoke('calendar:listItems', rangeStart, rangeEnd, workspaceId),
    rescheduleTask: (taskId: string, newDueAt: string) =>
      ipcRenderer.invoke('calendar:rescheduleTask', taskId, newDueAt),
    exportIcs: (options?: { rangeStart?: string; rangeEnd?: string; workspaceId?: string }) =>
      ipcRenderer.invoke('calendar:exportIcs', options),
    listConnections: () => ipcRenderer.invoke('calendar:listConnections'),
    connectProvider: (provider: CalendarProvider) =>
      ipcRenderer.invoke('calendar:connectProvider', provider),
    disconnectProvider: (connectionId: string) =>
      ipcRenderer.invoke('calendar:disconnectProvider', connectionId),
    syncNow: (connectionId: string) => ipcRenderer.invoke('calendar:syncNow', connectionId),
  },
  team: {
    listMembers: (workspaceId?: string) => ipcRenderer.invoke('team:listMembers', workspaceId),
    listInvitations: (workspaceId?: string) =>
      ipcRenderer.invoke('team:listInvitations', workspaceId),
    inviteMember: (input: {
      workspaceId?: string;
      email?: string | null;
      role: Exclude<WorkspaceRole, 'owner'>;
    }) => ipcRenderer.invoke('team:inviteMember', input),
    acceptInvitation: (token: string, profile: UserProfile) =>
      ipcRenderer.invoke('team:acceptInvitation', token, profile),
    revokeInvitation: (invitationId: string) =>
      ipcRenderer.invoke('team:revokeInvitation', invitationId),
    updateMemberRole: (memberId: string, role: WorkspaceRole) =>
      ipcRenderer.invoke('team:updateMemberRole', memberId, role),
    removeMember: (memberId: string) => ipcRenderer.invoke('team:removeMember', memberId),
    listComments: (taskId: string) => ipcRenderer.invoke('team:listComments', taskId),
    addComment: (taskId: string, body: string, authorId?: string | null) =>
      ipcRenderer.invoke('team:addComment', taskId, body, authorId),
    deleteComment: (commentId: string) => ipcRenderer.invoke('team:deleteComment', commentId),
    listProjectActivity: (projectId: string, limit?: number) =>
      ipcRenderer.invoke('team:listProjectActivity', projectId, limit),
  },
  sync: {
    getStatus: () => ipcRenderer.invoke('sync:getStatus'),
    setAuthSession: (session: { accessToken: string | null; user: UserProfile | null }) =>
      ipcRenderer.invoke('sync:setAuthSession', session),
    runNow: () => ipcRenderer.invoke('sync:runNow'),
    onStatusChanged: (callback) => {
      const listener = (_event: unknown, status: Parameters<typeof callback>[0]) =>
        callback(status);
      ipcRenderer.on('planora:sync-status', listener);
      return () => ipcRenderer.removeListener('planora:sync-status', listener);
    },
  },
  sharing: {
    listLinks: (options?: {
      workspaceId?: string;
      resourceType?: ShareResourceType;
      resourceId?: string;
    }) => ipcRenderer.invoke('sharing:listLinks', options),
    createLink: (input: CreateShareLinkInput) => ipcRenderer.invoke('sharing:createLink', input),
    revokeLink: (id: string) => ipcRenderer.invoke('sharing:revokeLink', id),
    resolveToken: (token: string) => ipcRenderer.invoke('sharing:resolveToken', token),
    exportCsv: (options: { resourceType: ShareResourceType; resourceId: string }) =>
      ipcRenderer.invoke('sharing:exportCsv', options),
    exportPdf: (options: { resourceType: ShareResourceType; resourceId: string }) =>
      ipcRenderer.invoke('sharing:exportPdf', options),
  },
};

contextBridge.exposeInMainWorld('planora', api);
