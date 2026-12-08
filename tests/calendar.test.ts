import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type SqliteDb } from '../electron/db/client';
import { runMigrations } from '../electron/db/migrator';
import { CalendarRepository } from '../electron/db/repositories/calendar.repo';
import { LabelsRepository } from '../electron/db/repositories/labels.repo';
import { ProjectsRepository } from '../electron/db/repositories/projects.repo';
import { RemindersRepository } from '../electron/db/repositories/reminders.repo';
import { TasksRepository } from '../electron/db/repositories/tasks.repo';
import { generateIcsCalendar } from '../src/lib/ics';

describe('Step 4: Calendar repository, rescheduling & .ics export', () => {
  let db: SqliteDb;
  let calendarRepo: CalendarRepository;
  let projectsRepo: ProjectsRepository;
  let tasksRepo: TasksRepository;
  let remindersRepo: RemindersRepository;
  let labelsRepo: LabelsRepository;

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db, path.resolve('electron/db/migrations'));
    calendarRepo = new CalendarRepository(db);
    projectsRepo = new ProjectsRepository(db);
    tasksRepo = new TasksRepository(db);
    remindersRepo = new RemindersRepository(db);
    labelsRepo = new LabelsRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('aggregates tasks, project deadlines, and reminders color-coded by label', () => {
    const labels = labelsRepo.list();
    const project = projectsRepo.create({
      name: 'Q4 Launch',
      labelId: labels[1].id,
      dueDate: '2026-12-15T23:59:59.000Z',
    });

    tasksRepo.create({
      title: 'Design review',
      projectId: project.id,
      labelId: labels[2].id,
      dueAt: '2026-12-12T14:00:00.000Z',
    });

    remindersRepo.create({
      title: 'Send agenda',
      labelId: labels[3].id,
      presetType: 'custom',
      remindAt: '2026-12-13T09:00:00.000Z',
    });

    const items = calendarRepo.listItems(
      '2026-12-01T00:00:00.000Z',
      '2026-12-31T23:59:59.000Z'
    );

    expect(items).toHaveLength(3);
    expect(items.map((i) => i.kind)).toEqual(['task', 'reminder', 'project_deadline']);
    expect(items[0].colorHex).toBe(labels[2].colorHex);
    expect(items[1].colorHex).toBe(labels[3].colorHex);
    expect(items[2].colorHex).toBe(labels[1].colorHex);
  });

  it('reschedules tasks preserving duration and shifting pending preset reminders', () => {
    const task = tasksRepo.create({
      title: 'Sprint Planning',
      startAt: '2026-12-10T10:00:00.000Z',
      dueAt: '2026-12-10T12:00:00.000Z',
    });
    const rem = remindersRepo.create({
      taskId: task.id,
      title: task.title,
      presetType: '15m',
    });

    const moved = calendarRepo.rescheduleTask(task.id, '2026-12-12T15:00:00.000Z');
    expect(moved.dueAt).toBe('2026-12-12T15:00:00.000Z');
    expect(moved.startAt).toBe('2026-12-12T13:00:00.000Z');
    expect(remindersRepo.getById(rem.id)?.remindAt).toBe('2026-12-12T14:45:00.000Z');
  });

  it('exports valid RFC 5545 .ics content and persists calendar event mappings', () => {
    const label = labelsRepo.list()[0];
    tasksRepo.create({
      title: 'Prepare, demo; review',
      labelId: label.id,
      dueAt: '2026-12-14T16:00:00.000Z',
    });

    const items = calendarRepo.listItems(
      '2026-12-01T00:00:00.000Z',
      '2026-12-31T23:59:59.000Z'
    );
    const ics = generateIcsCalendar(items);

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('SUMMARY:Prepare\\, demo\\; review');
    expect(ics).toContain(`CATEGORIES:${label.name}`);
    expect(ics).toContain('END:VCALENDAR');

    const conn = calendarRepo.saveConnection({
      provider: 'google',
      accountEmail: 'alex@example.com',
      accessTokenEnc: 'plain:tok',
      refreshTokenEnc: 'plain:ref',
      tokenExpiresAt: null,
    });
    calendarRepo.saveEventMapping(conn.id, 'task', items[0].sourceId, 'gcal_evt_123');
    expect(calendarRepo.getEventMapping(conn.id, 'task', items[0].sourceId)?.externalEventId).toBe(
      'gcal_evt_123'
    );
  });
});
