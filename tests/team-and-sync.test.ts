import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type SqliteDb } from '../electron/db/client';
import { runMigrations } from '../electron/db/migrator';
import { ProjectsRepository } from '../electron/db/repositories/projects.repo';
import { TasksRepository } from '../electron/db/repositories/tasks.repo';
import { TeamRepository } from '../electron/db/repositories/team.repo';
import { WorkspacesRepository } from '../electron/db/repositories/workspaces.repo';
import { SyncEngine } from '../electron/sync/engine';

describe('Step 5: Team members, @mentions, activity feed & offline sync', () => {
  let db: SqliteDb;
  let workspacesRepo: WorkspacesRepository;
  let teamRepo: TeamRepository;
  let projectsRepo: ProjectsRepository;
  let tasksRepo: TasksRepository;
  let syncEngine: SyncEngine;

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db, path.resolve('electron/db/migrations'));
    workspacesRepo = new WorkspacesRepository(db);
    teamRepo = new TeamRepository(db);
    projectsRepo = new ProjectsRepository(db);
    tasksRepo = new TasksRepository(db);
    syncEngine = new SyncEngine(db);
  });

  afterEach(() => {
    db.close();
  });

  it('creates team workspaces, invites by email/link, enforces owner protection, and manages roles', () => {
    const teamWs = workspacesRepo.create('Acme Product');
    expect(workspacesRepo.getActive().id).toBe(teamWs.id);

    const members = teamRepo.listMembers(teamWs.id);
    expect(members).toHaveLength(1);
    expect(members[0].role).toBe('owner');

    // Protect last owner from demotion or removal
    expect(() => teamRepo.updateMemberRole(members[0].id, 'admin')).toThrow();
    expect(() => teamRepo.removeMember(members[0].id)).toThrow();

    // Invite via email and link
    const inv = teamRepo.inviteMember({
      workspaceId: teamWs.id,
      email: 'sam@acme.com',
      role: 'member',
    });
    expect(inv.inviteLink).toContain(inv.token);

    const joined = teamRepo.acceptInvitation(inv.inviteLink, {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'sam@acme.com',
      fullName: 'Sam Rivera',
      avatarUrl: null,
    });
    expect(joined.role).toBe('member');

    const promoted = teamRepo.updateMemberRole(joined.id, 'admin');
    expect(promoted.role).toBe('admin');
    expect(teamRepo.listInvitations(teamWs.id)).toHaveLength(0);
  });

  it('extracts @mentions in comments and records project activity feed events', () => {
    const ws = workspacesRepo.getActive();
    const inv = teamRepo.inviteMember({ workspaceId: ws.id, role: 'member' });
    const sam = teamRepo.acceptInvitation(inv.token, {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'sam@company.io',
      fullName: 'Sam Lee',
      avatarUrl: null,
    });

    const project = projectsRepo.create({ workspaceId: ws.id, name: 'Mobile v2' });
    const task = tasksRepo.create({
      workspaceId: ws.id,
      projectId: project.id,
      title: 'Push notifications',
    });

    tasksRepo.update(task.id, { status: 'in_progress', assigneeId: sam.userId });
    const comment = teamRepo.addComment(task.id, 'Hey @sam please review the APNs cert!');

    expect(comment.mentions).toContain(sam.userId);

    const activity = teamRepo.listProjectActivity(project.id);
    const actions = activity.map((a) => a.action);
    expect(actions).toContain('project_created');
    expect(actions).toContain('task_created');
    expect(actions).toContain('task_status_changed');
    expect(actions).toContain('task_assigned');
    expect(actions).toContain('comment_added');
  });

  it('tracks offline mutations in sync_outbox via SyncEngine status', () => {
    projectsRepo.create({ name: 'Offline Project' });
    const status = syncEngine.getStatus();
    expect(status.pendingCount).toBeGreaterThan(0);
    expect(status.isAuthenticated).toBe(false);
  });
});
