import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type SqliteDb } from '../electron/db/client';
import { runMigrations } from '../electron/db/migrator';
import { LabelsRepository } from '../electron/db/repositories/labels.repo';
import { RemindersRepository } from '../electron/db/repositories/reminders.repo';
import { TasksRepository } from '../electron/db/repositories/tasks.repo';

describe('Step 3: Reminders repository & scheduling logic', () => {
  let db: SqliteDb;
  let remindersRepo: RemindersRepository;
  let tasksRepo: TasksRepository;
  let labelsRepo: LabelsRepository;

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db, path.resolve('electron/db/migrations'));
    remindersRepo = new RemindersRepository(db);
    tasksRepo = new TasksRepository(db);
    labelsRepo = new LabelsRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('computes preset reminder times relative to task due date and rejects missing due dates', () => {
    const noDueTask = tasksRepo.create({ title: 'No due date' });
    expect(() =>
      remindersRepo.create({
        taskId: noDueTask.id,
        title: noDueTask.title,
        presetType: '15m',
      })
    ).toThrow();

    const dueIso = '2026-12-10T15:00:00.000Z';
    const task = tasksRepo.create({ title: 'Client demo', dueAt: dueIso });

    const rAtDue = remindersRepo.create({ taskId: task.id, title: task.title, presetType: 'at_due' });
    const r15m = remindersRepo.create({ taskId: task.id, title: task.title, presetType: '15m' });
    const r1h = remindersRepo.create({ taskId: task.id, title: task.title, presetType: '1h' });
    const r1d = remindersRepo.create({ taskId: task.id, title: task.title, presetType: '1d' });

    expect(rAtDue.remindAt).toBe('2026-12-10T15:00:00.000Z');
    expect(r15m.remindAt).toBe('2026-12-10T14:45:00.000Z');
    expect(r1h.remindAt).toBe('2026-12-10T14:00:00.000Z');
    expect(r1d.remindAt).toBe('2026-12-09T15:00:00.000Z');
  });

  it('recalculates pending preset reminders when task due date changes, keeping custom reminders intact', () => {
    const task = tasksRepo.create({ title: 'Release', dueAt: '2026-12-10T12:00:00.000Z' });
    const presetRem = remindersRepo.create({ taskId: task.id, title: 'Release', presetType: '1h' });
    const customRem = remindersRepo.create({
      taskId: task.id,
      title: 'Custom prep',
      presetType: 'custom',
      remindAt: '2026-12-08T09:00:00.000Z',
    });

    tasksRepo.update(task.id, { dueAt: '2026-12-11T12:00:00.000Z' });

    expect(remindersRepo.getById(presetRem.id)?.remindAt).toBe('2026-12-11T11:00:00.000Z');
    expect(remindersRepo.getById(customRem.id)?.remindAt).toBe('2026-12-08T09:00:00.000Z');
  });

  it('handles standalone reminders, due detection, snoozing, and marking done', () => {
    const label = labelsRepo.list()[0];
    const remindAt = '2026-12-05T10:00:00.000Z';
    const r = remindersRepo.create({
      title: 'Standup check-in',
      notes: 'Review blockers',
      labelId: label.id,
      presetType: 'custom',
      remindAt,
    });

    expect(r.taskId).toBeNull();
    expect(r.colorHex).toBe(label.colorHex);

    // Not due before remindAt
    expect(remindersRepo.listDue('2026-12-05T09:59:00.000Z')).toHaveLength(0);
    // Due at remindAt
    expect(remindersRepo.listDue('2026-12-05T10:00:00.000Z').map((x) => x.id)).toEqual([r.id]);

    const fired = remindersRepo.markFired(r.id);
    expect(fired.status).toBe('fired');
    expect(remindersRepo.listDue('2026-12-05T10:01:00.000Z')).toHaveLength(0);

    // Snooze 10 minutes from 10:01 -> 10:11
    const baseMs = new Date('2026-12-05T10:01:00.000Z').getTime();
    const snoozed = remindersRepo.snooze(r.id, 10, baseMs);
    expect(snoozed.status).toBe('snoozed');
    expect(snoozed.snoozedUntil).toBe('2026-12-05T10:11:00.000Z');

    expect(remindersRepo.listDue('2026-12-05T10:10:00.000Z')).toHaveLength(0);
    expect(remindersRepo.listDue('2026-12-05T10:11:00.000Z').map((x) => x.id)).toEqual([r.id]);

    const done = remindersRepo.markDone(r.id);
    expect(done.status).toBe('done');
    expect(done.snoozedUntil).toBeNull();
    expect(remindersRepo.list({ includeCompleted: false })).toHaveLength(0);
  });
});
