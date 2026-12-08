export type ProjectStatus = 'not_started' | 'in_progress' | 'on_hold' | 'done';

export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  interval: number;
  daysOfWeek?: number[]; // 0 = Sun .. 6 = Sat
  endDate?: string | null;
  count?: number | null;
}

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  ownerId: string | null;
  isPersonal: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Label {
  id: string;
  workspaceId: string;
  name: string;
  colorHex: string;
  position: number;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateLabelInput {
  workspaceId?: string;
  name: string;
  colorHex: string;
}

export interface UpdateLabelInput {
  name?: string;
  colorHex?: string;
}

export interface Tag {
  id: string;
  workspaceId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  workspaceId: string;
  name: string;
  description: string;
  labelId: string | null;
  colorHex: string | null;
  labelName: string | null;
  status: ProjectStatus;
  startDate: string | null;
  dueDate: string | null;
  isArchived: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  // Computed task aggregates
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
  progress: number;
}

export interface TaskChecklistItem {
  id: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export interface TaskAttachment {
  id: string;
  taskId: string;
  fileName: string;
  fileSize: number;
  mimeType: string | null;
  localPath: string;
  remotePath: string | null;
  uploadedBy: string | null;
  createdAt: string;
}

export interface Task {
  id: string;
  workspaceId: string;
  projectId: string | null;
  projectName?: string | null;
  parentTaskId: string | null;
  title: string;
  description: string;
  assigneeId: string | null;
  createdBy: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  labelId: string | null;
  colorHex?: string | null;
  labelName?: string | null;
  startAt: string | null;
  dueAt: string | null;
  completedAt: string | null;
  position: number;
  recurrenceRule: RecurrenceRule | null;
  recurrenceParentId: string | null;
  createdAt: string;
  updatedAt: string;
  // Hydrated metadata
  tags: Tag[];
  subtaskCount: number;
  completedSubtaskCount: number;
  checklistCount: number;
  completedChecklistCount: number;
  attachmentCount: number;
}

export interface TaskDetail extends Task {
  subtasks: Task[];
  checklist: TaskChecklistItem[];
  attachments: TaskAttachment[];
}

export interface CreateProjectInput {
  workspaceId?: string;
  name: string;
  description?: string;
  labelId?: string | null;
  status?: ProjectStatus;
  startDate?: string | null;
  dueDate?: string | null;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
  labelId?: string | null;
  status?: ProjectStatus;
  startDate?: string | null;
  dueDate?: string | null;
  isArchived?: boolean;
}

export interface CreateTaskInput {
  workspaceId?: string;
  projectId?: string | null;
  parentTaskId?: string | null;
  title: string;
  description?: string;
  assigneeId?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  labelId?: string | null;
  startAt?: string | null;
  dueAt?: string | null;
  recurrenceRule?: RecurrenceRule | null;
  tagNames?: string[];
}

export interface UpdateTaskInput {
  projectId?: string | null;
  title?: string;
  description?: string;
  assigneeId?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  labelId?: string | null;
  startAt?: string | null;
  dueAt?: string | null;
  position?: number;
  recurrenceRule?: RecurrenceRule | null;
  tagNames?: string[];
}

export interface TaskFilter {
  workspaceId?: string;
  projectId?: string | 'inbox' | 'all';
  statuses?: TaskStatus[];
  priorities?: TaskPriority[];
  labelId?: string | null;
  tagName?: string | null;
  search?: string;
  includeSubtasks?: boolean;
  sortBy?: 'position' | 'due_at' | 'priority' | 'created_at' | 'updated_at' | 'title';
  sortDir?: 'asc' | 'desc';
}

export interface DashboardSummary {
  projects: Project[];
  overdueTasks: Task[];
  upcomingTasks: Task[];
  stats: {
    totalProjects: number;
    activeProjects: number;
    activeTasks: number;
    completedTasks: number;
    overdueCount: number;
    dueSoonCount: number;
  };
}

export type ThemeMode = 'light' | 'dark' | 'system';

export type ReminderPresetType = 'at_due' | '15m' | '1h' | '1d' | 'custom';

export type ReminderStatus = 'pending' | 'fired' | 'snoozed' | 'done' | 'dismissed';

export interface Reminder {
  id: string;
  workspaceId: string;
  taskId: string | null;
  taskTitle: string | null;
  userId: string | null;
  title: string;
  notes: string;
  labelId: string | null;
  colorHex: string | null;
  labelName: string | null;
  presetType: ReminderPresetType;
  offsetMinutes: number | null;
  remindAt: string;
  snoozedUntil: string | null;
  status: ReminderStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReminderInput {
  workspaceId?: string;
  taskId?: string | null;
  title: string;
  notes?: string;
  labelId?: string | null;
  presetType: ReminderPresetType;
  remindAt?: string | null;
  taskDueAt?: string | null;
}

export interface UpdateReminderInput {
  title?: string;
  notes?: string;
  labelId?: string | null;
  presetType?: ReminderPresetType;
  remindAt?: string;
  status?: ReminderStatus;
}

export type CalendarViewMode = 'month' | 'week' | 'day';

export type CalendarItemKind = 'task' | 'project_deadline' | 'reminder';

export interface CalendarItem {
  id: string;
  sourceId: string;
  kind: CalendarItemKind;
  title: string;
  startAt: string;
  endAt: string;
  allDay: boolean;
  colorHex: string;
  labelId: string | null;
  labelName: string | null;
  status: string;
  projectName?: string | null;
}

export type CalendarProvider = 'google' | 'outlook';

export interface CalendarConnection {
  id: string;
  provider: CalendarProvider;
  accountEmail: string | null;
  calendarId: string | null;
  syncEnabled: boolean;
  lastSyncedAt: string | null;
  createdAt: string;
}

export interface CalendarSyncResult {
  connectionId: string;
  provider: CalendarProvider;
  pushed: number;
  updated: number;
  errors: string[];
}

export type WorkspaceRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
}

export interface WorkspaceMember {
  id: string;
  workspaceId: string;
  userId: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  role: WorkspaceRole;
  joinedAt: string;
  updatedAt: string;
}

export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  email: string | null;
  role: Exclude<WorkspaceRole, 'owner'>;
  token: string;
  inviteLink: string;
  invitedBy: string | null;
  expiresAt: string | null;
  acceptedAt: string | null;
  createdAt: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  authorId: string | null;
  authorName: string;
  authorEmail: string | null;
  body: string;
  mentions: string[]; // mentioned user IDs
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  workspaceId: string;
  projectId: string | null;
  taskId: string | null;
  actorId: string | null;
  actorName: string;
  action: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface SyncStatus {
  isConfigured: boolean;
  isOnline: boolean;
  isAuthenticated: boolean;
  userEmail: string | null;
  pendingCount: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  isSyncing: boolean;
}

export type ShareResourceType = 'project' | 'task';
export type ShareAccessLevel = 'view' | 'edit';

export interface ShareLink {
  id: string;
  workspaceId: string;
  resourceType: ShareResourceType;
  resourceId: string;
  token: string;
  shareUrl: string;
  accessLevel: ShareAccessLevel;
  expiresAt: string | null;
  revokedAt: string | null;
  isActive: boolean;
  createdBy: string | null;
  createdAt: string;
}

export interface CreateShareLinkInput {
  workspaceId?: string;
  resourceType: ShareResourceType;
  resourceId: string;
  accessLevel: ShareAccessLevel;
  expiresAt?: string | null;
}

export interface ResolvedShareResource {
  link: ShareLink;
  project: Project | null;
  task: TaskDetail | null;
  projectTasks: Task[];
}

export interface UpdateState {
  status: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error';
  version?: string;
  percent?: number;
  message?: string;
}
