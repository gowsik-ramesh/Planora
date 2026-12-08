import crypto from 'node:crypto';
import type {
  CalendarConnection,
  CalendarItem,
  CalendarProvider,
  TaskDetail,
} from '../../../src/types/models';
import type { SqliteDb } from '../client';
import { DEFAULT_WORKSPACE_ID } from '../migrator';
import { TasksRepository } from './tasks.repo';

export interface StoredCalendarConnection extends CalendarConnection {
  userId: string;
  accessTokenEnc: string | null;
  refreshTokenEnc: string | null;
  tokenExpiresAt: string | null;
}

export class CalendarRepository {
  constructor(private readonly db: SqliteDb) {}

  listItems(
    rangeStartIso: string,
    rangeEndIso: string,
    workspaceId = DEFAULT_WORKSPACE_ID
  ): CalendarItem[] {
    const items: CalendarItem[] = [];

    // 1. Tasks with due_at or start_at inside [rangeStartIso, rangeEndIso]
    const taskRows = this.db
      .prepare(
        `SELECT
          t.id, t.title, t.start_at, t.due_at, t.status, t.label_id,
          p.name AS project_name,
          l.color_hex AS color_hex,
          l.name AS label_name
        FROM tasks t
        LEFT JOIN projects p ON t.project_id = p.id AND p.deleted_at IS NULL
        LEFT JOIN labels l ON t.label_id = l.id AND l.deleted_at IS NULL
        WHERE t.workspace_id = ?
          AND t.deleted_at IS NULL
          AND t.parent_task_id IS NULL
          AND (t.due_at IS NOT NULL OR t.start_at IS NOT NULL)
          AND COALESCE(t.start_at, t.due_at) <= ?
          AND COALESCE(t.due_at, t.start_at) >= ?`
      )
      .all(workspaceId, rangeEndIso, rangeStartIso) as Array<{
      id: string;
      title: string;
      start_at: string | null;
      due_at: string | null;
      status: string;
      label_id: string | null;
      project_name: string | null;
      color_hex: string | null;
      label_name: string | null;
    }>;

    for (const row of taskRows) {
      const anchor = row.due_at ?? row.start_at!;
      const startAt = row.start_at ?? anchor;
      const endAt = row.due_at ?? anchor;
      items.push({
        id: `task:${row.id}`,
        sourceId: row.id,
        kind: 'task',
        title: row.title,
        startAt,
        endAt,
        allDay: false,
        colorHex: row.color_hex ?? '#6366f1',
        labelId: row.label_id,
        labelName: row.label_name,
        status: row.status,
        projectName: row.project_name,
      });
    }

    // 2. Project deadlines (non-archived)
    const projectRows = this.db
      .prepare(
        `SELECT
          p.id, p.name, p.due_date, p.status, p.label_id,
          l.color_hex AS color_hex,
          l.name AS label_name
        FROM projects p
        LEFT JOIN labels l ON p.label_id = l.id AND l.deleted_at IS NULL
        WHERE p.workspace_id = ?
          AND p.deleted_at IS NULL
          AND p.is_archived = 0
          AND p.due_date IS NOT NULL
          AND p.due_date >= ?
          AND p.due_date <= ?`
      )
      .all(workspaceId, rangeStartIso, rangeEndIso) as Array<{
      id: string;
      name: string;
      due_date: string;
      status: string;
      label_id: string | null;
      color_hex: string | null;
      label_name: string | null;
    }>;

    for (const row of projectRows) {
      items.push({
        id: `project:${row.id}`,
        sourceId: row.id,
        kind: 'project_deadline',
        title: `Deadline: ${row.name}`,
        startAt: row.due_date,
        endAt: row.due_date,
        allDay: true,
        colorHex: row.color_hex ?? '#f43f5e',
        labelId: row.label_id,
        labelName: row.label_name,
        status: row.status,
        projectName: row.name,
      });
    }

    // 3. Reminders
    const reminderRows = this.db
      .prepare(
        `SELECT
          r.id, r.title, r.status, r.label_id,
          COALESCE(r.snoozed_until, r.remind_at) AS fire_at,
          l.color_hex AS color_hex,
          l.name AS label_name
        FROM reminders r
        LEFT JOIN labels l ON r.label_id = l.id AND l.deleted_at IS NULL
        WHERE r.workspace_id = ?
          AND r.deleted_at IS NULL
          AND r.status != 'dismissed'
          AND COALESCE(r.snoozed_until, r.remind_at) >= ?
          AND COALESCE(r.snoozed_until, r.remind_at) <= ?`
      )
      .all(workspaceId, rangeStartIso, rangeEndIso) as Array<{
      id: string;
      title: string;
      status: string;
      label_id: string | null;
      fire_at: string;
      color_hex: string | null;
      label_name: string | null;
    }>;

    for (const row of reminderRows) {
      items.push({
        id: `reminder:${row.id}`,
        sourceId: row.id,
        kind: 'reminder',
        title: row.title,
        startAt: row.fire_at,
        endAt: row.fire_at,
        allDay: false,
        colorHex: row.color_hex ?? '#f59e0b',
        labelId: row.label_id,
        labelName: row.label_name,
        status: row.status,
      });
    }

    items.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    return items;
  }

