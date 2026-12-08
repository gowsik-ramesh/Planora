import crypto from 'node:crypto';
import type {
  CreateShareLinkInput,
  ResolvedShareResource,
  ShareAccessLevel,
  ShareLink,
  ShareResourceType,
} from '../../../src/types/models';
import type { SqliteDb } from '../client';
import { DEFAULT_WORKSPACE_ID } from '../migrator';
import { enqueueOutbox } from './outbox.helper';
import { ProjectsRepository } from './projects.repo';
import { TasksRepository } from './tasks.repo';

interface ShareLinkRow {
  id: string;
  workspace_id: string;
  resource_type: ShareResourceType;
  resource_id: string;
  token: string;
  access_level: ShareAccessLevel;
  expires_at: string | null;
  revoked_at: string | null;
  created_by: string | null;
  created_at: string;
}

export class SharingRepository {
  constructor(private readonly db: SqliteDb) {}

  listLinks(options?: {
    workspaceId?: string;
    resourceType?: ShareResourceType;
    resourceId?: string;
  }): ShareLink[] {
    const workspaceId = options?.workspaceId ?? DEFAULT_WORKSPACE_ID;
    const conditions: string[] = ['workspace_id = ?'];
    const params: unknown[] = [workspaceId];

    if (options?.resourceType) {
      conditions.push('resource_type = ?');
      params.push(options.resourceType);
    }
    if (options?.resourceId) {
      conditions.push('resource_id = ?');
      params.push(options.resourceId);
    }

    const rows = this.db
      .prepare(
        `SELECT * FROM share_links
         WHERE ${conditions.join(' AND ')}
         ORDER BY created_at DESC`
      )
      .all(...params) as ShareLinkRow[];

    return rows.map(mapShareLinkRow);
  }

  createLink(input: CreateShareLinkInput): ShareLink {
    const workspaceId = input.workspaceId ?? DEFAULT_WORKSPACE_ID;
    const id = crypto.randomUUID();
    const token = crypto.randomBytes(18).toString('base64url');
    const now = new Date().toISOString();

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO share_links (
            id, workspace_id, resource_type, resource_id, token, access_level, expires_at, revoked_at, created_by, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`
        )
        .run(
          id,
          workspaceId,
          input.resourceType,
          input.resourceId,
          token,
          input.accessLevel,
          input.expiresAt ?? null,
          now
        );

      enqueueOutbox(this.db, 'share_links', id, 'upsert', {
        id,
        workspace_id: workspaceId,
        resource_type: input.resourceType,
        resource_id: input.resourceId,
        token,
        access_level: input.accessLevel,
        expires_at: input.expiresAt ?? null,
        created_at: now,
      });
    });

    tx();
    const row = this.db
      .prepare('SELECT * FROM share_links WHERE id = ?')
      .get(id) as ShareLinkRow;
    return mapShareLinkRow(row);
  }

  revokeLink(id: string): void {
    const now = new Date().toISOString();
    const tx = this.db.transaction(() => {
      this.db
        .prepare('UPDATE share_links SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
        .run(now, id);
      enqueueOutbox(this.db, 'share_links', id, 'upsert', { id, revoked_at: now });
    });
    tx();
  }

  resolveToken(rawTokenOrUrl: string): ResolvedShareResource {
    const token = rawTokenOrUrl
      .replace(/^https?:\/\/[^/]+\/share\//, '')
      .replace(/^planora:\/\/share\//, '')
      .trim();

    const row = this.db
      .prepare('SELECT * FROM share_links WHERE token = ?')
      .get(token) as ShareLinkRow | undefined;

    if (!row) throw new Error('Share link not found');

    const link = mapShareLinkRow(row);
    if (link.revokedAt) {
      throw new Error('This share link has been revoked');
    }
    if (link.expiresAt && new Date(link.expiresAt).getTime() <= Date.now()) {
      throw new Error('This share link has expired');
    }

    const projectsRepo = new ProjectsRepository(this.db);
    const tasksRepo = new TasksRepository(this.db);

    if (link.resourceType === 'project') {
      const project = projectsRepo.getById(link.resourceId);
      if (!project) throw new Error('Shared project no longer exists');
      const projectTasks = tasksRepo.list({
        workspaceId: project.workspaceId,
        projectId: project.id,
      });
      return { link, project, task: null, projectTasks };
    }

    const task = tasksRepo.getDetail(link.resourceId);
    if (!task) throw new Error('Shared task no longer exists');
    return { link, project: null, task, projectTasks: [] };
  }
}

function mapShareLinkRow(r: ShareLinkRow): ShareLink {
  const notExpired = !r.expires_at || new Date(r.expires_at).getTime() > Date.now();
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    resourceType: r.resource_type,
    resourceId: r.resource_id,
    token: r.token,
    shareUrl: `https://planora.app/share/${r.token}`,
    accessLevel: r.access_level,
    expiresAt: r.expires_at,
    revokedAt: r.revoked_at,
    isActive: !r.revoked_at && notExpired,
    createdBy: r.created_by,
    createdAt: r.created_at,
  };
}
