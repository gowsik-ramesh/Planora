import crypto from 'node:crypto';
import type {
  ActivityLog,
  TaskComment,
  UserProfile,
  WorkspaceInvitation,
  WorkspaceMember,
  WorkspaceRole,
} from '../../../src/types/models';
import type { SqliteDb } from '../client';
import { DEFAULT_WORKSPACE_ID } from '../migrator';
import { enqueueOutbox } from './outbox.helper';

export const LOCAL_USER_ID = '00000000-0000-4000-8000-000000000099';

export class TeamRepository {
  constructor(private readonly db: SqliteDb) {}

  /**
   * Ensures at least one owner exists in the workspace for offline task assignment,
   * comments, and role checks before Supabase auth is connected.
   */
  ensureOwner(workspaceId = DEFAULT_WORKSPACE_ID, profile?: UserProfile): void {
    const existing = this.db
      .prepare(
        'SELECT id FROM workspace_members WHERE workspace_id = ? AND deleted_at IS NULL LIMIT 1'
      )
      .get(workspaceId) as { id: string } | undefined;

    if (existing) return;

    const now = new Date().toISOString();
    const userId = profile?.id ?? LOCAL_USER_ID;
    const email = profile?.email ?? 'you@planora.local';
    const fullName = profile?.fullName ?? 'You (Owner)';

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO users_cache (id, email, full_name, avatar_url, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             email = excluded.email,
             full_name = COALESCE(excluded.full_name, users_cache.full_name),
             updated_at = excluded.updated_at`
        )
        .run(userId, email, fullName, profile?.avatarUrl ?? null, now);

      this.db
        .prepare(
          `INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at, updated_at)
           VALUES (?, ?, ?, 'owner', ?, ?)`
        )
        .run(crypto.randomUUID(), workspaceId, userId, now, now);
    });
    tx();
  }

  listMembers(workspaceId = DEFAULT_WORKSPACE_ID): WorkspaceMember[] {
    this.ensureOwner(workspaceId);
    const rows = this.db
      .prepare(
        `SELECT
          wm.id, wm.workspace_id, wm.user_id, wm.role, wm.joined_at, wm.updated_at,
          COALESCE(u.email, 'member@planora.local') AS email,
          u.full_name,
          u.avatar_url
        FROM workspace_members wm
        LEFT JOIN users_cache u ON u.id = wm.user_id
        WHERE wm.workspace_id = ? AND wm.deleted_at IS NULL
        ORDER BY
          CASE wm.role WHEN 'owner' THEN 1 WHEN 'admin' THEN 2 WHEN 'member' THEN 3 ELSE 4 END ASC,
          wm.joined_at ASC`
      )
      .all(workspaceId) as Array<{
      id: string;
      workspace_id: string;
      user_id: string;
      role: WorkspaceRole;
      joined_at: string;
      updated_at: string;
      email: string;
      full_name: string | null;
      avatar_url: string | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      userId: r.user_id,
      email: r.email,
      fullName: r.full_name,
      avatarUrl: r.avatar_url,
      role: r.role,
      joinedAt: r.joined_at,
      updatedAt: r.updated_at,
    }));
  }

  listInvitations(workspaceId = DEFAULT_WORKSPACE_ID): WorkspaceInvitation[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM workspace_invitations
         WHERE workspace_id = ? AND accepted_at IS NULL
         ORDER BY created_at DESC`
      )
      .all(workspaceId) as Array<{
      id: string;
      workspace_id: string;
      email: string | null;
      role: Exclude<WorkspaceRole, 'owner'>;
      token: string;
      invited_by: string | null;
      expires_at: string | null;
      accepted_at: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspace_id,
      email: r.email,
      role: r.role,
      token: r.token,
      inviteLink: `planora://invite/${r.token}`,
      invitedBy: r.invited_by,
      expiresAt: r.expires_at,
      acceptedAt: r.accepted_at,
      createdAt: r.created_at,
    }));
  }

  inviteMember(input: {
    workspaceId?: string;
    email?: string | null;
    role: Exclude<WorkspaceRole, 'owner'>;
    invitedBy?: string | null;
  }): WorkspaceInvitation {
    const workspaceId = input.workspaceId ?? DEFAULT_WORKSPACE_ID;
    this.ensureOwner(workspaceId);

    const id = crypto.randomUUID();
    const token = crypto.randomBytes(16).toString('hex');
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const cleanEmail = input.email?.trim() || null;

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO workspace_invitations (
            id, workspace_id, email, role, token, invited_by, expires_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, workspaceId, cleanEmail, input.role, token, input.invitedBy ?? null, expiresAt, now);

      this.logActivity({
        workspaceId,
        actorId: input.invitedBy ?? LOCAL_USER_ID,
        action: 'member_invited',
        metadata: { email: cleanEmail ?? 'invite link', role: input.role },
      });

      enqueueOutbox(this.db, 'workspace_invitations', id, 'upsert', {
        id,
        workspace_id: workspaceId,
        email: cleanEmail,
        role: input.role,
        token,
        expires_at: expiresAt,
        created_at: now,
      });
    });

    tx();
    return {
      id,
      workspaceId,
      email: cleanEmail,
      role: input.role,
      token,
      inviteLink: `planora://invite/${token}`,
      invitedBy: input.invitedBy ?? null,
      expiresAt,
      acceptedAt: null,
      createdAt: now,
    };
  }

  acceptInvitation(token: string, profile: UserProfile): WorkspaceMember {
    const cleanToken = token.replace(/^planora:\/\/invite\//, '').trim();
    const invite = this.db
      .prepare('SELECT * FROM workspace_invitations WHERE token = ?')
      .get(cleanToken) as
      | {
          id: string;
          workspace_id: string;
          email: string | null;
          role: Exclude<WorkspaceRole, 'owner'>;
          expires_at: string | null;
          accepted_at: string | null;
        }
      | undefined;

    if (!invite) throw new Error('Invitation not found');
    if (invite.accepted_at) throw new Error('Invitation has already been accepted');
    if (invite.expires_at && new Date(invite.expires_at).getTime() < Date.now()) {
      throw new Error('Invitation has expired');
    }

    const now = new Date().toISOString();
    const memberId = crypto.randomUUID();

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO users_cache (id, email, full_name, avatar_url, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             email = excluded.email,
             full_name = COALESCE(excluded.full_name, users_cache.full_name),
             avatar_url = COALESCE(excluded.avatar_url, users_cache.avatar_url),
             updated_at = excluded.updated_at`
        )
        .run(profile.id, profile.email, profile.fullName, profile.avatarUrl, now);

      const existingMember = this.db
        .prepare(
          'SELECT id FROM workspace_members WHERE workspace_id = ? AND user_id = ? AND deleted_at IS NULL'
        )
        .get(invite.workspace_id, profile.id) as { id: string } | undefined;

      if (existingMember) {
        this.db
          .prepare('UPDATE workspace_members SET role = ?, updated_at = ? WHERE id = ?')
          .run(invite.role, now, existingMember.id);
      } else {
        this.db
          .prepare(
            `INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(memberId, invite.workspace_id, profile.id, invite.role, now, now);
      }

      this.db
        .prepare('UPDATE workspace_invitations SET accepted_at = ? WHERE id = ?')
        .run(now, invite.id);

      this.logActivity({
        workspaceId: invite.workspace_id,
        actorId: profile.id,
        action: 'member_joined',
        metadata: { email: profile.email, role: invite.role },
      });
    });

    tx();
    const member = this.listMembers(invite.workspace_id).find((m) => m.userId === profile.id);
    if (!member) throw new Error('Failed to join workspace');
    return member;
  }

  revokeInvitation(invitationId: string): void {
    this.db.prepare('DELETE FROM workspace_invitations WHERE id = ?').run(invitationId);
  }

  updateMemberRole(memberId: string, role: WorkspaceRole): WorkspaceMember {
    const existing = this.db
      .prepare('SELECT * FROM workspace_members WHERE id = ? AND deleted_at IS NULL')
      .get(memberId) as { id: string; workspace_id: string; role: WorkspaceRole } | undefined;
    if (!existing) throw new Error('Member not found');

    if (existing.role === 'owner' && role !== 'owner') {
      const owners = this.db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM workspace_members WHERE workspace_id = ? AND role = 'owner' AND deleted_at IS NULL"
        )
        .get(existing.workspace_id) as { cnt: number };
      if ((owners?.cnt ?? 0) <= 1) {
        throw new Error('Workspace must keep at least one Owner');
      }
    }

    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE workspace_members SET role = ?, updated_at = ? WHERE id = ?')
      .run(role, now, memberId);
    enqueueOutbox(this.db, 'workspace_members', memberId, 'upsert', { id: memberId, role, updated_at: now });

    const updated = this.listMembers(existing.workspace_id).find((m) => m.id === memberId);
    if (!updated) throw new Error('Member not found after update');
    return updated;
  }

  removeMember(memberId: string): void {
    const existing = this.db
      .prepare('SELECT * FROM workspace_members WHERE id = ? AND deleted_at IS NULL')
      .get(memberId) as { id: string; workspace_id: string; role: WorkspaceRole } | undefined;
    if (!existing) return;

    if (existing.role === 'owner') {
      const owners = this.db
        .prepare(
          "SELECT COUNT(*) AS cnt FROM workspace_members WHERE workspace_id = ? AND role = 'owner' AND deleted_at IS NULL"
        )
        .get(existing.workspace_id) as { cnt: number };
      if ((owners?.cnt ?? 0) <= 1) {
        throw new Error('Cannot remove the last Owner of the workspace');
      }
    }

    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE workspace_members SET deleted_at = ?, updated_at = ? WHERE id = ?')
      .run(now, now, memberId);
    enqueueOutbox(this.db, 'workspace_members', memberId, 'delete', { id: memberId, deleted_at: now });
  }

  listComments(taskId: string): TaskComment[] {
    const rows = this.db
      .prepare(
        `SELECT
          c.*,
          COALESCE(u.full_name, u.email, 'You') AS author_name,
          u.email AS author_email
        FROM task_comments c
        LEFT JOIN users_cache u ON u.id = c.author_id
        WHERE c.task_id = ? AND c.deleted_at IS NULL
        ORDER BY c.created_at ASC`
      )
      .all(taskId) as Array<{
      id: string;
      task_id: string;
      author_id: string | null;
      author_name: string;
      author_email: string | null;
      body: string;
      mentions_json: string;
      created_at: string;
      updated_at: string;
    }>;

    return rows.map((r) => {
      let mentions: string[] = [];
      try {
        mentions = JSON.parse(r.mentions_json) as string[];
      } catch {
        mentions = [];
      }
      return {
        id: r.id,
        taskId: r.task_id,
        authorId: r.author_id,
        authorName: r.author_name,
        authorEmail: r.author_email,
        body: r.body,
        mentions,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });
  }

  addComment(taskId: string, body: string, authorId: string | null = LOCAL_USER_ID): TaskComment {
    const clean = body.trim();
    if (!clean) throw new Error('Comment cannot be empty');

    const taskRow = this.db
      .prepare('SELECT id, workspace_id, project_id, title FROM tasks WHERE id = ? AND deleted_at IS NULL')
      .get(taskId) as
      | { id: string; workspace_id: string; project_id: string | null; title: string }
      | undefined;
    if (!taskRow) throw new Error('Task not found');

    const members = this.listMembers(taskRow.workspace_id);
    const mentions = extractMentionedUserIds(clean, members);

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO task_comments (id, task_id, author_id, body, mentions_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, taskId, authorId, clean, JSON.stringify(mentions), now, now);

      this.logActivity({
        workspaceId: taskRow.workspace_id,
        projectId: taskRow.project_id,
        taskId: taskRow.id,
        actorId: authorId,
        action: 'comment_added',
        metadata: { taskTitle: taskRow.title, mentionsCount: mentions.length },
      });

      enqueueOutbox(this.db, 'task_comments', id, 'upsert', {
        id,
        task_id: taskId,
        author_id: authorId,
        body: clean,
        mentions_json: mentions,
        updated_at: now,
      });
    });

    tx();
    const created = this.listComments(taskId).find((c) => c.id === id);
    if (!created) throw new Error('Failed to load created comment');
    return created;
  }

  deleteComment(commentId: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare('UPDATE task_comments SET deleted_at = ?, updated_at = ? WHERE id = ?')
      .run(now, now, commentId);
    enqueueOutbox(this.db, 'task_comments', commentId, 'delete', { id: commentId, deleted_at: now });
  }

  logActivity(input: {
    workspaceId: string;
    projectId?: string | null;
    taskId?: string | null;
    actorId?: string | null;
    action: string;
    metadata?: Record<string, unknown>;
  }): void {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO activity_logs (id, workspace_id, project_id, task_id, actor_id, action, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.workspaceId,
        input.projectId ?? null,
        input.taskId ?? null,
        input.actorId ?? LOCAL_USER_ID,
        input.action,
        JSON.stringify(input.metadata ?? {}),
        now
      );
  }

  listProjectActivity(projectId: string, limit = 50): ActivityLog[] {
    const rows = this.db
      .prepare(
        `SELECT
          a.*,
          COALESCE(u.full_name, u.email, 'You') AS actor_name
        FROM activity_logs a
        LEFT JOIN users_cache u ON u.id = a.actor_id
        WHERE a.project_id = ?
        ORDER BY a.created_at DESC
        LIMIT ?`
      )
      .all(projectId, limit) as Array<{
      id: string;
      workspace_id: string;
      project_id: string | null;
      task_id: string | null;
      actor_id: string | null;
      actor_name: string;
      action: string;
      metadata_json: string;
      created_at: string;
    }>;

    return rows.map((r) => {
      let metadata: Record<string, unknown> = {};
      try {
        metadata = JSON.parse(r.metadata_json) as Record<string, unknown>;
      } catch {
        metadata = {};
      }
      return {
        id: r.id,
        workspaceId: r.workspace_id,
        projectId: r.project_id,
        taskId: r.task_id,
        actorId: r.actor_id,
        actorName: r.actor_name,
        action: r.action,
        metadata,
        createdAt: r.created_at,
      };
    });
  }
}

export function extractMentionedUserIds(body: string, members: WorkspaceMember[]): string[] {
  const lowerBody = body.toLowerCase();
  const matched = new Set<string>();

  for (const m of members) {
    const emailHandle = m.email.split('@')[0]?.toLowerCase();
    const fullNameSlug = m.fullName?.toLowerCase().replace(/\s+/g, '');
    const firstName = m.fullName?.split(/\s+/)[0]?.toLowerCase();

    if (
      (m.email && lowerBody.includes(`@${m.email.toLowerCase()}`)) ||
      (emailHandle && lowerBody.includes(`@${emailHandle}`)) ||
      (fullNameSlug && lowerBody.includes(`@${fullNameSlug}`)) ||
      (firstName && lowerBody.includes(`@${firstName}`))
    ) {
      matched.add(m.userId);
    }
  }
  return [...matched];
}