  /**
   * Reschedules a task onto a new due timestamp, shifting startAt by the same delta
   * when both existed and updating attached pending preset reminders.
   */
  rescheduleTask(taskId: string, newDueAtIso: string): TaskDetail {
    const tasksRepo = new TasksRepository(this.db);
    const existing = tasksRepo.getDetail(taskId);
    if (!existing) throw new Error('Task not found');

    const newDueMs = new Date(newDueAtIso).getTime();
    if (Number.isNaN(newDueMs)) throw new Error('Invalid target date');

    let nextStartAt: string | undefined;
    if (existing.startAt && existing.dueAt) {
      const durationMs =
        new Date(existing.dueAt).getTime() - new Date(existing.startAt).getTime();
      nextStartAt = new Date(newDueMs - durationMs).toISOString();
    }

    return tasksRepo.update(taskId, {
      dueAt: new Date(newDueMs).toISOString(),
      ...(nextStartAt !== undefined ? { startAt: nextStartAt } : {}),
    });
  }

  listConnections(): CalendarConnection[] {
    const rows = this.db
      .prepare('SELECT * FROM calendar_connections ORDER BY created_at ASC')
      .all() as Array<{
      id: string;
      provider: CalendarProvider;
      account_email: string | null;
      calendar_id: string | null;
      sync_enabled: number;
      last_synced_at: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      provider: r.provider,
      accountEmail: r.account_email,
      calendarId: r.calendar_id,
      syncEnabled: Boolean(r.sync_enabled),
      lastSyncedAt: r.last_synced_at,
      createdAt: r.created_at,
    }));
  }

  getConnectionWithTokens(id: string): StoredCalendarConnection | null {
    const row = this.db
      .prepare('SELECT * FROM calendar_connections WHERE id = ?')
      .get(id) as
      | {
          id: string;
          user_id: string;
          provider: CalendarProvider;
          account_email: string | null;
          access_token_enc: string | null;
          refresh_token_enc: string | null;
          token_expires_at: string | null;
          calendar_id: string | null;
          sync_enabled: number;
          last_synced_at: string | null;
          created_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      userId: row.user_id,
      provider: row.provider,
      accountEmail: row.account_email,
      accessTokenEnc: row.access_token_enc,
      refreshTokenEnc: row.refresh_token_enc,
      tokenExpiresAt: row.token_expires_at,
      calendarId: row.calendar_id,
      syncEnabled: Boolean(row.sync_enabled),
      lastSyncedAt: row.last_synced_at,
      createdAt: row.created_at,
    };
  }

  saveConnection(input: {
    provider: CalendarProvider;
    accountEmail: string | null;
    accessTokenEnc: string;
    refreshTokenEnc: string | null;
    tokenExpiresAt: string | null;
    calendarId?: string | null;
    userId?: string;
  }): CalendarConnection {
    const now = new Date().toISOString();
    const existing = this.db
      .prepare('SELECT id FROM calendar_connections WHERE provider = ? AND account_email IS ?')
      .get(input.provider, input.accountEmail) as { id: string } | undefined;

    const id = existing?.id ?? crypto.randomUUID();

    if (existing) {
      this.db
        .prepare(
          `UPDATE calendar_connections SET
            access_token_enc = ?,
            refresh_token_enc = COALESCE(?, refresh_token_enc),
            token_expires_at = ?,
            calendar_id = ?,
            updated_at = ?
           WHERE id = ?`
        )
        .run(
          input.accessTokenEnc,
          input.refreshTokenEnc,
          input.tokenExpiresAt,
          input.calendarId ?? 'primary',
          now,
          id
        );
    } else {
      this.db
        .prepare(
          `INSERT INTO calendar_connections (
            id, user_id, provider, account_email, access_token_enc, refresh_token_enc,
            token_expires_at, calendar_id, sync_enabled, last_synced_at, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, ?, ?)`
        )
        .run(
          id,
          input.userId ?? 'local',
          input.provider,
          input.accountEmail,
          input.accessTokenEnc,
          input.refreshTokenEnc,
          input.tokenExpiresAt,
          input.calendarId ?? 'primary',
          now,
          now
        );
    }

    const saved = this.listConnections().find((c) => c.id === id);
    if (!saved) throw new Error('Failed to load saved calendar connection');
    return saved;
  }

  markSynced(connectionId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE calendar_connections SET last_synced_at = ?, updated_at = ? WHERE id = ?')
      .run(now, now, connectionId);
  }

  deleteConnection(connectionId: string): void {
    this.db.prepare('DELETE FROM calendar_connections WHERE id = ?').run(connectionId);
  }

  getEventMapping(
    connectionId: string,
    localType: 'task' | 'reminder',
    localId: string
  ): { id: string; externalEventId: string } | null {
    const row = this.db
      .prepare(
        `SELECT id, external_event_id FROM calendar_event_mappings
         WHERE connection_id = ? AND local_type = ? AND local_id = ?`
      )
      .get(connectionId, localType, localId) as
      | { id: string; external_event_id: string }
      | undefined;
    return row ? { id: row.id, externalEventId: row.external_event_id } : null;
  }

  saveEventMapping(
    connectionId: string,
    localType: 'task' | 'reminder',
    localId: string,
    externalEventId: string
  ): void {
    const now = new Date().toISOString();
    const existing = this.getEventMapping(connectionId, localType, localId);
    if (existing) {
      this.db
        .prepare(
          'UPDATE calendar_event_mappings SET external_event_id = ?, last_synced_at = ? WHERE id = ?'
        )
        .run(externalEventId, now, existing.id);
    } else {
      this.db
        .prepare(
          `INSERT INTO calendar_event_mappings (id, connection_id, local_type, local_id, external_event_id, last_synced_at)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(crypto.randomUUID(), connectionId, localType, localId, externalEventId, now);
    }
  }
}
