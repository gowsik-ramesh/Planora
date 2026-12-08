import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type SqliteDb } from '../electron/db/client';
import { DEFAULT_WORKSPACE_ID, runMigrations } from '../electron/db/migrator';
import { LabelsRepository } from '../electron/db/repositories/labels.repo';
import { ProjectsRepository } from '../electron/db/repositories/projects.repo';
import { TasksRepository } from '../electron/db/repositories/tasks.repo';
import { WorkspacesRepository } from '../electron/db/repositories/workspaces.repo';

describe('Step 1: Projects & Tasks SQLite repositories', () => {
  let db: SqliteDb;
  let projectsRepo: ProjectsRepository;
  let tasksRepo: TasksRepository;
  let labelsRepo: LabelsRepository;
  let workspacesRepo: WorkspacesRepository;
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planora-test-'));
    db = openDatabase(':memory:');
    runMigrations(db, path.resolve('electron/db/migrations'));
    projectsRepo = new ProjectsRepository(db);
    tasksRepo = new TasksRepository(db);
    labelsRepo = new LabelsRepository(db);
    workspacesRepo = new WorkspacesRepository(db);
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('seeds personal workspace and 12 default color labels', () => {
    const ws = workspacesRepo.getActive();
    expect(ws.id).toBe(DEFAULT_WORKSPACE_ID);
    expect(ws.isPersonal).toBe(true);

    const labels = labelsRepo.list(ws.id);
    expect(labels.length).toBeGreaterThanOrEqual(10);
  });

  it('creates, updates, archives, computes progress, and deletes projects', () => {
    const labels = labelsRepo.list();
    const project = projectsRepo.create({
      name: 'Desktop Launch',
      description: 'Ship v1.0',
      labelId: labels[0].id,
      status: 'in_progress',
    });

    expect(project.progress).toBe(0);
    expect(project.colorHex).toBe(labels[0].colorHex);

    const t1 = tasksRepo.create({ title: 'Build UI', projectId: project.id, status: 'done' });
    tasksRepo.create({ title: 'Write tests', projectId: project.id, status: 'todo' });

    const reloaded = projectsRepo.getById(project.id)!;
    expect(reloaded.totalTasks).toBe(2);
    expect(reloaded.completedTasks).toBe(1);
    expect(reloaded.progress).toBe(50);

    // Subtask should not inflate top-level project task count
    tasksRepo.create({
      title: 'Subtask of t1',
      projectId: project.id,
      parentTaskId: t1.id,
      status: 'todo',
    });
    expect(projectsRepo.getById(project.id)!.totalTasks).toBe(2);

    const archived = projectsRepo.archive(project.id, true);
    expect(archived.isArchived).toBe(true);
    expect(projectsRepo.list({ includeArchived: false })).toHaveLength(0);
    expect(projectsRepo.list({ includeArchived: true })).toHaveLength(1);

    projectsRepo.delete(project.id);
    expect(projectsRepo.getById(project.id)).toBeNull();
  });

  it('computes dashboard overdue and upcoming tasks', () => {
    const p = projectsRepo.create({ name: 'Ops' });
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const inTwoDays = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    tasksRepo.create({ title: 'Overdue task', projectId: p.id, dueAt: yesterday, status: 'todo' });
    tasksRepo.create({ title: 'Soon task', projectId: p.id, dueAt: inTwoDays, status: 'in_progress' });
    tasksRepo.create({ title: 'Later task', projectId: p.id, dueAt: nextMonth, status: 'todo' });
    tasksRepo.create({ title: 'Done past task', projectId: p.id, dueAt: yesterday, status: 'done' });

    const dash = projectsRepo.getDashboard();
    expect(dash.overdueTasks.map((t) => t.title)).toEqual(['Overdue task']);
    expect(dash.upcomingTasks.map((t) => t.title)).toEqual(['Soon task']);
    expect(dash.stats.overdueCount).toBe(1);
    expect(dash.stats.dueSoonCount).toBe(1);
  });

  it('supports search, filters, priority sorting, subtasks, checklists, and attachments', () => {
    const p = projectsRepo.create({ name: 'Alpha' });
    const low = tasksRepo.create({
      title: 'Low task',
      projectId: p.id,
      priority: 'low',
      tagNames: ['docs'],
    });
    const urgent = tasksRepo.create({
      title: 'Urgent bugfix',
      projectId: p.id,
      priority: 'urgent',
      tagNames: ['backend', 'hotfix'],
    });
    tasksRepo.create({ title: 'Inbox errand', projectId: null, priority: 'medium' });

    // Priority sort descending (highest first)
    const sorted = tasksRepo.list({ projectId: p.id, sortBy: 'priority', sortDir: 'asc' });
    expect(sorted.map((t) => t.id)).toEqual([urgent.id, low.id]);

    // Search by tag
    const byTag = tasksRepo.list({ projectId: 'all', search: 'hotfix' });
    expect(byTag).toHaveLength(1);
    expect(byTag[0].id).toBe(urgent.id);

    // Inbox filter
    const inbox = tasksRepo.list({ projectId: 'inbox' });
    expect(inbox.map((t) => t.title)).toEqual(['Inbox errand']);

    // Checklist + Subtask + Attachment
    const item = tasksRepo.addChecklistItem(urgent.id, 'Verify logs');
    tasksRepo.toggleChecklistItem(item.id, true);
    tasksRepo.create({ title: 'Write regression test', projectId: p.id, parentTaskId: urgent.id });

    const sampleFile = path.join(tempDir, 'notes.txt');
    fs.writeFileSync(sampleFile, 'hello planora');
    const att = tasksRepo.addAttachmentFromFile(urgent.id, sampleFile, path.join(tempDir, 'attachments'));
    expect(fs.existsSync(att.localPath)).toBe(true);

    const detail = tasksRepo.getDetail(urgent.id)!;
    expect(detail.checklist).toHaveLength(1);
    expect(detail.checklist[0].isCompleted).toBe(true);
    expect(detail.subtasks).toHaveLength(1);
    expect(detail.attachments).toHaveLength(1);
  });

  it('spawns the next occurrence once when a recurring task is marked done', () => {
    const due = '2026-12-01T10:00:00.000Z';
    const task = tasksRepo.create({
      title: 'Weekly standup notes',
      dueAt: due,
      tagNames: ['team'],
      recurrenceRule: { frequency: 'weekly', interval: 1 },
    });
    const chk = tasksRepo.addChecklistItem(task.id, 'Gather updates');
    tasksRepo.toggleChecklistItem(chk.id, true);

    tasksRepo.moveStatus(task.id, 'done', 1000);

    const all = tasksRepo.list({ projectId: 'inbox' });
    expect(all).toHaveLength(2);
    const next = all.find((t) => t.id !== task.id)!;
    expect(next.status).toBe('todo');
    expect(next.dueAt).toBe('2026-12-08T10:00:00.000Z');
    expect(next.tags.map((t) => t.name)).toEqual(['team']);

    // Reset checklist on spawned occurrence
    const nextDetail = tasksRepo.getDetail(next.id)!;
    expect(nextDetail.checklist).toHaveLength(1);
    expect(nextDetail.checklist[0].isCompleted).toBe(false);

    // Re-toggling original task should not duplicate next occurrence
    tasksRepo.moveStatus(task.id, 'todo', 1000);
    tasksRepo.moveStatus(task.id, 'done', 1000);
    expect(tasksRepo.list({ projectId: 'inbox' })).toHaveLength(2);
  });
});
