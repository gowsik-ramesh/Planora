import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron';
import path from 'node:path';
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
import type { SqliteDb } from './db/client';
import { CalendarRepository } from './db/repositories/calendar.repo';
import { LabelsRepository } from './db/repositories/labels.repo';
import { ProjectsRepository } from './db/repositories/projects.repo';
import { RemindersRepository } from './db/repositories/reminders.repo';
import { SharingRepository } from './db/repositories/sharing.repo';
import { TasksRepository } from './db/repositories/tasks.repo';
import { TeamRepository } from './db/repositories/team.repo';
import {
  TagsRepository,
  WorkspacesRepository,
} from './db/repositories/workspaces.repo';
import {
  exportCalendarToIcsFile,
  exportResourceToCsvFile,
  exportResourceToPdfFile,
} from './export';
import type { ReminderScheduler } from './notifications';
import { connectOAuthCalendar, syncCalendarConnection } from './sync/calendarSync';
import type { SyncEngine } from './sync/engine';
import type { AppUpdater } from './updater';

export function registerIpcHandlers(
  db: SqliteDb,
  dbPath: string,
  getMainWindow: () => BrowserWindow | null,
  scheduler?: ReminderScheduler,
  onRemindersMutated?: () => void,
  syncEngine?: SyncEngine,
  updater?: AppUpdater
): void {
  const workspacesRepo = new WorkspacesRepository(db);
  const labelsRepo = new LabelsRepository(db);
  const tagsRepo = new TagsRepository(db);
  const projectsRepo = new ProjectsRepository(db);
  const tasksRepo = new TasksRepository(db);
  const remindersRepo = new RemindersRepository(db);
  const calendarRepo = new CalendarRepository(db);
  const teamRepo = new TeamRepository(db);
  const sharingRepo = new SharingRepository(db);

  const attachmentsDir = path.join(app.getPath('userData'), 'attachments');

  // App & Theme
  ipcMain.handle('app:getInfo', () => ({
    version: app.getVersion(),
    platform: process.platform,
    dbPath,
  }));

  ipcMain.handle('app:getTheme', () => {
    const row = db
      .prepare('SELECT value FROM app_preferences WHERE key = ?')
      .get('theme') as { value: ThemeMode } | undefined;
    return row?.value ?? 'system';
  });

  ipcMain.handle('app:setTheme', (_event, theme: ThemeMode) => {
    db.prepare(
      `INSERT INTO app_preferences (key, value) VALUES ('theme', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(theme);
    nativeTheme.themeSource = theme;
    return theme;
  });
  ipcMain.handle('app:checkForUpdates', async () => {
    if (!updater) {
      return { status: 'not-available', version: app.getVersion() };
    }
    return updater.checkForUpdates();
  });
  ipcMain.handle('app:installUpdate', () => {
    updater?.installUpdate();
  });

  // Workspaces, Labels & Tags
  ipcMain.handle('workspaces:getActive', () => workspacesRepo.getActive());
  ipcMain.handle('workspaces:list', () => workspacesRepo.list());
  ipcMain.handle('workspaces:create', (_e, name: string) => {
    const ws = workspacesRepo.create(name);
    teamRepo.ensureOwner(ws.id);
    return ws;
  });
  ipcMain.handle('workspaces:switchActive', (_e, workspaceId: string) =>
    workspacesRepo.switchActive(workspaceId)
  );
  ipcMain.handle('labels:list', (_e, workspaceId?: string) => labelsRepo.list(workspaceId));
  ipcMain.handle('labels:create', (_e, input: CreateLabelInput) => labelsRepo.create(input));
  ipcMain.handle('labels:update', (_e, id: string, input: UpdateLabelInput) =>
    labelsRepo.update(id, input)
  );
  ipcMain.handle('labels:reorder', (_e, orderedIds: string[], workspaceId?: string) =>
    labelsRepo.reorder(orderedIds, workspaceId)
  );
  ipcMain.handle('labels:delete', (_e, id: string) => labelsRepo.delete(id));
  ipcMain.handle('tags:list', (_e, workspaceId?: string) => tagsRepo.list(workspaceId));

  // Projects
  ipcMain.handle('projects:list', (_e, options?: { workspaceId?: string; includeArchived?: boolean }) =>
    projectsRepo.list(options)
  );
  ipcMain.handle('projects:getById', (_e, id: string) => projectsRepo.getById(id));
  ipcMain.handle('projects:create', (_e, input: CreateProjectInput) => projectsRepo.create(input));
  ipcMain.handle('projects:update', (_e, id: string, input: UpdateProjectInput) =>
    projectsRepo.update(id, input)
  );
  ipcMain.handle('projects:archive', (_e, id: string, isArchived: boolean) =>
    projectsRepo.archive(id, isArchived)
  );
  ipcMain.handle('projects:delete', (_e, id: string) => projectsRepo.delete(id));
  ipcMain.handle('projects:getDashboard', (_e, workspaceId?: string) =>
    projectsRepo.getDashboard(workspaceId)
  );

  // Tasks
  ipcMain.handle('tasks:list', (_e, filter?: TaskFilter) => tasksRepo.list(filter));
  ipcMain.handle('tasks:getDetail', (_e, id: string) => tasksRepo.getDetail(id));
  ipcMain.handle('tasks:create', (_e, input: CreateTaskInput) => tasksRepo.create(input));
  ipcMain.handle('tasks:update', (_e, id: string, input: UpdateTaskInput) =>
    tasksRepo.update(id, input)
  );
  ipcMain.handle('tasks:moveStatus', (_e, id: string, status: TaskStatus, position: number) =>
    tasksRepo.moveStatus(id, status, position)
  );
  ipcMain.handle('tasks:delete', (_e, id: string) => tasksRepo.delete(id));

  // Checklists
  ipcMain.handle('tasks:addChecklistItem', (_e, taskId: string, title: string) =>
    tasksRepo.addChecklistItem(taskId, title)
  );
  ipcMain.handle('tasks:toggleChecklistItem', (_e, itemId: string, isCompleted: boolean) =>
    tasksRepo.toggleChecklistItem(itemId, isCompleted)
  );
  ipcMain.handle('tasks:deleteChecklistItem', (_e, itemId: string) =>
    tasksRepo.deleteChecklistItem(itemId)
  );

  // Attachments
  ipcMain.handle('tasks:pickAndAttachFiles', async (_e, taskId: string) => {
    const win = getMainWindow();
    const dialogOpts: Electron.OpenDialogOptions = {
      title: 'Attach files to task',
      properties: ['openFile', 'multiSelections'],
    };
    const result = win
      ? await dialog.showOpenDialog(win, dialogOpts)
      : await dialog.showOpenDialog(dialogOpts);

    if (result.canceled || result.filePaths.length === 0) return [];
    return result.filePaths.map((filePath) =>
      tasksRepo.addAttachmentFromFile(taskId, filePath, attachmentsDir)
    );
  });

  ipcMain.handle('tasks:openAttachment', async (_e, attachmentId: string) => {
    const attachment = tasksRepo.getAttachment(attachmentId);
    if (!attachment) throw new Error('Attachment not found');
    const err = await shell.openPath(attachment.localPath);
    if (err) throw new Error(err);
  });

  ipcMain.handle('tasks:deleteAttachment', (_e, attachmentId: string) =>
    tasksRepo.deleteAttachment(attachmentId)
  );

  // Reminders
  ipcMain.handle(
    'reminders:list',
    (_e, options?: { workspaceId?: string; taskId?: string; includeCompleted?: boolean }) =>
      remindersRepo.list(options)
  );
  ipcMain.handle('reminders:create', (_e, input: CreateReminderInput) => {
    const created = remindersRepo.create(input);
    scheduler?.checkDueReminders();
    onRemindersMutated?.();
    return created;
  });
  ipcMain.handle('reminders:update', (_e, id: string, input: UpdateReminderInput) => {
    const updated = remindersRepo.update(id, input);
    scheduler?.checkDueReminders();
    onRemindersMutated?.();
    return updated;
  });
  ipcMain.handle('reminders:snooze', (_e, id: string, minutes: number) => {
    const snoozed = remindersRepo.snooze(id, minutes);
    onRemindersMutated?.();
    return snoozed;
  });
  ipcMain.handle('reminders:markDone', (_e, id: string) => {
    const done = remindersRepo.markDone(id);
    onRemindersMutated?.();
    return done;
  });
  ipcMain.handle('reminders:dismiss', (_e, id: string) => {
    const dismissed = remindersRepo.dismiss(id);
    onRemindersMutated?.();
    return dismissed;
  });
  ipcMain.handle('reminders:delete', (_e, id: string) => {
    remindersRepo.delete(id);
    onRemindersMutated?.();
  });
  ipcMain.handle('reminders:sendTestNotification', () => {
    scheduler?.sendTestNotification();
  });

  // Calendar
  ipcMain.handle(
    'calendar:listItems',
    (_e, rangeStart: string, rangeEnd: string, workspaceId?: string) =>
      calendarRepo.listItems(rangeStart, rangeEnd, workspaceId)
  );
  ipcMain.handle('calendar:rescheduleTask', (_e, taskId: string, newDueAt: string) => {
    const updated = calendarRepo.rescheduleTask(taskId, newDueAt);
    scheduler?.checkDueReminders();
    onRemindersMutated?.();
    return updated;
  });
  ipcMain.handle(
    'calendar:exportIcs',
    (_e, options?: { rangeStart?: string; rangeEnd?: string; workspaceId?: string }) =>
      exportCalendarToIcsFile(db, getMainWindow, options)
  );
  ipcMain.handle('calendar:listConnections', () => calendarRepo.listConnections());
  ipcMain.handle('calendar:connectProvider', (_e, provider: CalendarProvider) =>
    connectOAuthCalendar(db, provider)
  );
  ipcMain.handle('calendar:disconnectProvider', (_e, connectionId: string) =>
    calendarRepo.deleteConnection(connectionId)
  );
  ipcMain.handle('calendar:syncNow', (_e, connectionId: string) =>
    syncCalendarConnection(db, connectionId)
  );

  // Team, Comments & Activity Feed
  ipcMain.handle('team:listMembers', (_e, workspaceId?: string) =>
    teamRepo.listMembers(workspaceId)
  );
  ipcMain.handle('team:listInvitations', (_e, workspaceId?: string) =>
    teamRepo.listInvitations(workspaceId)
  );
  ipcMain.handle(
    'team:inviteMember',
    (_e, input: { workspaceId?: string; email?: string | null; role: Exclude<WorkspaceRole, 'owner'> }) =>
      teamRepo.inviteMember(input)
  );
  ipcMain.handle('team:acceptInvitation', (_e, token: string, profile: UserProfile) =>
    teamRepo.acceptInvitation(token, profile)
  );
  ipcMain.handle('team:revokeInvitation', (_e, invitationId: string) =>
    teamRepo.revokeInvitation(invitationId)
  );
  ipcMain.handle('team:updateMemberRole', (_e, memberId: string, role: WorkspaceRole) =>
    teamRepo.updateMemberRole(memberId, role)
  );
  ipcMain.handle('team:removeMember', (_e, memberId: string) =>
    teamRepo.removeMember(memberId)
  );
  ipcMain.handle('team:listComments', (_e, taskId: string) =>
    teamRepo.listComments(taskId)
  );
  ipcMain.handle('team:addComment', (_e, taskId: string, body: string, authorId?: string | null) =>
    teamRepo.addComment(taskId, body, authorId)
  );
  ipcMain.handle('team:deleteComment', (_e, commentId: string) =>
    teamRepo.deleteComment(commentId)
  );
  ipcMain.handle('team:listProjectActivity', (_e, projectId: string, limit?: number) =>
    teamRepo.listProjectActivity(projectId, limit)
  );

  // Cloud Sync
  ipcMain.handle('sync:getStatus', () =>
    syncEngine?.getStatus() ?? {
      isConfigured: false,
      isOnline: true,
      isAuthenticated: false,
      userEmail: null,
      pendingCount: 0,
      lastSyncedAt: null,
      lastError: null,
      isSyncing: false,
    }
  );
  ipcMain.handle(
    'sync:setAuthSession',
    (_e, session: { accessToken: string | null; user: UserProfile | null }) => {
      if (!syncEngine) throw new Error('Sync engine unavailable');
      return syncEngine.setAuthSession(session.accessToken, session.user);
    }
  );
  ipcMain.handle('sync:runNow', () => {
    if (!syncEngine) throw new Error('Sync engine unavailable');
    return syncEngine.runNow();
  });

  // Sharing & Exports
  ipcMain.handle(
    'sharing:listLinks',
    (_e, options?: { workspaceId?: string; resourceType?: ShareResourceType; resourceId?: string }) =>
      sharingRepo.listLinks(options)
  );
  ipcMain.handle('sharing:createLink', (_e, input: CreateShareLinkInput) =>
    sharingRepo.createLink(input)
  );
  ipcMain.handle('sharing:revokeLink', (_e, id: string) => sharingRepo.revokeLink(id));
  ipcMain.handle('sharing:resolveToken', (_e, token: string) =>
    sharingRepo.resolveToken(token)
  );
  ipcMain.handle(
    'sharing:exportCsv',
    (_e, options: { resourceType: ShareResourceType; resourceId: string }) =>
      exportResourceToCsvFile(db, getMainWindow, options)
  );
  ipcMain.handle(
    'sharing:exportPdf',
    (_e, options: { resourceType: ShareResourceType; resourceId: string }) =>
      exportResourceToPdfFile(db, getMainWindow, options)
  );
}
