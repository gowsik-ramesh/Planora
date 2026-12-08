import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { computeNextOccurrence } from '../../../src/lib/recurrence';
import type {
  CreateTaskInput,
  RecurrenceRule,
  Tag,
  Task,
  TaskAttachment,
  TaskChecklistItem,
  TaskDetail,
  TaskFilter,
  TaskPriority,
  TaskStatus,
  UpdateTaskInput,
} from '../../../src/types/models';
import type { SqliteDb } from '../client';
import { DEFAULT_WORKSPACE_ID } from '../migrator';
import { enqueueOutbox } from './outbox.helper';
import { RemindersRepository } from './reminders.repo';
import { TeamRepository } from './team.repo';

interface TaskRow {
  id: string;
  workspace_id: string;
  project_id: string | null;
  project_name: string | null;
  parent_task_id: string | null;
  title: string;
  description: string;
  assignee_id: string | null;
  created_by: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  label_id: string | null;
  color_hex: string | null;
  label_name: string | null;
  start_at: string | null;
  due_at: string | null;
  completed_at: string | null;
  position: number;
  recurrence_rule: string | null;
  recurrence_parent_id: string | null;
  created_at: string;
  updated_at: string;
  subtask_count: number;
  completed_subtask_count: number;
  checklist_count: number;
  completed_checklist_count: number;
  attachment_count: number;
}

export class TasksRepository {
  constructor(private readonly db: SqliteDb) {}

  list(filter: TaskFilter = {}): Task[] {
    const workspaceId = filter.workspaceId ?? DEFAULT_WORKSPACE_ID;
    const conditions: string[] = ['t.workspace_id = ?', 't.deleted_at IS NULL'];
    const params: unknown[] = [workspaceId];

    if (!filter.includeSubtasks) {
      conditions.push('t.parent_task_id IS NULL');
    }

    if (filter.projectId === 'inbox') {
      conditions.push('t.project_id IS NULL');
    } else if (filter.projectId && filter.projectId !== 'all') {
      conditions.push('t.project_id = ?');
      params.push(filter.projectId);
    }

    if (filter.statuses && filter.statuses.length > 0) {
      const placeholders = filter.statuses.map(() => '?').join(', ');
      conditions.push(`t.status IN (${placeholders})`);
      params.push(...filter.statuses);
    }

    if (filter.priorities && filter.priorities.length > 0) {
      const placeholders = filter.priorities.map(() => '?').join(', ');
      conditions.push(`t.priority IN (${placeholders})`);
      params.push(...filter.priorities);
    }

    if (filter.labelId) {
      conditions.push('t.label_id = ?');
      params.push(filter.labelId);
    }

    if (filter.tagName) {
      conditions.push(
        `EXISTS (
          SELECT 1 FROM task_tags tt
          JOIN tags tg ON tg.id = tt.tag_id AND tg.deleted_at IS NULL
          WHERE tt.task_id = t.id AND LOWER(tg.name) = LOWER(?)
        )`
      );
      params.push(filter.tagName);
    }

    if (filter.search && filter.search.trim()) {
      const q = `%${filter.search.trim()}%`;
      conditions.push(
        `(t.title LIKE ? OR t.description LIKE ? OR EXISTS (
          SELECT 1 FROM task_tags tt
          JOIN tags tg ON tg.id = tt.tag_id AND tg.deleted_at IS NULL
          WHERE tt.task_id = t.id AND tg.name LIKE ?
        ))`
      );
      params.push(q, q, q);
    }

    const orderClause = buildOrderClause(filter.sortBy, filter.sortDir);

    const rows = this.db
      .prepare(
        `SELECT
          t.*,
          p.name AS project_name,
          l.color_hex AS color_hex,
          l.name AS label_name,
          (SELECT COUNT(*) FROM tasks st WHERE st.parent_task_id = t.id AND st.deleted_at IS NULL) AS subtask_count,
          (SELECT COUNT(*) FROM tasks st WHERE st.parent_task_id = t.id AND st.deleted_at IS NULL AND st.status = 'done') AS completed_subtask_count,
          (SELECT COUNT(*) FROM task_checklist_items ci WHERE ci.task_id = t.id AND ci.deleted_at IS NULL) AS checklist_count,
          (SELECT COUNT(*) FROM task_checklist_items ci WHERE ci.task_id = t.id AND ci.deleted_at IS NULL AND ci.is_completed = 1) AS completed_checklist_count,
          (SELECT COUNT(*) FROM task_attachments att WHERE att.task_id = t.id AND att.deleted_at IS NULL) AS attachment_count
        FROM tasks t
        LEFT JOIN projects p ON t.project_id = p.id AND p.deleted_at IS NULL
        LEFT JOIN labels l ON t.label_id = l.id AND l.deleted_at IS NULL
        WHERE ${conditions.join(' AND ')}
        ${orderClause}`
      )
      .all(...params) as TaskRow[];

    const tagsByTask = this.loadTagsForTasks(rows.map((r) => r.id));
    return rows.map((row) => mapTaskRow(row, tagsByTask.get(row.id) ?? []));
  }

