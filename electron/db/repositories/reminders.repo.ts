import crypto from 'node:crypto';
import type {
  CreateReminderInput,
  Reminder,
  ReminderPresetType,
  ReminderStatus,
  UpdateReminderInput,
} from '../../../src/types/models';
import type { SqliteDb } from '../client';
import { DEFAULT_WORKSPACE_ID } from '../migrator';
import { enqueueOutbox } from './outbox.helper';

interface ReminderRow {
  id: string;
  workspace_id: string;
  task_id: string | null;
  task_title: string | null;
  user_id: string | null;
  title: string;
  notes: string;
  label_id: string | null;
  color_hex: string | null;
  label_name: string | null;
  preset_type: ReminderPresetType;
  offset_minutes: number | null;
  remind_at: string;
  snoozed_until: string | null;
  status: ReminderStatus;
  created_at: string;
  updated_at: string;
}

export const PRESET_OFFSET_MINUTES: Record<Exclude<ReminderPresetType, 'custom'>, number> = {
  at_due: 0,
  '15m': 15,
  '1h': 60,
  '1d': 24 * 60,
};

export function computeReminderAt(
  presetType: ReminderPresetType,
  taskDueAt?: string | null,
  customRemindAt?: string | null
): { remindAt: string; offsetMinutes: number | null } {
  if (presetType === 'custom') {
    if (!customRemindAt) {
      throw new Error('Custom reminder requires a date and time');
    }
    const parsed = new Date(customRemindAt);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error('Invalid custom reminder date');
    }
    return { remindAt: parsed.toISOString(), offsetMinutes: null };
  }

  if (!taskDueAt) {
    throw new Error('Preset reminder requires the task to have a due date');
  }
  const dueMs = new Date(taskDueAt).getTime();
  if (Number.isNaN(dueMs)) {
    throw new Error('Invalid task due date');
  }
  const offsetMinutes = PRESET_OFFSET_MINUTES[presetType];
  return {
    remindAt: new Date(dueMs - offsetMinutes * 60 * 1000).toISOString(),
    offsetMinutes,
  };
}

export class RemindersRepository {
  constructor(private readonly db: SqliteDb) {}

  list(options?: {
    workspaceId?: string;
    taskId?: string;
    includeCompleted?: boolean;
  }): Reminder[] {
    const workspaceId = options?.workspaceId ?? DEFAULT_WORKSPACE_ID;
    const includeCompleted = options?.includeCompleted ?? true;
    const conditions: string[] = ['r.workspace_id = ?', 'r.deleted_at IS NULL'];
    const params: unknown[] = [workspaceId];

    if (options?.taskId) {
      conditions.push('r.task_id = ?');
      params.push(options.taskId);
    }

    if (!includeCompleted) {
      conditions.push("r.status IN ('pending', 'fired', 'snoozed')");
    }

    const rows = this.db
      .prepare(
        `SELECT
          r.*,
          t.title AS task_title,
          l.color_hex AS color_hex,
          l.name AS label_name
        FROM reminders r
        LEFT JOIN tasks t ON r.task_id = t.id AND t.deleted_at IS NULL
        LEFT JOIN labels l ON r.label_id = l.id AND l.deleted_at IS NULL
        WHERE ${conditions.join(' AND ')}
        ORDER BY
          CASE WHEN r.status IN ('done', 'dismissed') THEN 1 ELSE 0 END ASC,
          COALESCE(r.snoozed_until, r.remind_at) ASC`
      )
      .all(...params) as ReminderRow[];

    return rows.map(mapReminderRow);
  }

  getById(id: string): Reminder | null {
    const row = this.db
      .prepare(
        `SELECT
          r.*,
          t.title AS task_title,
          l.color_hex AS color_hex,
          l.name AS label_name
        FROM reminders r
        LEFT JOIN tasks t ON r.task_id = t.id AND t.deleted_at IS NULL
        LEFT JOIN labels l ON r.label_id = l.id AND l.deleted_at IS NULL
        WHERE r.id = ? AND r.deleted_at IS NULL`
      )
      .get(id) as ReminderRow | undefined;
    return row ? mapReminderRow(row) : null;
  }

