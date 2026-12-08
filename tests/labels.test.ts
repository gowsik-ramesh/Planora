import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type SqliteDb } from '../electron/db/client';
import { runMigrations } from '../electron/db/migrator';
import { LabelsRepository } from '../electron/db/repositories/labels.repo';
import { ProjectsRepository } from '../electron/db/repositories/projects.repo';
import { TasksRepository } from '../electron/db/repositories/tasks.repo';

describe('Step 2: Color Labels repository & filtering', () => {
  let db: SqliteDb;
  let labelsRepo: LabelsRepository;
  let projectsRepo: ProjectsRepository;
  let tasksRepo: TasksRepository;

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db, path.resolve('electron/db/migrations'));
    labelsRepo = new LabelsRepository(db);
    projectsRepo = new ProjectsRepository(db);
    tasksRepo = new TasksRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('creates custom labels, validates hex colors, and renames/recolors', () => {
    const initialCount = labelsRepo.list().length;
    expect(initialCount).toBe(12);

    expect(() => labelsRepo.create({ name: 'Bad', colorHex: 'not-a-hex' })).toThrow();
    expect(() => labelsRepo.create({ name: '   ', colorHex: '#123456' })).toThrow();

    const custom = labelsRepo.create({ name: 'Client Urgent', colorHex: '#FF2A6D' });
    expect(custom.colorHex).toBe('#ff2a6d');
    expect(custom.isDefault).toBe(false);
    expect(labelsRepo.list()).toHaveLength(initialCount + 1);

    const updated = labelsRepo.update(custom.id, { name: 'VIP Client', colorHex: '#05D9E8' });
    expect(updated.name).toBe('VIP Client');
    expect(updated.colorHex).toBe('#05d9e8');
  });

  it('reorders labels persistently', () => {
    const labels = labelsRepo.list();
    const reversedIds = [...labels].reverse().map((l) => l.id);
    const reordered = labelsRepo.reorder(reversedIds);

    expect(reordered.map((l) => l.id)).toEqual(reversedIds);
    expect(labelsRepo.list().map((l) => l.id)).toEqual(reversedIds);
  });

  it('filters tasks by label and clears label reference on delete', () => {
    const labelA = labelsRepo.create({ name: 'Design', colorHex: '#ec4899' });
    const labelB = labelsRepo.create({ name: 'Engineering', colorHex: '#3b82f6' });

    const project = projectsRepo.create({ name: 'Website', labelId: labelA.id });
    const taskA = tasksRepo.create({ title: 'Mockups', projectId: project.id, labelId: labelA.id });
    tasksRepo.create({ title: 'API routes', projectId: project.id, labelId: labelB.id });

    const filtered = tasksRepo.list({ projectId: 'all', labelId: labelA.id });
    expect(filtered.map((t) => t.id)).toEqual([taskA.id]);
    expect(filtered[0].colorHex).toBe('#ec4899');

    labelsRepo.delete(labelA.id);
    expect(projectsRepo.getById(project.id)?.labelId).toBeNull();
    expect(tasksRepo.getDetail(taskA.id)?.labelId).toBeNull();
  });
});
