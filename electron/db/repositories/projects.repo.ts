import crypto from 'node:crypto';
import type {
  CreateProjectInput,
  DashboardSummary,
  Project,
  ProjectStatus,
  UpdateProjectInput,
} from '../../../src/types/models';
import type { SqliteDb } from '../client';
import { DEFAULT_WORKSPACE_ID } from '../migrator';
import { enqueueOutbox } from './outbox.helper';
import { TasksRepository } from './tasks.repo';
import { TeamRepository } from './team.repo';

interface ProjectRow {
  id: string;
  workspace_id: string;
  name: string;
  description: string;
  label_id: string | null;
  color_hex: string | null;
  label_name: string | null;
  status: ProjectStatus;
  start_date: string | null;
  due_date: string | null;
  is_archived: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  total_tasks: number;
  completed_tasks: number;
  overdue_tasks: number;
}

export class ProjectsRepository {
  constructor(private readonly db: SqliteDb) {}

  list(options?: { workspaceId?: string; includeArchived?: boolean }): Project[] {
    const workspaceId = options?.workspaceId ?? DEFAULT_WORKSPACE_ID;
    const includeArchived = options?.includeArchived ?? false;
    const nowIso = new Date().toISOString();

    const rows = this.db
      .prepare(
        `SELECT
          p.*,
          l.color_hex AS color_hex,
          l.name AS label_name,
          COUNT(CASE WHEN t.id IS NOT NULL AND t.parent_task_id IS NULL AND t.deleted_at IS NULL THEN 1 END) AS total_tasks,
          COUNT(CASE WHEN t.id IS NOT NULL AND t.parent_task_id IS NULL AND t.deleted_at IS NULL AND t.status = 'done' THEN 1 END) AS completed_tasks,
          COUNT(CASE WHEN t.id IS NOT NULL AND t.parent_task_id IS NULL AND t.deleted_at IS NULL AND t.status != 'done' AND t.due_at IS NOT NULL AND t.due_at < ? THEN 1 END) AS overdue_tasks
        FROM projects p
        LEFT JOIN labels l ON p.label_id = l.id AND l.deleted_at IS NULL
        LEFT JOIN tasks t ON t.project_id = p.id
        WHERE p.workspace_id = ?
          AND p.deleted_at IS NULL
          ${includeArchived ? '' : 'AND p.is_archived = 0'}
        GROUP BY p.id
        ORDER BY p.is_archived ASC, p.created_at DESC`
      )
      .all(nowIso, workspaceId) as ProjectRow[];

    return rows.map(mapProjectRow);
  }

  getById(id: string): Project | null {
    const nowIso = new Date().toISOString();
    const row = this.db
      .prepare(
        `SELECT
          p.*,
          l.color_hex AS color_hex,
          l.name AS label_name,
          COUNT(CASE WHEN t.id IS NOT NULL AND t.parent_task_id IS NULL AND t.deleted_at IS NULL THEN 1 END) AS total_tasks,
          COUNT(CASE WHEN t.id IS NOT NULL AND t.parent_task_id IS NULL AND t.deleted_at IS NULL AND t.status = 'done' THEN 1 END) AS completed_tasks,
          COUNT(CASE WHEN t.id IS NOT NULL AND t.parent_task_id IS NULL AND t.deleted_at IS NULL AND t.status != 'done' AND t.due_at IS NOT NULL AND t.due_at < ? THEN 1 END) AS overdue_tasks
        FROM projects p
        LEFT JOIN labels l ON p.label_id = l.id AND l.deleted_at IS NULL
        LEFT JOIN tasks t ON t.project_id = p.id
        WHERE p.id = ? AND p.deleted_at IS NULL
        GROUP BY p.id`
      )
      .get(nowIso, id) as ProjectRow | undefined;

    return row ? mapProjectRow(row) : null;
  }