  create(input: CreateReminderInput): Reminder {
    const title = input.title.trim();
    if (!title) throw new Error('Reminder title is required');

    let taskDueAt = input.taskDueAt ?? null;
    if (!taskDueAt && input.taskId && input.presetType !== 'custom') {
      const taskRow = this.db
        .prepare('SELECT due_at FROM tasks WHERE id = ? AND deleted_at IS NULL')
        .get(input.taskId) as { due_at: string | null } | undefined;
      taskDueAt = taskRow?.due_at ?? null;
    }

    const { remindAt, offsetMinutes } = computeReminderAt(
      input.presetType,
      taskDueAt,
      input.remindAt
    );

    const id = crypto.randomUUID();
    const workspaceId = input.workspaceId ?? DEFAULT_WORKSPACE_ID;
    const now = new Date().toISOString();

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO reminders (
            id, workspace_id, task_id, user_id, title, notes, label_id,
            preset_type, offset_minutes, remind_at, snoozed_until, status, created_at, updated_at
          ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL, 'pending', ?, ?)`
        )
        .run(
          id,
          workspaceId,
          input.taskId ?? null,
          title,
          input.notes?.trim() ?? '',
          input.labelId ?? null,
          input.presetType,
          offsetMinutes,
          remindAt,
          now,
          now
        );

      enqueueOutbox(this.db, 'reminders', id, 'upsert', { id, workspace_id: workspaceId, updated_at: now });
    });

    tx();
    const created = this.getById(id);
    if (!created) throw new Error('Failed to load created reminder');
    return created;
  }

  update(id: string, input: UpdateReminderInput): Reminder {
    const existing = this.getById(id);
    if (!existing) throw new Error('Reminder not found');

    const nextTitle = input.title !== undefined ? input.title.trim() : existing.title;
    if (!nextTitle) throw new Error('Reminder title cannot be empty');

    const now = new Date().toISOString();
    const nextRemindAt = input.remindAt ?? existing.remindAt;
    const nextStatus = input.status ?? existing.status;
    const nextSnoozed =
      nextStatus === 'pending' || nextStatus === 'done' || nextStatus === 'dismissed'
        ? null
        : existing.snoozedUntil;

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE reminders SET
            title = ?,
            notes = ?,
            label_id = ?,
            preset_type = ?,
            remind_at = ?,
            snoozed_until = ?,
            status = ?,
            updated_at = ?
           WHERE id = ? AND deleted_at IS NULL`
        )
        .run(
          nextTitle,
          input.notes !== undefined ? input.notes : existing.notes,
          input.labelId !== undefined ? input.labelId : existing.labelId,
          input.presetType ?? existing.presetType,
          nextRemindAt,
          nextSnoozed,
          nextStatus,
          now,
          id
        );

      enqueueOutbox(this.db, 'reminders', id, 'upsert', { id, updated_at: now });
    });

    tx();
    const updated = this.getById(id);
    if (!updated) throw new Error('Reminder not found after update');
    return updated;
  }

  listDue(nowIso = new Date().toISOString()): Reminder[] {
    const rows = this.db
      .prepare(
        `SELECT
          r.*,
          t.title AS task_title,
          l.color_hex AS color_hex,
          l.name AS label_name
        FROM reminders r
        LEFT JOIN tasks t ON r.task_id = t.id AND t.deleted_at IS NULL
        LEFT JOIN labels l ON r.label_id = l.id AND l.deleted_at IS NULL
        WHERE r.deleted_at IS NULL
          AND r.status IN ('pending', 'snoozed')
          AND COALESCE(r.snoozed_until, r.remind_at) <= ?
        ORDER BY COALESCE(r.snoozed_until, r.remind_at) ASC`
      )
      .all(nowIso) as ReminderRow[];

    return rows.map(mapReminderRow);
  }

  markFired(id: string): Reminder {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE reminders SET status = 'fired', snoozed_until = NULL, updated_at = ?
         WHERE id = ? AND deleted_at IS NULL`
      )
      .run(now, id);
    const updated = this.getById(id);
    if (!updated) throw new Error('Reminder not found');
    return updated;
  }

  snooze(id: string, minutes: number, nowMs = Date.now()): Reminder {
    const snoozedUntil = new Date(nowMs + Math.max(1, minutes) * 60 * 1000).toISOString();
    const now = new Date(nowMs).toISOString();
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE reminders SET status = 'snoozed', snoozed_until = ?, updated_at = ?
           WHERE id = ? AND deleted_at IS NULL`
        )
        .run(snoozedUntil, now, id);
      enqueueOutbox(this.db, 'reminders', id, 'upsert', { id, updated_at: now });
    });
    tx();
    const updated = this.getById(id);
    if (!updated) throw new Error('Reminder not found');
    return updated;
  }

  markDone(id: string): Reminder {
    return this.update(id, { status: 'done' });
  }

  dismiss(id: string): Reminder {
    return this.update(id, { status: 'dismissed' });
  }

  delete(id: string): void {
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      this.db
        .prepare('UPDATE reminders SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL')
        .run(now, now, id);
      enqueueOutbox(this.db, 'reminders', id, 'delete', { id, deleted_at: now });
    });
    tx();
  }

  /**
   * When a task's due date shifts, recalculate any pending preset-based reminders attached to it.
   */
  syncTaskDueDateReminders(taskId: string, newDueAt: string | null): void {
    if (!newDueAt) return;
    const rows = this.db
      .prepare(
        `SELECT id, preset_type FROM reminders
         WHERE task_id = ? AND deleted_at IS NULL AND status = 'pending' AND preset_type != 'custom'`
      )
      .all(taskId) as Array<{ id: string; preset_type: ReminderPresetType }>;

    const now = new Date().toISOString();
    const stmt = this.db.prepare(
      'UPDATE reminders SET remind_at = ?, updated_at = ? WHERE id = ?'
    );
    for (const row of rows) {
      const { remindAt } = computeReminderAt(row.preset_type, newDueAt, null);
      stmt.run(remindAt, now, row.id);
    }
  }
}

function mapReminderRow(r: ReminderRow): Reminder {
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    taskId: r.task_id,
    taskTitle: r.task_title,
    userId: r.user_id,
    title: r.title,
    notes: r.notes,
    labelId: r.label_id,
    colorHex: r.color_hex,
    labelName: r.label_name,
    presetType: r.preset_type,
    offsetMinutes: r.offset_minutes,
    remindAt: r.remind_at,
    snoozedUntil: r.snoozed_until,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