  getDetail(id: string): TaskDetail | null {
    const row = this.db
      .prepare(
        `SELECT
          t.*,
          p.name AS project_name,
          l.color_hex AS color_hex,
          l.name AS label_name,
          (SELECT COUNT(*) FROM tasks st WHERE st.parent_task_id = t.id AND st.deleted_at IS NULL) AS subtask_count,
          (SELECT COUNT(*) FROM tasks st WHERE st.parent_task_id = t.id AND st.deleted_at IS NULL AND st.status = 'done') AS completed_subtask_count,
          (SELECT COUNT(*) FROM task_checklist_items ci WHERE ci.task_id = t.id AND ci.deleted_at IS NULL) AS checklist_count,
          (SELECT COUNT(*) FROM task_checklist_items ci WHERE ci.task_id = t.id AND ci.deleted_at IS NULL AND ci.is_completed = 1) AS completed_checklist_count,
          (SELECT COUNT(*) FROM task_attachments att WHERE att.task_id = t.id AND att.deleted_at IS NULL) AS attachment_count
        FROM tasks t
        LEFT JOIN projects p ON t.project_id = p.id AND p.deleted_at IS NULL
        LEFT JOIN labels l ON t.label_id = l.id AND l.deleted_at IS NULL
        WHERE t.id = ? AND t.deleted_at IS NULL`
      )
      .get(id) as TaskRow | undefined;

    if (!row) return null;

    const tagsByTask = this.loadTagsForTasks([id]);
    const baseTask = mapTaskRow(row, tagsByTask.get(id) ?? []);

    const subtaskRows = this.db
      .prepare(
        `SELECT
          t.*,
          p.name AS project_name,
          l.color_hex AS color_hex,
          l.name AS label_name,
          0 AS subtask_count,
          0 AS completed_subtask_count,
          0 AS checklist_count,
          0 AS completed_checklist_count,
          0 AS attachment_count
        FROM tasks t
        LEFT JOIN projects p ON t.project_id = p.id AND p.deleted_at IS NULL
        LEFT JOIN labels l ON t.label_id = l.id AND l.deleted_at IS NULL
        WHERE t.parent_task_id = ? AND t.deleted_at IS NULL
        ORDER BY t.position ASC, t.created_at ASC`
      )
      .all(id) as TaskRow[];

    const checklistRows = this.db
      .prepare(
        `SELECT * FROM task_checklist_items
         WHERE task_id = ? AND deleted_at IS NULL
         ORDER BY position ASC, created_at ASC`
      )
      .all(id) as Array<{
      id: string;
      task_id: string;
      title: string;
      is_completed: number;
      position: number;
      created_at: string;
      updated_at: string;
    }>;

    const attachmentRows = this.db
      .prepare(
        `SELECT * FROM task_attachments
         WHERE task_id = ? AND deleted_at IS NULL
         ORDER BY created_at DESC`
      )
      .all(id) as Array<{
      id: string;
      task_id: string;
      file_name: string;
      file_size: number;
      mime_type: string | null;
      local_path: string;
      remote_path: string | null;
      uploaded_by: string | null;
      created_at: string;
    }>;

    return {
      ...baseTask,
      subtasks: subtaskRows.map((s) => mapTaskRow(s, [])),
      checklist: checklistRows.map((c) => ({
        id: c.id,
        taskId: c.task_id,
        title: c.title,
        isCompleted: Boolean(c.is_completed),
        position: c.position,
        createdAt: c.created_at,
        updatedAt: c.updated_at,
      })),
      attachments: attachmentRows.map((a) => ({
        id: a.id,
        taskId: a.task_id,
        fileName: a.file_name,
        fileSize: a.file_size,
        mimeType: a.mime_type,
        localPath: a.local_path,
        remotePath: a.remote_path,
        uploadedBy: a.uploaded_by,
        createdAt: a.created_at,
      })),
    };
  }

