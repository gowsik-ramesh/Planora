import crypto from 'node:crypto';
import type { SqliteDb } from '../client';

export function enqueueOutbox(
  db: SqliteDb,
  tableName: string,
  recordId: string,
  operation: 'upsert' | 'delete',
  payload: Record<string, unknown>
): void {
  db.prepare(
    `INSERT INTO sync_outbox (id, table_name, record_id, operation, payload_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), tableName, recordId, operation, JSON.stringify(payload), new Date().toISOString());
}
