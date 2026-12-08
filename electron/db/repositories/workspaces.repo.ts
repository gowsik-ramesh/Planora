import crypto from 'node:crypto';
import type { Tag, Workspace } from '../../../src/types/models';
import type { SqliteDb } from '../client';
import { DEFAULT_WORKSPACE_ID } from '../migrator';
import { enqueueOutbox } from './outbox.helper';

interface WorkspaceRow {
  id: string;
  name: string;
  slug: string;
  owner_id: string | null;
  is_personal: number;
  created_at: string;
  updated_at: string;
}

const DEFAULT_TEAM_LABELS: Array<{ name: string; colorHex: string }> = [
  { name: 'Indigo', colorHex: '#6366f1' },
  { name: 'Blue', colorHex: '#3b82f6' },
  { name: 'Cyan', colorHex: '#06b6d4' },
  { name: 'Emerald', colorHex: '#10b981' },
  { name: 'Lime', colorHex: '#84cc16' },
  { name: 'Amber', colorHex: '#f59e0b' },
  { name: 'Orange', colorHex: '#f97316' },
  { name: 'Rose', colorHex: '#f43f5e' },
  { name: 'Pink', colorHex: '#ec4899' },
  { name: 'Purple', colorHex: '#a855f7' },
];

export class WorkspacesRepository {
  constructor(private readonly db: SqliteDb) {}

  getActive(): Workspace {
    const pref = this.db
      .prepare("SELECT value FROM app_preferences WHERE key = 'active_workspace_id'")
      .get() as { value: string } | undefined;

    if (pref?.value) {
      const preferred = this.db
        .prepare('SELECT * FROM workspaces WHERE id = ? AND deleted_at IS NULL')
        .get(pref.value) as WorkspaceRow | undefined;
      if (preferred) return mapWorkspace(preferred);
    }

    const row =
      (this.db
        .prepare('SELECT * FROM workspaces WHERE deleted_at IS NULL ORDER BY is_personal DESC, created_at ASC LIMIT 1')
        .get() as WorkspaceRow | undefined) ??
      (this.db
        .prepare('SELECT * FROM workspaces WHERE id = ?')
        .get(DEFAULT_WORKSPACE_ID) as WorkspaceRow | undefined);

    if (!row) throw new Error('No active workspace found');
    return mapWorkspace(row);
  }

  list(): Workspace[] {
    const rows = this.db
      .prepare('SELECT * FROM workspaces WHERE deleted_at IS NULL ORDER BY is_personal DESC, created_at ASC')
      .all() as WorkspaceRow[];
    return rows.map(mapWorkspace);
  }

  create(name: string, ownerId: string | null = null): Workspace {
    const clean = name.trim();
    if (!clean) throw new Error('Workspace name is required');
    const id = crypto.randomUUID();
    const slug = clean
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'workspace';
    const now = new Date().toISOString();

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO workspaces (id, name, slug, owner_id, is_personal, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, ?, ?)`
        )
        .run(id, clean, slug, ownerId, now, now);

      const insertLabel = this.db.prepare(
        `INSERT INTO labels (id, workspace_id, name, color_hex, position, is_default, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
      );
      DEFAULT_TEAM_LABELS.forEach((lbl, idx) => {
        insertLabel.run(crypto.randomUUID(), id, lbl.name, lbl.colorHex, idx, now, now);
      });

      this.db
        .prepare(
          `INSERT INTO app_preferences (key, value) VALUES ('active_workspace_id', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        )
        .run(id);

      enqueueOutbox(this.db, 'workspaces', id, 'upsert', {
        id,
        name: clean,
        slug,
        owner_id: ownerId,
        is_personal: false,
        updated_at: now,
      });
    });

    tx();
    return mapWorkspace(
      this.db.prepare('SELECT * FROM workspaces WHERE id = ?').get(id) as WorkspaceRow
    );
  }

  switchActive(workspaceId: string): Workspace {
    const row = this.db
      .prepare('SELECT * FROM workspaces WHERE id = ? AND deleted_at IS NULL')
      .get(workspaceId) as WorkspaceRow | undefined;
    if (!row) throw new Error('Workspace not found');

    this.db
      .prepare(
        `INSERT INTO app_preferences (key, value) VALUES ('active_workspace_id', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(workspaceId);

    return mapWorkspace(row);
  }
}

export class TagsRepository {
  constructor(private readonly db: SqliteDb) {}

  list(workspaceId = DEFAULT_WORKSPACE_ID): Tag[] {
    const rows = this.db
      .prepare(
        `SELECT id, workspace_id, name, created_at, updated_at
         FROM tags
         WHERE workspace_id = ? AND deleted_at IS NULL
         ORDER BY name COLLATE NOCASE ASC`
      )
      .all(workspaceId) as Array<{
      id: string;
      workspace_id: string;
      name: string;
      created_at: string;
      updated_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      name: r.name,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }
}

function mapWorkspace(r: WorkspaceRow): Workspace {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    ownerId: r.owner_id,
    isPersonal: Boolean(r.is_personal),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
