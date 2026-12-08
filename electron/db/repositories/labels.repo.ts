import crypto from 'node:crypto';
import type { CreateLabelInput, Label, UpdateLabelInput } from '../../../src/types/models';
import type { SqliteDb } from '../client';
import { DEFAULT_WORKSPACE_ID } from '../migrator';
import { enqueueOutbox } from './outbox.helper';

interface LabelRow {
  id: string;
  workspace_id: string;
  name: string;
  color_hex: string;
  position: number;
  is_default: number;
  created_at: string;
  updated_at: string;
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function normalizeHex(hex: string): string {
  const trimmed = hex.trim();
  if (!HEX_COLOR_RE.test(trimmed)) {
    throw new Error('Label color must be a valid 6-digit hex code (e.g. #6366f1)');
  }
  return trimmed.toLowerCase();
}

export class LabelsRepository {
  constructor(private readonly db: SqliteDb) {}

  list(workspaceId = DEFAULT_WORKSPACE_ID): Label[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM labels
         WHERE workspace_id = ? AND deleted_at IS NULL
         ORDER BY position ASC, created_at ASC`
      )
      .all(workspaceId) as LabelRow[];
    return rows.map(mapLabelRow);
  }

  getById(id: string): Label | null {
    const row = this.db
      .prepare('SELECT * FROM labels WHERE id = ? AND deleted_at IS NULL')
      .get(id) as LabelRow | undefined;
    return row ? mapLabelRow(row) : null;
  }

  create(input: CreateLabelInput): Label {
    const name = input.name.trim();
    if (!name) throw new Error('Label name is required');
    const colorHex = normalizeHex(input.colorHex);
    const workspaceId = input.workspaceId ?? DEFAULT_WORKSPACE_ID;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    const maxPos = this.db
      .prepare(
        'SELECT COALESCE(MAX(position), -1) AS max_pos FROM labels WHERE workspace_id = ? AND deleted_at IS NULL'
      )
      .get(workspaceId) as { max_pos: number };
    const position = (maxPos?.max_pos ?? -1) + 1;

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO labels (id, workspace_id, name, color_hex, position, is_default, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
        )
        .run(id, workspaceId, name, colorHex, position, now, now);

      enqueueOutbox(this.db, 'labels', id, 'upsert', {
        id,
        workspace_id: workspaceId,
        name,
        color_hex: colorHex,
        position,
        updated_at: now,
      });
    });

    tx();
    const created = this.getById(id);
    if (!created) throw new Error('Failed to load created label');
    return created;
  }

  update(id: string, input: UpdateLabelInput): Label {
    const existing = this.getById(id);
    if (!existing) throw new Error('Label not found');

    const nextName = input.name !== undefined ? input.name.trim() : existing.name;
    if (!nextName) throw new Error('Label name cannot be empty');
    const nextColor =
      input.colorHex !== undefined ? normalizeHex(input.colorHex) : existing.colorHex;
    const now = new Date().toISOString();

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE labels SET name = ?, color_hex = ?, updated_at = ?
           WHERE id = ? AND deleted_at IS NULL`
        )
        .run(nextName, nextColor, now, id);

      enqueueOutbox(this.db, 'labels', id, 'upsert', {
        id,
        name: nextName,
        color_hex: nextColor,
        updated_at: now,
      });
    });

    tx();
    const updated = this.getById(id);
    if (!updated) throw new Error('Label not found after update');
    return updated;
  }

  reorder(orderedIds: string[], workspaceId = DEFAULT_WORKSPACE_ID): Label[] {
    const now = new Date().toISOString();
    const updateStmt = this.db.prepare(
      `UPDATE labels SET position = ?, updated_at = ?
       WHERE id = ? AND workspace_id = ? AND deleted_at IS NULL`
    );

    const tx = this.db.transaction(() => {
      orderedIds.forEach((id, idx) => {
        const res = updateStmt.run(idx, now, id, workspaceId);
        if (res.changes > 0) {
          enqueueOutbox(this.db, 'labels', id, 'upsert', {
            id,
            position: idx,
            updated_at: now,
          });
        }
      });
    });

    tx();
    return this.list(workspaceId);
  }

  delete(id: string): void {
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      this.db
        .prepare('UPDATE labels SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL')
        .run(now, now, id);
      this.db
        .prepare('UPDATE projects SET label_id = NULL, updated_at = ? WHERE label_id = ? AND deleted_at IS NULL')
        .run(now, id);
      this.db
        .prepare('UPDATE tasks SET label_id = NULL, updated_at = ? WHERE label_id = ? AND deleted_at IS NULL')
        .run(now, id);
      this.db
        .prepare('UPDATE reminders SET label_id = NULL, updated_at = ? WHERE label_id = ? AND deleted_at IS NULL')
        .run(now, id);
      enqueueOutbox(this.db, 'labels', id, 'delete', { id, deleted_at: now });
    });

    tx();
  }
}

function mapLabelRow(r: LabelRow): Label {
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    name: r.name,
    colorHex: r.color_hex,
    position: r.position,
    isDefault: Boolean(r.is_default),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