  create(input: CreateTaskInput): TaskDetail {
    const title = input.title.trim();
    if (!title) throw new Error('Task title is required');

    const id = crypto.randomUUID();
    const workspaceId = input.workspaceId ?? DEFAULT_WORKSPACE_ID;
    const status: TaskStatus = input.status ?? 'todo';
    const priority: TaskPriority = input.priority ?? 'medium';
    const now = new Date().toISOString();
    const completedAt = status === 'done' ? now : null;

    const maxPosRow = this.db
      .prepare(
        `SELECT COALESCE(MAX(position), 0) AS max_pos
         FROM tasks
         WHERE workspace_id = ? AND status = ? AND deleted_at IS NULL`
      )
      .get(workspaceId, status) as { max_pos: number };
    const nextPosition = (maxPosRow?.max_pos ?? 0) + 1000;

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO tasks (
            id, workspace_id, project_id, parent_task_id, title, description,
            assignee_id, created_by, status, priority, label_id, start_at, due_at,
            completed_at, position, recurrence_rule, recurrence_parent_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
        )
        .run(
          id,
          workspaceId,
          input.projectId ?? null,
          input.parentTaskId ?? null,
          title,
          input.description ?? '',
          input.assigneeId ?? null,
          status,
          priority,
          input.labelId ?? null,
          input.startAt ?? null,
          input.dueAt ?? null,
          completedAt,
          nextPosition,
          input.recurrenceRule ? JSON.stringify(input.recurrenceRule) : null,
          now,
          now
        );

      if (input.tagNames) {
        this.syncTaskTags(id, workspaceId, input.tagNames, now);
      }

      enqueueOutbox(this.db, 'tasks', id, 'upsert', { id, workspace_id: workspaceId, updated_at: now });

      if (input.projectId) {
        new TeamRepository(this.db).logActivity({
          workspaceId,
          projectId: input.projectId,
          taskId: id,
          action: 'task_created',
          metadata: { taskTitle: title },
        });
      }
    });

    tx();
    const detail = this.getDetail(id);
    if (!detail) throw new Error('Failed to load created task');
    return detail;
  }

  update(id: string, input: UpdateTaskInput): TaskDetail {
    const existing = this.getDetail(id);
    if (!existing) throw new Error('Task not found');

    const now = new Date().toISOString();
    const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) throw new Error('Task title cannot be empty');

    const nextStatus = input.status !== undefined ? input.status : existing.status;
    const transitionedToDone = existing.status !== 'done' && nextStatus === 'done';
    const nextCompletedAt =
      nextStatus === 'done' ? (existing.completedAt ?? now) : null;

    const nextRule =
      input.recurrenceRule !== undefined ? input.recurrenceRule : existing.recurrenceRule;

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE tasks SET
            project_id = ?,
            title = ?,
            description = ?,
            assignee_id = ?,
            status = ?,
            priority = ?,
            label_id = ?,
            start_at = ?,
            due_at = ?,
            completed_at = ?,
            position = ?,
            recurrence_rule = ?,
            updated_at = ?
           WHERE id = ? AND deleted_at IS NULL`
        )
        .run(
          input.projectId !== undefined ? input.projectId : existing.projectId,
          nextTitle,
          input.description !== undefined ? input.description : existing.description,
          input.assigneeId !== undefined ? input.assigneeId : existing.assigneeId,
          nextStatus,
          input.priority !== undefined ? input.priority : existing.priority,
          input.labelId !== undefined ? input.labelId : existing.labelId,
          input.startAt !== undefined ? input.startAt : existing.startAt,
          input.dueAt !== undefined ? input.dueAt : existing.dueAt,
          nextCompletedAt,
          input.position !== undefined ? input.position : existing.position,
          nextRule ? JSON.stringify(nextRule) : null,
          now,
          id
        );

      if (input.tagNames !== undefined) {
        this.syncTaskTags(id, existing.workspaceId, input.tagNames, now);
      }

      enqueueOutbox(this.db, 'tasks', id, 'upsert', { id, updated_at: now });

      const targetProjectId = input.projectId !== undefined ? input.projectId : existing.projectId;
      if (targetProjectId) {
        const teamRepo = new TeamRepository(this.db);
        if (input.status !== undefined && input.status !== existing.status) {
          teamRepo.logActivity({
            workspaceId: existing.workspaceId,
            projectId: targetProjectId,
            taskId: id,
            action: 'task_status_changed',
            metadata: { taskTitle: nextTitle, from: existing.status, to: input.status },
          });
        }
        if (input.assigneeId !== undefined && input.assigneeId !== existing.assigneeId) {
          teamRepo.logActivity({
            workspaceId: existing.workspaceId,
            projectId: targetProjectId,
            taskId: id,
            action: 'task_assigned',
            metadata: { taskTitle: nextTitle, assigneeId: input.assigneeId },
          });
        }
      }

      if (input.dueAt !== undefined && input.dueAt !== existing.dueAt) {
        new RemindersRepository(this.db).syncTaskDueDateReminders(id, input.dueAt);
      }

      // When a recurring top-level task is completed, automatically generate the next occurrence.
      if (transitionedToDone && nextRule && !existing.parentTaskId) {
        this.spawnNextRecurrence(existing, nextRule, now);
      }
    });

    tx();
    const updated = this.getDetail(id);
    if (!updated) throw new Error('Task not found after update');
    return updated;
  }

  moveStatus(id: string, status: TaskStatus, position: number): TaskDetail {
    return this.update(id, { status, position });
  }

  delete(id: string): void {
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      this.db
        .prepare('UPDATE tasks SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL')
        .run(now, now, id);
      this.db
        .prepare('UPDATE tasks SET deleted_at = ?, updated_at = ? WHERE parent_task_id = ? AND deleted_at IS NULL')
        .run(now, now, id);
      enqueueOutbox(this.db, 'tasks', id, 'delete', { id, deleted_at: now });
    });
    tx();
  }

  addChecklistItem(taskId: string, title: string): TaskChecklistItem {
    const clean = title.trim();
    if (!clean) throw new Error('Checklist item title is required');

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const maxPos = this.db
      .prepare(
        'SELECT COALESCE(MAX(position), 0) AS max_pos FROM task_checklist_items WHERE task_id = ? AND deleted_at IS NULL'
      )
      .get(taskId) as { max_pos: number };
    const pos = (maxPos?.max_pos ?? 0) + 1000;

    this.db
      .prepare(
        `INSERT INTO task_checklist_items (id, task_id, title, is_completed, position, created_at, updated_at)
         VALUES (?, ?, ?, 0, ?, ?, ?)`
      )
      .run(id, taskId, clean, pos, now, now);

    return {
      id,
      taskId,
      title: clean,
      isCompleted: false,
      position: pos,
      createdAt: now,
      updatedAt: now,
    };
  }

  toggleChecklistItem(itemId: string, isCompleted: boolean): TaskChecklistItem {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE task_checklist_items SET is_completed = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL')
      .run(isCompleted ? 1 : 0, now, itemId);

    const row = this.db
      .prepare('SELECT * FROM task_checklist_items WHERE id = ?')
      .get(itemId) as
      | {
          id: string;
          task_id: string;
          title: string;
          is_completed: number;
          position: number;
          created_at: string;
          updated_at: string;
        }
      | undefined;
    if (!row) throw new Error('Checklist item not found');

    return {
      id: row.id,
      taskId: row.task_id,
      title: row.title,
      isCompleted: Boolean(row.is_completed),
      position: row.position,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  deleteChecklistItem(itemId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE task_checklist_items SET deleted_at = ?, updated_at = ? WHERE id = ?')
      .run(now, now, itemId);
  }

  addAttachmentFromFile(taskId: string, sourceFilePath: string, attachmentsDir: string): TaskAttachment {
    const stats = fs.statSync(sourceFilePath);
    const id = crypto.randomUUID();
    const originalName = path.basename(sourceFilePath);
    const ext = path.extname(originalName);
    const taskAttachDir = path.join(attachmentsDir, taskId);
    fs.mkdirSync(taskAttachDir, { recursive: true });

    const destPath = path.join(taskAttachDir, `${id}${ext}`);
    fs.copyFileSync(sourceFilePath, destPath);

    const now = new Date().toISOString();
    const mimeType = guessMimeType(ext);

    this.db
      .prepare(
        `INSERT INTO task_attachments (id, task_id, file_name, file_size, mime_type, local_path, remote_path, uploaded_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?)`
      )
      .run(id, taskId, originalName, stats.size, mimeType, destPath, now);

    return {
      id,
      taskId,
      fileName: originalName,
      fileSize: stats.size,
      mimeType,
      localPath: destPath,
      remotePath: null,
      uploadedBy: null,
      createdAt: now,
    };
  }

  getAttachment(attachmentId: string): TaskAttachment | null {
    const row = this.db
      .prepare('SELECT * FROM task_attachments WHERE id = ? AND deleted_at IS NULL')
      .get(attachmentId) as
      | {
          id: string;
          task_id: string;
          file_name: string;
          file_size: number;
          mime_type: string | null;
          local_path: string;
          remote_path: string | null;
          uploaded_by: string | null;
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      taskId: row.task_id,
      fileName: row.file_name,
      fileSize: row.file_size,
      mimeType: row.mime_type,
      localPath: row.local_path,
      remotePath: row.remote_path,
      uploadedBy: row.uploaded_by,
      createdAt: row.created_at,
    };
  }

  deleteAttachment(attachmentId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE task_attachments SET deleted_at = ? WHERE id = ?')
      .run(now, attachmentId);
  }

  private spawnNextRecurrence(completedTask: TaskDetail, rule: RecurrenceRule, nowIso: string): void {
    const nextDue = computeNextOccurrence(completedTask.dueAt ?? nowIso, rule);
    if (!nextDue) return;

    const rootId = completedTask.recurrenceParentId ?? completedTask.id;

    // Guard against duplicate spawns if a task is re-toggled.
    const existingNext = this.db
      .prepare(
        `SELECT id FROM tasks
         WHERE recurrence_parent_id = ? AND due_at = ? AND deleted_at IS NULL LIMIT 1`
      )
      .get(rootId, nextDue) as { id: string } | undefined;
    if (existingNext) return;

    // Respect optional max occurrence count (including the root task).
    if (rule.count && rule.count > 0) {
      const countRow = this.db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM tasks
           WHERE (id = ? OR recurrence_parent_id = ?) AND deleted_at IS NULL`
        )
        .get(rootId, rootId) as { cnt: number };
      if ((countRow?.cnt ?? 0) >= rule.count) return;
    }

    let nextStart: string | null = null;
    if (completedTask.startAt && completedTask.dueAt) {
      const durationMs =
        new Date(completedTask.dueAt).getTime() - new Date(completedTask.startAt).getTime();
      nextStart = new Date(new Date(nextDue).getTime() - durationMs).toISOString();
    }

    const nextId = crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO tasks (
          id, workspace_id, project_id, parent_task_id, title, description,
          assignee_id, created_by, status, priority, label_id, start_at, due_at,
          completed_at, position, recurrence_rule, recurrence_parent_id, created_at, updated_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, NULL, 'todo', ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`
      )
      .run(
        nextId,
        completedTask.workspaceId,
        completedTask.projectId,
        completedTask.title,
        completedTask.description,
        completedTask.assigneeId,
        completedTask.priority,
        completedTask.labelId,
        nextStart,
        nextDue,
        completedTask.position,
        JSON.stringify(rule),
        rootId,
        nowIso,
        nowIso
      );

    if (completedTask.tags.length > 0) {
      this.syncTaskTags(
        nextId,
        completedTask.workspaceId,
        completedTask.tags.map((t) => t.name),
        nowIso
      );
    }

    for (const item of completedTask.checklist) {
      this.db
        .prepare(
          `INSERT INTO task_checklist_items (id, task_id, title, is_completed, position, created_at, updated_at)
           VALUES (?, ?, ?, 0, ?, ?, ?)`
        )
        .run(crypto.randomUUID(), nextId, item.title, item.position, nowIso, nowIso);
    }

    enqueueOutbox(this.db, 'tasks', nextId, 'upsert', { id: nextId, updated_at: nowIso });
  }

  private syncTaskTags(taskId: string, workspaceId: string, tagNames: string[], nowIso: string): void {
    const cleaned = [...new Set(tagNames.map((t) => t.trim()).filter(Boolean))];
    this.db.prepare('DELETE FROM task_tags WHERE task_id = ?').run(taskId);

    const findTag = this.db.prepare(
      'SELECT id FROM tags WHERE workspace_id = ? AND LOWER(name) = LOWER(?) AND deleted_at IS NULL'
    );
    const insertTag = this.db.prepare(
      'INSERT INTO tags (id, workspace_id, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'
    );
    const linkTag = this.db.prepare(
      'INSERT OR IGNORE INTO task_tags (task_id, tag_id, created_at) VALUES (?, ?, ?)'
    );

    for (const name of cleaned) {
      const existing = findTag.get(workspaceId, name) as { id: string } | undefined;
      const tagId = existing?.id ?? crypto.randomUUID();
      if (!existing) {
        insertTag.run(tagId, workspaceId, name, nowIso, nowIso);
      }
      linkTag.run(taskId, tagId, nowIso);
    }
  }

  private loadTagsForTasks(taskIds: string[]): Map<string, Tag[]> {
    const map = new Map<string, Tag[]>();
    if (taskIds.length === 0) return map;

    const placeholders = taskIds.map(() => '?').join(', ');
    const rows = this.db
      .prepare(
        `SELECT tt.task_id, tg.id, tg.workspace_id, tg.name, tg.created_at, tg.updated_at
         FROM task_tags tt
         JOIN tags tg ON tg.id = tt.tag_id AND tg.deleted_at IS NULL
         WHERE tt.task_id IN (${placeholders})
         ORDER BY tg.name COLLATE NOCASE ASC`
      )
      .all(...taskIds) as Array<{
      task_id: string;
      id: string;
      workspace_id: string;
      name: string;
      created_at: string;
      updated_at: string;
    }>;

    for (const r of rows) {
      const list = map.get(r.task_id) ?? [];
      list.push({
        id: r.id,
        workspaceId: r.workspace_id,
        name: r.name,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      });
      map.set(r.task_id, list);
    }
    return map;
  }
}

function buildOrderClause(
  sortBy: TaskFilter['sortBy'] = 'position',
  sortDir: TaskFilter['sortDir'] = 'asc'
): string {
  const dir = sortDir === 'desc' ? 'DESC' : 'ASC';
  switch (sortBy) {
    case 'due_at':
      // Keep tasks without due dates at the bottom regardless of sort direction
      return `ORDER BY (t.due_at IS NULL) ASC, t.due_at ${dir}, t.position ASC`;
    case 'priority': {
      const orderExpr = `CASE t.priority WHEN 'urgent' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END`;
      return `ORDER BY ${orderExpr} ${dir === 'ASC' ? 'DESC' : 'ASC'}, t.position ASC`;
    }
    case 'created_at':
      return `ORDER BY t.created_at ${dir}`;
    case 'updated_at':
      return `ORDER BY t.updated_at ${dir}`;
    case 'title':
      return `ORDER BY t.title COLLATE NOCASE ${dir}`;
    case 'position':
    default:
      return `ORDER BY t.position ${dir}, t.created_at ASC`;
  }
}

function mapTaskRow(r: TaskRow, tags: Tag[]): Task {
  let recurrenceRule: RecurrenceRule | null = null;
  if (r.recurrence_rule) {
    try {
      recurrenceRule = JSON.parse(r.recurrence_rule) as RecurrenceRule;
    } catch {
      recurrenceRule = null;
    }
  }

  return {
    id: r.id,
    workspaceId: r.workspace_id,
    projectId: r.project_id,
    projectName: r.project_name,
    parentTaskId: r.parent_task_id,
    title: r.title,
    description: r.description,
    assigneeId: r.assignee_id,
    createdBy: r.created_by,
    status: r.status,
    priority: r.priority,
    labelId: r.label_id,
    colorHex: r.color_hex,
    labelName: r.label_name,
    startAt: r.start_at,
    dueAt: r.due_at,
    completedAt: r.completed_at,
    position: r.position,
    recurrenceRule,
    recurrenceParentId: r.recurrence_parent_id,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    tags,
    subtaskCount: Number(r.subtask_count ?? 0),
    completedSubtaskCount: Number(r.completed_subtask_count ?? 0),
    checklistCount: Number(r.checklist_count ?? 0),
    completedChecklistCount: Number(r.completed_checklist_count ?? 0),
    attachmentCount: Number(r.attachment_count ?? 0),
  };
}

function guessMimeType(ext: string): string {
  const lower = ext.toLowerCase();
  const map: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain',
    '.md': 'text/markdown',
    '.csv': 'text/csv',
    '.json': 'application/json',
    '.zip': 'application/zip',
  };
  return map[lower] ?? 'application/octet-stream';
}
