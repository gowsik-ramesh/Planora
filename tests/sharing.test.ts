import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type SqliteDb } from '../electron/db/client';
import { runMigrations } from '../electron/db/migrator';
import { LabelsRepository } from '../electron/db/repositories/labels.repo';
import { ProjectsRepository } from '../electron/db/repositories/projects.repo';
import { SharingRepository } from '../electron/db/repositories/sharing.repo';
import { TasksRepository } from '../electron/db/repositories/tasks.repo';
import { generateTaskDetailCsv, generateTasksCsv } from '../src/lib/csv';

describe('Step 6: Sharing links, expiry/revocation & CSV export', () => {
  let db: SqliteDb;
  let sharingRepo: SharingRepository;
  let projectsRepo: ProjectsRepository;
  let tasksRepo: TasksRepository;
  let labelsRepo: LabelsRepository;

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db, path.resolve('electron/db/migrations'));
    sharingRepo = new SharingRepository(db);
    projectsRepo = new ProjectsRepository(db);
    tasksRepo = new TasksRepository(db);
    labelsRepo = new LabelsRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('creates view/edit share links, resolves active links, and enforces expiry and revocation', () => {
    const project = projectsRepo.create({ name: 'Client Portal' });
    tasksRepo.create({ title: 'Design header', projectId: project.id });

    const viewLink = sharingRepo.createLink({
      resourceType: 'project',
      resourceId: project.id,
      accessLevel: 'view',
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    });
    expect(viewLink.isActive).toBe(true);

    const resolved = sharingRepo.resolveToken(viewLink.shareUrl);
    expect(resolved.link.accessLevel).toBe('view');
    expect(resolved.project?.id).toBe(project.id);
    expect(resolved.projectTasks).toHaveLength(1);

    // Revoke link
    sharingRepo.revokeLink(viewLink.id);
    expect(() => sharingRepo.resolveToken(viewLink.token)).toThrow(/revoked/i);

    // Expired link
    const expiredLink = sharingRepo.createLink({
      resourceType: 'project',
      resourceId: project.id,
      accessLevel: 'edit',
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });
    expect(expiredLink.isActive).toBe(false);
    expect(() => sharingRepo.resolveToken(expiredLink.token)).toThrow(/expired/i);
  });

  it('generates RFC 4180 CSV exports for projects and task details', () => {
    const label = labelsRepo.list()[0];
    const project = projectsRepo.create({ name: 'Roadmap' });
    const parent = tasksRepo.create({
      title: 'Ship "v1.0", fast',
      projectId: project.id,
      labelId: label.id,
      priority: 'high',
      tagNames: ['release', 'desktop'],
    });
    tasksRepo.create({
      title: 'Verify installer',
      projectId: project.id,
      parentTaskId: parent.id,
      status: 'done',
    });

    const projectTasks = tasksRepo.list({ projectId: project.id });
    const csv = generateTasksCsv(projectTasks, project);
    expect(csv.startsWith('\uFEFFTitle,Project,Status')).toBe(true);
    expect(csv).toContain('"Ship ""v1.0"", fast"');
    expect(csv).toContain('#desktop #release');
    expect(csv).toContain('1/1');

    const detail = tasksRepo.getDetail(parent.id)!;
    const taskCsv = generateTaskDetailCsv(detail);
    expect(taskCsv).toContain('Verify installer');
  });
});