  create(input: CreateProjectInput): Project {
    const title = input.name.trim();
    if (!title) {
      throw new Error('Project name is required');
    }

    const id = crypto.randomUUID();
    const workspaceId = input.workspaceId ?? DEFAULT_WORKSPACE_ID;
    const now = new Date().toISOString();
    const status: ProjectStatus = input.status ?? 'not_started';

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO projects (
            id, workspace_id, name, description, label_id, status, start_date, due_date, is_archived, created_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)`
        )
        .run(
          id,
          workspaceId,
          title,
          input.description?.trim() ?? '',
          input.labelId ?? null,
          status,
          input.startDate ?? null,
          input.dueDate ?? null,
          now,
          now
        );

      enqueueOutbox(this.db, 'projects', id, 'upsert', {
        id,
        workspace_id: workspaceId,
        name: title,
        status,
        updated_at: now,
      });

      new TeamRepository(this.db).logActivity({
        workspaceId,
        projectId: id,
        action: 'project_created',
        metadata: { projectName: title },
      });
    });

    tx();
    const created = this.getById(id);
    if (!created) throw new Error('Failed to load created project');
    return created;
  }

  update(id: string, input: UpdateProjectInput): Project {
    const existing = this.getById(id);
    if (!existing) throw new Error('Project not found');

    const now = new Date().toISOString();
    const nextName = input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) throw new Error('Project name cannot be empty');

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE projects SET
            name = ?,
            description = ?,
            label_id = ?,
            status = ?,
            start_date = ?,
            due_date = ?,
            is_archived = ?,
            updated_at = ?
           WHERE id = ? AND deleted_at IS NULL`
        )
        .run(
          nextName,
          input.description !== undefined ? input.description : existing.description,
          input.labelId !== undefined ? input.labelId : existing.labelId,
          input.status !== undefined ? input.status : existing.status,
          input.startDate !== undefined ? input.startDate : existing.startDate,
          input.dueDate !== undefined ? input.dueDate : existing.dueDate,
          input.isArchived !== undefined ? (input.isArchived ? 1 : 0) : existing.isArchived ? 1 : 0,
          now,
          id
        );

      enqueueOutbox(this.db, 'projects', id, 'upsert', { id, updated_at: now });

      if (input.status && input.status !== existing.status) {
        new TeamRepository(this.db).logActivity({
          workspaceId: existing.workspaceId,
          projectId: id,
          action: 'project_status_changed',
          metadata: { projectName: nextName, from: existing.status, to: input.status },
        });
      }
    });

    tx();
    const updated = this.getById(id);
    if (!updated) throw new Error('Project not found after update');
    return updated;
  }

  archive(id: string, isArchived: boolean): Project {
    return this.update(id, { isArchived });
  }

  delete(id: string): void {
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      this.db
        .prepare('UPDATE projects SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL')
        .run(now, now, id);
      this.db
        .prepare('UPDATE tasks SET deleted_at = ?, updated_at = ? WHERE project_id = ? AND deleted_at IS NULL')
        .run(now, now, id);
      enqueueOutbox(this.db, 'projects', id, 'delete', { id, deleted_at: now });
    });
    tx();
  }

  getDashboard(workspaceId = DEFAULT_WORKSPACE_ID): DashboardSummary {
    const projects = this.list({ workspaceId, includeArchived: false });
    const tasksRepo = new TasksRepository(this.db);
    const allTasks = tasksRepo.list({
      workspaceId,
      projectId: 'all',
      includeSubtasks: false,
      sortBy: 'due_at',
      sortDir: 'asc',
    });

    const nowMs = Date.now();
    const sevenDaysMs = nowMs + 7 * 24 * 60 * 60 * 1000;

    const overdueTasks = allTasks.filter(
      (t) => t.status !== 'done' && t.dueAt !== null && new Date(t.dueAt).getTime() < nowMs
    );
    const upcomingTasks = allTasks.filter((t) => {
      if (t.status === 'done' || !t.dueAt) return false;
      const ms = new Date(t.dueAt).getTime();
      return ms >= nowMs && ms <= sevenDaysMs;
    });

    const activeTasks = allTasks.filter((t) => t.status !== 'done').length;
    const completedTasks = allTasks.filter((t) => t.status === 'done').length;

    return {
      projects,
      overdueTasks,
      upcomingTasks,
      stats: {
        totalProjects: projects.length,
        activeProjects: projects.filter((p) => p.status === 'in_progress').length,
        activeTasks,
        completedTasks,
        overdueCount: overdueTasks.length,
        dueSoonCount: upcomingTasks.length,
      },
    };
  }
}

function mapProjectRow(r: ProjectRow): Project {
  const totalTasks = Number(r.total_tasks ?? 0);
  const completedTasks = Number(r.completed_tasks ?? 0);
  const overdueTasks = Number(r.overdue_tasks ?? 0);
  const progress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    id: r.id,
    workspaceId: r.workspace_id,
    name: r.name,
    description: r.description,
    labelId: r.label_id,
    colorHex: r.color_hex,
    labelName: r.label_name,
    status: r.status,
    startDate: r.start_date,
    dueDate: r.due_date,
    isArchived: Boolean(r.is_archived),
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    totalTasks,
    completedTasks,
    overdueTasks,
    progress,
  };
}
