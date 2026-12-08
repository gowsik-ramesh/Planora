import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SqliteDb } from './client';

export const DEFAULT_WORKSPACE_ID = '00000000-0000-4000-8000-000000000001';

const DEFAULT_LABELS: Array<{ name: string; colorHex: string }> = [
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
  { name: 'Teal', colorHex: '#14b8a6' },
  { name: 'Slate', colorHex: '#64748b' },
];

/**
 * Runs versioned .sql migrations and ensures the default Personal workspace and
 * 12 default color labels exist on first launch.
 */
export function runMigrations(db: SqliteDb, migrationsDir = path.join(__dirname, 'migrations')): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      name TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const checkStmt = db.prepare('SELECT 1 FROM _migrations WHERE name = ?');
  const markStmt = db.prepare('INSERT INTO _migrations (name, applied_at) VALUES (?, ?)');

  for (const file of files) {
    if (checkStmt.get(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const apply = db.transaction(() => {
      db.exec(sql);
      markStmt.run(file, new Date().toISOString());
    });
    apply();
  }

  seedInitialData(db);
}

function seedInitialData(db: SqliteDb): void {
  const now = new Date().toISOString();
  const existingWorkspace = db
    .prepare('SELECT id FROM workspaces WHERE deleted_at IS NULL LIMIT 1')
    .get() as { id: string } | undefined;

  let workspaceId = existingWorkspace?.id;
  if (!workspaceId) {
    workspaceId = DEFAULT_WORKSPACE_ID;
    db.prepare(
      `INSERT INTO workspaces (id, name, slug, owner_id, is_personal, created_at, updated_at)
       VALUES (?, ?, ?, NULL, 1, ?, ?)`
    ).run(workspaceId, 'Personal', 'personal', now, now);
  }

  const labelCount = db
    .prepare('SELECT COUNT(*) as count FROM labels WHERE workspace_id = ? AND deleted_at IS NULL')
    .get(workspaceId) as { count: number };

  if (labelCount.count === 0) {
    const insertLabel = db.prepare(
      `INSERT INTO labels (id, workspace_id, name, color_hex, position, is_default, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
    );
    const seedLabels = db.transaction(() => {
      DEFAULT_LABELS.forEach((lbl, idx) => {
        insertLabel.run(crypto.randomUUID(), workspaceId, lbl.name, lbl.colorHex, idx, now, now);
      });
    });
    seedLabels();
  }
}
