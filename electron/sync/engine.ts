import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { SyncStatus, UserProfile } from '../../src/types/models';
import type { SqliteDb } from '../db/client';

const SYNC_TABLES = [
  'workspaces',
  'labels',
  'projects',
  'tasks',
  'task_checklist_items',
  'reminders',
  'task_comments',
] as const;

type SyncTable = (typeof SYNC_TABLES)[number];

/**
 * Offline-first sync engine: drains SQLite `sync_outbox` to Supabase when online
 * and authenticated, then pulls incremental updates (`updated_at > last_pulled_at`).
 */
export class SyncEngine {
  private accessToken: string | null = null;
  private user: UserProfile | null = null;
  private isSyncing = false;
  private lastError: string | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: SqliteDb,
    private readonly onStatusChanged?: (status: SyncStatus) => void
  ) {}

  start(): void {
    if (!this.timer) {
      this.timer = setInterval(() => {
        void this.runNow();
      }, 30_000);
    }
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setAuthSession(accessToken: string | null, user: UserProfile | null): SyncStatus {
    this.accessToken = accessToken;
    this.user = user;
    this.lastError = null;
    const status = this.getStatus();
    this.onStatusChanged?.(status);
    if (accessToken) {
      void this.runNow();
    }
    return status;
  }

  getStatus(): SyncStatus {
    const url = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
    const anonKey = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
    const pendingRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM sync_outbox')
      .get() as { cnt: number };
    const lastSyncRow = this.db
      .prepare("SELECT value FROM sync_state WHERE key = 'last_synced_at'")
      .get() as { value: string } | undefined;

    return {
      isConfigured: Boolean(url && anonKey),
      isOnline: true,
      isAuthenticated: Boolean(this.accessToken && this.user),
      userEmail: this.user?.email ?? null,
      pendingCount: pendingRow?.cnt ?? 0,
      lastSyncedAt: lastSyncRow?.value ?? null,
      lastError: this.lastError,
      isSyncing: this.isSyncing,
    };
  }

  async runNow(): Promise<SyncStatus> {
    if (this.isSyncing) return this.getStatus();

    const url = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
    const anonKey = process.env.VITE_SUPABASE_ANON_KEY ?? process.env.SUPABASE_ANON_KEY;
    if (!url || !anonKey || !this.accessToken) {
      return this.getStatus();
    }

    this.isSyncing = true;
    this.lastError = null;
    this.onStatusChanged?.(this.getStatus());

    try {
      const supabase = createClient(url, anonKey, {
        global: {
          headers: { Authorization: `Bearer ${this.accessToken}` },
        },
        auth: { persistSession: false, autoRefreshToken: false },
      });

      await this.pushOutbox(supabase);
      await this.pullRemoteChanges(supabase);

      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT INTO sync_state (key, value) VALUES ('last_synced_at', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        )
        .run(now);
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Sync failed';
    } finally {
      this.isSyncing = false;
      this.onStatusChanged?.(this.getStatus());
    }

    return this.getStatus();
  }

  private async pushOutbox(supabase: SupabaseClient): Promise<void> {
    const rows = this.db
      .prepare('SELECT * FROM sync_outbox ORDER BY created_at ASC LIMIT 100')
      .all() as Array<{
      id: string;
      table_name: string;
      record_id: string;
      operation: 'upsert' | 'delete';
      payload_json: string;
    }>;

    for (const row of rows) {
      if (!SYNC_TABLES.includes(row.table_name as SyncTable)) {
        this.db.prepare('DELETE FROM sync_outbox WHERE id = ?').run(row.id);
        continue;
      }

      const localRecord = this.db
        .prepare(`SELECT * FROM ${row.table_name} WHERE id = ?`)
        .get(row.record_id) as Record<string, unknown> | undefined;

      if (!localRecord) {
        this.db.prepare('DELETE FROM sync_outbox WHERE id = ?').run(row.id);
        continue;
      }

      const sanitized = normalizeRowForPostgres(row.table_name, localRecord);
      const { error } = await supabase
        .from(row.table_name)
        .upsert(sanitized, { onConflict: 'id' });

      if (error) {
        this.db
          .prepare('UPDATE sync_outbox SET attempts = attempts + 1, last_error = ? WHERE id = ?')
          .run(error.message, row.id);
        throw new Error(error.message);
      }

      this.db.prepare('DELETE FROM sync_outbox WHERE id = ?').run(row.id);
    }
  }

  private async pullRemoteChanges(supabase: SupabaseClient): Promise<void> {
    const lastPullRow = this.db
      .prepare("SELECT value FROM sync_state WHERE key = 'last_pulled_at'")
      .get() as { value: string } | undefined;
    const since = lastPullRow?.value ?? '1970-01-01T00:00:00.000Z';

    for (const table of SYNC_TABLES) {
      const { data, error } = await supabase
        .from(table)
        .select('*')
        .gt('updated_at', since)
        .order('updated_at', { ascending: true })
        .limit(200);

      if (error || !data || data.length === 0) continue;

      for (const remote of data as Array<Record<string, unknown>>) {
        const id = remote.id as string;
        const local = this.db
          .prepare(`SELECT updated_at FROM ${table} WHERE id = ?`)
          .get(id) as { updated_at: string } | undefined;

        const remoteUpdated = String(remote.updated_at ?? '');
        if (local && local.updated_at >= remoteUpdated) continue;

        upsertSqliteRow(this.db, table, remote);
      }
    }

    this.db
      .prepare(
        `INSERT INTO sync_state (key, value) VALUES ('last_pulled_at', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      )
      .run(new Date().toISOString());
  }
}

function normalizeRowForPostgres(
  table: string,
  row: Record<string, unknown>
): Record<string, unknown> {
  const copy = { ...row };
  // Convert SQLite 0/1 booleans to JS booleans for Postgres boolean columns
  const boolFields = ['is_personal', 'is_default', 'is_archived', 'is_completed'];
  for (const field of boolFields) {
    if (field in copy && typeof copy[field] === 'number') {
      copy[field] = Boolean(copy[field]);
    }
  }
  if (table === 'tasks' && typeof copy.recurrence_rule === 'string') {
    try {
      copy.recurrence_rule = JSON.parse(copy.recurrence_rule);
    } catch {
      copy.recurrence_rule = null;
    }
  }
  if (table === 'task_comments' && typeof copy.mentions_json === 'string') {
    try {
      copy.mentions_json = JSON.parse(copy.mentions_json);
    } catch {
      copy.mentions_json = [];
    }
  }
  return copy;
}

function upsertSqliteRow(
  db: SqliteDb,
  table: SyncTable,
  remote: Record<string, unknown>
): void {
  const cols = Object.keys(remote).filter((k) => /^[a-z_]+$/.test(k));
  if (cols.length === 0) return;

  const values = cols.map((col) => {
    const val = remote[col];
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (val !== null && typeof val === 'object') return JSON.stringify(val);
    return val;
  });

  const placeholders = cols.map(() => '?').join(', ');
  const updates = cols
    .filter((c) => c !== 'id')
    .map((c) => `${c} = excluded.${c}`)
    .join(', ');

  db.prepare(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})
     ON CONFLICT(id) DO UPDATE SET ${updates}`
  ).run(...values);
}
